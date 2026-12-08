import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  Eye,
  Film,
  FolderArchive,
  Layers,
  Pause,
  Pencil,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { ExportPreviewModal } from './ExportPreviewModal';
import { SpriteFrame } from '../types/sprite';
import {
  downloadBlob,
  downloadDataUrl,
  encodeFramesToGif,
  exportFramesAsZip,
} from '../utils/gifEngine';
import {
  loadImageFromUrl,
  packFramesIntoSpritesheet,
} from '../utils/imageProcessing';

interface FramesAndExportPanelProps {
  frames: SpriteFrame[];
  onReorderFrame: (index: number, dir: -1 | 1) => void;
  onToggleFrameIncluded: (id: string) => void;
  onDeleteFrame: (id: string) => void;
  onClearFrames: () => void;
  onIncludeAll: (included: boolean) => void;
  onBatchRenameFrames: (
    prefix: string,
    startNumber: number,
    padDigits: number,
    includedOnly: boolean
  ) => void;
  onRenameFrame: (id: string, name: string) => void;
}

export const FramesAndExportPanel: React.FC<FramesAndExportPanelProps> = ({
  frames,
  onReorderFrame,
  onToggleFrameIncluded,
  onDeleteFrame,
  onClearFrames,
  onIncludeAll,
  onBatchRenameFrames,
  onRenameFrame,
}) => {
  const [isPlaying, setIsPlaying] = useState(true);
  const [fps, setFps] = useState(10);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [onionSkin, setOnionSkin] = useState(false);
  const [previewScale, setPreviewScale] = useState(2);
  const [anchor, setAnchor] = useState<'center' | 'bottom'>('bottom');

  // Batch rename state
  const [showBatchRename, setShowBatchRename] = useState(false);
  const [renamePrefix, setRenamePrefix] = useState('char_run_');
  const [renameStart, setRenameStart] = useState(1);
  const [renameDigits, setRenameDigits] = useState(2);
  const [renameIncludedOnly, setRenameIncludedOnly] = useState(true);
  const [editingFrameId, setEditingFrameId] = useState<string | null>(null);
  const [editingFrameName, setEditingFrameName] = useState('');

  // GIF Export options
  const [transparentGif, setTransparentGif] = useState(true);
  const [matteColor, setMatteColor] = useState('#dc2626');
  const [loopGif, setLoopGif] = useState(true);
  const [includeAtlasJson, setIncludeAtlasJson] = useState(true);
  const [sheetCols, setSheetCols] = useState(4);

  const [isExportingGif, setIsExportingGif] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [isExportingSheet, setIsExportingSheet] = useState(false);
  const [showExportPreview, setShowExportPreview] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const activeFrames = useMemo(
    () => frames.filter((f) => f.included),
    [frames]
  );

  useEffect(() => {
    if (currentIdx >= activeFrames.length) {
      setCurrentIdx(0);
    }
  }, [activeFrames.length, currentIdx]);

  useEffect(() => {
    if (!isPlaying || activeFrames.length <= 1) return;
    const intervalMs = Math.max(33, Math.round(1000 / fps));
    const timer = window.setInterval(() => {
      setCurrentIdx((prev) => (prev + 1) % activeFrames.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, fps, activeFrames.length]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (activeFrames.length === 0) {
      canvas.width = 160;
      canvas.height = 140;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const idx = currentIdx % activeFrames.length;
    const currFrame = activeFrames[idx];
    const prevFrame =
      onionSkin && activeFrames.length > 1
        ? activeFrames[(idx - 1 + activeFrames.length) % activeFrames.length]
        : null;

    const maxW = Math.max(...activeFrames.map((f) => f.width), 32);
    const maxH = Math.max(...activeFrames.map((f) => f.height), 32);
    canvas.width = maxW;
    canvas.height = maxH;

    let cancelled = false;
    (async () => {
      const currImg = await loadImageFromUrl(currFrame.dataUrl);
      const prevImg = prevFrame ? await loadImageFromUrl(prevFrame.dataUrl) : null;
      if (cancelled) return;

      ctx.clearRect(0, 0, maxW, maxH);
      ctx.imageSmoothingEnabled = false;

      if (prevImg && prevFrame) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        const px = Math.floor((maxW - prevFrame.width) / 2);
        const py =
          anchor === 'bottom'
            ? maxH - prevFrame.height
            : Math.floor((maxH - prevFrame.height) / 2);
        ctx.drawImage(prevImg, px, py);
        ctx.restore();
      }

      const cx = Math.floor((maxW - currFrame.width) / 2);
      const cy =
        anchor === 'bottom'
          ? maxH - currFrame.height
          : Math.floor((maxH - currFrame.height) / 2);
      ctx.drawImage(currImg, cx, cy);
    })();

    return () => {
      cancelled = true;
    };
  }, [activeFrames, currentIdx, onionSkin, anchor]);

  const showNotice = (msg: string) => {
    setExportNotice(msg);
    window.setTimeout(() => setExportNotice(null), 3200);
  };

  const handleExportZip = async () => {
    if (activeFrames.length === 0) return;
    setIsExportingZip(true);
    try {
      await exportFramesAsZip(activeFrames, includeAtlasJson, 'sprinkles-and-stuff');
      showNotice(`Downloaded ${activeFrames.length} transparent PNGs`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'ZIP export failed');
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleExportPackedSheet = async () => {
    if (activeFrames.length === 0) return;
    setIsExportingSheet(true);
    try {
      const packed = await packFramesIntoSpritesheet(
        activeFrames,
        sheetCols,
        0,
        true
      );
      downloadDataUrl(packed.dataUrl, 'spritesheet-transparent.png');
      showNotice(`Saved ${packed.width}×${packed.height} transparent PNG sheet`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Sheet export failed');
    } finally {
      setIsExportingSheet(false);
    }
  };

  const handleExportGif = async () => {
    if (activeFrames.length === 0) return;
    setIsExportingGif(true);
    try {
      const blob = await encodeFramesToGif(activeFrames, {
        fps,
        usePerFrameDelays: false,
        transparent: transparentGif,
        matteColor,
        loop: loopGif,
        scale: previewScale,
        anchor,
        pixelated: true,
      });
      downloadBlob(blob, 'sprite-animation.gif');
      showNotice(`Exported ${activeFrames.length}-frame animated GIF`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'GIF export failed');
    } finally {
      setIsExportingGif(false);
    }
  };

  return (
    <aside className="w-full lg:w-[376px] shrink-0 bg-[#DC2626] p-2 gap-2 flex flex-col overflow-y-auto overflow-x-hidden">
      {/* Live Animation Preview Stage */}
      <div className="p-3 border-[14px] border-double border-black rounded-[33px] space-y-3 bg-[#EF4444]">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-display font-extrabold tracking-wide pop-text">
            Animation Preview
          </h2>
          <span className="text-xs font-mono font-extrabold tabular-nums pop-label">
            {activeFrames.length > 0
              ? `Frame ${(currentIdx % activeFrames.length) + 1} / ${activeFrames.length}`
              : '0 frames'}
          </span>
        </div>

        <div className="relative h-40 rounded-3xl checker-dark border-2 border-black pop-card-shadow flex items-center justify-center overflow-hidden p-3">
          {activeFrames.length > 0 ? (
            <canvas
              ref={previewCanvasRef}
              className="max-h-full max-w-full object-contain pixelated"
              style={{
                transform: `scale(${Math.min(previewScale, 3) > 1 ? 1.15 : 1})`,
              }}
            />
          ) : (
            <p className="text-xs font-extrabold text-black text-center px-4 py-2 rounded-full bg-[#FEF08A] border-2 border-black pop-btn-shadow">
              Slice with Grid or Freehand Line to preview your animation here.
            </p>
          )}
        </div>

        {/* Playback Transport */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={activeFrames.length <= 1}
              onClick={() => {
                setIsPlaying(false);
                setCurrentIdx(
                  (p) => (p - 1 + activeFrames.length) % activeFrames.length
                );
              }}
              className="p-1.5 rounded-full bg-[#38BDF8] hover:brightness-105 disabled:opacity-40 border-[3px] border-[#FFFA00] text-black transition-all shrink-0"
              title="Previous frame"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={activeFrames.length === 0}
              onClick={() => setIsPlaying(!isPlaying)}
              className="flex items-center gap-1 px-3 py-1 rounded-full bg-[#FBBF24] hover:brightness-105 disabled:opacity-40 border-[3px] border-[#00EBFF] text-black text-xs font-extrabold transition-all whitespace-nowrap shrink-0"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Play
                </>
              )}
            </button>
            <button
              type="button"
              disabled={activeFrames.length <= 1}
              onClick={() => {
                setIsPlaying(false);
                setCurrentIdx((p) => (p + 1) % activeFrames.length);
              }}
              className="p-1.5 rounded-full bg-[#38BDF8] hover:brightness-105 disabled:opacity-40 border-[3px] border-[#FFFA00] text-black transition-all shrink-0"
              title="Next frame"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setOnionSkin(!onionSkin)}
              className={`px-2.5 py-1 rounded-full text-xs font-extrabold border-[3px] transition-all text-black whitespace-nowrap shrink-0 ${
                onionSkin
                  ? 'bg-[#34D399] border-[#FF00AA]'
                  : 'bg-[#FB923C] border-[#00EBFF] hover:brightness-105'
              }`}
            >
              Onion
            </button>
            <button
              type="button"
              onClick={() =>
                setAnchor((a) => (a === 'bottom' ? 'center' : 'bottom'))
              }
              className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-[#C084FC] hover:brightness-105 text-black border-[3px] border-[#3EFF00] transition-all whitespace-nowrap shrink-0"
            >
              {anchor === 'bottom' ? 'Bottom' : 'Center'}
            </button>
          </div>
        </div>

        <label className="block">
          <div className="flex justify-between text-xs mb-1">
            <span className="pop-label text-[16px]">Playback Speed</span>
            <span className="font-mono font-extrabold tabular-nums pop-label text-[15px]">
              {fps} FPS
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={30}
            value={fps}
            onChange={(e) => setFps(Number(e.target.value))}
            className="w-full accent-black cursor-pointer"
          />
        </label>
      </div>

      {/* Extracted Frames Tray */}
      <div className="p-4 border-2 border-black rounded-[33px] space-y-3 bg-[#DC2626]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-extrabold tracking-wide pop-text">
            Extracted Sprites ({frames.length})
          </h2>
          {frames.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 p-1 text-xs font-extrabold border-[6px] border-black rounded-full bg-[#991B1B] max-w-full">
              <button
                type="button"
                onClick={() => setShowBatchRename((v) => !v)}
                className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full border-[3px] transition-all text-black ${
                  showBatchRename
                    ? 'bg-[#FBBF24] border-[#00EBFF]'
                    : 'bg-[#38BDF8] border-[#FFFA00] hover:brightness-105'
                }`}
              >
                <Pencil className="w-3 h-3" />
                Rename
              </button>
              <button
                type="button"
                onClick={() => onIncludeAll(true)}
                className="px-2.5 py-0.5 text-black font-extrabold text-[15px] border-[3px] [border-style:groove] border-[#FFFA00] rounded-full bg-[#2fff00] hover:brightness-105"
              >
                All
              </button>
              <button
                type="button"
                onClick={() => onIncludeAll(false)}
                className="px-2.5 py-0.5 text-black font-extrabold border-[4px] border-[#00ff03] [border-style:ridge] rounded-full bg-[#ff9a00] hover:brightness-105"
              >
                None
              </button>
              <button
                type="button"
                onClick={onClearFrames}
                className="px-2.5 py-0.5 text-black font-extrabold bg-[#00ff89] border-[4px] border-double border-[#000000] rounded-full hover:brightness-105"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {/* Batch Rename Drawer */}
        {frames.length > 0 && showBatchRename && (
          <div className="p-3.5 rounded-3xl bg-[#FCA5A5] border-2 border-black pop-card-shadow space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-display font-extrabold text-black">
                Batch Rename Frames
              </span>
              <span className="text-[11px] font-mono font-extrabold text-black bg-white px-2.5 py-0.5 rounded-full border border-black truncate max-w-[155px]">
                {(renamePrefix.trim().replace(/[^a-zA-Z0-9_-]/g, '_') || 'sprite_') +
                  (renameDigits > 1
                    ? String(Math.max(0, renameStart)).padStart(renameDigits, '0')
                    : String(Math.max(0, renameStart))) +
                  '.png'}
              </span>
            </div>

            <div className="grid grid-cols-12 gap-2">
              <label className="col-span-6 block">
                <span className="block text-[11px] font-extrabold text-black mb-1">
                  Prefix
                </span>
                <input
                  type="text"
                  value={renamePrefix}
                  onChange={(e) => setRenamePrefix(e.target.value)}
                  placeholder="char_run_"
                  className="w-full px-3 py-1 rounded-full bg-white border-2 border-black text-black placeholder:text-black font-mono font-bold text-xs focus:outline-none"
                />
              </label>
              <label className="col-span-3 block">
                <span className="block text-[11px] font-extrabold text-black mb-1">
                  Start #
                </span>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={renameStart}
                  onChange={(e) =>
                    setRenameStart(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full px-2 py-1 rounded-full bg-white border-2 border-black text-black font-mono font-bold text-xs tabular-nums text-center focus:outline-none"
                />
              </label>
              <label className="col-span-3 block">
                <span className="block text-[11px] font-extrabold text-black mb-1">
                  Padding
                </span>
                <select
                  value={renameDigits}
                  onChange={(e) => setRenameDigits(Number(e.target.value))}
                  className="w-full px-2 py-1 rounded-full bg-white border-2 border-black text-black font-mono font-bold text-xs focus:outline-none"
                >
                  <option value={1}>1, 2</option>
                  <option value={2}>01, 02</option>
                  <option value={3}>001</option>
                </select>
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-black cursor-pointer">
                <input
                  type="checkbox"
                  checked={renameIncludedOnly}
                  onChange={(e) => setRenameIncludedOnly(e.target.checked)}
                  className="w-3.5 h-3.5 accent-black rounded-full"
                />
                <span>Selected frames only</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  onBatchRenameFrames(
                    renamePrefix,
                    renameStart,
                    renameDigits,
                    renameIncludedOnly
                  )
                }
                className="flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#34D399] hover:brightness-105 border-[4px] border-[#FFFA00] text-black text-xs font-extrabold transition-all whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                Apply Names
              </button>
            </div>
          </div>
        )}

        {frames.length === 0 ? (
          <div className="p-4 rounded-3xl bg-[#FCA5A5] border-2 border-black pop-card-shadow text-center">
            <p className="text-xs font-extrabold text-black">
              No extracted sprites yet. Click Slice Grid into Sprites or draw a
              loop with Freehand Line.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {frames.map((frame, index) => (
              <div
                key={frame.id}
                className={`group relative rounded-3xl border-2 border-black p-2.5 overflow-hidden transition-all ${
                  frame.included
                    ? 'bg-[#FCA5A5] pop-btn-shadow'
                    : 'bg-[#991B1B]/60 opacity-55'
                }`}
              >
                <div
                  onClick={() => onToggleFrameIncluded(frame.id)}
                  className="h-16 rounded-2xl checker-dark border border-black flex items-center justify-center overflow-hidden cursor-pointer mb-1.5"
                >
                  <img
                    src={frame.dataUrl}
                    alt={frame.name}
                    className="max-h-full max-w-full object-contain pixelated"
                  />
                </div>

                {editingFrameId === frame.id ? (
                  <input
                    type="text"
                    autoFocus
                    value={editingFrameName}
                    onChange={(e) => setEditingFrameName(e.target.value)}
                    onBlur={() => {
                      onRenameFrame(frame.id, editingFrameName);
                      setEditingFrameId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        onRenameFrame(frame.id, editingFrameName);
                        setEditingFrameId(null);
                      } else if (e.key === 'Escape') {
                        setEditingFrameId(null);
                      }
                    }}
                    className="w-full px-2 py-0.5 mb-0.5 rounded-full bg-white border border-black text-[10px] font-mono font-bold text-black focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFrameId(frame.id);
                      setEditingFrameName(frame.name);
                    }}
                    title={`Click to rename "${frame.name}"`}
                    className="w-full text-center truncate text-[10px] font-mono font-extrabold text-black bg-[#FBBF24] border-[2.5px] border-[#00EBFF] rounded-full px-2 py-0.5 mb-1 hover:brightness-105"
                  >
                    {frame.name}
                  </button>
                )}

                <div className="flex items-center justify-between text-[10px] font-mono font-extrabold tabular-nums text-black px-0.5">
                  <span>#{index + 1}</span>
                  <span>
                    {frame.width}×{frame.height}
                  </span>
                </div>

                {/* Quick Frame Actions */}
                <div className="flex flex-wrap items-center justify-between gap-1 mt-1.5 pt-1.5 border-t border-black/25">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => onReorderFrame(index, -1)}
                    title="Move earlier"
                    className="p-1 rounded-full bg-[#38BDF8] border-[2.5px] border-[#FFFA00] hover:brightness-105 disabled:opacity-25 text-black shrink-0"
                  >
                    <ArrowLeft className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadDataUrl(frame.dataUrl, `${frame.name}.png`)
                    }
                    title={`Download ${frame.name}.png`}
                    className="p-1 rounded-full bg-[#34D399] border-[2.5px] border-[#FF00AA] hover:brightness-105 text-black shrink-0"
                  >
                    <Download className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteFrame(frame.id)}
                    title="Remove frame"
                    className="p-1 rounded-full bg-[#FB923C] border-[2.5px] border-[#00EBFF] hover:brightness-105 text-black shrink-0"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === frames.length - 1}
                    onClick={() => onReorderFrame(index, 1)}
                    title="Move later"
                    className="p-1 rounded-full bg-[#38BDF8] border-[2.5px] border-[#FFFA00] hover:brightness-105 disabled:opacity-25 text-black shrink-0"
                  >
                    <ArrowRight className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Export Studio (Transparent PNG & Animated GIF) */}
      <div className="p-4 border-2 border-black rounded-[33px] space-y-3.5 bg-[#EF4444]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-display font-extrabold tracking-wide pop-text">
            Export PNG & GIF
          </h2>
          <button
            type="button"
            disabled={activeFrames.length === 0}
            onClick={() => setShowExportPreview(true)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#38BDF8] hover:brightness-105 border-[4px] border-[#FFFA00] disabled:opacity-40 text-black text-xs font-extrabold transition-all whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            Export Preview
          </button>
        </div>

        {exportNotice && (
          <div className="px-4 py-2 rounded-full bg-[#FEF08A] border-2 border-black text-xs font-extrabold text-black pop-btn-shadow text-center">
            {exportNotice}
          </div>
        )}

        {/* PNG Exports */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <label className="flex items-center gap-2 pop-label cursor-pointer">
              <input
                type="checkbox"
                checked={includeAtlasJson}
                onChange={(e) => setIncludeAtlasJson(e.target.checked)}
                className="w-3.5 h-3.5 accent-black rounded-full"
              />
              <span>Include atlas.json in ZIP</span>
            </label>
          </div>

          <button
            type="button"
            disabled={activeFrames.length === 0 || isExportingZip}
            onClick={handleExportZip}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#34D399] hover:brightness-105 disabled:opacity-40 border-[4px] border-[#FF00AA] text-black text-xs font-extrabold transition-all"
          >
            <FolderArchive className="w-4 h-4" />
            {isExportingZip
              ? 'Bundling PNGs...'
              : `Export ${activeFrames.length} PNGs (ZIP)`}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={activeFrames.length === 0 || isExportingSheet}
              onClick={handleExportPackedSheet}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-[#38BDF8] hover:brightness-105 border-[4px] border-[#FFFA00] disabled:opacity-40 text-black text-xs font-extrabold transition-all"
            >
              <Layers className="w-3.5 h-3.5" />
              {isExportingSheet ? 'Packing...' : 'Export Combined PNG'}
            </button>
            <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border-2 border-black text-xs font-extrabold text-black pop-btn-shadow">
              <span>Cols</span>
              <input
                type="number"
                min={1}
                max={24}
                value={sheetCols}
                onChange={(e) =>
                  setSheetCols(Math.max(1, Number(e.target.value) || 1))
                }
                className="w-10 bg-transparent text-black font-mono font-extrabold tabular-nums text-center focus:outline-none"
              />
            </label>
          </div>
        </div>

        {/* GIF Options & Button */}
        <div className="pt-3 border-t-2 border-black space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center justify-between px-3 py-1.5 rounded-full bg-white border-2 border-black text-xs font-extrabold text-black pop-btn-shadow cursor-pointer">
              <span>Transparent</span>
              <input
                type="checkbox"
                checked={transparentGif}
                onChange={(e) => setTransparentGif(e.target.checked)}
                className="w-3.5 h-3.5 accent-black rounded-full"
              />
            </label>
            <label className="flex items-center justify-between px-3 py-1.5 rounded-full bg-white border-2 border-black text-xs font-extrabold text-black pop-btn-shadow cursor-pointer">
              <span>Loop GIF</span>
              <input
                type="checkbox"
                checked={loopGif}
                onChange={(e) => setLoopGif(e.target.checked)}
                className="w-3.5 h-3.5 accent-black rounded-full"
              />
            </label>
          </div>

          <div className="flex items-center gap-2">
            <label className="flex-1 flex items-center justify-between px-3 py-1.5 rounded-full bg-white border-2 border-black text-xs font-extrabold text-black pop-btn-shadow">
              <span>Scale</span>
              <select
                value={previewScale}
                onChange={(e) => setPreviewScale(Number(e.target.value))}
                className="bg-transparent text-black font-mono font-extrabold focus:outline-none"
              >
                <option value={1}>1× Native</option>
                <option value={2}>2× Crisp</option>
                <option value={3}>3× Large</option>
                <option value={4}>4× HD</option>
              </select>
            </label>

            {!transparentGif && (
              <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border-2 border-black text-xs font-extrabold text-black pop-btn-shadow cursor-pointer">
                <span>BG</span>
                <input
                  type="color"
                  value={matteColor}
                  onChange={(e) => setMatteColor(e.target.value)}
                  className="w-5 h-5 rounded-full border border-black bg-transparent cursor-pointer"
                />
              </label>
            )}
          </div>

          <button
            type="button"
            disabled={activeFrames.length === 0 || isExportingGif}
            onClick={handleExportGif}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#FBBF24] hover:brightness-105 disabled:opacity-40 border-[4px] border-[#00EBFF] text-black text-xs font-extrabold transition-all"
          >
            <Film className="w-4 h-4" />
            {isExportingGif
              ? 'Encoding GIF...'
              : 'Export Animated GIF'}
          </button>
        </div>
      </div>

      <ExportPreviewModal
        isOpen={showExportPreview}
        onClose={() => setShowExportPreview(false)}
        frames={activeFrames}
        onToggleFrameIncluded={onToggleFrameIncluded}
        onExportZip={handleExportZip}
        onExportPackedSheet={handleExportPackedSheet}
        onExportGif={handleExportGif}
        isExportingZip={isExportingZip}
        isExportingSheet={isExportingSheet}
        isExportingGif={isExportingGif}
      />
    </aside>
  );
};
