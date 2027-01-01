"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  Arrowhead,
  BoardItem,
  Bounds,
  Camera,
  ConnectorEnd,
  ConnectorItem,
  PenItem,
  Point,
  ShapeItem,
  ShapeKind,
  StickyItem,
  TextItem,
  Tool,
} from "@/lib/types";
import {
  ARROWHEADS,
  DEFAULTS,
  FILL_COLORS,
  FONT_SIZES,
  MAX_ZOOM,
  MIN_ZOOM,
  SHAPE_KINDS,
  STROKE_COLORS,
  STROKE_WIDTHS,
} from "@/lib/constants";
import {
  clamp,
  cloneWithNewIds,
  dist,
  getEndPoint,
  getItemBounds,
  getItemsBounds,
  midpoint,
  normalizeRect,
  pointInBounds,
  removeItems,
  scaleItem,
  translateItem,
  uid,
  boundsIntersect,
} from "@/lib/utils";
import { loadBoard, loadCamera, saveBoard, saveCamera } from "@/lib/storage";
import ItemView from "./ItemView";
import {
  IconArrowStyle,
  IconBack,
  IconBackZ,
  IconBoard,
  IconConnector,
  IconCopy,
  IconCursor,
  IconFit,
  IconFront,
  IconHand,
  IconMinus,
  IconPen,
  IconPlus,
  IconRedo,
  IconShapeKind,
  IconShapes,
  IconSticky,
  IconText,
  IconTrash,
  IconUndo,
} from "./Icons";

const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
type Handle = (typeof HANDLES)[number];

type DragState =
  | { mode: "pan"; startScreen: Point; startCam: Camera }
  | {
      mode: "move";
      startWorld: Point;
      orig: BoardItem[];
      ids: Set<string>;
      clickedId: string;
      shift: boolean;
      moved: boolean;
      doubleTap: boolean;
    }
  | { mode: "marquee"; startWorld: Point; additive: string[] }
  | {
      mode: "resize";
      handle: Handle;
      startWorld: Point;
      origBounds: Bounds;
      orig: BoardItem[];
      ids: Set<string>;
    }
  | { mode: "endpoint"; id: string; which: "from" | "to" }
  | { mode: "draw-shape"; id: string; startWorld: Point }
  | { mode: "pen"; id: string }
  | { mode: "connector"; id: string; startWorld: Point };

interface StyleDefaults {
  stickyFill: string;
  shapeKind: ShapeKind;
  penStroke: string;
  penWidth: number;
  connectorArrow: Arrowhead;
}

function isEditableTarget(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest("input, textarea, [contenteditable]");
}

function getItemText(it: BoardItem): string {
  return it.type === "sticky" || it.type === "shape" || it.type === "text" ? it.text : "";
}

function nextFontSize(current: number, dir: 1 | -1): number {
  if (dir === 1) {
    for (const s of FONT_SIZES) if (s > current) return s;
    return FONT_SIZES[FONT_SIZES.length - 1];
  }
  for (let i = FONT_SIZES.length - 1; i >= 0; i--) {
    if (FONT_SIZES[i] < current) return FONT_SIZES[i];
  }
  return FONT_SIZES[0];
}

function computeResizedBounds(ob: Bounds, handle: Handle, dx: number, dy: number): Bounds {
  const MIN = 12;
  let x1 = ob.x;
  let y1 = ob.y;
  let x2 = ob.x + ob.width;
  let y2 = ob.y + ob.height;
  if (handle.includes("w")) x1 = Math.min(x1 + dx, x2 - MIN);
  if (handle.includes("e")) x2 = Math.max(x2 + dx, x1 + MIN);
  if (handle.includes("n")) y1 = Math.min(y1 + dy, y2 - MIN);
  if (handle.includes("s")) y2 = Math.max(y2 + dy, y1 + MIN);
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

/* ---------- text editing overlay ---------- */

function EditOverlay({
  item,
  onCommit,
  onHeightChange,
}: {
  item: StickyItem | ShapeItem | TextItem;
  onCommit: (id: string, text: string) => void;
  onHeightChange: (id: string, height: number) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const committed = useRef(false);

  const autosize = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
    if (item.type === "text") {
      const wanted = Math.max(el.scrollHeight + 8, item.fontSize * 1.4);
      if (Math.abs(wanted - item.height) > 1) onHeightChange(item.id, wanted);
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [item.id, item.type, item.fontSize, item.height]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.select();
    autosize();
    // oxlint-disable-next-line react/exhaustive-deps
  }, []);

  const commit = () => {
    if (committed.current) return;
    committed.current = true;
    onCommit(item.id, ref.current?.value ?? "");
  };

  const isPlainText = item.type === "text";
  const color = item.type === "text" ? item.color : "#1B1F24";

  return (
    <foreignObject
      x={item.x}
      y={item.y}
      width={item.width}
      height={Math.max(item.height, 8)}
      style={{ overflow: "visible" }}
    >
      <div
        className={`edit-wrap${isPlainText ? " align-left" : ""}`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <textarea
          ref={ref}
          className="edit-textarea"
          defaultValue={item.text}
          style={{
            fontSize: item.fontSize,
            color,
            textAlign: isPlainText ? "left" : "center",
          }}
          onInput={autosize}
          onBlur={commit}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") {
              e.preventDefault();
              ref.current?.blur();
            }
          }}
        />
      </div>
    </foreignObject>
  );
}

/* ---------- main component ---------- */

function useAutosave(save: (() => void) | null) {
  useLayoutEffect(() => {
    if (!save) return;
    const timer = setTimeout(save, 400);
    window.addEventListener("pagehide", save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", save);
    };
  }, [save]);
}

