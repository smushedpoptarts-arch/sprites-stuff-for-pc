import { BgRemovalConfig, GridCell, GridConfig, Point, SpriteFrame } from '../types/sprite';

export function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = url;
  });
}

export function loadFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unable to read file'));
      }
    };
    reader.onerror = () => reject(new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

export function imageToCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(img, 0, 0);
  }
  return canvas;
}

export function detectCornerBackgroundColor(canvas: HTMLCanvasElement): [number, number, number] | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width === 0 || canvas.height === 0) return null;
  const px = ctx.getImageData(0, 0, 1, 1).data;
  if (px[3] < 20) return null; // Already transparent at corner
  return [px[0], px[1], px[2]];
}

export function samplePixelColor(
  canvas: HTMLCanvasElement,
  x: number,
  y: number
): [number, number, number, number] | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const pxX = Math.max(0, Math.min(canvas.width - 1, Math.floor(x)));
  const pxY = Math.max(0, Math.min(canvas.height - 1, Math.floor(y)));
  const data = ctx.getImageData(pxX, pxY, 1, 1).data;
  return [data[0], data[1], data[2], data[3]];
}

export function applyBackgroundRemoval(
  sourceCanvas: HTMLCanvasElement,
  config: BgRemovalConfig
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = sourceCanvas.width;
  out.height = sourceCanvas.height;
  const outCtx = out.getContext('2d', { willReadFrequently: true });
  const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!outCtx || !srcCtx) return out;

  const imgData = srcCtx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
  if (!config.enabled) {
    outCtx.putImageData(imgData, 0, 0);
    return out;
  }

  const { width, height, data } = imgData;
  const [tr, tg, tb] = config.targetColor;
  const tolSq = config.tolerance * config.tolerance * 3; // Euclidean RGB scaled
  const totalPixels = width * height;
  const removed = new Uint8Array(totalPixels);

  const matchesColor = (idx4: number): boolean => {
    const a = data[idx4 + 3];
    if (a === 0) return true;
    const dr = data[idx4] - tr;
    const dg = data[idx4 + 1] - tg;
    const db = data[idx4 + 2] - tb;
    return dr * dr + dg * dg + db * db <= tolSq;
  };

  if (config.contiguous) {
    const visited = new Uint8Array(totalPixels);
    const queue = new Int32Array(totalPixels);
    let head = 0;
    let tail = 0;

    const enqueue = (px: number, py: number) => {
      if (px < 0 || px >= width || py < 0 || py >= height) return;
      const pIdx = py * width + px;
      if (visited[pIdx]) return;
      if (matchesColor(pIdx * 4)) {
        visited[pIdx] = 1;
        removed[pIdx] = 1;
        queue[tail++] = pIdx;
      }
    };

    if (config.autoRemoveEdges) {
      for (let x = 0; x < width; x++) {
        enqueue(x, 0);
        enqueue(x, height - 1);
      }
      for (let y = 1; y < height - 1; y++) {
        enqueue(0, y);
        enqueue(width - 1, y);
      }
    }

    for (const pt of config.samplePoints) {
      enqueue(Math.floor(pt.x), Math.floor(pt.y));
    }

    while (head < tail) {
      const pIdx = queue[head++];
      const px = pIdx % width;
      const py = (pIdx - px) / width;

      if (px > 0) enqueue(px - 1, py);
      if (px < width - 1) enqueue(px + 1, py);
      if (py > 0) enqueue(px, py - 1);
      if (py < height - 1) enqueue(px, py + 1);
    }
  } else {
    for (let p = 0; p < totalPixels; p++) {
      if (matchesColor(p * 4)) {
        removed[p] = 1;
      }
    }
  }

  for (let p = 0; p < totalPixels; p++) {
    if (removed[p]) {
      data[p * 4 + 3] = 0;
    }
  }

  // Optional subtle edge feathering / anti-fringe
  if (config.feather > 0) {
    const passes = Math.min(3, Math.round(config.feather));
    let currentRemoved = removed;
    for (let pass = 0; pass < passes; pass++) {
      const nextAlpha = new Uint8ClampedArray(totalPixels);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const p = y * width + x;
          const origA = data[p * 4 + 3];
          if (origA === 0) {
            nextAlpha[p] = 0;
            continue;
          }
          let transparentNeighbors = 0;
          if (x > 0 && currentRemoved[p - 1]) transparentNeighbors++;
          if (x < width - 1 && currentRemoved[p + 1]) transparentNeighbors++;
          if (y > 0 && currentRemoved[p - width]) transparentNeighbors++;
          if (y < height - 1 && currentRemoved[p + width]) transparentNeighbors++;

          if (transparentNeighbors > 0) {
            const factor = Math.max(0.25, 1 - transparentNeighbors * (0.18 / (pass + 1)));
            nextAlpha[p] = Math.round(origA * factor);
          } else {
            nextAlpha[p] = origA;
          }
        }
      }
      for (let p = 0; p < totalPixels; p++) {
        data[p * 4 + 3] = nextAlpha[p];
      }
    }
  }

  outCtx.putImageData(imgData, 0, 0);
  return out;
}

