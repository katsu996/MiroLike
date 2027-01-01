import type { BoardItem, Bounds, ConnectorEnd, Point } from "./types";

export function uid(): string {
  return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function normalizeRect(a: Point, b: Point): Bounds {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

export function boundsUnion(a: Bounds, b: Bounds): Bounds {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

export function boundsIntersect(a: Bounds, b: Bounds): boolean {
  return (
    a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height
  );
}

export function pointInBounds(p: Point, b: Bounds, pad = 0): boolean {
  return (
    p.x >= b.x - pad &&
    p.x <= b.x + b.width + pad &&
    p.y >= b.y - pad &&
    p.y <= b.y + b.height + pad
  );
}

/** Resolve the world position of a connector endpoint (attached or free). */
export function getEndPoint(end: ConnectorEnd, byId: Map<string, BoardItem>): Point {
  if (end.itemId) {
    const it = byId.get(end.itemId);
    if (it && it.type !== "connector") {
      return {
        x: it.x + (end.nx ?? 0.5) * it.width,
        y: it.y + (end.ny ?? 0.5) * it.height,
      };
    }
  }
  return { x: end.x, y: end.y };
}

export function getItemBounds(item: BoardItem, byId: Map<string, BoardItem>): Bounds {
  if (item.type === "connector") {
    const p1 = getEndPoint(item.from, byId);
    const p2 = getEndPoint(item.to, byId);
    return normalizeRect(p1, p2);
  }
  return {
    x: item.x,
    y: item.y,
    width: Math.max(item.width, 1),
    height: Math.max(item.height, 1),
  };
}

export function getItemsBounds(items: BoardItem[], byId: Map<string, BoardItem>): Bounds | null {
  let acc: Bounds | null = null;
  for (const it of items) {
    const b = getItemBounds(it, byId);
    acc = acc ? boundsUnion(acc, b) : b;
  }
  return acc;
}

/** Smoothed SVG path for a freehand stroke. */
export function penPath(points: Point[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x} ${p.y} L ${p.x + 0.01} ${p.y}`;
  }
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i].x + points[i + 1].x) / 2;
    const my = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x} ${points[i].y} ${mx} ${my}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

/** Filled triangle path for an arrowhead pointing at `tip`, coming from `from`. */
export function arrowHeadPath(tip: Point, from: Point, size: number): string {
  const ang = Math.atan2(tip.y - from.y, tip.x - from.x);
  const spread = 0.45;
  const p1 = {
    x: tip.x - size * Math.cos(ang - spread),
    y: tip.y - size * Math.sin(ang - spread),
  };
  const p2 = {
    x: tip.x - size * Math.cos(ang + spread),
    y: tip.y - size * Math.sin(ang + spread),
  };
  return `M ${tip.x} ${tip.y} L ${p1.x} ${p1.y} L ${p2.x} ${p2.y} Z`;
}

export function translateItem(item: BoardItem, dx: number, dy: number): BoardItem {
  if (item.type === "connector") {
    const move = (end: ConnectorEnd): ConnectorEnd =>
      end.itemId ? end : { ...end, x: end.x + dx, y: end.y + dy };
    return { ...item, from: move(item.from), to: move(item.to) };
  }
  return { ...item, x: item.x + dx, y: item.y + dy };
}

/** Scale an item that lived inside `ob` so it fits the same relative spot in `nb`. */
export function scaleItem(item: BoardItem, ob: Bounds, nb: Bounds): BoardItem {
  const sx = ob.width < 0.5 ? 1 : nb.width / ob.width;
  const sy = ob.height < 0.5 ? 1 : nb.height / ob.height;
  const tx = (v: number) => nb.x + (v - ob.x) * sx;
  const ty = (v: number) => nb.y + (v - ob.y) * sy;

  switch (item.type) {
    case "connector": {
      const scaleEnd = (end: ConnectorEnd): ConnectorEnd =>
        end.itemId ? end : { ...end, x: tx(end.x), y: ty(end.y) };
      return { ...item, from: scaleEnd(item.from), to: scaleEnd(item.to) };
    }
    case "pen":
      return {
        ...item,
        x: tx(item.x),
        y: ty(item.y),
        width: Math.max(item.width * sx, 1),
        height: Math.max(item.height * sy, 1),
        points: item.points.map((p) => ({ x: p.x * sx, y: p.y * sy })),
      };
    case "sticky":
    case "text":
      return {
        ...item,
        x: tx(item.x),
        y: ty(item.y),
        width: Math.max(item.width * sx, 8),
        height: Math.max(item.height * sy, 8),
        fontSize: clamp(item.fontSize * (sy === 1 ? sx : sy), 6, 400),
      };
    case "shape":
      return {
        ...item,
        x: tx(item.x),
        y: ty(item.y),
        width: Math.max(item.width * sx, 8),
        height: Math.max(item.height * sy, 8),
      };
  }
}

/** Duplicate items with fresh ids, remapping connector attachments inside the set. */
export function cloneWithNewIds(
  src: BoardItem[],
  byId: Map<string, BoardItem>,
  offset: number,
): BoardItem[] {
  const idMap = new Map<string, string>();
  for (const it of src) idMap.set(it.id, uid());
  return src.map((it) => {
    const id = idMap.get(it.id)!;
    if (it.type === "connector") {
      const fix = (end: ConnectorEnd): ConnectorEnd => {
        if (end.itemId && idMap.has(end.itemId)) {
          return { ...end, itemId: idMap.get(end.itemId)! };
        }
        const p = getEndPoint(end, byId);
        return { x: p.x + offset, y: p.y + offset };
      };
      return { ...it, id, from: fix(it.from), to: fix(it.to) };
    }
    return { ...it, id, x: it.x + offset, y: it.y + offset };
  });
}

/** Remove items, converting connector endpoints attached to removed items into free points. */
export function removeItems(
  items: BoardItem[],
  removed: Set<string>,
  byId: Map<string, BoardItem>,
): BoardItem[] {
  return items
    .filter((it) => !removed.has(it.id))
    .map((it) => {
      if (it.type !== "connector") return it;
      const fix = (end: ConnectorEnd): ConnectorEnd => {
        if (end.itemId && removed.has(end.itemId)) {
          const p = getEndPoint(end, byId);
          return { x: p.x, y: p.y };
        }
        return end;
      };
      return { ...it, from: fix(it.from), to: fix(it.to) };
    });
}
