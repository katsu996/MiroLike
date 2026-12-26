"use client";

import { useState } from "react";
import type { BoardData, BoardItem, BoardMeta } from "@/lib/types";
import {
  createBoard,
  deleteBoard,
  listBoards,
  loadBoard,
  renameBoard,
} from "@/lib/storage";
import { getEndPoint, getItemsBounds, penPath } from "@/lib/utils";
import { IconBoard, IconEdit, IconPlus, IconTrash } from "./Icons";

function openBoard(id: string) {
  window.location.hash = `/b/${id}`;
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleString("ja-JP", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function BoardPreview({ items }: { items: BoardItem[] }) {
  if (items.length === 0) {
    return (
      <div style={{ color: "#c4c9d4" }}>
        <IconBoard width={40} height={40} />
      </div>
    );
  }
  const byId = new Map(items.map((it) => [it.id, it]));
  const b = getItemsBounds(items, byId);
  if (!b) return null;
  const pad = Math.max(b.width, b.height) * 0.08 + 20;
  const vb = `${b.x - pad} ${b.y - pad} ${b.width + pad * 2} ${b.height + pad * 2}`;
  const sw = Math.max(b.width, b.height) / 80;

  return (
    <svg viewBox={vb} preserveAspectRatio="xMidYMid meet">
      {items.slice(0, 300).map((it) => {
        switch (it.type) {
          case "sticky":
            return (
              <rect
                key={it.id}
                x={it.x}
                y={it.y}
                width={it.width}
                height={it.height}
                rx={2}
                fill={it.fill}
                stroke="rgba(0,0,0,0.12)"
                strokeWidth={sw / 2}
              />
            );
          case "shape": {
            const common = {
              fill: it.fill === "transparent" ? "none" : it.fill,
              stroke: it.stroke,
              strokeWidth: sw,
            };
            if (it.shape === "ellipse") {
              return (
                <ellipse
                  key={it.id}
                  cx={it.x + it.width / 2}
                  cy={it.y + it.height / 2}
                  rx={it.width / 2}
                  ry={it.height / 2}
                  {...common}
                />
              );
            }
            return (
              <rect
                key={it.id}
                x={it.x}
                y={it.y}
                width={it.width}
                height={it.height}
                rx={it.shape === "round" ? Math.min(it.width, it.height) / 6 : 1}
                {...common}
              />
            );
          }
          case "text":
            return (
              <rect
                key={it.id}
                x={it.x}
                y={it.y}
                width={it.width}
                height={it.height}
                rx={2}
                fill="#d8dce6"
              />
            );
          case "pen":
            return (
              <path
                key={it.id}
                d={penPath(it.points)}
                transform={`translate(${it.x} ${it.y})`}
                fill="none"
                stroke={it.stroke}
                strokeWidth={sw}
                strokeLinecap="round"
              />
            );
          case "connector": {
            const p1 = getEndPoint(it.from, byId);
            const p2 = getEndPoint(it.to, byId);
            return (
              <line
                key={it.id}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={it.stroke}
                strokeWidth={sw}
              />
            );
          }
        }
      })}
    </svg>
  );
}

function readDashboard() {
  const boards = listBoards();
  const docs = new Map<string, BoardData>();
  for (const m of boards) {
    const doc = loadBoard(m.id);
    if (doc) docs.set(m.id, doc);
  }
  return { boards, docs };
}

export default function Dashboard() {
  const [{ boards, docs }, setDashboard] = useState(readDashboard);
  const refresh = () => setDashboard(readDashboard());

  const handleCreate = () => {
    const board = createBoard("無題のボード");
    openBoard(board.id);
  };

  const handleRename = (meta: BoardMeta) => {
    const name = window.prompt("ボード名を入力してください", meta.name);
    if (name && name.trim()) {
      renameBoard(meta.id, name.trim());
      refresh();
    }
  };

  const handleDelete = (meta: BoardMeta) => {
    if (window.confirm(`「${meta.name}」を削除しますか？この操作は取り消せません。`)) {
      deleteBoard(meta.id);
      refresh();
    }
  };

  return (
    <div className="dash">
      <div className="dash-inner">
        <header className="dash-header">
          <h1 className="dash-title">
            <span className="dash-logo">
              <IconBoard width={22} height={22} />
            </span>
            ホワイトボード
          </h1>
          <button className="btn-primary" onClick={handleCreate}>
            <IconPlus width={17} height={17} />
            新しいボード
          </button>
        </header>

        {boards.length === 0 ? (
          <div className="empty-state">
            <IconBoard width={56} height={56} style={{ color: "#c4c9d4" }} />
            <h2>まだボードがありません</h2>
            <p>
              最初のボードを作成して、付箋・図形・手書きでアイデアを整理しましょう。
              <br />
              データはこのブラウザの中にだけ保存されます。
            </p>
            <button className="btn-primary" onClick={handleCreate}>
              <IconPlus width={17} height={17} />
              ボードを作成
            </button>
          </div>
        ) : (
          <div className="boards-grid">
            {boards.map((m) => (
              <div
                key={m.id}
                className="board-card"
                role="button"
                tabIndex={0}
                onClick={() => openBoard(m.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") openBoard(m.id);
                }}
              >
                <div className="board-card-preview">
                  <BoardPreview items={docs.get(m.id)?.items ?? []} />
                </div>
                <div className="board-card-body">
                  <div style={{ minWidth: 0 }}>
                    <p className="board-card-name">{m.name}</p>
                    <p className="board-card-date">{formatDate(m.updatedAt)}</p>
                  </div>
                  <div className="board-card-actions">
                    <button
                      className="mini-btn"
                      title="名前を変更"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRename(m);
                      }}
                    >
                      <IconEdit width={16} height={16} />
                    </button>
                    <button
                      className="mini-btn danger"
                      title="削除"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(m);
                      }}
                    >
                      <IconTrash width={16} height={16} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
