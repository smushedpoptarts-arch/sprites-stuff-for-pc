import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  Film,
  FolderArchive,
  Layers,
  Sparkles,
  Upload,
} from 'lucide-react';
import { DecodedGifData, SpriteFrame } from '../types/sprite';
import {
  decodeGifFile,
  downloadDataUrl,
  encodeFramesToGif,
  exportFramesAsZip,
} from '../utils/gifEngine';
import {
  applyBackgroundRemoval,
  computeGridCells,
  createSampleSpritesheet,
  extractGridSlices,
  imageToCanvas,
  loadImageFromUrl,
  packFramesIntoSpritesheet,
} from '../utils/imageProcessing';

interface GifToSheetStudioProps {
  initialGifData: DecodedGifData | null;
  onSendSheetToSlicer: (dataUrl: string, name: string) => void;
  onSendFramesToSlicer: (frames: SpriteFrame[]) => void;
}

export const GifToSheetStudio: React.FC<GifToSheetStudioProps> = ({
  initialGifData,
  onSendSheetToSlicer,
  onSendFramesToSlicer,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [gifData, setGifData] = useState<DecodedGifData | null>(initialGifData);
  const [frames, setFrames] = useState<SpriteFrame[]>(
    initialGifData?.frames || []
  );
  const [columns, setColumns] = useState(4);
  const [padding, setPadding] = useState(0);
  const [uniformCell, setUniformCell] = useState(true);
  const [packedPreview, setPackedPreview] = useState<{
    dataUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (initialGifData) {
      setGifData(initialGifData);
      setFrames(initialGifData.frames);
      setColumns(Math.min(8, Math.max(1, initialGifData.frames.length)));
    }
  }, [initialGifData]);

  useEffect(() => {
    const active = frames.filter((f) => f.included);
    if (active.length === 0) {
      setPackedPreview(null);
      return;
    }
    let cancelled = false;
    packFramesIntoSpritesheet(active, columns, padding, uniformCell)
      .then((res) => {
        if (!cancelled) setPackedPreview(res);
      })
      .catch(() => {
        if (!cancelled) setPackedPreview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [frames, columns, padding, uniformCell]);

  const handleUploadGif = async (file: File) => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const decoded = await decodeGifFile(file);
      setGifData(decoded);
      setFrames(decoded.frames);
      setColumns(Math.min(8, Math.max(1, Math.ceil(Math.sqrt(decoded.frames.length)))));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to decode this GIF file'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadSampleGif = async () => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const sheetUrl = createSampleSpritesheet();
      const img = await loadImageFromUrl(sheetUrl);
      const rawCanvas = imageToCanvas(img);
      const transparentCanvas = applyBackgroundRemoval(rawCanvas, {
        enabled: true,
        targetColor: [37, 42, 64],
        tolerance: 18,
        contiguous: true,
        feather: 0,
        samplePoints: [],
        autoRemoveEdges: true,
      });
      const cells = computeGridCells(
        transparentCanvas.width,
        transparentCanvas.height,
        {
          mode: 'count',
          cols: 4,
          rows: 2,
          cellWidth: 64,
          cellHeight: 64,
          offsetX: 0,
          offsetY: 0,
          spacingX: 0,
          spacingY: 0,
          skipEmpty: true,
        },
        new Set()
      );
      const sampleFrames = extractGridSlices(transparentCanvas, cells, true, false);
      const gifBlob = await encodeFramesToGif(sampleFrames, {
        fps: 8,
        usePerFrameDelays: false,
        transparent: true,
        matteColor: '#dc2626',
        loop: true,
        scale: 2,
        anchor: 'bottom',
        pixelated: true,
      });
      const file = new File([gifBlob], 'knight-walk-sample.gif', {
        type: 'image/gif',
      });
      const decoded = await decodeGifFile(file);
      setGifData(decoded);
      setFrames(decoded.frames);
      setColumns(4);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to build sample GIF'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const toggleFrame = (id: string) => {
    setFrames((prev) =>
      prev.map((f) => (f.id === id ? { ...f, included: !f.included } : f))
    );
  };

  const activeCount = frames.filter((f) => f.included).length;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const f = e.dataTransfer.files?.[0];
        if (f) handleUploadGif(f);
      }}
      className="flex-1 flex flex-col lg:flex-row overflow-hidden bg-[#B91C1C]"
    >
      {/* Left Configuration Sidebar */}
      <aside className="w-full lg:w-[320px] shrink-0 bg-[#EF4444] border-2 border-black rounded-[36px] lg:m-2 p-5 space-y-5 overflow-y-auto">
        <div>
          <h2 className="text-lg font-display font-extrabold pop-text mb-1">
            GIF to Spritesheet
          </h2>
          <p className="text-xs pop-label leading-relaxed">
            Split any animated GIF into crisp individual PNG frames or pack them
            into a single ready-to-use spritesheet.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".gif,image/gif"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleUploadGif(f);
            e.target.value = '';
          }}
        />

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#FBBF24] hover:brightness-105 border-[4px] border-[#00EBFF] text-black text-xs font-extrabold transition-all"
          >
            <Upload className="w-4 h-4" />
            Upload Animated GIF
          </button>

          <button
            type="button"
            onClick={handleLoadSampleGif}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-full bg-[#38BDF8] hover:brightness-105 border-[4px] border-[#FFFA00] text-black text-xs font-extrabold transition-all"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Try Sample Knight GIF
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-3xl bg-white border-2 border-black text-xs font-extrabold text-black pop-btn-shadow">
            {errorMsg}
          </div>
        )}

        {gifData && (
          <div className="pt-4 border-t-2 border-black space-y-4">
            <div className="space-y-1">
              <div className="text-xs font-extrabold pop-text truncate">
                {gifData.fileName}
              </div>
              <div className="text-xs font-mono font-extrabold tabular-nums pop-label">
                {gifData.width}×{gifData.height}px · {frames.length} frames
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs pop-label mb-1">
                  Sheet Columns
                </span>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={columns}
                  onChange={(e) =>
                    setColumns(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="w-full px-3 py-1.5 rounded-full bg-white border-2 border-black text-black font-mono font-extrabold text-sm tabular-nums pop-btn-shadow text-center focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-xs pop-label mb-1">
                  Cell Padding (px)
                </span>
                <input
                  type="number"
                  min={0}
                  max={64}
                  value={padding}
                  onChange={(e) =>
                    setPadding(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full px-3 py-1.5 rounded-full bg-white border-2 border-black text-black font-mono font-extrabold text-sm tabular-nums pop-btn-shadow text-center focus:outline-none"
                />
              </label>
            </div>

            <label className="flex items-center justify-between text-xs pop-label cursor-pointer">
              <span>Uniform grid cell size</span>
              <input
                type="checkbox"
                checked={uniformCell}
                onChange={(e) => setUniformCell(e.target.checked)}
                className="w-4 h-4 accent-black rounded-full"
              />
            </label>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={!packedPreview}
                onClick={() =>
                  packedPreview &&
                  downloadDataUrl(
                    packedPreview.dataUrl,
                    `${gifData.fileName.replace(/\.gif$/i, '')}-sheet.png`
                  )
                }
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#34D399] hover:brightness-105 disabled:opacity-40 border-[4px] border-[#FF00AA] text-black text-xs font-extrabold transition-all"
              >
                <Download className="w-4 h-4" />
                Download Spritesheet PNG
              </button>

              <button
                type="button"
                disabled={activeCount === 0}
                onClick={() =>
                  exportFramesAsZip(
                    frames,
                    true,
                    gifData.fileName.replace(/\.gif$/i, '') || 'gif-frames'
                  )
                }
                className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-full bg-[#38BDF8] hover:brightness-105 border-[4px] border-[#FFFA00] disabled:opacity-40 text-black text-xs font-extrabold transition-all"
              >
                <FolderArchive className="w-3.5 h-3.5" />
                Export {activeCount} Frames as PNG ZIP
              </button>

              <button
                type="button"
                disabled={!packedPreview}
                onClick={() =>
                  packedPreview &&
                  onSendSheetToSlicer(
                    packedPreview.dataUrl,
                    `${gifData.fileName.replace(/\.gif$/i, '')}-sheet.png`
                  )
                }
                className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-full bg-[#C084FC] hover:brightness-105 border-[4px] border-[#3EFF00] disabled:opacity-40 text-black text-xs font-extrabold transition-all"
              >
                <Layers className="w-3.5 h-3.5" />
                Edit Sheet in Slicer
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                disabled={activeCount === 0}
                onClick={() => onSendFramesToSlicer(frames.filter((f) => f.included))}
                className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-full bg-[#FB923C] hover:brightness-105 border-[4px] border-[#00EBFF] disabled:opacity-40 text-black text-xs font-extrabold transition-all"
              >
                Send Frames to Animator
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Main Preview & Decoded Frames Area */}
      <div className="flex-1 flex flex-col overflow-y-auto p-6 space-y-6">
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center space-y-2 p-6 rounded-[36px] bg-[#EF4444] border-2 border-black pop-card-shadow">
              <Film className="w-10 h-10 text-black mx-auto animate-pulse" />
              <p className="text-sm font-extrabold pop-text">
                Decoding GIF frames...
              </p>
            </div>
          </div>
        ) : !gifData ? (
          <div
            className={`flex-1 flex items-center justify-center rounded-3xl border-4 border-dashed transition-colors ${
              isDragging
                ? 'border-white bg-[#DC2626]'
                : 'border-black bg-[#EF4444] pop-card-shadow'
            }`}
          >
            <div className="text-center max-w-md p-8 space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#FBBF24] border-[4px] border-[#00EBFF] flex items-center justify-center">
                <Film className="w-7 h-7 text-black" />
              </div>
              <h3 className="text-2xl font-display font-extrabold pop-text">
                Drop an Animated GIF Here
              </h3>
              <p className="text-sm pop-label">
                Convert any animated GIF into individual transparent PNGs or a
                clean packed spritesheet in seconds.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-5 py-2.5 rounded-full bg-[#FBBF24] hover:brightness-105 border-[4px] border-[#00EBFF] text-black text-xs font-extrabold transition-all"
                >
                  Choose GIF File
                </button>
                <button
                  type="button"
                  onClick={handleLoadSampleGif}
                  className="px-5 py-2.5 rounded-full bg-[#38BDF8] hover:brightness-105 border-[4px] border-[#FFFA00] text-black text-xs font-extrabold transition-all"
                >
                  Load Sample GIF
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Packed Spritesheet Preview */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-display font-extrabold pop-text">
                  Packed Spritesheet Preview
                </h3>
                {packedPreview && (
                  <span className="text-xs font-mono font-extrabold tabular-nums pop-label">
                    {packedPreview.width} × {packedPreview.height} px · {activeCount} frames
                  </span>
                )}
              </div>

              <div className="rounded-3xl checker-dark border-2 border-black pop-card-shadow p-6 flex items-center justify-center min-h-[220px] overflow-auto">
                {packedPreview ? (
                  <img
                    src={packedPreview.dataUrl}
                    alt="Packed spritesheet preview"
                    className="max-w-full max-h-[360px] object-contain pixelated"
                  />
                ) : (
                  <p className="text-xs font-extrabold text-black px-4 py-2 rounded-full bg-[#FEF08A] border-2 border-black pop-btn-shadow">
                    Select at least one frame below to generate a spritesheet.
                  </p>
                )}
              </div>
            </section>

            {/* Individual Decoded Frames */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-display font-extrabold pop-text">
                  Extracted GIF Frames ({frames.length})
                </h3>
                <span className="text-xs pop-label">
                  Click any frame to include or skip it
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
                {frames.map((frame, i) => (
                  <div
                    key={frame.id}
                    className={`rounded-3xl border-2 border-black p-2.5 overflow-hidden transition-all ${
                      frame.included
                        ? 'bg-[#FCA5A5] pop-btn-shadow'
                        : 'bg-[#991B1B]/60 opacity-50'
                    }`}
                  >
                    <div
                      onClick={() => toggleFrame(frame.id)}
                      className="h-20 rounded-3xl checker-dark border border-black flex items-center justify-center overflow-hidden cursor-pointer mb-2"
                    >
                      <img
                        src={frame.dataUrl}
                        alt={frame.name}
                        className="max-h-full max-w-full object-contain pixelated"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-mono font-extrabold tabular-nums text-black">
                      <span>#{i + 1}</span>
                      <span>{frame.delayMs}ms</span>
                      <button
                        type="button"
                        onClick={() =>
                          downloadDataUrl(frame.dataUrl, `${frame.name}.png`)
                        }
                        title="Save frame as PNG"
                        className="p-1.5 rounded-full bg-[#34D399] border-[3px] border-[#FF00AA] hover:brightness-105 text-black shrink-0"
                      >
                        <Download className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
};
