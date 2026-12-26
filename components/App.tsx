"use client";

import { useEffect, useRef, useState } from "react";
import Dashboard from "./Dashboard";
import Whiteboard from "./Whiteboard";

function parseHash(): string | null {
  const m = window.location.hash.match(/^#\/b\/([^/]+)/);
  return m ? m[1] : null;
}

export default function App() {
  const [boardId, setBoardId] = useState<string | null>(() => parseHash());

  const flush = useRef<(() => void) | null>(null);
  useEffect(() => {
    const onHash = () => {
      // 次の画面がストレージを読む前に編集中のボードへ書き戻す。
      flush.current?.();
      setBoardId(parseHash());
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  if (boardId) {
    return <Whiteboard key={boardId} boardId={boardId} ref={flush} />;
  }
  return <Dashboard />;
}