export function computeGridCells(
  imgW: number,
  imgH: number,
  config: GridConfig,
  excludedIndices: Set<number>
): GridCell[] {
  if (imgW <= 0 || imgH <= 0) return [];
  const cells: GridCell[] = [];

  const offX = Math.max(0, config.offsetX);
  const offY = Math.max(0, config.offsetY);
  const spX = Math.max(0, config.spacingX);
  const spY = Math.max(0, config.spacingY);

  let cols = Math.max(1, config.cols);
  let rows = Math.max(1, config.rows);
  let cellW = Math.max(1, config.cellWidth);
  let cellH = Math.max(1, config.cellHeight);

  if (config.mode === 'count') {
    const usableW = Math.max(1, imgW - offX - spX * (cols - 1));
    const usableH = Math.max(1, imgH - offY - spY * (rows - 1));
    cellW = usableW / cols;
    cellH = usableH / rows;
  } else {
    cols = Math.max(1, Math.floor((imgW - offX + spX) / (cellW + spX)));
    rows = Math.max(1, Math.floor((imgH - offY + spY) / (cellH + spY)));
  }

  let index = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = Math.round(offX + c * (cellW + spX));
      const y = Math.round(offY + r * (cellH + spY));
      const w = Math.max(1, Math.round(cellW));
      const h = Math.max(1, Math.round(cellH));

      if (x < imgW && y < imgH) {
        const clampedW = Math.min(w, imgW - x);
        const clampedH = Math.min(h, imgH - y);
        cells.push({
          index,
          row: r,
          col: c,
          x,
          y,
          width: clampedW,
          height: clampedH,
          excluded: excludedIndices.has(index),
        });
      }
      index++;
    }
  }

  return cells;
}

export function getTrimmedBounds(
  canvas: HTMLCanvasElement
): { x: number; y: number; w: number; h: number } | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 4) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return {
    x: minX,
    y: minY,
    w: maxX - minX + 1,
    h: maxY - minY + 1,
  };
}

export function isCanvasEmpty(canvas: HTMLCanvasElement): boolean {
  return getTrimmedBounds(canvas) === null;
}

function cropCanvasRegion(
  source: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
  trimBounds: boolean
): { dataUrl: string; width: number; height: number; rect: { x: number; y: number; w: number; h: number } } | null {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(source, x, y, w, h, 0, 0, w, h);

  const bounds = getTrimmedBounds(c);
  if (!bounds) return null;

  if (!trimBounds) {
    return {
      dataUrl: c.toDataURL('image/png'),
      width: w,
      height: h,
      rect: { x, y, w, h },
    };
  }

  const trimmed = document.createElement('canvas');
  trimmed.width = bounds.w;
  trimmed.height = bounds.h;
  const tCtx = trimmed.getContext('2d');
  if (!tCtx) return null;
  tCtx.drawImage(c, bounds.x, bounds.y, bounds.w, bounds.h, 0, 0, bounds.w, bounds.h);

  return {
    dataUrl: trimmed.toDataURL('image/png'),
    width: bounds.w,
    height: bounds.h,
    rect: {
      x: x + bounds.x,
      y: y + bounds.y,
      w: bounds.w,
      h: bounds.h,
    },
  };
}

