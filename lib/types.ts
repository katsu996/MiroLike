export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Camera {
  x: number;
  y: number;
  z: number;
}

export type ShapeKind = "rect" | "round" | "ellipse" | "diamond" | "triangle" | "parallelogram";

export type Arrowhead = "none" | "end" | "both";

export interface StickyItem {
  id: string;
  type: "sticky";
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fill: string;
  fontSize: number;
}

export interface ShapeItem {
  id: string;
  type: "shape";
  shape: ShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  fontSize: number;
}

export interface TextItem {
  id: string;
  type: "text";
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  color: string;
  fontSize: number;
}

export interface PenItem {
  id: string;
  type: "pen";
  x: number;
  y: number;
  width: number;
  height: number;
  /** Points relative to (x, y). While a stroke is being drawn, x/y are 0 and points are absolute. */
  points: Point[];
  stroke: string;
  strokeWidth: number;
}

export interface ConnectorEnd {
  x: number;
  y: number;
  /** When attached to an item, position is derived from the item bounds via (nx, ny). */
  itemId?: string;
  nx?: number;
  ny?: number;
}

export interface ConnectorItem {
  id: string;
  type: "connector";
  from: ConnectorEnd;
  to: ConnectorEnd;
  stroke: string;
  strokeWidth: number;
  arrow: Arrowhead;
}

export type BoardItem = StickyItem | ShapeItem | TextItem | PenItem | ConnectorItem;

export interface BoardMeta {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface BoardData extends BoardMeta {
  items: BoardItem[];
}

export type Tool = "select" | "hand" | "sticky" | "shape" | "text" | "pen" | "connector";