export default function Whiteboard({
  boardId,
  ref,
}: {
  boardId: string;
  ref: React.Ref<() => void>;
}) {
  const [savedBoard, setSavedBoard] = useState(() => {
    const data = loadBoard(boardId);
    return data?.id === boardId ? data : null;
  });
  const [name, setName] = useState(savedBoard?.name ?? "");
  const [items, setItems] = useState<BoardItem[]>(savedBoard?.items ?? []);
  const [camera, setCamera] = useState<Camera>(() => loadCamera(boardId) ?? { x: 0, y: 0, z: 1 });
  const [savedCamera, setSavedCamera] = useState(camera);
  const [tool, setTool] = useState<Tool>("select");
  const [selection, setSelection] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [marquee, setMarquee] = useState<{ a: Point; b: Point } | null>(null);
  const [panning, setPanning] = useState(false);
  const [defaults, setDefaults] = useState<StyleDefaults>({
    stickyFill: DEFAULTS.stickyFill,
    shapeKind: DEFAULTS.shapeKind,
    penStroke: DEFAULTS.penStroke,
    penWidth: DEFAULTS.penWidth,
    connectorArrow: DEFAULTS.connectorArrow,
  });
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });

  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const pointersRef = useRef<Map<number, Point>>(new Map());
  const pinchRef = useRef<{ dist: number; z: number; cam: Camera; mid: Point } | null>(null);
  const undoStack = useRef<BoardItem[][]>([]);
  const redoStack = useRef<BoardItem[][]>([]);
  const itemsRef = useRef<BoardItem[]>(items);
  const cameraRef = useRef(camera);
  const selectionRef = useRef(selection);
  const clipboardRef = useRef<BoardItem[] | null>(null);
  const spaceDownRef = useRef(false);
  const lastTapRef = useRef<{
    id: string;
    time: number;
    pointerType: string;
    point: Point;
  } | null>(null);
  const lastNudgeRef = useRef(0);

  useLayoutEffect(() => {
    itemsRef.current = items;
    cameraRef.current = camera;
    selectionRef.current = selection;
  }, [items, camera, selection]);

  const byId = useMemo(() => {
    const m = new Map<string, BoardItem>();
    for (const it of items) m.set(it.id, it);
    return m;
  }, [items]);

  /* ---------- autosave ---------- */

  const saved = !savedBoard || (savedBoard.name === name && savedBoard.items === items);
  const cameraSaved = !savedBoard || camera === savedCamera;
  const persistBoard = useCallback(() => {
    if (!savedBoard || saved) return;
    const board = { ...savedBoard, name, items, updatedAt: Date.now() };
    saveBoard(board);
    setSavedBoard(board);
  }, [savedBoard, saved, name, items]);
  const persistCamera = useCallback(() => {
    if (cameraSaved) return;
    saveCamera(boardId, camera);
    setSavedCamera(camera);
  }, [boardId, camera, cameraSaved]);
  useAutosave(saved ? null : persistBoard);
  useAutosave(cameraSaved ? null : persistCamera);
  useImperativeHandle(
    ref,
    () => () => {
      persistBoard();
      persistCamera();
    },
    [persistBoard, persistCamera],
  );

  /* ---------- history ---------- */

  const syncHistory = useCallback(() => {
    setHistory({ canUndo: undoStack.current.length > 0, canRedo: redoStack.current.length > 0 });
  }, []);

  const pushHistory = useCallback(() => {
    undoStack.current.push(structuredClone(itemsRef.current));
    if (undoStack.current.length > 100) undoStack.current.shift();
    redoStack.current = [];
    syncHistory();
  }, [syncHistory]);

  const popHistoryNoop = useCallback(() => {
    undoStack.current.pop();
    syncHistory();
  }, [syncHistory]);

  const applySnapshot = useCallback((snapshot: BoardItem[]) => {
    setItems(snapshot);
    setSelection((sel) => sel.filter((id) => snapshot.some((i) => i.id === id)));
    setEditingId(null);
  }, []);

  const undo = useCallback(() => {
    const prev = undoStack.current.pop();
    if (!prev) return;
    redoStack.current.push(structuredClone(itemsRef.current));
    applySnapshot(prev);
    syncHistory();
  }, [applySnapshot, syncHistory]);

  const redo = useCallback(() => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(structuredClone(itemsRef.current));
    applySnapshot(next);
    syncHistory();
  }, [applySnapshot, syncHistory]);

  /* ---------- coordinates ---------- */

  const screenPoint = (e: { clientX: number; clientY: number }): Point => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const toWorld = useCallback((p: Point): Point => {
    const cam = cameraRef.current;
    return { x: (p.x - cam.x) / cam.z, y: (p.y - cam.y) / cam.z };
  }, []);

  const zoomAt = useCallback((screen: Point, newZ: number) => {
    const cam = cameraRef.current;
    const z = clamp(newZ, MIN_ZOOM, MAX_ZOOM);
    const wx = (screen.x - cam.x) / cam.z;
    const wy = (screen.y - cam.y) / cam.z;
    setCamera({ x: screen.x - wx * z, y: screen.y - wy * z, z });
  }, []);

  const zoomAtCenter = useCallback(
    (factorOrZ: number, absolute = false) => {
      const svg = svgRef.current;
      if (!svg) return;
      const r = svg.getBoundingClientRect();
      const center = { x: r.width / 2, y: r.height / 2 };
      zoomAt(center, absolute ? factorOrZ : cameraRef.current.z * factorOrZ);
    },
    [zoomAt],
  );

  const fitView = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const its = itemsRef.current;
    const map = new Map(its.map((it) => [it.id, it]));
    const b = getItemsBounds(its, map);
    const r = svg.getBoundingClientRect();
    if (!b) {
      setCamera({ x: r.width / 2, y: r.height / 2, z: 1 });
      return;
    }
    const z = clamp(
      Math.min((r.width - 120) / Math.max(b.width, 1), (r.height - 160) / Math.max(b.height, 1)),
      MIN_ZOOM,
      1.5,
    );
    setCamera({
      x: r.width / 2 - (b.x + b.width / 2) * z,
      y: r.height / 2 - (b.y + b.height / 2) * z,
      z,
    });
  }, []);

  /* ---------- selection helpers ---------- */

  const selectionBounds = useMemo((): Bounds | null => {
    if (selection.length === 0) return null;
    const sel = items.filter((it) => selection.includes(it.id));
    return getItemsBounds(sel, byId);
  }, [selection, items, byId]);

  const selectedItems = useMemo(
    () => items.filter((it) => selection.includes(it.id)),
    [items, selection],
  );

  const singleConnector =
    selectedItems.length === 1 && selectedItems[0].type === "connector"
      ? (selectedItems[0] as ConnectorItem)
      : null;

  /* ---------- item creation ---------- */

  const snapEndpoint = useCallback((wp: Point, currentItems: BoardItem[]): ConnectorEnd => {
    const pad = 8 / cameraRef.current.z;
    for (let i = currentItems.length - 1; i >= 0; i--) {
      const it = currentItems[i];
      if (it.type !== "sticky" && it.type !== "shape" && it.type !== "text") continue;
      const b = { x: it.x, y: it.y, width: it.width, height: it.height };
      if (!pointInBounds(wp, b, pad)) continue;
      let nx = clamp((wp.x - b.x) / Math.max(b.width, 1), 0, 1);
      let ny = clamp((wp.y - b.y) / Math.max(b.height, 1), 0, 1);
      const dl = nx;
      const dr = 1 - nx;
      const dt = ny;
      const db = 1 - ny;
      const m = Math.min(dl, dr, dt, db);
      if (m === dl) nx = 0;
      else if (m === dr) nx = 1;
      else if (m === dt) ny = 0;
      else ny = 1;
      return { x: wp.x, y: wp.y, itemId: it.id, nx, ny };
    }
    return { x: wp.x, y: wp.y };
  }, []);

  const startEditing = useCallback((id: string) => {
    const it = itemsRef.current.find((i) => i.id === id);
    if (!it || (it.type !== "sticky" && it.type !== "shape" && it.type !== "text")) return;
    setSelection([id]);
    setEditingId(id);
  }, []);

  const finishEdit = useCallback(
    (id: string, text: string) => {
      setEditingId(null);
      const it = itemsRef.current.find((i) => i.id === id);
      if (!it) return;
      if (it.type === "text" && !text.trim()) {
        setItems((prev) => prev.filter((i) => i.id !== id));
        setSelection((sel) => sel.filter((s) => s !== id));
        return;
      }
      if (getItemText(it) === text) return;
      pushHistory();
      setItems((prev) =>
        prev.map((i) =>
          i.id === id && (i.type === "sticky" || i.type === "shape" || i.type === "text")
            ? { ...i, text }
            : i,
        ),
      );
    },
    [pushHistory],
  );

  const editHeightChange = useCallback((id: string, height: number) => {
    setItems((prev) => prev.map((i) => (i.id === id && i.type === "text" ? { ...i, height } : i)));
  }, []);

  /* ---------- bulk operations ---------- */

  const deleteSelection = useCallback(() => {
    const sel = selectionRef.current;
    if (sel.length === 0) return;
    pushHistory();
    const map = new Map(itemsRef.current.map((it) => [it.id, it]));
    setItems(removeItems(itemsRef.current, new Set(sel), map));
    setSelection([]);
    setEditingId(null);
  }, [pushHistory]);

  const duplicateSelection = useCallback(() => {
    const sel = selectionRef.current;
    if (sel.length === 0) return;
    pushHistory();
    const map = new Map(itemsRef.current.map((it) => [it.id, it]));
    const src = itemsRef.current.filter((it) => sel.includes(it.id));
    const copies = cloneWithNewIds(src, map, 24);
    setItems((prev) => [...prev, ...copies]);
    setSelection(copies.map((c) => c.id));
  }, [pushHistory]);

  const copySelection = useCallback(() => {
    const sel = selectionRef.current;
    if (sel.length === 0) return;
    clipboardRef.current = structuredClone(itemsRef.current.filter((it) => sel.includes(it.id)));
  }, []);

  const paste = useCallback(() => {
    const clip = clipboardRef.current;
    if (!clip || clip.length === 0) return;
    pushHistory();
    const map = new Map(itemsRef.current.map((it) => [it.id, it]));
    for (const c of clip) map.set(c.id, c);
    const copies = cloneWithNewIds(clip, map, 24);
    setItems((prev) => [...prev, ...copies]);
    setSelection(copies.map((c) => c.id));
  }, [pushHistory]);

  const reorderSelection = useCallback(
    (toFront: boolean) => {
      const sel = new Set(selectionRef.current);
      if (sel.size === 0) return;
      pushHistory();
      setItems((prev) => {
        const selected = prev.filter((it) => sel.has(it.id));
        const rest = prev.filter((it) => !sel.has(it.id));
        return toFront ? [...rest, ...selected] : [...selected, ...rest];
      });
    },
    [pushHistory],
  );

  const applyStyle = useCallback(
    (patch: (it: BoardItem) => BoardItem) => {
      const sel = new Set(selectionRef.current);
      if (sel.size === 0) return;
      pushHistory();
      setItems((prev) => prev.map((it) => (sel.has(it.id) ? patch(it) : it)));
    },
    [pushHistory],
  );

  const nudgeSelection = useCallback(
    (dx: number, dy: number) => {
      if (selectionRef.current.length === 0) return;
      const now = Date.now();
      if (now - lastNudgeRef.current > 600) pushHistory();
      lastNudgeRef.current = now;
      const sel = new Set(selectionRef.current);
      setItems((prev) => prev.map((it) => (sel.has(it.id) ? translateItem(it, dx, dy) : it)));
    },
    [pushHistory],
  );

  /* ---------- gesture finalization ---------- */

  const finishGesture = useCallback(() => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setPanning(false);

    switch (drag.mode) {
      case "marquee":
        setMarquee(null);
        break;
      case "move":
        if (!drag.moved) {
          popHistoryNoop();
          if (!drag.shift) setSelection([drag.clickedId]);
        }
        break;
      case "draw-shape": {
        setItems((prev) =>
          prev.map((it) => {
            if (it.id !== drag.id || it.type !== "shape") return it;
            if (it.width < 8 && it.height < 8) {
              return {
                ...it,
                x: drag.startWorld.x - DEFAULTS.shapeWidth / 2,
                y: drag.startWorld.y - DEFAULTS.shapeHeight / 2,
                width: DEFAULTS.shapeWidth,
                height: DEFAULTS.shapeHeight,
              };
            }
            return it;
          }),
        );
        setSelection([drag.id]);
        setTool("select");
        break;
      }
      case "pen": {
        setItems((prev) =>
          prev.map((it) => {
            if (it.id !== drag.id || it.type !== "pen") return it;
            const xs = it.points.map((p) => p.x);
            const ys = it.points.map((p) => p.y);
            const minX = Math.min(...xs);
            const minY = Math.min(...ys);
            return {
              ...it,
              x: minX,
              y: minY,
              width: Math.max(Math.max(...xs) - minX, 1),
              height: Math.max(Math.max(...ys) - minY, 1),
              points: it.points.map((p) => ({ x: p.x - minX, y: p.y - minY })),
            };
          }),
        );
        break;
      }
      case "connector": {
        const it = itemsRef.current.find((i) => i.id === drag.id);
        if (it && it.type === "connector") {
          const map = new Map(itemsRef.current.map((i) => [i.id, i]));
          const p1 = getEndPoint(it.from, map);
          const p2 = getEndPoint(it.to, map);
          if (dist(p1, p2) < 4) {
            setItems((prev) => prev.filter((i) => i.id !== drag.id));
            popHistoryNoop();
          } else {
            setSelection([drag.id]);
            setTool("select");
          }
        }
        break;
      }
      default:
        break;
    }
  }, [popHistoryNoop]);

  /* ---------- pointer handlers ---------- */

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 2) return;
    // Pointer events cover mouse, pen and touch. Prevent browser focus changes
    // before mounting a new editor, then focus the drawing surface explicitly.
    e.preventDefault();
    if (editingId && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const svg = svgRef.current!;
    svg.focus({ preventScroll: true });
    const previousTap = lastTapRef.current;
    lastTapRef.current = null;
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      // The pointer may already be released (e.g. very short taps).
    }
    const sp = screenPoint(e);
    pointersRef.current.set(e.pointerId, sp);

    if (pointersRef.current.size === 2) {
      finishGesture();
      const pts = [...pointersRef.current.values()];
      pinchRef.current = {
        dist: Math.max(dist(pts[0], pts[1]), 1),
        mid: midpoint(pts[0], pts[1]),
        z: cameraRef.current.z,
        cam: { ...cameraRef.current },
      };
      return;
    }
    if (pointersRef.current.size > 2 || pinchRef.current) return;

    const wp = toWorld(sp);
    const isPanGesture = tool === "hand" || spaceDownRef.current || e.button === 1;
    if (isPanGesture) {
      dragRef.current = { mode: "pan", startScreen: sp, startCam: { ...cameraRef.current } };
      setPanning(true);
      return;
    }

    if (tool === "select") {
      const targetEl = e.target as Element;
      const handleEl = targetEl.closest("[data-handle]");
      const handle = handleEl?.getAttribute("data-handle") ?? null;

      if (handle === "from" || handle === "to") {
        if (singleConnector) {
          pushHistory();
          dragRef.current = { mode: "endpoint", id: singleConnector.id, which: handle };
        }
        return;
      }
      if (handle && selectionBounds) {
        pushHistory();
        dragRef.current = {
          mode: "resize",
          handle: handle as Handle,
          startWorld: wp,
          origBounds: selectionBounds,
          orig: structuredClone(itemsRef.current),
          ids: new Set(selectionRef.current),
        };
        return;
      }

      const itemEl = targetEl.closest("[data-item-id]");
      const id = itemEl?.getAttribute("data-item-id") ?? null;

      if (id) {
        let sel: string[];
        if (e.shiftKey) {
          sel = selection.includes(id) ? selection.filter((s) => s !== id) : [...selection, id];
          setSelection(sel);
          if (!sel.includes(id)) return;
        } else {
          sel = selection.includes(id) ? selection : [id];
          setSelection(sel);
        }

        // A pair of stationary primary-pointer taps edits an item on every
        // device. A drag, pinch, modifier or different target does not count.
        const doubleTap =
          !e.shiftKey &&
          e.button === 0 &&
          previousTap?.id === id &&
          previousTap.pointerType === e.pointerType &&
          e.timeStamp - previousTap.time < 500 &&
          dist(previousTap.point, sp) <= (e.pointerType === "touch" ? 20 : 5);

        pushHistory();
        dragRef.current = {
          mode: "move",
          startWorld: wp,
          orig: structuredClone(itemsRef.current),
          ids: new Set(sel),
          clickedId: id,
          shift: e.shiftKey,
          moved: false,
          doubleTap,
        };
      } else {
        if (e.pointerType === "touch") {
          setSelection([]);
          dragRef.current = { mode: "pan", startScreen: sp, startCam: { ...cameraRef.current } };
          setPanning(true);
          return;
        }
        if (!e.shiftKey) setSelection([]);
        dragRef.current = {
          mode: "marquee",
          startWorld: wp,
          additive: e.shiftKey ? [...selection] : [],
        };
        setMarquee({ a: wp, b: wp });
      }
      return;
    }

    /* creation tools */
    if (tool === "sticky") {
      pushHistory();
      const size = DEFAULTS.stickySize;
      const it: StickyItem = {
        id: uid(),
        type: "sticky",
        x: wp.x - size / 2,
        y: wp.y - size / 2,
        width: size,
        height: size,
        text: "",
        fill: defaults.stickyFill,
        fontSize: DEFAULTS.stickyFontSize,
      };
      setItems((prev) => [...prev, it]);
      setSelection([it.id]);
      setTool("select");
      setEditingId(it.id);
      return;
    }
    if (tool === "text") {
      pushHistory();
      const it: TextItem = {
        id: uid(),
        type: "text",
        x: wp.x,
        y: wp.y - DEFAULTS.textFontSize,
        width: DEFAULTS.textWidth,
        height: DEFAULTS.textFontSize * 1.6,
        text: "",
        color: DEFAULTS.textColor,
        fontSize: DEFAULTS.textFontSize,
      };
      setItems((prev) => [...prev, it]);
      setSelection([it.id]);
      setTool("select");
      setEditingId(it.id);
      return;
    }
    if (tool === "shape") {
      pushHistory();
      const it: ShapeItem = {
        id: uid(),
        type: "shape",
        shape: defaults.shapeKind,
        x: wp.x,
        y: wp.y,
        width: 0,
        height: 0,
        text: "",
        fill: DEFAULTS.shapeFill,
        stroke: DEFAULTS.shapeStroke,
        strokeWidth: DEFAULTS.shapeStrokeWidth,
        fontSize: DEFAULTS.shapeFontSize,
      };
      setItems((prev) => [...prev, it]);
      dragRef.current = { mode: "draw-shape", id: it.id, startWorld: wp };
      return;
    }
    if (tool === "pen") {
      pushHistory();
      const it: PenItem = {
        id: uid(),
        type: "pen",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        points: [wp],
        stroke: defaults.penStroke,
        strokeWidth: defaults.penWidth,
      };
      setItems((prev) => [...prev, it]);
      dragRef.current = { mode: "pen", id: it.id };
      return;
    }
    if (tool === "connector") {
      pushHistory();
      const from = snapEndpoint(wp, itemsRef.current);
      const it: ConnectorItem = {
        id: uid(),
        type: "connector",
        from,
        to: { x: wp.x, y: wp.y },
        stroke: DEFAULTS.connectorStroke,
        strokeWidth: DEFAULTS.connectorWidth,
        arrow: defaults.connectorArrow,
      };
      setItems((prev) => [...prev, it]);
      dragRef.current = { mode: "connector", id: it.id, startWorld: wp };
      return;
    }
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const sp = screenPoint(e);
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, sp);
    }

    if (pinchRef.current && pointersRef.current.size >= 2) {
      const pts = [...pointersRef.current.values()];
      const pinch = pinchRef.current;
      const d = Math.max(dist(pts[0], pts[1]), 1);
      const mid = midpoint(pts[0], pts[1]);
      const z = clamp((pinch.z * d) / pinch.dist, MIN_ZOOM, MAX_ZOOM);
      const wx = (pinch.mid.x - pinch.cam.x) / pinch.z;
      const wy = (pinch.mid.y - pinch.cam.y) / pinch.z;
      setCamera({ x: mid.x - wx * z, y: mid.y - wy * z, z });
      return;
    }

    const drag = dragRef.current;
    if (!drag) return;

    if (drag.mode === "pan") {
      setCamera({
        x: drag.startCam.x + sp.x - drag.startScreen.x,
        y: drag.startCam.y + sp.y - drag.startScreen.y,
        z: drag.startCam.z,
      });
      return;
    }

    const wp = toWorld(sp);

    switch (drag.mode) {
      case "move": {
        const dx = wp.x - drag.startWorld.x;
        const dy = wp.y - drag.startWorld.y;
        if (!drag.moved && Math.hypot(dx, dy) * cameraRef.current.z > 3) {
          drag.moved = true;
        }
        if (!drag.moved) return;
        setItems(drag.orig.map((it) => (drag.ids.has(it.id) ? translateItem(it, dx, dy) : it)));
        break;
      }
      case "resize": {
        const dx = wp.x - drag.startWorld.x;
        const dy = wp.y - drag.startWorld.y;
        const nb = computeResizedBounds(drag.origBounds, drag.handle, dx, dy);
        setItems(
          drag.orig.map((it) => (drag.ids.has(it.id) ? scaleItem(it, drag.origBounds, nb) : it)),
        );
        break;
      }
      case "endpoint": {
        const snapped = snapEndpoint(wp, itemsRef.current);
        setItems((prev) =>
          prev.map((it) =>
            it.id === drag.id && it.type === "connector" ? { ...it, [drag.which]: snapped } : it,
          ),
        );
        break;
      }
      case "marquee": {
        setMarquee({ a: drag.startWorld, b: wp });
        const rect = normalizeRect(drag.startWorld, wp);
        const map = new Map(itemsRef.current.map((it) => [it.id, it]));
        const hits = itemsRef.current
          .filter((it) => boundsIntersect(getItemBounds(it, map), rect))
          .map((it) => it.id);
        setSelection([...new Set([...drag.additive, ...hits])]);
        break;
      }
      case "draw-shape": {
        const b = normalizeRect(drag.startWorld, wp);
        setItems((prev) =>
          prev.map((it) =>
            it.id === drag.id && it.type === "shape"
              ? { ...it, x: b.x, y: b.y, width: b.width, height: b.height }
              : it,
          ),
        );
        break;
      }
      case "pen": {
        setItems((prev) =>
          prev.map((it) => {
            if (it.id !== drag.id || it.type !== "pen") return it;
            const last = it.points[it.points.length - 1];
            if (dist(last, wp) < 0.75 / cameraRef.current.z) return it;
            return { ...it, points: [...it.points, wp] };
          }),
        );
        break;
      }
      case "connector": {
        const snapped = snapEndpoint(wp, itemsRef.current);
        setItems((prev) =>
          prev.map((it) =>
            it.id === drag.id && it.type === "connector" ? { ...it, to: snapped } : it,
          ),
        );
        break;
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pinchRef.current) {
      if (pointersRef.current.size < 2) pinchRef.current = null;
      return;
    }
    const drag = dragRef.current;
    if (
      e.type === "pointerup" &&
      e.button === 0 &&
      drag?.mode === "move" &&
      !drag.moved &&
      !drag.shift
    ) {
      if (drag.doubleTap) {
        finishGesture();
        startEditing(drag.clickedId);
        return;
      }
      lastTapRef.current = {
        id: drag.clickedId,
        time: e.timeStamp,
        pointerType: e.pointerType,
        point: screenPoint(e),
      };
    }
    finishGesture();
  };

  /* ---------- browser gestures ---------- */

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const sp = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.0022);
        zoomAt(sp, cameraRef.current.z * factor);
      } else {
        const cam = cameraRef.current;
        setCamera({ x: cam.x - e.deltaX, y: cam.y - e.deltaY, z: cam.z });
      }
    };
    // Native browser gesture defaults are separate from drawing actions.
    const preventContextMenu = (e: MouseEvent) => e.preventDefault();
    svg.addEventListener("wheel", onWheel, { passive: false });
    svg.addEventListener("contextmenu", preventContextMenu);
    return () => {
      svg.removeEventListener("wheel", onWheel);
      svg.removeEventListener("contextmenu", preventContextMenu);
    };
  }, [zoomAt]);

  /* ---------- keyboard ---------- */

  const down = useEffectEvent((e: KeyboardEvent) => {
    if (isEditableTarget(e.target)) return;
    const mod = e.ctrlKey || e.metaKey;

    if (e.code === "Space") {
      spaceDownRef.current = true;
      return;
    }
    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && e.key.toLowerCase() === "y") {
      e.preventDefault();
      redo();
      return;
    }
    if (mod && e.key.toLowerCase() === "a") {
      e.preventDefault();
      setSelection(itemsRef.current.map((it) => it.id));
      return;
    }
    if (mod && e.key.toLowerCase() === "d") {
      e.preventDefault();
      duplicateSelection();
      return;
    }
    if (mod && e.key.toLowerCase() === "c") {
      copySelection();
      return;
    }
    if (mod && e.key.toLowerCase() === "x") {
      copySelection();
      deleteSelection();
      return;
    }
    if (mod && e.key.toLowerCase() === "v") {
      paste();
      return;
    }
    if (mod && (e.key === "=" || e.key === "+")) {
      e.preventDefault();
      zoomAtCenter(1.25);
      return;
    }
    if (mod && e.key === "-") {
      e.preventDefault();
      zoomAtCenter(0.8);
      return;
    }
    if (mod && e.key === "0") {
      e.preventDefault();
      zoomAtCenter(1, true);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      deleteSelection();
      return;
    }
    if (e.key === "Escape") {
      setSelection([]);
      setTool("select");
      return;
    }
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const step = (e.shiftKey ? 10 : 2) / cameraRef.current.z;
      const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
      const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      nudgeSelection(dx, dy);
      return;
    }
    if (!mod) {
      const k = e.key.toLowerCase();
      const toolKeys: Record<string, Tool> = {
        v: "select",
        h: "hand",
        s: "sticky",
        r: "shape",
        t: "text",
        p: "pen",
        l: "connector",
      };
      if (toolKeys[k]) setTool(toolKeys[k]);
    }
  });

  useEffect(() => {
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceDownRef.current = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  /* ---------- render helpers ---------- */

  const z = camera.z;
  const editingItem =
    editingId != null
      ? (items.find(
          (it) =>
            it.id === editingId &&
            (it.type === "sticky" || it.type === "shape" || it.type === "text"),
        ) as StickyItem | ShapeItem | TextItem | undefined)
      : undefined;

  const cursorClass = panning
    ? "cur-grabbing"
    : tool === "hand"
      ? "cur-hand"
      : tool === "select"
        ? "cur-select"
        : tool === "text"
          ? "cur-text"
          : "cur-cross";

  const selHasType = useCallback(
    (...types: BoardItem["type"][]) => selectedItems.some((it) => types.includes(it.type)),
    [selectedItems],
  );

  const currentFontSize = (() => {
    const it = selectedItems.find(
      (i) => i.type === "sticky" || i.type === "shape" || i.type === "text",
    );
    return it && "fontSize" in it ? Math.round(it.fontSize) : null;
  })();

  if (!savedBoard) {
    return (
      <div className="board-missing">
        <IconBoard width={48} height={48} />
        <p>ボードが見つかりませんでした。</p>
        <button className="btn-primary" onClick={() => (window.location.hash = "")}>
          ボード一覧へ戻る
        </button>
      </div>
    );
  }

  const marqueeRect = marquee ? normalizeRect(marquee.a, marquee.b) : null;

  return (
    <div className="board-root">
      <button
        type="button"
        className="btn-primary canvas-focus-button"
        aria-controls="board-canvas"
        onClick={() => svgRef.current?.focus({ preventScroll: true })}
      >
        描画エリアへ移動
      </button>
      <svg
        ref={svgRef}
        id="board-canvas"
        className={`board-canvas ${cursorClass}`}
        role="application"
        tabIndex={-1}
        aria-label="ホワイトボード描画エリア"
        aria-describedby="board-canvas-help"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <desc id="board-canvas-help">
          キーボードで操作できます。Ctrl+AまたはCommand+Aで全選択し、矢印キーで移動できます。Tabキーで描画エリアからボード内容や操作ボタンに移動できます。
        </desc>
        <defs>
          <pattern
            id="dot-grid"
            width={28}
            height={28}
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${camera.x} ${camera.y}) scale(${z})`}
          >
            <circle cx={1.5} cy={1.5} r={1.2} fill="#c9ced8" />
          </pattern>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill="url(#dot-grid)"
          opacity={z < 0.25 ? 0 : 1}
          pointerEvents="none"
        />

        <g transform={`translate(${camera.x} ${camera.y}) scale(${z})`}>
          <g role="document" tabIndex={items.length > 0 ? 0 : -1} aria-label="ボード上の内容">
            {items.map((it) => (
              <ItemView key={it.id} item={it} byId={byId} editing={editingId === it.id} />
            ))}
          </g>

          {/* selection outlines */}
          {selectedItems.map((it) => {
            if (it.type === "connector") return null;
            const b = getItemBounds(it, byId);
            return (
              <rect
                key={`sel-${it.id}`}
                x={b.x}
                y={b.y}
                width={b.width}
                height={b.height}
                fill="none"
                stroke="#4262FF"
                strokeWidth={1.2 / z}
                pointerEvents="none"
              />
            );
          })}

          {/* group bounds + resize handles */}
          {selectionBounds && !editingId && !singleConnector && (
            <g>
              <rect
                x={selectionBounds.x}
                y={selectionBounds.y}
                width={selectionBounds.width}
                height={selectionBounds.height}
                fill="none"
                stroke="#4262FF"
                strokeWidth={1.4 / z}
                pointerEvents="none"
              />
              {HANDLES.map((h) => {
                const b = selectionBounds;
                const hx = h.includes("w")
                  ? b.x
                  : h.includes("e")
                    ? b.x + b.width
                    : b.x + b.width / 2;
                const hy = h.includes("n")
                  ? b.y
                  : h.includes("s")
                    ? b.y + b.height
                    : b.y + b.height / 2;
                const vs = 9 / z;
                const hs = 22 / z;
                return (
                  <g key={h}>
                    <rect
                      x={hx - vs / 2}
                      y={hy - vs / 2}
                      width={vs}
                      height={vs}
                      fill="#fff"
                      stroke="#4262FF"
                      strokeWidth={1.4 / z}
                      pointerEvents="none"
                    />
                    <rect
                      data-handle={h}
                      x={hx - hs / 2}
                      y={hy - hs / 2}
                      width={hs}
                      height={hs}
                      fill="#fff"
                      fillOpacity={0}
                      style={{ cursor: `${h}-resize` }}
                    />
                  </g>
                );
              })}
            </g>
          )}

          {/* connector endpoint handles */}
          {singleConnector &&
            !editingId &&
            (["from", "to"] as const).map((which) => {
              const p = getEndPoint(singleConnector[which], byId);
              return (
                <g key={which}>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={6 / z}
                    fill="#fff"
                    stroke="#4262FF"
                    strokeWidth={1.6 / z}
                    pointerEvents="none"
                  />
                  <circle
                    data-handle={which}
                    cx={p.x}
                    cy={p.y}
                    r={16 / z}
                    fill="#fff"
                    fillOpacity={0}
                    style={{ cursor: "move" }}
                  />
                </g>
              );
            })}

          {marqueeRect && (
            <rect
              x={marqueeRect.x}
              y={marqueeRect.y}
              width={marqueeRect.width}
              height={marqueeRect.height}
              fill="rgba(66,98,255,0.08)"
              stroke="#4262FF"
              strokeWidth={1 / z}
              pointerEvents="none"
            />
          )}

          {editingItem && (
            <EditOverlay
              key={editingItem.id}
              item={editingItem}
              onCommit={finishEdit}
              onHeightChange={editHeightChange}
            />
          )}
        </g>
      </svg>

      {/* ---------- top bar ---------- */}
      <div className="topbar panel">
        <button
          className="icon-btn"
          title="ボード一覧へ戻る"
          onClick={() => (window.location.hash = "")}
        >
          <IconBack />
        </button>
        <input
          className="board-name-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            if (!name.trim()) setName("無題のボード");
          }}
          aria-label="ボード名"
        />
        <button
          className="icon-btn"
          title="元に戻す (Ctrl+Z)"
          disabled={!history.canUndo}
          onClick={undo}
        >
          <IconUndo />
        </button>
        <button
          className="icon-btn"
          title="やり直す (Ctrl+Y)"
          disabled={!history.canRedo}
          onClick={redo}
        >
          <IconRedo />
        </button>
        <span className="save-state">{saved ? "保存済み" : "保存中…"}</span>
      </div>

      {/* ---------- context bar ---------- */}
      {selection.length > 0 && !editingId && (
        <div className="contextbar panel">
          {selHasType("sticky", "shape") && (
            <>
              <div className="ctx-group">
                {FILL_COLORS.map((c) => (
                  <button
                    key={c}
                    className="swatch"
                    style={{ background: c }}
                    title="塗りの色"
                    aria-label={`塗りの色 ${c}`}
                    onClick={() =>
                      applyStyle((it) =>
                        it.type === "sticky" || it.type === "shape" ? { ...it, fill: c } : it,
                      )
                    }
                  />
                ))}
                {selHasType("shape") && (
                  <button
                    className="swatch transparent"
                    title="塗りなし"
                    aria-label="塗りなし"
                    onClick={() =>
                      applyStyle((it) =>
                        it.type === "shape" ? { ...it, fill: "transparent" } : it,
                      )
                    }
                  />
                )}
              </div>
              <div className="divider" />
            </>
          )}

          {selHasType("shape", "pen", "connector", "text") && (
            <>
              <div className="ctx-group">
                {STROKE_COLORS.map((c) => (
                  <button
                    key={c}
                    className="swatch"
                    style={{ background: c }}
                    title="線・文字の色"
                    aria-label={`線・文字の色 ${c}`}
                    onClick={() =>
                      applyStyle((it) => {
                        if (it.type === "shape" || it.type === "pen" || it.type === "connector") {
                          return { ...it, stroke: c };
                        }
                        if (it.type === "text") return { ...it, color: c };
                        return it;
                      })
                    }
                  />
                ))}
              </div>
              <div className="divider" />
            </>
          )}

          {selHasType("shape", "pen", "connector") && (
            <>
              <div className="ctx-group">
                {STROKE_WIDTHS.map((w) => (
                  <button
                    key={w}
                    className="width-btn"
                    title={`線の太さ ${w}px`}
                    aria-label={`線の太さ ${w}px`}
                    onClick={() =>
                      applyStyle((it) =>
                        it.type === "shape" || it.type === "pen" || it.type === "connector"
                          ? { ...it, strokeWidth: w }
                          : it,
                      )
                    }
                  >
                    <span className="bar" style={{ height: w }} />
                  </button>
                ))}
              </div>
              <div className="divider" />
            </>
          )}

          {selHasType("connector") && (
            <>
              <div className="ctx-group">
                {ARROWHEADS.map((a) => (
                  <button
                    key={a}
                    className="icon-btn"
                    style={{ width: 32, height: 32 }}
                    title={
                      a === "none" ? "矢印なし" : a === "end" ? "片方向の矢印" : "双方向の矢印"
                    }
                    onClick={() =>
                      applyStyle((it) => (it.type === "connector" ? { ...it, arrow: a } : it))
                    }
                  >
                    <IconArrowStyle kind={a} width={17} height={17} />
                  </button>
                ))}
              </div>
              <div className="divider" />
            </>
          )}

          {selHasType("sticky", "shape", "text") && (
            <>
              <div className="ctx-group">
                <button
                  className="icon-btn"
                  style={{ width: 30, height: 30 }}
                  title="文字を小さく"
                  onClick={() =>
                    applyStyle((it) =>
                      it.type === "sticky" || it.type === "shape" || it.type === "text"
                        ? { ...it, fontSize: nextFontSize(it.fontSize, -1) }
                        : it,
                    )
                  }
                >
                  <IconMinus width={15} height={15} />
                </button>
                <span className="font-size-value">{currentFontSize ?? ""}</span>
                <button
                  className="icon-btn"
                  style={{ width: 30, height: 30 }}
                  title="文字を大きく"
                  onClick={() =>
                    applyStyle((it) =>
                      it.type === "sticky" || it.type === "shape" || it.type === "text"
                        ? { ...it, fontSize: nextFontSize(it.fontSize, 1) }
                        : it,
                    )
                  }
                >
                  <IconPlus width={15} height={15} />
                </button>
              </div>
              <div className="divider" />
            </>
          )}

          <div className="ctx-group">
            <button
              className="icon-btn"
              style={{ width: 32, height: 32 }}
              title="最前面へ"
              onClick={() => reorderSelection(true)}
            >
              <IconFront width={17} height={17} />
            </button>
            <button
              className="icon-btn"
              style={{ width: 32, height: 32 }}
              title="最背面へ"
              onClick={() => reorderSelection(false)}
            >
              <IconBackZ width={17} height={17} />
            </button>
            <button
              className="icon-btn"
              style={{ width: 32, height: 32 }}
              title="複製 (Ctrl+D)"
              onClick={duplicateSelection}
            >
              <IconCopy width={17} height={17} />
            </button>
            <button
              className="icon-btn danger"
              style={{ width: 32, height: 32 }}
              title="削除 (Delete)"
              onClick={deleteSelection}
            >
              <IconTrash width={17} height={17} />
            </button>
          </div>
        </div>
      )}

      {/* ---------- toolbar ---------- */}
      <div className="toolbar panel">
        <button
          className={`icon-btn${tool === "select" ? " active" : ""}`}
          title="選択 (V)"
          onClick={() => setTool("select")}
        >
          <IconCursor />
        </button>
        <button
          className={`icon-btn${tool === "hand" ? " active" : ""}`}
          title="手のひらツール (H)"
          onClick={() => setTool("hand")}
        >
          <IconHand />
        </button>
        <button
          className={`icon-btn${tool === "sticky" ? " active" : ""}`}
          title="付箋 (S)"
          onClick={() => setTool("sticky")}
        >
          <IconSticky />
        </button>
        <button
          className={`icon-btn${tool === "shape" ? " active" : ""}`}
          title="図形 (R)"
          onClick={() => setTool("shape")}
        >
          <IconShapes />
        </button>
        <button
          className={`icon-btn${tool === "text" ? " active" : ""}`}
          title="テキスト (T)"
          onClick={() => setTool("text")}
        >
          <IconText />
        </button>
        <button
          className={`icon-btn${tool === "pen" ? " active" : ""}`}
          title="ペン (P)"
          onClick={() => setTool("pen")}
        >
          <IconPen />
        </button>
        <button
          className={`icon-btn${tool === "connector" ? " active" : ""}`}
          title="矢印・線 (L)"
          onClick={() => setTool("connector")}
        >
          <IconConnector />
        </button>
      </div>

      {/* ---------- tool options ---------- */}
      {tool === "sticky" && (
        <div className="tool-options panel">
          <p className="options-label">付箋の色</p>
          <div className="swatch-row">
            {FILL_COLORS.map((c) => (
              <button
                key={c}
                className={`swatch${defaults.stickyFill === c ? " active" : ""}`}
                aria-label={`付箋の色 ${c}`}
                style={{ background: c }}
                onClick={() => setDefaults((d) => ({ ...d, stickyFill: c }))}
              />
            ))}
          </div>
        </div>
      )}
      {tool === "shape" && (
        <div className="tool-options panel">
          <p className="options-label">図形の種類</p>
          <div className="swatch-row">
            {SHAPE_KINDS.map((k) => (
              <button
                key={k}
                className={`icon-btn${defaults.shapeKind === k ? " active" : ""}`}
                style={{ width: 34, height: 34 }}
                onClick={() => setDefaults((d) => ({ ...d, shapeKind: k }))}
              >
                <IconShapeKind kind={k} width={19} height={19} />
              </button>
            ))}
          </div>
        </div>
      )}
      {tool === "pen" && (
        <div className="tool-options panel">
          <p className="options-label">ペンの色</p>
          <div className="swatch-row">
            {STROKE_COLORS.map((c) => (
              <button
                key={c}
                className={`swatch${defaults.penStroke === c ? " active" : ""}`}
                aria-label={`ペンの色 ${c}`}
                style={{ background: c }}
                onClick={() => setDefaults((d) => ({ ...d, penStroke: c }))}
              />
            ))}
          </div>
          <p className="options-label">太さ</p>
          <div className="swatch-row">
            {STROKE_WIDTHS.map((w) => (
              <button
                key={w}
                className={`width-btn${defaults.penWidth === w ? " active" : ""}`}
                aria-label={`ペンの太さ ${w}px`}
                onClick={() => setDefaults((d) => ({ ...d, penWidth: w }))}
              >
                <span className="bar" style={{ height: w }} />
              </button>
            ))}
          </div>
        </div>
      )}
      {tool === "connector" && (
        <div className="tool-options panel">
          <p className="options-label">矢印のスタイル</p>
          <div className="swatch-row">
            {ARROWHEADS.map((a) => (
              <button
                key={a}
                className={`icon-btn${defaults.connectorArrow === a ? " active" : ""}`}
                style={{ width: 34, height: 34 }}
                onClick={() => setDefaults((d) => ({ ...d, connectorArrow: a }))}
              >
                <IconArrowStyle kind={a} width={18} height={18} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ---------- zoom bar ---------- */}
      <div className="zoombar panel">
        <button className="icon-btn" title="縮小" onClick={() => zoomAtCenter(0.8)}>
          <IconMinus />
        </button>
        <button className="zoom-value" title="100%に戻す" onClick={() => zoomAtCenter(1, true)}>
          {Math.round(z * 100)}%
        </button>
        <button className="icon-btn" title="拡大" onClick={() => zoomAtCenter(1.25)}>
          <IconPlus />
        </button>
        <button className="icon-btn" title="全体を表示" onClick={fitView}>
          <IconFit />
        </button>
      </div>
    </div>
  );
}