export function extractGridSlices(
  processedCanvas: HTMLCanvasElement,
  cells: GridCell[],
  skipEmpty: boolean,
  trimBounds: boolean
): SpriteFrame[] {
  const frames: SpriteFrame[] = [];
  let seq = 1;

  for (const cell of cells) {
    if (cell.excluded) continue;
    const c = document.createElement('canvas');
    c.width = cell.width;
    c.height = cell.height;
    const ctx = c.getContext('2d');
    if (!ctx) continue;
    ctx.drawImage(
      processedCanvas,
      cell.x,
      cell.y,
      cell.width,
      cell.height,
      0,
      0,
      cell.width,
      cell.height
    );

    const bounds = getTrimmedBounds(c);
    if (skipEmpty && !bounds) continue;

    if (trimBounds && bounds) {
      const trimmed = document.createElement('canvas');
      trimmed.width = bounds.w;
      trimmed.height = bounds.h;
      const tCtx = trimmed.getContext('2d');
      if (!tCtx) continue;
      tCtx.drawImage(c, bounds.x, bounds.y, bounds.w, bounds.h, 0, 0, bounds.w, bounds.h);
      frames.push({
        id: `grid-${cell.row}-${cell.col}-${Date.now()}-${seq}`,
        name: `sprite_${String(seq).padStart(3, '0')}`,
        dataUrl: trimmed.toDataURL('image/png'),
        width: bounds.w,
        height: bounds.h,
        sourceRect: {
          x: cell.x + bounds.x,
          y: cell.y + bounds.y,
          w: bounds.w,
          h: bounds.h,
        },
        cutType: 'grid',
        delayMs: 120,
        included: true,
      });
    } else {
      frames.push({
        id: `grid-${cell.row}-${cell.col}-${Date.now()}-${seq}`,
        name: `sprite_${String(seq).padStart(3, '0')}`,
        dataUrl: c.toDataURL('image/png'),
        width: cell.width,
        height: cell.height,
        sourceRect: {
          x: cell.x,
          y: cell.y,
          w: cell.width,
          h: cell.height,
        },
        cutType: 'grid',
        delayMs: 120,
        included: true,
      });
    }
    seq++;
  }

  return frames;
}

export function extractFreehandSlice(
  processedCanvas: HTMLCanvasElement,
  points: Point[],
  trimBounds: boolean,
  nextIndex: number
): SpriteFrame | null {
  if (points.length < 3) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const pt of points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }

  const x0 = Math.max(0, Math.floor(minX));
  const y0 = Math.max(0, Math.floor(minY));
  const x1 = Math.min(processedCanvas.width, Math.ceil(maxX));
  const y1 = Math.min(processedCanvas.height, Math.ceil(maxY));
  const boxW = x1 - x0;
  const boxH = y1 - y0;

  if (boxW < 2 || boxH < 2) return null;

  const masked = document.createElement('canvas');
  masked.width = boxW;
  masked.height = boxH;
  const ctx = masked.getContext('2d');
  if (!ctx) return null;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(points[0].x - x0, points[0].y - y0);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x - x0, points[i].y - y0);
  }
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(processedCanvas, x0, y0, boxW, boxH, 0, 0, boxW, boxH);
  ctx.restore();

  const bounds = getTrimmedBounds(masked);
  if (!bounds) return null;

  if (trimBounds) {
    const trimmed = document.createElement('canvas');
    trimmed.width = bounds.w;
    trimmed.height = bounds.h;
    const tCtx = trimmed.getContext('2d');
    if (!tCtx) return null;
    tCtx.drawImage(masked, bounds.x, bounds.y, bounds.w, bounds.h, 0, 0, bounds.w, bounds.h);
    return {
      id: `freehand-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: `cut_${String(nextIndex).padStart(3, '0')}`,
      dataUrl: trimmed.toDataURL('image/png'),
      width: bounds.w,
      height: bounds.h,
      sourceRect: {
        x: x0 + bounds.x,
        y: y0 + bounds.y,
        w: bounds.w,
        h: bounds.h,
      },
      cutType: 'freehand',
      delayMs: 120,
      included: true,
    };
  }

  return {
    id: `freehand-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: `cut_${String(nextIndex).padStart(3, '0')}`,
    dataUrl: masked.toDataURL('image/png'),
    width: boxW,
    height: boxH,
    sourceRect: { x: x0, y: y0, w: boxW, h: boxH },
    cutType: 'freehand',
    delayMs: 120,
    included: true,
  };
}

