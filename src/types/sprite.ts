export type WorkspaceView = 'slicer' | 'gif-to-sheet' | 'animator';

export type SliceTool = 'grid' | 'freehand-lasso' | 'freehand-poly' | 'eyedropper' | 'pan';

export type BackdropStyle = 'checker-dark' | 'checker-light' | 'solid-dark' | 'solid-light';

export type GridMode = 'count' | 'cell-size';

export interface GridConfig {
  mode: GridMode;
  cols: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  offsetX: number;
  offsetY: number;
  spacingX: number;
  spacingY: number;
  skipEmpty: boolean;
}

export interface BgRemovalConfig {
  enabled: boolean;
  targetColor: [number, number, number];
  tolerance: number; // 0 - 140
  contiguous: boolean; // Flood fill from borders / sample points vs global color key
  feather: number; // 0 - 2 px edge alpha fade
  samplePoints: Point[]; // Clicked points when contiguous mode is used (plus image edges option)
  autoRemoveEdges: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export interface SpriteFrame {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  sourceRect: { x: number; y: number; w: number; h: number };
  cutType: 'grid' | 'freehand' | 'auto' | 'gif';
  delayMs: number;
  included: boolean;
}

export interface GridCell {
  index: number;
  row: number;
  col: number;
  x: number;
  y: number;
  width: number;
  height: number;
  excluded: boolean;
}

export interface DecodedGifData {
  fileName: string;
  width: number;
  height: number;
  frames: SpriteFrame[];
}
