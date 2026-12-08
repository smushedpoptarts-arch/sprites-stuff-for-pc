import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Film,
  FolderArchive,
  Layers,
  X,
} from 'lucide-react';
import { BackdropStyle, SpriteFrame } from '../types/sprite';
import { downloadDataUrl } from '../utils/gifEngine';

interface ExportPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  frames: SpriteFrame[];
  onToggleFrameIncluded: (id: string) => void;
  onExportZip: () => void;
  onExportPackedSheet: () => void;
  onExportGif: () => void;
  isExportingZip: boolean;
  isExportingSheet: boolean;
  isExportingGif: boolean;
}

export const ExportPreviewModal: React.FC<ExportPreviewModalProps> = ({
  isOpen,
  onClose,
  frames,
  onToggleFrameIncluded,
  onExportZip,
  onExportPackedSheet,
  onExportGif,
  isExportingZip,
  isExportingSheet,
  isExportingGif,
}) => {
  const [backdrop, setBackdrop] = useState<BackdropStyle>('checker-dark');
  const [cardSize, setCardSize] = useState<'compact' | 'large'>('large');
  const [pixelated, setPixelated] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const stats = useMemo(() => {
    if (frames.length === 0) {
      return { minW: 0, maxW: 0, minH: 0, maxH: 0, uniform: true };
    }
    const widths = frames.map((f) => f.width);
    const heights = frames.map((f) => f.height);
    const minW = Math.min(...widths);
    const maxW = Math.max(...widths);
    const minH = Math.min(...heights);
    const maxH = Math.max(...heights);
    return {
      minW,
      maxW,
      minH,
      maxH,
      uniform: minW === maxW && minH === maxH,
    };
  }, [frames]);

  if (!isOpen) return null;

  const backdropClass =
    backdrop === 'checker-dark'
      ? 'checker-dark'
      : backdrop === 'checker-light'
      ? 'checker-light'
      : backdrop === 'solid-dark'
      ? 'bg-[#090B14]'
      : 'bg-white';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export Preview"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/70 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-[36px] bg-[#DC2626] border-2 border-black shadow-[6px_6px_0_#ffffff] overflow-hidden"
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 bg-[#EF4444] border-b-2 border-black">
          <div className="space-y-1 min-w-0">
            <h2 className="text-xl font-display font-extrabold pop-text">
              Export Preview
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-extrabold tabular-nums pop-label">
              <span>
                {frames.length} selected {frames.length === 1 ? 'frame' : 'frames'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {stats.uniform
                  ? `Uniform ${stats.maxW}×${stats.maxH} px`
                  : `Sizes ${stats.minW}–${stats.maxW} × ${stats.minH}–${stats.maxH} px`}
              </span>
              <span aria-hidden="true">·</span>
              <span>Transparent RGBA</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Backdrop Inspector Switcher */}
            <div className="flex items-center gap-1 p-1 rounded-full bg-[#991B1B] border-2 border-black">
              <button
                type="button"
                onClick={() => setBackdrop('checker-dark')}
                title="Dark checkerboard"
                className={`w-6 h-6 rounded-full checker-dark border-[3px] ${
                  backdrop === 'checker-dark'
                    ? 'border-[#FFFA00]'
                    : 'border-[#00EBFF] opacity-85 hover:opacity-100'
                }`}
              />
              <button
                type="button"
                onClick={() => setBackdrop('checker-light')}
                title="Light checkerboard (spot stray dark edges)"
                className={`w-6 h-6 rounded-full checker-light border-[3px] ${
                  backdrop === 'checker-light'
                    ? 'border-[#FFFA00]'
                    : 'border-[#FF00AA] opacity-85 hover:opacity-100'
                }`}
              />
              <button
                type="button"
                onClick={() => setBackdrop('solid-dark')}
                title="Solid dark background"
                className={`w-6 h-6 rounded-full bg-[#090B14] border-[3px] ${
                  backdrop === 'solid-dark'
                    ? 'border-[#FFFA00]'
                    : 'border-[#00EBFF] opacity-85 hover:opacity-100'
                }`}
              />
              <button
                type="button"
                onClick={() => setBackdrop('solid-light')}
                title="Solid white background"
                className={`w-6 h-6 rounded-full bg-white border-[3px] ${
                  backdrop === 'solid-light'
                    ? 'border-[#FF00AA]'
                    : 'border-[#00EBFF] opacity-85 hover:opacity-100'
                }`}
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-full bg-[#991B1B] border-2 border-black">
              <button
                type="button"
                onClick={() => setCardSize('compact')}
                className={`px-3 py-1 rounded-full text-xs font-extrabold border-[3px] transition-all text-black ${
                  cardSize === 'compact'
                    ? 'bg-[#38BDF8] border-[#FFFA00]'
                    : 'bg-[#FB923C] border-[#00EBFF] hover:brightness-105'
                }`}
              >
                Compact
              </button>
              <button
                type="button"
                onClick={() => setCardSize('large')}
                className={`px-3 py-1 rounded-full text-xs font-extrabold border-[3px] transition-all text-black ${
                  cardSize === 'large'
                    ? 'bg-[#38BDF8] border-[#FFFA00]'
                    : 'bg-[#FB923C] border-[#00EBFF] hover:brightness-105'
                }`}
              >
                Inspect Crop
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPixelated((p) => !p)}
              className={`px-3 py-1.5 rounded-full text-xs font-extrabold border-[4px] transition-all text-black ${
                pixelated
                  ? 'bg-[#34D399] border-[#FF00AA]'
                  : 'bg-[#FBBF24] border-[#00EBFF]'
              }`}
            >
              {pixelated ? 'Crisp Pixels' : 'Smooth'}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close export preview"
              className="p-2 rounded-full bg-[#FB7185] hover:brightness-105 text-black border-[4px] border-[#FFFA00] transition-all"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Sprite Inspection Grid */}
        <div className="flex-1 overflow-y-auto p-6 bg-[#B91C1C]">
          {frames.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center space-y-2 rounded-3xl bg-[#EF4444] border-2 border-black pop-card-shadow">
              <p className="text-sm font-extrabold pop-text">
                No frames selected for export
              </p>
              <p className="text-xs pop-label">
                Close this modal and select at least one sprite frame in the tray.
              </p>
            </div>
          ) : (
            <div
              className={`grid gap-4 ${
                cardSize === 'large'
                  ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
                  : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
              }`}
            >
              {frames.map((frame, idx) => (
                <div
                  key={frame.id}
                  className="rounded-3xl bg-[#FCA5A5] border-2 border-black pop-card-shadow p-3 flex flex-col overflow-hidden transition-all"
                >
                  <div
                    className={`relative rounded-2xl border-2 border-black flex items-center justify-center overflow-hidden p-2 mb-2.5 ${backdropClass} ${
                      cardSize === 'large' ? 'h-36' : 'h-24'
                    }`}
                  >
                    <img
                      src={frame.dataUrl}
                      alt={frame.name}
                      className={`max-h-full max-w-full object-contain ${
                        pixelated ? 'pixelated' : ''
                      }`}
                    />
                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#FACC15] border border-black text-[10px] font-mono font-extrabold text-black tabular-nums">
                      #{idx + 1}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      title={`${frame.name}.png`}
                      className="text-xs font-mono font-extrabold text-black truncate"
                    >
                      {frame.name}.png
                    </span>
                    <span className="text-[11px] font-mono font-extrabold tabular-nums text-black bg-white px-2 py-0.5 rounded-full border border-black shrink-0">
                      {frame.width}×{frame.height}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono font-bold tabular-nums text-black mb-2.5">
                    <span>
                      Crop @ {frame.sourceRect.x},{frame.sourceRect.y}
                    </span>
                    <span className="capitalize">{frame.cutType}</span>
                  </div>

                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2 border-t-2 border-black/25">
                    <button
                      type="button"
                      onClick={() =>
                        downloadDataUrl(frame.dataUrl, `${frame.name}.png`)
                      }
                      className="flex-1 flex items-center justify-center gap-1 py-1 px-2.5 rounded-full bg-[#34D399] hover:brightness-105 border-[3px] border-[#FF00AA] text-black text-xs font-extrabold transition-all whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PNG
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFrameIncluded(frame.id)}
                      title="Exclude this frame from export"
                      className="flex items-center justify-center gap-1 py-1 px-2.5 rounded-full bg-[#FB923C] hover:brightness-105 border-[3px] border-[#00EBFF] text-black text-xs font-extrabold transition-all whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Skip
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#EF4444] border-t-2 border-black">
          <p className="text-xs pop-label">
            Tip: Switch to the light checkerboard above to inspect dark sprite edges before exporting.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={frames.length === 0 || isExportingSheet}
              onClick={onExportPackedSheet}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#38BDF8] hover:brightness-105 border-[4px] border-[#FFFA00] disabled:opacity-40 text-black text-xs font-extrabold transition-all"
            >
              <Layers className="w-4 h-4" />
              {isExportingSheet ? 'Packing...' : 'Combined PNG'}
            </button>

            <button
              type="button"
              disabled={frames.length === 0 || isExportingZip}
              onClick={onExportZip}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#34D399] hover:brightness-105 border-[4px] border-[#FF00AA] disabled:opacity-40 text-black text-xs font-extrabold transition-all"
            >
              <FolderArchive className="w-4 h-4" />
              {isExportingZip
                ? 'Bundling...'
                : `Download ${frames.length} PNGs (ZIP)`}
            </button>

            <button
              type="button"
              disabled={frames.length === 0 || isExportingGif}
              onClick={onExportGif}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#FBBF24] hover:brightness-105 border-[4px] border-[#00EBFF] disabled:opacity-40 text-black text-xs font-extrabold transition-all"
            >
              <Film className="w-4 h-4" />
              {isExportingGif ? 'Encoding...' : 'Download GIF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
