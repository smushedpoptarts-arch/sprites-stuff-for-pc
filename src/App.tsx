import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { FramesAndExportPanel } from './components/FramesAndExportPanel';
import { GifToSheetStudio } from './components/GifToSheetStudio';
import { SpriteCanvas } from './components/SpriteCanvas';
import { ToolSidebar } from './components/ToolSidebar';
import {
  BackdropStyle,
  BgRemovalConfig,
  DecodedGifData,
  GridConfig,
  Point,
  SliceTool,
  SpriteFrame,
  WorkspaceView,
} from './types/sprite';
import { decodeGifFile } from './utils/gifEngine';
import {
  applyBackgroundRemoval,
  computeGridCells,
  createSampleSpritesheet,
  detectCornerBackgroundColor,
  detectSpriteIslands,
  extractFreehandSlice,
  extractGridSlices,
  imageToCanvas,
  loadFileAsDataUrl,
  loadImageFromUrl,
} from './utils/imageProcessing';

export default function App() {
  const globalFileInputRef = useRef<HTMLInputElement>(null);

  const [view, setView] = useState<WorkspaceView>('slicer');
  const [tool, setTool] = useState<SliceTool>('grid');
  const [backdrop, setBackdrop] = useState<BackdropStyle>('checker-dark');
  const [pixelated, setPixelated] = useState(true);

  const [imageName, setImageName] = useState<string>('knight-sample-sheet.png');
  const [sourceCanvas, setSourceCanvas] = useState<HTMLCanvasElement | null>(null);

  const [gridConfig, setGridConfig] = useState<GridConfig>({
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
  });
  const [excludedCellIndices, setExcludedCellIndices] = useState<Set<number>>(
    () => new Set()
  );
  const [trimBounds, setTrimBounds] = useState<boolean>(false);

  const [bgConfig, setBgConfig] = useState<BgRemovalConfig>({
    enabled: false,
    targetColor: [37, 42, 64],
    tolerance: 20,
    contiguous: true,
    feather: 0,
    samplePoints: [],
    autoRemoveEdges: true,
  });

  const [frames, setFrames] = useState<SpriteFrame[]>([]);
  const [initialGifData, setInitialGifData] = useState<DecodedGifData | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  // Processed canvas with live background removal
  const processedCanvas = useMemo(() => {
    if (!sourceCanvas) return null;
    return applyBackgroundRemoval(sourceCanvas, bgConfig);
  }, [sourceCanvas, bgConfig]);

  // Grid cells computed from current canvas dimensions
  const gridCells = useMemo(() => {
    if (!processedCanvas) return [];
    return computeGridCells(
      processedCanvas.width,
      processedCanvas.height,
      gridConfig,
      excludedCellIndices
    );
  }, [processedCanvas, gridConfig, excludedCellIndices]);

  const activeCellCount = useMemo(
    () => gridCells.filter((c) => !excludedCellIndices.has(c.index)).length,
    [gridCells, excludedCellIndices]
  );

  // Load a static image URL into the slicer workspace
  const loadStaticImageIntoSlicer = useCallback(
    async (url: string, name: string, presetSample = false) => {
      const img = await loadImageFromUrl(url);
      const canvas = imageToCanvas(img);
      setSourceCanvas(canvas);
      setImageName(name);
      setExcludedCellIndices(new Set());

      if (presetSample) {
        const nextBg: BgRemovalConfig = {
          enabled: true,
          targetColor: [37, 42, 64],
          tolerance: 20,
          contiguous: true,
          feather: 0,
          samplePoints: [],
          autoRemoveEdges: true,
        };
        const nextGrid: GridConfig = {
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
        };
        setBgConfig(nextBg);
        setGridConfig(nextGrid);

        const clean = applyBackgroundRemoval(canvas, nextBg);
        const cells = computeGridCells(
          clean.width,
          clean.height,
          nextGrid,
          new Set()
        );
        const sliced = extractGridSlices(clean, cells, true, false);
        setFrames(sliced);
      } else {
        const corner = detectCornerBackgroundColor(canvas);
        setBgConfig({
          enabled: false,
          targetColor: corner ?? [255, 255, 255],
          tolerance: 24,
          contiguous: true,
          feather: 0,
          samplePoints: [],
          autoRemoveEdges: true,
        });
        setFrames([]);
      }
    },
    []
  );

  // Load sample spritesheet on startup so workspace is immediately interactive
  useEffect(() => {
    const sampleUrl = createSampleSpritesheet();
    if (sampleUrl) {
      loadStaticImageIntoSlicer(sampleUrl, 'knight-sample-sheet.png', true).catch(
        () => {}
      );
    }
  }, [loadStaticImageIntoSlicer]);

  const handleFileUpload = useCallback(
    async (file: File) => {
      try {
        const isGif =
          file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
        if (isGif) {
          const decoded = await decodeGifFile(file);
          setInitialGifData(decoded);
          setView('gif-to-sheet');
          showToast(
            `Decoded ${decoded.frames.length} frames from ${file.name}`
          );
          return;
        }

        const dataUrl = await loadFileAsDataUrl(file);
        await loadStaticImageIntoSlicer(dataUrl, file.name, false);
        setView('slicer');
        showToast(`Loaded ${file.name}`);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to open selected file'
        );
      }
    },
    [loadStaticImageIntoSlicer, showToast]
  );

  const handleToggleCellExcluded = useCallback((index: number) => {
    setExcludedCellIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  }, []);

  const handleSliceGrid = useCallback(() => {
    if (!processedCanvas) return;
    const sliced = extractGridSlices(
      processedCanvas,
      gridCells,
      gridConfig.skipEmpty,
      trimBounds
    );
    setFrames(sliced);
    showToast(`Sliced ${sliced.length} sprites from grid`);
  }, [processedCanvas, gridCells, gridConfig.skipEmpty, trimBounds, showToast]);

  const handleAutoDetectIslands = useCallback(() => {
    if (!processedCanvas) return;
    const detected = detectSpriteIslands(processedCanvas, trimBounds);
    if (detected.length === 0) {
      showToast('No isolated sprites detected — try removing the background first');
      return;
    }
    setFrames(detected);
    showToast(`Auto-detected ${detected.length} sprites`);
  }, [processedCanvas, trimBounds, showToast]);

  const handleFreehandComplete = useCallback(
    (points: Point[]) => {
      if (!processedCanvas) return;
      const cut = extractFreehandSlice(
        processedCanvas,
        points,
        trimBounds,
        frames.length + 1
      );
      if (!cut) {
        showToast('Selection was empty — draw around visible sprite pixels');
        return;
      }
      setFrames((prev) => [...prev, cut]);
      showToast(`Added freehand cut (${cut.width}×${cut.height} px)`);
    },
    [processedCanvas, trimBounds, frames.length, showToast]
  );

  const handlePickBackgroundColor = useCallback(
    (rgb: [number, number, number], point: Point) => {
      setBgConfig((prev) => ({
        ...prev,
        enabled: true,
        targetColor: rgb,
        samplePoints: [...prev.samplePoints, point],
      }));
      showToast(`Removed background RGB(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`);
    },
    [showToast]
  );

  const handleAutoDetectBgColor = useCallback(() => {
    if (!sourceCanvas) return;
    const corner = detectCornerBackgroundColor(sourceCanvas);
    if (!corner) {
      showToast('Image corners are already transparent');
      return;
    }
    setBgConfig((prev) => ({
      ...prev,
      enabled: true,
      targetColor: corner,
      autoRemoveEdges: true,
    }));
    showToast(`Detected & removed corner color RGB(${corner.join(', ')})`);
  }, [sourceCanvas, showToast]);

  const handleResetBgSamples = useCallback(() => {
    setBgConfig((prev) => ({
      ...prev,
      enabled: false,
      samplePoints: [],
    }));
  }, []);

  const handleReorderFrame = useCallback((index: number, dir: -1 | 1) => {
    setFrames((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }, []);

  const handleToggleFrameIncluded = useCallback((id: string) => {
    setFrames((prev) =>
      prev.map((f) => (f.id === id ? { ...f, included: !f.included } : f))
    );
  }, []);

  const handleDeleteFrame = useCallback((id: string) => {
    setFrames((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const handleIncludeAll = useCallback((included: boolean) => {
    setFrames((prev) => prev.map((f) => ({ ...f, included })));
  }, []);

  const handleBatchRenameFrames = useCallback(
    (prefix: string, startNumber: number, padDigits: number, includedOnly: boolean) => {
      const cleanPrefix = prefix.trim().replace(/[^a-zA-Z0-9_-]/g, '_') || 'sprite_';
      let seq = Math.max(0, Math.floor(startNumber));
      let renamedCount = 0;

      setFrames((prev) =>
        prev.map((frame) => {
          if (includedOnly && !frame.included) return frame;
          const numStr =
            padDigits > 1
              ? String(seq).padStart(padDigits, '0')
              : String(seq);
          seq++;
          renamedCount++;
          return {
            ...frame,
            name: `${cleanPrefix}${numStr}`,
          };
        })
      );

      if (renamedCount > 0) {
        const firstNum =
          padDigits > 1
            ? String(Math.max(0, Math.floor(startNumber))).padStart(padDigits, '0')
            : String(Math.max(0, Math.floor(startNumber)));
        showToast(`Renamed ${renamedCount} sprites (${cleanPrefix}${firstNum}...)`);
      }
    },
    [showToast]
  );

  const handleRenameFrame = useCallback((id: string, nextName: string) => {
    const clean = nextName.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    if (!clean) return;
    setFrames((prev) =>
      prev.map((f) => (f.id === id ? { ...f, name: clean } : f))
    );
  }, []);

  const handleLoadSampleClick = useCallback(() => {
    const sampleUrl = createSampleSpritesheet();
    if (sampleUrl) {
      loadStaticImageIntoSlicer(sampleUrl, 'knight-sample-sheet.png', true);
      setView('slicer');
      setTool('grid');
      showToast('Loaded 8-frame Knight Sample Sheet');
    }
  }, [loadStaticImageIntoSlicer, showToast]);

  // Global keyboard shortcuts for fast slicing workflow (G = Grid, F = Freehand, S = Slice)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable
      ) {
        return;
      }

      if (view !== 'slicer') return;
      if (document.querySelector('[role="dialog"]')) return;

      const key = e.key.toLowerCase();
      if (key === 'g') {
        e.preventDefault();
        setTool('grid');
        showToast('Grid Cut tool active (G)');
      } else if (key === 'f') {
        e.preventDefault();
        setTool('freehand-lasso');
        showToast('Freehand Line tool active (F)');
      } else if (key === 's') {
        e.preventDefault();
        if (processedCanvas) {
          handleSliceGrid();
        } else {
          showToast('Upload an image first to slice (S)');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, processedCanvas, handleSliceGrid, showToast]);

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#DC2626] text-black font-bold">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="flex items-center justify-between gap-8 px-5 py-3 bg-[#ff0000] border-[12px] [border-style:ridge] border-black rounded-[99px] shadow-[0_3px_0_#ffffff] z-30 shrink-0">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setView('slicer');
          }}
          className="px-4 py-1 rounded-full text-2xl font-['Courier_New',monospace] font-bold not-italic no-underline text-left bg-[#00ff55] tracking-tight text-black [text-shadow:2px_2px_0_#ffffff] whitespace-nowrap shrink-0"
        >
          Sprites & Stuff
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="flex items-center gap-4 overflow-x-auto">
          <button
            type="button"
            onClick={() => setView('slicer')}
            className={`px-4 py-1.5 rounded-full border-[4px] text-sm font-extrabold transition-all whitespace-nowrap shrink-0 text-black ${
              view === 'slicer'
                ? 'bg-[#38BDF8] border-[#FFFA00]'
                : 'bg-[#FB923C] border-[#00EBFF] hover:brightness-105'
            }`}
          >
            Sheet Slicer
          </button>
          <button
            type="button"
            onClick={() => setView('gif-to-sheet')}
            className={`px-4 py-1.5 rounded-full border-[4px] text-sm font-extrabold transition-all whitespace-nowrap shrink-0 text-black ${
              view === 'gif-to-sheet'
                ? 'bg-[#C084FC] border-[#3EFF00]'
                : 'bg-[#FB923C] border-[#00EBFF] hover:brightness-105'
            }`}
          >
            GIF to Sheet
          </button>
          <button
            type="button"
            onClick={handleLoadSampleClick}
            className="px-4 py-1.5 rounded-full border-[4px] border-[#00FF55] bg-[#FBBF24] hover:brightness-105 text-black text-sm font-extrabold transition-all whitespace-nowrap shrink-0"
          >
            Sample Sheet
          </button>
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="shrink-0">
          <input
            ref={globalFileInputRef}
            type="file"
            accept="image/*,.gif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileUpload(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => globalFileInputRef.current?.click()}
            className="flex items-center gap-2 px-5 py-2 rounded-full bg-[#34D399] hover:brightness-105 border-[4px] border-[#FFFA00] text-black text-xs font-extrabold transition-all whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Image / GIF
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      {view === 'slicer' ? (
        <main className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          <ToolSidebar
            tool={tool}
            onToolChange={setTool}
            gridConfig={gridConfig}
            onGridConfigChange={setGridConfig}
            trimBounds={trimBounds}
            onTrimBoundsChange={setTrimBounds}
            bgConfig={bgConfig}
            onBgConfigChange={setBgConfig}
            onSliceGrid={handleSliceGrid}
            onAutoDetectIslands={handleAutoDetectIslands}
            onAutoDetectBgColor={handleAutoDetectBgColor}
            onResetBgSamples={handleResetBgSamples}
            activeCellCount={activeCellCount}
            hasImage={Boolean(processedCanvas)}
          />

          <SpriteCanvas
            processedCanvas={processedCanvas}
            imageName={imageName}
            tool={tool}
            gridCells={gridCells}
            excludedCellIndices={excludedCellIndices}
            onToggleCellExcluded={handleToggleCellExcluded}
            onFreehandComplete={handleFreehandComplete}
            onPickBackgroundColor={handlePickBackgroundColor}
            onFileUpload={handleFileUpload}
            backdrop={backdrop}
            pixelated={pixelated}
            onPixelatedChange={setPixelated}
            onBackdropChange={setBackdrop}
          />

          <FramesAndExportPanel
            frames={frames}
            onReorderFrame={handleReorderFrame}
            onToggleFrameIncluded={handleToggleFrameIncluded}
            onDeleteFrame={handleDeleteFrame}
            onClearFrames={() => setFrames([])}
            onIncludeAll={handleIncludeAll}
            onBatchRenameFrames={handleBatchRenameFrames}
            onRenameFrame={handleRenameFrame}
          />
        </main>
      ) : (
        <main className="flex-1 flex overflow-hidden">
          <GifToSheetStudio
            initialGifData={initialGifData}
            onSendSheetToSlicer={async (dataUrl, name) => {
              await loadStaticImageIntoSlicer(dataUrl, name, false);
              setView('slicer');
              showToast(`Loaded packed sheet "${name}" into Slicer`);
            }}
            onSendFramesToSlicer={(incomingFrames) => {
              setFrames(incomingFrames);
              setView('slicer');
              showToast(`Loaded ${incomingFrames.length} frames into Animator`);
            }}
          />
        </main>
      )}

      {/* Subtle Floating Notification Toast */}
      {toast && (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-50 px-5 py-2 rounded-full bg-[#FEF08A] border-2 border-black text-xs font-extrabold text-black pop-card-shadow pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}
