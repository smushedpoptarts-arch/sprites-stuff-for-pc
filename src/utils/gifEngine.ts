import { decompressFrames, parseGIF } from 'gifuct-js';
import { applyPalette, GIFEncoder, prequantize, quantize } from 'gifenc';
import JSZip from 'jszip';
import { DecodedGifData, SpriteFrame } from '../types/sprite';
import { loadImageFromUrl } from './imageProcessing';

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function decodeGifFile(file: File): Promise<DecodedGifData> {
  const buffer = await file.arrayBuffer();
  const parsed = parseGIF(buffer);
  const rawFrames = decompressFrames(parsed, true);

  if (!rawFrames || rawFrames.length === 0) {
    throw new Error('No frames found inside this GIF file');
  }

  const width = parsed.lsd.width || rawFrames[0].dims.width;
  const height = parsed.lsd.height || rawFrames[0].dims.height;

  const compCanvas = document.createElement('canvas');
  compCanvas.width = width;
  compCanvas.height = height;
  const compCtx = compCanvas.getContext('2d', { willReadFrequently: true });
  if (!compCtx) throw new Error('Canvas context unavailable');

  const patchCanvas = document.createElement('canvas');
  const patchCtx = patchCanvas.getContext('2d');
  if (!patchCtx) throw new Error('Canvas context unavailable');

  const frames: SpriteFrame[] = [];
  let prevImageData: ImageData | null = null;

  rawFrames.forEach((raw, idx) => {
    const { dims, patch, delay, disposalType } = raw;

    if (disposalType === 3) {
      prevImageData = compCtx.getImageData(0, 0, width, height);
    }

    patchCanvas.width = dims.width;
    patchCanvas.height = dims.height;
    const patchImageData = patchCtx.createImageData(dims.width, dims.height);
    patchImageData.data.set(patch);
    patchCtx.putImageData(patchImageData, 0, 0);

    compCtx.drawImage(patchCanvas, dims.left, dims.top);

    const frameUrl = compCanvas.toDataURL('image/png');
    const delayMs = delay && delay > 0 ? delay : 100;

    frames.push({
      id: `gif-${Date.now()}-${idx}`,
      name: `frame_${String(idx + 1).padStart(3, '0')}`,
      dataUrl: frameUrl,
      width,
      height,
      sourceRect: { x: 0, y: 0, w: width, h: height },
      cutType: 'gif',
      delayMs,
      included: true,
    });

    if (disposalType === 2) {
      compCtx.clearRect(dims.left, dims.top, dims.width, dims.height);
    } else if (disposalType === 3 && prevImageData) {
      compCtx.putImageData(prevImageData, 0, 0);
    }
  });

  return {
    fileName: file.name,
    width,
    height,
    frames,
  };
}

export interface GifExportOptions {
  fps: number;
  usePerFrameDelays: boolean;
  transparent: boolean;
  matteColor: string;
  loop: boolean;
  scale: number;
  anchor: 'center' | 'bottom';
  pixelated: boolean;
}