export function detectSpriteIslands(
  processedCanvas: HTMLCanvasElement,
  trimBounds = true
): SpriteFrame[] {
  const ctx = processedCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  const { width, height } = processedCanvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  const visited = new Uint8Array(width * height);
  const boxes: Array<{ x: number; y: number; w: number; h: number }> = [];

  const stack = new Int32Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (visited[idx] || data[idx * 4 + 3] <= 8) continue;

      let sp = 0;
      stack[sp++] = idx;
      visited[idx] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let pixelCount = 0;

      while (sp > 0) {
        const curr = stack[--sp];
        const cx = curr % width;
        const cy = (curr - cx) / width;
        pixelCount++;

        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            const nIdx = ny * width + nx;
            if (!visited[nIdx] && data[nIdx * 4 + 3] > 8) {
              visited[nIdx] = 1;
              stack[sp++] = nIdx;
            }
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (pixelCount >= 9 && bw >= 3 && bh >= 3) {
        boxes.push({ x: minX, y: minY, w: bw, h: bh });
      }
    }
  }

  // Sort reading order (rows top-to-bottom, left-to-right)
  boxes.sort((a, b) => {
    const rowTolerance = Math.min(a.h, b.h) * 0.5;
    if (Math.abs(a.y - b.y) > rowTolerance) return a.y - b.y;
    return a.x - b.x;
  });

  const frames: SpriteFrame[] = [];
  boxes.forEach((box, idx) => {
    const cropped = cropCanvasRegion(processedCanvas, box.x, box.y, box.w, box.h, trimBounds);
    if (cropped) {
      frames.push({
        id: `auto-${Date.now()}-${idx}`,
        name: `island_${String(idx + 1).padStart(3, '0')}`,
        dataUrl: cropped.dataUrl,
        width: cropped.width,
        height: cropped.height,
        sourceRect: cropped.rect,
        cutType: 'auto',
        delayMs: 120,
        included: true,
      });
    }
  });

  return frames;
}

export async function packFramesIntoSpritesheet(
  frames: SpriteFrame[],
  columns: number,
  padding: number,
  uniformCell: boolean
): Promise<{ dataUrl: string; width: number; height: number }> {
  const active = frames.filter((f) => f.included);
  if (active.length === 0) {
    throw new Error('No included frames to pack');
  }

  const cols = Math.max(1, Math.min(columns, active.length));
  const rows = Math.ceil(active.length / cols);
  const pad = Math.max(0, padding);

  const images = await Promise.all(active.map((f) => loadImageFromUrl(f.dataUrl)));

  const maxW = Math.max(...active.map((f) => f.width));
  const maxH = Math.max(...active.map((f) => f.height));

  if (uniformCell) {
    const width = cols * maxW + (cols - 1) * pad;
    const height = rows * maxH + (rows - 1) * pad;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable');

    active.forEach((frame, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cellX = col * (maxW + pad);
      const cellY = row * (maxH + pad);
      const dx = cellX + Math.floor((maxW - frame.width) / 2);
      const dy = cellY + Math.floor((maxH - frame.height) / 2);
      ctx.drawImage(images[i], dx, dy);
    });

    return { dataUrl: canvas.toDataURL('image/png'), width, height };
  }

  // Variable row heights & column widths
  const colWidths = new Array<number>(cols).fill(0);
  const rowHeights = new Array<number>(rows).fill(0);
  active.forEach((frame, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    colWidths[col] = Math.max(colWidths[col], frame.width);
    rowHeights[row] = Math.max(rowHeights[row], frame.height);
  });

  const width = colWidths.reduce((s, w) => s + w, 0) + (cols - 1) * pad;
  const height = rowHeights.reduce((s, h) => s + h, 0) + (rows - 1) * pad;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');

  const colOffsets: number[] = [];
  let accX = 0;
  for (let c = 0; c < cols; c++) {
    colOffsets.push(accX);
    accX += colWidths[c] + pad;
  }

  const rowOffsets: number[] = [];
  let accY = 0;
  for (let r = 0; r < rows; r++) {
    rowOffsets.push(accY);
    accY += rowHeights[r] + pad;
  }

  active.forEach((frame, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const dx = colOffsets[col] + Math.floor((colWidths[col] - frame.width) / 2);
    const dy = rowOffsets[row] + Math.floor((rowHeights[row] - frame.height) / 2);
    ctx.drawImage(images[i], dx, dy);
  });

  return { dataUrl: canvas.toDataURL('image/png'), width, height };
}

