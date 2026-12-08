import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  MousePointerClick,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BackdropStyle,
  GridCell,
  Point,
  SliceTool,
} from '../types/sprite';
import { samplePixelColor } from '../utils/imageProcessing';

interface SpriteCanvasProps {
  processedCanvas: HTMLCanvasElement | null;
  imageName: string;
  tool: SliceTool;
  gridCells: GridCell[];
  excludedCellIndices: Set<number>;
  onToggleCellExcluded: (cellIndex: number) => void;
  onFreehandComplete: (points: Point[]) => void;
  onPickBackgroundColor: (
    rgb: [number, number, number],
    point: Point
  ) => void;
  onFileUpload: (file: File) => void;
  backdrop: BackdropStyle;
  pixelated: boolean;
  onPixelatedChange: (val: boolean) => void;
  onBackdropChange: (val: BackdropStyle) => void;
}

export const SpriteCanvas: React.FC<SpriteCanvasProps> = ({
  processedCanvas,
  imageName,
  tool,
  gridCells,
  excludedCellIndices,
  onToggleCellExcluded,
  onFreehandComplete,
  onPickBackgroundColor,
  onFileUpload,
  backdrop,
  pixelated,
  onPixelatedChange,
  onBackdropChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [zoom, setZoom] = useState<number>(2);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number }>({
    clientX: 0,
    clientY: 0,
    panX: 0,
    panY: 0,
  });

  // Freehand lasso & polygon state
  const [isDrawingLasso, setIsDrawingLasso] = useState(false);
  const [lassoPoints, setLassoPoints] = useState<Point[]>([]);
  const [polyPoints, setPolyPoints] = useState<Point[]>([]);
  const [cursorImgPos, setCursorImgPos] = useState<Point | null>(null);
  const [hoverColor, setHoverColor] = useState<[number, number, number, number] | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const fitToView = useCallback(() => {
    const container = containerRef.current;
    if (!container || !processedCanvas) return;
    const rect = container.getBoundingClientRect();
    const padX = 80;
    const padY = 96;
    const availW = Math.max(120, rect.width - padX);
    const availH = Math.max(120, rect.height - padY);
    const scale = Math.min(
      availW / processedCanvas.width,
      availH / processedCanvas.height,
      6
    );
    const clamped = Math.max(0.25, Math.min(8, Number(scale.toFixed(2))));
    setZoom(clamped);
    setPan({ x: 0, y: 0 });
  }, [processedCanvas]);

  const prevDimsRef = useRef<string>('');
  useEffect(() => {
    if (!processedCanvas) return;
    const key = `${imageName}:${processedCanvas.width}x${processedCanvas.height}`;
    if (prevDimsRef.current !== key) {
      prevDimsRef.current = key;
      fitToView();
    }
  }, [processedCanvas, imageName, fitToView]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsSpacePressed(true);
      } else if (e.code === 'Escape') {
        setLassoPoints([]);
        setPolyPoints([]);
        setIsDrawingLasso(false);
      } else if (e.code === 'Enter' && tool === 'freehand-poly' && polyPoints.length >= 3) {
        onFreehandComplete(polyPoints);
        setPolyPoints([]);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [tool, polyPoints, onFreehandComplete]);

  useEffect(() => {
    setLassoPoints([]);
    setPolyPoints([]);
    setIsDrawingLasso(false);
  }, [tool]);

  useEffect(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas || !processedCanvas) return;
    canvas.width = processedCanvas.width;
    canvas.height = processedCanvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(processedCanvas, 0, 0);
  }, [processedCanvas]);

  const clientToImageCoords = useCallback(
    (clientX: number, clientY: number): Point | null => {
      const canvas = displayCanvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const x = ((clientX - rect.left) / rect.width) * canvas.width;
      const y = ((clientY - rect.top) / rect.height) * canvas.height;
      return {
        x: Math.max(0, Math.min(canvas.width, x)),
        y: Math.max(0, Math.min(canvas.height, y)),
      };
    },
    []
  );

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    setZoom((prev) => Math.max(0.25, Math.min(12, Number((prev * factor).toFixed(2)))));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!processedCanvas) return;
    const panMode = tool === 'pan' || isSpacePressed || e.button === 1;

    if (panMode) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsPanning(true);
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        panX: pan.x,
        panY: pan.y,
      };
      return;
    }

    const pt = clientToImageCoords(e.clientX, e.clientY);
    if (!pt) return;

    if (tool === 'eyedropper') {
      const sampled = samplePixelColor(processedCanvas, pt.x, pt.y);
      if (sampled) {
        onPickBackgroundColor([sampled[0], sampled[1], sampled[2]], pt);
      }
      return;
    }

    if (tool === 'grid') {
      const clickedCell = gridCells.find(
        (c) =>
          pt.x >= c.x &&
          pt.x <= c.x + c.width &&
          pt.y >= c.y &&
          pt.y <= c.y + c.height
      );
      if (clickedCell) {
        onToggleCellExcluded(clickedCell.index);
      }
      return;
    }

    if (tool === 'freehand-lasso') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDrawingLasso(true);
      setLassoPoints([pt]);
      return;
    }

    if (tool === 'freehand-poly') {
      if (polyPoints.length >= 3) {
        const first = polyPoints[0];
        const dist = Math.hypot(pt.x - first.x, pt.y - first.y);
        const snapRadius = Math.max(6, 10 / zoom);
        if (dist <= snapRadius) {
          onFreehandComplete(polyPoints);
          setPolyPoints([]);
          return;
        }
      }
      setPolyPoints((prev) => [...prev, pt]);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (isPanning) {
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      setPan({
        x: panStartRef.current.panX + dx,
        y: panStartRef.current.panY + dy,
      });
      return;
    }

    const pt = clientToImageCoords(e.clientX, e.clientY);
    setCursorImgPos(pt);

    if (pt && processedCanvas && tool === 'eyedropper') {
      setHoverColor(samplePixelColor(processedCanvas, pt.x, pt.y));
    } else if (hoverColor) {
      setHoverColor(null);
    }

    if (isDrawingLasso && pt && tool === 'freehand-lasso') {
      setLassoPoints((prev) => {
        const last = prev[prev.length - 1];
        if (!last) return [pt];
        if (Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.5) {
          return [...prev, pt];
        }
        return prev;
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (isPanning) {
      setIsPanning(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }

    if (isDrawingLasso && tool === 'freehand-lasso') {
      setIsDrawingLasso(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      if (lassoPoints.length >= 3) {
        onFreehandComplete(lassoPoints);
      }
      setLassoPoints([]);
    }
  };

  const handleDoubleClick = () => {
    if (tool === 'freehand-poly' && polyPoints.length >= 3) {
      onFreehandComplete(polyPoints);
      setPolyPoints([]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileUpload(file);
  };

  const backdropClass =
    backdrop === 'checker-dark'
      ? 'checker-dark'
      : backdrop === 'checker-light'
      ? 'checker-light'
      : backdrop === 'solid-dark'
      ? 'bg-[#090B14]'
      : 'bg-white';

  const cursorStyle =
    isPanning || isSpacePressed || tool === 'pan'
      ? isPanning
        ? 'cursor-grabbing'
        : 'cursor-grab'
      : tool === 'freehand-lasso' || tool === 'freehand-poly' || tool === 'eyedropper'
      ? 'cursor-crosshair'
      : 'cursor-pointer';

  const toolHint =
    tool === 'grid'
      ? 'Click any grid cell to skip or include it, then slice all active cells into PNG sprites.'
      : tool === 'freehand-lasso'
      ? 'Click and drag a freehand loop around any sprite to cut it out with a transparent background.'
      : tool === 'freehand-poly'
      ? 'Click points around your sprite. Click the starting green dot or double-click to finish the cut.'
      : tool === 'eyedropper'
      ? 'Click any background color on the image to make it transparent right away.'
      : 'Drag anywhere on the canvas to pan. Scroll mouse wheel to zoom in or out.';

  const imgW = processedCanvas?.width || 0;
  const imgH = processedCanvas?.height || 0;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
      className="relative flex-1 flex flex-col overflow-hidden bg-[#B91C1C] select-none min-h-[420px]"
    >
      {/* Top Floating Canvas Bar */}
      <div className="z-20 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#EF4444] border-[11px] [border-style:ridge] border-black rounded-[33px]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-['Courier_New',monospace] text-[12px] w-[219px] font-extrabold pop-text truncate">
            {imageName || 'No image loaded'}
          </span>
          {processedCanvas && (
            <span className="text-[17px] font-mono font-extrabold tabular-nums pop-label whitespace-nowrap">
              {imgW} × {imgH} px
            </span>
          )}
          {cursorImgPos && processedCanvas && (
            <span className="hidden sm:inline text-[18px] font-mono font-extrabold tabular-nums pop-label whitespace-nowrap">
              · X:{Math.floor(cursorImgPos.x)} Y:{Math.floor(cursorImgPos.y)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Backdrop Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-full bg-[#3eff00] border-2 border-black">
            <button
              type="button"
              onClick={() => onBackdropChange('checker-dark')}
              title="Dark checkerboard transparency"
              className={`w-6 h-6 rounded-full checker-dark border-[3px] transition-all ${
                backdrop === 'checker-dark'
                  ? 'border-[#FFFA00] scale-105'
                  : 'border-[#00EBFF] opacity-85 hover:opacity-100'
              }`}
            />
            <button
              type="button"
              onClick={() => onBackdropChange('checker-light')}
              title="Light checkerboard transparency"
              className={`w-6 h-6 rounded-full checker-light border-[3px] transition-all ${
                backdrop === 'checker-light'
                  ? 'border-[#FFFA00] scale-105'
                  : 'border-[#FF00AA] opacity-85 hover:opacity-100'
              }`}
            />
            <button
              type="button"
              onClick={() => onBackdropChange('solid-dark')}
              title="Solid dark backdrop"
              className={`w-6 h-6 rounded-full bg-[#090B14] border-[3px] transition-all ${
                backdrop === 'solid-dark'
                  ? 'border-[#FFFA00] scale-105'
                  : 'border-[#00EBFF] opacity-85 hover:opacity-100'
              }`}
            />
            <button
              type="button"
              onClick={() => onBackdropChange('solid-light')}
              title="Solid white backdrop"
              className={`w-6 h-6 rounded-full bg-white border-[3px] transition-all ${
                backdrop === 'solid-light'
                  ? 'border-[#FF00AA] scale-105'
                  : 'border-[#00EBFF] opacity-85 hover:opacity-100'
              }`}
            />
          </div>

          <button
            type="button"
            onClick={() => onPixelatedChange(!pixelated)}
            className="px-3.5 py-1.5 font-['Bricolage_Grotesque',sans-serif] text-[14px] font-extrabold rounded-full border-[4px] border-[#00EBFF] bg-[#fffa00] hover:brightness-105 text-black transition-all whitespace-nowrap shrink-0"
          >
            {pixelated ? 'Crisp Pixels' : 'Smooth'}
          </button>

          {/* Zoom Controls */}
          <div className="flex items-center gap-1 p-1 rounded-full bg-[#00ebff] text-[27px] border-2 border-black pop-btn-shadow">
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.max(0.25, Number((z / 1.25).toFixed(2))))
              }
              title="Zoom out"
              className="p-1.5 text-black rounded-full bg-[#FB923C] border-[3px] border-[#FFFA00] hover:brightness-105 transition-all"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[17px] font-mono font-extrabold tabular-nums text-black min-w-[46px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.min(12, Number((z * 1.25).toFixed(2))))
              }
              title="Zoom in"
              className="p-1.5 text-black rounded-full bg-[#34D399] border-[3px] border-[#FF00AA] hover:brightness-105 transition-all"
            >
              <ZoomIn className="w-3.5 h-3.5 text-[31px]" />
            </button>
            <button
              type="button"
              onClick={fitToView}
              title="Fit to screen"
              className="p-1.5 text-black rounded-full bg-[#C084FC] border-[3px] border-[#3EFF00] hover:brightness-105 transition-all"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.gif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFileUpload(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-extrabold rounded-full bg-[#680973] hover:brightness-105 border-[4px] border-[#00FF89] text-[#25ff00] transition-all whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Image
          </button>
        </div>
      </div>

      {/* Main Interactive Viewport */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        className={`relative flex-1 flex items-center justify-center overflow-hidden bg-[#fe0000] rounded-[33px] mx-2 border-2 border-black text-left text-[19px] ${cursorStyle}`}
      >
        {processedCanvas ? (
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px)`,
              width: imgW * zoom,
              height: imgH * zoom,
            }}
            className={`relative border-2 border-black shadow-[6px_6px_0_#ffffff] ${backdropClass}`}
          >
            <canvas
              ref={displayCanvasRef}
              style={{
                width: imgW * zoom,
                height: imgH * zoom,
              }}
              className={`block ${pixelated ? 'pixelated' : ''}`}
            />

            {/* Grid Overlay SVG */}
            {tool === 'grid' && gridCells.length > 0 && (
              <svg
                viewBox={`0 0 ${imgW} ${imgH}`}
                className="absolute inset-0 w-full h-full pointer-events-none"
                preserveAspectRatio="none"
              >
                {gridCells.map((cell) => {
                  const isExcluded = excludedCellIndices.has(cell.index);
                  return (
                    <g key={cell.index}>
                      <rect
                        x={cell.x}
                        y={cell.y}
                        width={cell.width}
                        height={cell.height}
                        fill={
                          isExcluded
                            ? 'rgba(0, 0, 0, 0.45)'
                            : 'rgba(56, 189, 248, 0.06)'
                        }
                        stroke={isExcluded ? '#FACC15' : '#38BDF8'}
                        strokeWidth={Math.max(0.5, 1.25 / zoom)}
                        strokeDasharray={
                          isExcluded
                            ? `${3 / zoom} ${2 / zoom}`
                            : undefined
                        }
                      />
                      {cell.width * zoom >= 26 && cell.height * zoom >= 22 && (
                        <text
                          x={cell.x + 3 / zoom}
                          y={cell.y + 11 / zoom}
                          fontSize={Math.max(5, 10 / zoom)}
                          fontFamily="Space Mono, monospace"
                          fontWeight="700"
                          fill="#000000"
                          stroke="#ffffff"
                          strokeWidth={Math.max(0.75, 2.5 / zoom)}
                          paintOrder="stroke"
                        >
                          {isExcluded ? 'SKIP' : cell.index + 1}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            )}

            {/* Freehand Lasso SVG Overlay */}
            {tool === 'freehand-lasso' && lassoPoints.length > 1 && (
              <svg
                viewBox={`0 0 ${imgW} ${imgH}`}
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <polygon
                  points={lassoPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="rgba(250, 204, 21, 0.2)"
                  stroke="#FACC15"
                  strokeWidth={Math.max(0.75, 2 / zoom)}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </svg>
            )}

            {/* Freehand Polygon SVG Overlay */}
            {tool === 'freehand-poly' && polyPoints.length > 0 && (
              <svg
                viewBox={`0 0 ${imgW} ${imgH}`}
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <polyline
                  points={[
                    ...polyPoints,
                    ...(cursorImgPos ? [cursorImgPos] : []),
                  ]
                    .map((p) => `${p.x},${p.y}`)
                    .join(' ')}
                  fill="rgba(250, 204, 21, 0.18)"
                  stroke="#FACC15"
                  strokeWidth={Math.max(0.75, 2 / zoom)}
                  strokeLinejoin="round"
                />
                {polyPoints.map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r={idx === 0 ? Math.max(2, 5 / zoom) : Math.max(1.5, 3.2 / zoom)}
                    fill={idx === 0 ? '#34D399' : '#FDE047'}
                    stroke="#000000"
                    strokeWidth={Math.max(0.5, 1 / zoom)}
                  />
                ))}
              </svg>
            )}
          </div>
        ) : (
          <div className="text-center p-8 max-w-md rounded-[36px] bg-[#EF4444] border-2 border-black pop-card-shadow">
            <p className="text-base font-extrabold pop-text mb-2">
              Drop a spritesheet or image here
            </p>
            <p className="text-sm pop-label mb-4">
              Supports PNG, JPG, WebP, SVG, and animated GIFs.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-5 py-2.5 rounded-full bg-[#38BDF8] hover:brightness-105 border-[4px] border-[#FFFA00] text-black text-sm font-extrabold transition-colors"
            >
              Choose Image File
            </button>
          </div>
        )}

        {/* Eyedropper Live Color Tooltip */}
        {tool === 'eyedropper' && hoverColor && (
          <div className="pointer-events-none absolute top-4 left-4 z-30 flex items-center gap-2.5 px-4 py-2 rounded-full bg-white border-2 border-black pop-card-shadow">
            <span
              className="w-5 h-5 rounded-full border-2 border-black shrink-0"
              style={{
                backgroundColor: `rgba(${hoverColor[0]}, ${hoverColor[1]}, ${hoverColor[2]}, ${hoverColor[3] / 255})`,
              }}
            />
            <span className="text-xs font-mono font-extrabold tabular-nums text-black">
              RGB({hoverColor[0]}, {hoverColor[1]}, {hoverColor[2]})
            </span>
          </div>
        )}

        {/* Polygon Quick Finish Floating Action */}
        {tool === 'freehand-poly' && polyPoints.length >= 3 && (
          <div className="absolute top-4 right-4 z-30 flex items-center gap-2 px-3 py-2 rounded-full bg-[#EF4444] border-2 border-black pop-card-shadow">
            <span className="text-xs font-extrabold pop-label tabular-nums">
              {polyPoints.length} points
            </span>
            <button
              type="button"
              onClick={() => {
                onFreehandComplete(polyPoints);
                setPolyPoints([]);
              }}
              className="px-3 py-1 text-xs font-extrabold rounded-full bg-[#34D399] hover:brightness-105 border-[4px] border-[#FFFA00] text-black transition-colors"
            >
              Cut Selection
            </button>
            <button
              type="button"
              onClick={() => setPolyPoints([])}
              className="px-3 py-1 text-xs font-extrabold rounded-full bg-[#FB923C] hover:brightness-105 border-[4px] border-[#00EBFF] text-black transition-colors"
            >
              Cancel
            </button>
          </div>
        )}

        {/* File Drop Overlay */}
        {isDraggingFile && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#DC2626]/90 rounded-[33px] border-4 border-dashed border-white">
            <div className="text-center p-6 rounded-[36px] bg-[#EF4444] border-2 border-black pop-card-shadow">
              <Upload className="w-10 h-10 text-black mx-auto mb-2" />
              <p className="text-lg font-display font-extrabold pop-text">
                Drop image or GIF to load
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Helpful Guide Bar */}
      <div className="z-20 flex items-center justify-between gap-4 mx-2 my-1.5 px-5 py-2 rounded-full bg-[#6def44] border-2 border-black font-['Times_New_Roman',Times,serif] text-[21px]">
        <div className="flex items-center gap-2 pop-label min-w-0">
          <MousePointerClick className="w-3.5 h-3.5 text-black shrink-0" />
          <span className="truncate">{toolHint}</span>
        </div>
        <span className="hidden md:inline pop-label whitespace-nowrap shrink-0">
          Keys: G Grid · F Freehand · S Slice · Space Pan · Scroll Zoom
        </span>
      </div>
    </div>
  );
};