export async function encodeFramesToGif(
  frames: SpriteFrame[],
  options: GifExportOptions
): Promise<Blob> {
  const active = frames.filter((f) => f.included);
  if (active.length === 0) {
    throw new Error('Select at least one frame to export as GIF');
  }

  const images = await Promise.all(active.map((f) => loadImageFromUrl(f.dataUrl)));

  const baseW = Math.max(...active.map((f) => f.width));
  const baseH = Math.max(...active.map((f) => f.height));
  const scale = Math.max(1, Math.min(8, options.scale));
  const outW = Math.max(1, Math.round(baseW * scale));
  const outH = Math.max(1, Math.round(baseH * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = outW;
  workCanvas.height = outH;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas context unavailable');

  const gif = GIFEncoder();
  const defaultDelay = Math.max(20, Math.round(1000 / Math.max(1, options.fps)));

  for (let i = 0; i < active.length; i++) {
    const frame = active[i];
    const img = images[i];

    ctx.clearRect(0, 0, outW, outH);
    if (!options.transparent) {
      ctx.fillStyle = options.matteColor || '#111827';
      ctx.fillRect(0, 0, outW, outH);
    }

    ctx.imageSmoothingEnabled = !options.pixelated;

    const drawW = Math.round(frame.width * scale);
    const drawH = Math.round(frame.height * scale);
    const dx = Math.floor((outW - drawW) / 2);
    const dy =
      options.anchor === 'bottom'
        ? outH - drawH
        : Math.floor((outH - drawH) / 2);

    ctx.drawImage(img, dx, dy, drawW, drawH);

    const imageData = ctx.getImageData(0, 0, outW, outH);
    const rgba = new Uint8Array(imageData.data.buffer.slice(0));
    const delay = options.usePerFrameDelays ? Math.max(20, frame.delayMs) : defaultDelay;

    if (options.transparent) {
      prequantize(rgba, { oneBitAlpha: true, roundRGB: 4, roundAlpha: 10 });
      const palette = quantize(rgba, 256, {
        format: 'rgba4444',
        oneBitAlpha: true,
        clearAlpha: true,
        clearAlphaThreshold: 127,
        clearAlphaColor: 0,
      });
      const index = applyPalette(rgba, palette, 'rgba4444');
      let transparentIndex = palette.findIndex((c) => (c[3] ?? 255) === 0);

      if (transparentIndex < 0 && palette.length < 256) {
        palette.push([0, 0, 0, 0]);
        transparentIndex = palette.length - 1;
      }

      gif.writeFrame(index, outW, outH, {
        palette,
        delay,
        transparent: transparentIndex >= 0,
        transparentIndex: Math.max(0, transparentIndex),
        dispose: 2,
        repeat: options.loop ? 0 : -1,
      });
    } else {
      const palette = quantize(rgba, 256, { format: 'rgb565' });
      const index = applyPalette(rgba, palette, 'rgb565');
      gif.writeFrame(index, outW, outH, {
        palette,
        delay,
        transparent: false,
        dispose: 1,
        repeat: options.loop ? 0 : -1,
      });
    }
  }

  gif.finish();
  const bytes = gif.bytesView();
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  return new Blob([safeCopy.buffer], { type: 'image/gif' });
}

export async function exportFramesAsZip(
  frames: SpriteFrame[],
  includeAtlasJson: boolean,
  baseName = 'sprites'
): Promise<void> {
  const active = frames.filter((f) => f.included);
  if (active.length === 0) {
    throw new Error('No frames selected for ZIP export');
  }

  const zip = new JSZip();
  const folder = zip.folder(baseName) ?? zip;

  const atlas: Record<
    string,
    {
      frame: { x: number; y: number; w: number; h: number };
      sourceSize: { w: number; h: number };
      delayMs: number;
    }
  > = {};

  active.forEach((frame, i) => {
    const cleanName = frame.name.replace(/[^a-zA-Z0-9_-]/g, '_') || `sprite_${i + 1}`;
    const filename = `${cleanName}.png`;
    const base64 = frame.dataUrl.split(',')[1] || '';
    folder.file(filename, base64, { base64: true });

    atlas[filename] = {
      frame: {
        x: frame.sourceRect.x,
        y: frame.sourceRect.y,
        w: frame.width,
        h: frame.height,
      },
      sourceSize: {
        w: frame.width,
        h: frame.height,
      },
      delayMs: frame.delayMs,
    };
  });

  if (includeAtlasJson) {
    folder.file(
      'atlas.json',
      JSON.stringify(
        {
          meta: {
            app: 'Sprinkles & Stuff',
            format: 'RGBA8888',
            frameCount: active.length,
          },
          frames: atlas,
        },
        null,
        2
      )
    );
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  downloadBlob(blob, `${baseName}-pngs.zip`);
}