/**
 * Creates a crisp 256x128 pixel-art 8-frame character spritesheet (4 cols x 2 rows)
 * on a solid #252A40 background so users can test grid cutting, freehand lasso,
 * background removal, transparent PNG export, and GIF export immediately.
 */
export function createSampleSpritesheet(): string {
  const cols = 4;
  const rows = 2;
  const cell = 64;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell;
  canvas.height = rows * cell;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Solid chroma backdrop
  ctx.fillStyle = '#252A40';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const px = 4; // 16x16 logical grid scaled 4x -> 64x64 cell

  const drawRect = (ox: number, oy: number, gx: number, gy: number, gw: number, gh: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + gx * px, oy + gy * px, gw * px, gh * px);
  };

  for (let i = 0; i < 8; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const ox = col * cell;
    const oy = row * cell;

    // Subtle walk bounce and limb offsets per frame
    const bob = i % 2 === 1 ? -1 : 0;
    const step = i % 4 === 1 ? 1 : i % 4 === 3 ? -1 : 0;
    const slash = row === 1;
    const capeSwing = (i % 4) - 1;

    // Ground shadow (on sprite)
    drawRect(ox, oy, 4, 14, 8, 1, '#181B2C');

    // Flowing Crimson Cape
    drawRect(ox, oy, 3 - Math.max(0, capeSwing), 6 + bob, 3, 6, '#991B1B');
    drawRect(ox, oy, 4 - Math.max(0, capeSwing), 7 + bob, 2, 4, '#DC2626');

    // Boots / Legs
    drawRect(ox, oy, 5 + step, 12, 2, 2, '#334155');
    drawRect(ox, oy, 9 - step, 12, 2, 2, '#1E293B');

    // Armor Torso
    drawRect(ox, oy, 5, 7 + bob, 6, 5, '#64748B');
    drawRect(ox, oy, 6, 8 + bob, 4, 3, '#94A3B8');
    // Belt
    drawRect(ox, oy, 5, 11 + bob, 6, 1, '#B45309');
    drawRect(ox, oy, 7, 11 + bob, 2, 1, '#FBBF24');

    // Helmet & Plume
    drawRect(ox, oy, 5, 2 + bob, 6, 5, '#CBD5E1');
    drawRect(ox, oy, 6, 1 + bob, 3, 1, '#EF4444'); // plume
    drawRect(ox, oy, 4, 2 + bob, 2, 2, '#DC2626');
    // Visor
    drawRect(ox, oy, 6, 4 + bob, 5, 2, '#0F172A');
    drawRect(ox, oy, 8, 4 + bob, 1, 1, '#38BDF8'); // glowing eye
    drawRect(ox, oy, 10, 4 + bob, 1, 1, '#38BDF8');

    // Sword & Arm
    if (!slash) {
      drawRect(ox, oy, 11, 8 + bob, 2, 2, '#94A3B8');
      drawRect(ox, oy, 12, 3 + bob, 1, 6, '#E2E8F0'); // upright blade
      drawRect(ox, oy, 11, 8 + bob, 3, 1, '#F59E0B'); // crossguard
    } else {
      const swingY = 6 + (i - 4);
      drawRect(ox, oy, 11, swingY + bob, 2, 2, '#94A3B8');
      drawRect(ox, oy, 12, swingY + bob, 4, 1, '#F8FAFC'); // horizontal slash
      drawRect(ox, oy, 11, swingY - 1 + bob, 1, 3, '#F59E0B');
    }
  }

  return canvas.toDataURL('image/png');
}
