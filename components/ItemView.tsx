"use client";

import { memo } from "react";
import type { BoardItem, ShapeItem } from "@/lib/types";
import { arrowHeadPath, getEndPoint, penPath } from "@/lib/utils";

const TEXT_COLOR = "#1B1F24";

function shapeElement(it: ShapeItem) {
  const fill = it.fill === "transparent" ? "none" : it.fill;
  const common = {
    fill,
    stroke: it.stroke,
    strokeWidth: it.strokeWidth,
    strokeLinejoin: "round" as const,
  };
  const { x, y, width: w, height: h } = it;
  const cx = x + w / 2;
  const cy = y + h / 2;

  switch (it.shape) {
    case "ellipse":
      return <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} {...common} />;
    case "round":
      return <rect x={x} y={y} width={w} height={h} rx={Math.min(18, h / 4, w / 4)} {...common} />;
    case "diamond":
      return (
        <path d={`M ${cx} ${y} L ${x + w} ${cy} L ${cx} ${y + h} L ${x} ${cy} Z`} {...common} />
      );
    case "triangle":
      return <path d={`M ${cx} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`} {...common} />;
    case "parallelogram": {
      const o = w * 0.22;
      return (
        <path
          d={`M ${x + o} ${y} L ${x + w} ${y} L ${x + w - o} ${y + h} L ${x} ${y + h} Z`}
          {...common}
        />
      );
    }
    default:
      return <rect x={x} y={y} width={w} height={h} rx={2} {...common} />;
  }
}

interface Props {
  item: BoardItem;
  byId: Map<string, BoardItem>;
  editing: boolean;
}

function ItemViewInner({ item, byId, editing }: Props) {
  switch (item.type) {
    case "sticky":
      return (
        <g aria-label={item.text ? `付箋: ${item.text}` : "付箋"} data-item-id={item.id}>
          <rect
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.height}
            rx={3}
            fill={item.fill}
            style={{ filter: "drop-shadow(0 3px 6px rgba(17,24,39,0.18))" }}
          />
          {!editing && item.text && (
            <foreignObject
              x={item.x}
              y={item.y}
              width={item.width}
              height={item.height}
              pointerEvents="none"
            >
              <div className="item-text" style={{ fontSize: item.fontSize, color: TEXT_COLOR }}>
                {item.text}
              </div>
            </foreignObject>
          )}
        </g>
      );

    case "shape":
      return (
        <g aria-label={item.text ? `図形: ${item.text}` : "図形"} data-item-id={item.id}>
          {shapeElement(item)}
          {/* Hit area so transparent shapes can still be grabbed anywhere inside. */}
          <rect
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.height}
            fill="#fff"
            fillOpacity={0}
          />
          {!editing && item.text && (
            <foreignObject
              x={item.x}
              y={item.y}
              width={item.width}
              height={item.height}
              pointerEvents="none"
            >
              <div className="item-text" style={{ fontSize: item.fontSize, color: TEXT_COLOR }}>
                {item.text}
              </div>
            </foreignObject>
          )}
        </g>
      );

    case "text":
      return (
        <g aria-label={item.text ? `テキスト: ${item.text}` : "テキスト"} data-item-id={item.id}>
          <rect
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.height}
            fill="#fff"
            fillOpacity={0}
          />
          {!editing && (
            <foreignObject
              x={item.x}
              y={item.y}
              width={item.width}
              height={item.height}
              pointerEvents="none"
            >
              <div
                className="item-text align-left"
                style={{ fontSize: item.fontSize, color: item.color }}
              >
                {item.text}
              </div>
            </foreignObject>
          )}
        </g>
      );

    case "pen": {
      const d = penPath(item.points);
      return (
        <g
          aria-label="手書き線"
          data-item-id={item.id}
          transform={`translate(${item.x} ${item.y})`}
        >
          <path
            d={d}
            fill="none"
            stroke={item.stroke}
            strokeWidth={item.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={d}
            fill="none"
            stroke="#fff"
            strokeOpacity={0}
            strokeWidth={Math.max(item.strokeWidth, 14)}
            pointerEvents="stroke"
          />
        </g>
      );
    }

    case "connector": {
      const p1 = getEndPoint(item.from, byId);
      const p2 = getEndPoint(item.to, byId);
      const headSize = 5 + item.strokeWidth * 2.6;
      return (
        <g aria-label="コネクタ" data-item-id={item.id}>
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke={item.stroke}
            strokeWidth={item.strokeWidth}
            strokeLinecap="round"
          />
          {(item.arrow === "end" || item.arrow === "both") && (
            <path d={arrowHeadPath(p2, p1, headSize)} fill={item.stroke} stroke="none" />
          )}
          {item.arrow === "both" && (
            <path d={arrowHeadPath(p1, p2, headSize)} fill={item.stroke} stroke="none" />
          )}
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke="#fff"
            strokeOpacity={0}
            strokeWidth={Math.max(item.strokeWidth, 16)}
            pointerEvents="stroke"
          />
        </g>
      );
    }
  }
}

const ItemView = memo(ItemViewInner);
export default ItemView;
