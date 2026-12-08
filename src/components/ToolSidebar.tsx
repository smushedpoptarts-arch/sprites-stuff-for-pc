import React from 'react';
import {
  Eraser,
  Grid3X3,
  Hand,
  Lasso,
  Pentagon,
  Pipette,
  RotateCcw,
  Scissors,
  Sparkles,
} from 'lucide-react';
import { BgRemovalConfig, GridConfig, SliceTool } from '../types/sprite';

interface ToolSidebarProps {
  tool: SliceTool;
  onToolChange: (tool: SliceTool) => void;
  gridConfig: GridConfig;
  onGridConfigChange: (next: GridConfig) => void;
  trimBounds: boolean;
  onTrimBoundsChange: (val: boolean) => void;
  bgConfig: BgRemovalConfig;
  onBgConfigChange: (next: BgRemovalConfig) => void;
  onSliceGrid: () => void;
  onAutoDetectIslands: () => void;
  onAutoDetectBgColor: () => void;
  onResetBgSamples: () => void;
  activeCellCount: number;
  hasImage: boolean;
}

function rgbToHex(rgb: [number, number, number]): string {
  return (
    '#' +
    rgb
      .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0'))
      .join('')
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export const ToolSidebar: React.FC<ToolSidebarProps> = ({
  tool,
  onToolChange,
  gridConfig,
  onGridConfigChange,
  trimBounds,
  onTrimBoundsChange,
  bgConfig,
  onBgConfigChange,
  onSliceGrid,
  onAutoDetectIslands,
  onAutoDetectBgColor,
  onResetBgSamples,
  activeCellCount,
  hasImage,
}) => {
  const tools: Array<{
    id: SliceTool;
    label: string;
    shortcut?: string;
    icon: React.ReactNode;
    buttonClass: string;
    labelClass?: string;
  }> = [
    {
      id: 'grid',
      label: 'Grid Cut',
      shortcut: 'G',
      icon: <Grid3X3 className="w-4 h-4" />,
      buttonClass:
        'px-2 py-2 rounded-[66px] border-[#000000] border-double border-[9px] text-[11px]',
      labelClass: "text-[10px] font-['Georgia',serif]",
    },
    {
      id: 'freehand-lasso',
      label: 'Freehand Line',
      shortcut: 'F',
      icon: <Lasso className="w-4 h-4" />,
      buttonClass:
        'px-2 py-2 bg-[#fb71e9] rounded-[41.35544px] border-[9px] border-double border-[#000000] text-[11px]',
      labelClass: "text-[8px] border-[#000000] font-['Georgia',serif]",
    },
    {
      id: 'freehand-poly',
      label: 'Polygon Cut',
      icon: <Pentagon className="w-4 h-4" />,
      buttonClass:
        'px-2 py-2 bg-[#71fb7f] rounded-[66px] border-[#000000] border-[9px] border-double text-[11px]',
      labelClass: 'text-[11px]',
    },
    {
      id: 'eyedropper',
      label: 'BG Eyedropper',
      icon: <Pipette className="w-4 h-4" />,
      buttonClass:
        'px-2 py-2 bg-[#ffb700] rounded-[66px] border-[#000000] border-[9px] border-double text-[11px]',
      labelClass: 'text-[10px]',
    },
    {
      id: 'pan',
      label: 'Pan Canvas',
      icon: <Hand className="w-4 h-4" />,
      buttonClass:
        "bg-[#45ff00] px-0 py-0 text-[27px] w-[262px] text-center font-['Space_Mono',monospace] not-italic font-bold leading-[32.5px] rounded-[29px] border-double border-[11px] border-[#000000] col-span-2 justify-center",
    },
  ];

  const updateNum = (key: keyof GridConfig, val: number, min = 0) => {
    const safe = Number.isNaN(val) ? min : Math.max(min, Math.floor(val));
    onGridConfigChange({ ...gridConfig, [key]: safe });
  };

  return (
    <aside className="w-full lg:w-[332px] shrink-0 bg-[#DC2626] p-2 gap-2 flex flex-col overflow-y-auto overflow-x-hidden">
      {/* Cutting Tools Section */}
      <div className="p-4 border-[5px] [border-style:ridge] border-black rounded-[55px] space-y-3 bg-[#0023ff]">
        <h2 className="text-center text-[18px] border-[9px] rounded-[33px] border-[#ff0000] border-double no-underline font-['Georgia',serif] bg-[#e1a0a0] text-[#000000] leading-[30.7143px] font-extrabold tracking-wide pop-text">
          1. Choose Cutting Tool
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {tools.map((t) => {
            const active = tool === t.id;
            const bgForGrid =
              t.id === 'grid'
                ? active
                  ? 'bg-[#38BDF8]'
                  : 'bg-[#FB7185] hover:brightness-105'
                : active
                ? 'brightness-105'
                : 'hover:brightness-105';
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onToolChange(t.id)}
                title={t.shortcut ? `${t.label} (Shortcut: ${t.shortcut})` : t.label}
                className={`flex items-center justify-between gap-1 font-extrabold transition-all whitespace-nowrap text-black ${bgForGrid} ${t.buttonClass}`}
              >
                <span className="flex items-center gap-1 min-w-0">
                  {t.icon}
                  <span className={`truncate ${t.labelClass || ''}`}>{t.label}</span>
                </span>
                {t.shortcut && (
                  <kbd className="px-1.5 py-0.5 rounded-full bg-white border border-black text-[10px] font-mono font-extrabold text-black leading-none shrink-0">
                    {t.shortcut}
                  </kbd>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid Slicer Settings */}
      <div className="p-4 border-2 border-black rounded-[36px] space-y-3.5 bg-[#DC2626]">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-display font-extrabold tracking-wide pop-text">
            2. Grid & Slice Controls
          </h2>
          <span className="text-xs font-mono font-extrabold tabular-nums pop-label">
            {activeCellCount} cells
          </span>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#991B1B] border-2 border-black">
          <button
            type="button"
            onClick={() =>
              onGridConfigChange({ ...gridConfig, mode: 'count' })
            }
            className={`py-1.5 px-2 text-xs font-extrabold rounded-full border-[3px] transition-colors whitespace-nowrap text-black ${
              gridConfig.mode === 'count'
                ? 'bg-[#38BDF8] border-[#FFFA00]'
                : 'bg-[#FB923C] border-[#00EBFF] hover:brightness-105'
            }`}
          >
            Cols & Rows
          </button>
          <button
            type="button"
            onClick={() =>
              onGridConfigChange({ ...gridConfig, mode: 'cell-size' })
            }
            className={`py-1.5 px-2 text-xs font-extrabold rounded-full border-[3px] transition-colors whitespace-nowrap text-black ${
              gridConfig.mode === 'cell-size'
                ? 'bg-[#38BDF8] border-[#FFFA00]'
                : 'bg-[#FB923C] border-[#00EBFF] hover:brightness-105'
            }`}
          >
            Pixel Size
          </button>
        </div>

        {gridConfig.mode === 'count' ? (
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="block text-xs pop-label mb-1">Columns</span>
              <input
                type="number"
                min={1}
                max={64}
                value={gridConfig.cols}
                onChange={(e) => updateNum('cols', Number(e.target.value), 1)}
                className="w-full px-3 py-1.5 rounded-full bg-[#890000] border-2 border-black text-[#d8ff00] font-['Outfit',sans-serif] font-extrabold text-[29px] tabular-nums text-center shadow-[2px_2px_0_#ffffff] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="block text-xs pop-label mb-1">Rows</span>
              <input
                type="number"
                min={1}
                max={64}
                value={gridConfig.rows}
                onChange={(e) => updateNum('rows', Number(e.target.value), 1)}
                className="w-full px-3 py-1.5 rounded-full bg-[#880000] border-2 border-black text-[#deff00] font-['Outfit',sans-serif] font-extrabold text-[29px] tabular-nums text-center shadow-[2px_2px_0_#ffffff] focus:outline-none"
              />
            </label>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="block text-xs pop-label mb-1">Cell Width</span>
              <input
                type="number"
                min={4}
                max={2048}
                value={gridConfig.cellWidth}
                onChange={(e) =>
                  updateNum('cellWidth', Number(e.target.value), 4)
                }
                className="w-full px-3 py-1.5 rounded-full bg-white border-2 border-black text-black font-mono font-extrabold text-sm tabular-nums text-center shadow-[2px_2px_0_#ffffff] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="block text-xs pop-label mb-1">Cell Height</span>
              <input
                type="number"
                min={4}
                max={2048}
                value={gridConfig.cellHeight}
                onChange={(e) =>
                  updateNum('cellHeight', Number(e.target.value), 4)
                }
                className="w-full px-3 py-1.5 rounded-full bg-white border-2 border-black text-black font-mono font-extrabold text-sm tabular-nums text-center shadow-[2px_2px_0_#ffffff] focus:outline-none"
              />
            </label>
          </div>
        )}

        {/* Offset & Spacing */}
        <div className="grid grid-cols-2 gap-2.5">
          <label className="block">
            <span className="block text-xs pop-label mb-1">Offset X / Y</span>
            <div className="flex gap-1.5">
              <input
                type="number"
                min={0}
                value={gridConfig.offsetX}
                onChange={(e) => updateNum('offsetX', Number(e.target.value), 0)}
                className="w-1/2 px-2.5 py-1 rounded-full bg-[#ff9300] border-2 border-black text-black font-['Outfit',sans-serif] font-bold text-xs tabular-nums text-center focus:outline-none"
              />
              <input
                type="number"
                min={0}
                value={gridConfig.offsetY}
                onChange={(e) => updateNum('offsetY', Number(e.target.value), 0)}
                className="w-1/2 px-2.5 py-1 rounded-full bg-[#ffa900] border-2 border-black text-black font-['Outfit',sans-serif] font-bold text-xs tabular-nums text-center focus:outline-none"
              />
            </div>
          </label>
          <label className="block">
            <span className="block text-xs pop-label mb-1">Gap X / Y</span>
            <div className="flex gap-1.5">
              <input
                type="number"
                min={0}
                value={gridConfig.spacingX}
                onChange={(e) => updateNum('spacingX', Number(e.target.value), 0)}
                className="w-1/2 px-2.5 py-1 rounded-full bg-[#ffa100] border-2 border-black text-black font-['Outfit',sans-serif] font-bold text-xs tabular-nums text-center focus:outline-none"
              />
              <input
                type="number"
                min={0}
                value={gridConfig.spacingY}
                onChange={(e) => updateNum('spacingY', Number(e.target.value), 0)}
                className="w-1/2 px-2.5 py-1 rounded-full bg-[#ffb000] border-2 border-black text-black font-['Outfit',sans-serif] font-bold text-xs tabular-nums text-center focus:outline-none"
              />
            </div>
          </label>
        </div>

        {/* Checkboxes */}
        <div className="space-y-2 pt-0.5">
          <label className="flex items-center justify-between gap-2 text-xs pop-label cursor-pointer">
            <span className="text-[16px]">Skip empty cells</span>
            <input
              type="checkbox"
              checked={gridConfig.skipEmpty}
              onChange={(e) =>
                onGridConfigChange({ ...gridConfig, skipEmpty: e.target.checked })
              }
              className="w-4 h-4 accent-black rounded-full cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-xs pop-label cursor-pointer">
            <span className="text-[15px]">Trim transparent edges on cut</span>
            <input
              type="checkbox"
              checked={trimBounds}
              onChange={(e) => onTrimBoundsChange(e.target.checked)}
              className="w-4 h-4 accent-black rounded-full cursor-pointer"
            />
          </label>
        </div>

        {/* Primary Slice Actions */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={!hasImage}
            onClick={onSliceGrid}
            title="Slice Grid into Sprites (Shortcut: S)"
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#38BDF8] hover:brightness-105 disabled:opacity-40 border-[4px] border-[#FFFA00] text-black text-xs font-extrabold transition-all"
          >
            <Scissors className="w-4 h-4" />
            <span>Slice Grid into Sprites</span>
            <kbd className="px-1.5 py-0.5 rounded-full bg-white border border-black text-[17px] font-['Outfit',sans-serif] font-extrabold text-black leading-none">
              S
            </kbd>
          </button>

          <button
            type="button"
            disabled={!hasImage}
            onClick={onAutoDetectIslands}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-full bg-[#C084FC] hover:brightness-105 border-[4px] border-[#3EFF00] disabled:opacity-40 text-black text-xs font-extrabold transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 [&_path]:text-[16px]" />
            Auto-Detect Loose Sprites
          </button>
        </div>
      </div>

      {/* Background Remover Section */}
      <div className="p-4 border-2 border-black rounded-[36px] space-y-3.5 bg-[#EF4444]">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-display font-extrabold tracking-wide pop-text">
            3. Remove Background
          </h2>
          <button
            type="button"
            onClick={() =>
              onBgConfigChange({ ...bgConfig, enabled: !bgConfig.enabled })
            }
            className={`px-3.5 py-1 rounded-full border-[4px] text-xs font-extrabold transition-colors text-black ${
              bgConfig.enabled
                ? 'bg-[#34D399] border-[#FFFA00]'
                : 'bg-[#FB923C] border-[#00EBFF] hover:brightness-105'
            }`}
          >
            {bgConfig.enabled ? 'Active' : 'Off'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label className="relative flex items-center gap-2 flex-1 px-2.5 py-1.5 rounded-full bg-white border-2 border-black pop-btn-shadow cursor-pointer">
            <span
              className="w-5 h-5 rounded-full border-2 border-black shrink-0"
              style={{ backgroundColor: rgbToHex(bgConfig.targetColor) }}
            />
            <span className="text-xs font-mono font-extrabold text-black uppercase">
              {rgbToHex(bgConfig.targetColor)}
            </span>
            <input
              type="color"
              value={rgbToHex(bgConfig.targetColor)}
              onChange={(e) =>
                onBgConfigChange({
                  ...bgConfig,
                  enabled: true,
                  targetColor: hexToRgb(e.target.value),
                })
              }
              className="sr-only"
            />
          </label>

          <button
            type="button"
            onClick={() => onToolChange('eyedropper')}
            title="Pick background color from canvas"
            className={`p-2 rounded-full border-[4px] transition-colors text-black ${
              tool === 'eyedropper'
                ? 'bg-[#34D399] border-[#FFFA00]'
                : 'bg-[#38BDF8] border-[#FF00AA] hover:brightness-105'
            }`}
          >
            <Pipette className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={!hasImage}
            onClick={onAutoDetectBgColor}
            title="Auto-detect corner background color"
            className="px-3 py-1.5 rounded-full bg-[#34D399] hover:brightness-105 border-[4px] border-[#00EBFF] text-xs font-extrabold text-black transition-colors"
          >
            Auto
          </button>
        </div>

        <label className="block">
          <div className="flex justify-between text-xs mb-1">
            <span className="pop-label">Color Tolerance</span>
            <span className="font-mono font-extrabold tabular-nums pop-label">
              {bgConfig.tolerance}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={120}
            value={bgConfig.tolerance}
            onChange={(e) =>
              onBgConfigChange({
                ...bgConfig,
                enabled: true,
                tolerance: Number(e.target.value),
              })
            }
            className="w-full accent-black cursor-pointer"
          />
        </label>

        <label className="block">
          <div className="flex justify-between text-xs mb-1">
            <span className="pop-label">Edge Softness</span>
            <span className="font-mono font-extrabold tabular-nums pop-label">
              {bgConfig.feather} px
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={3}
            step={1}
            value={bgConfig.feather}
            onChange={(e) =>
              onBgConfigChange({
                ...bgConfig,
                feather: Number(e.target.value),
              })
            }
            className="w-full accent-black cursor-pointer"
          />
        </label>

        <label className="flex items-center justify-between gap-2 text-xs pop-label cursor-pointer">
          <span>Keep inner matching colors</span>
          <input
            type="checkbox"
            checked={bgConfig.contiguous}
            onChange={(e) =>
              onBgConfigChange({
                ...bgConfig,
                contiguous: e.target.checked,
              })
            }
            className="w-4 h-4 accent-black rounded-full cursor-pointer"
          />
        </label>

        {bgConfig.enabled && (
          <button
            type="button"
            onClick={onResetBgSamples}
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-[#FB923C] hover:brightness-105 border-[4px] border-[#00EBFF] text-xs font-extrabold text-black transition-colors"
          >
            {bgConfig.samplePoints.length > 0 ? (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Background Removal
              </>
            ) : (
              <>
                <Eraser className="w-3.5 h-3.5" />
                Turn Off Transparency Key
              </>
            )}
          </button>
        )}
      </div>
    </aside>
  );
};
