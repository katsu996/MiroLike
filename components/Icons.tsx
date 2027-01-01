import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;

function Base({ children, ...props }: P) {
  return (
    <svg
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {children}
    </svg>
  );
}

export const IconCursor = (p: P) => (
  <Base {...p}>
    <path d="M5.5 3.5l14 8.2-6.4 1.3-3.2 6z" fill="currentColor" stroke="none" />
  </Base>
);

export const IconHand = (p: P) => (
  <Base {...p}>
    <path d="M12 2v6M12 22v-6M2 12h6M22 12h-6" />
    <path d="M9.5 4.5L12 2l2.5 2.5M9.5 19.5L12 22l2.5-2.5M4.5 9.5L2 12l2.5 2.5M19.5 9.5L22 12l-2.5 2.5" />
  </Base>
);

export const IconSticky = (p: P) => (
  <Base {...p}>
    <path d="M5 4h14v9.5L13.5 20H5z" />
    <path d="M13.5 20v-6.5H19" />
  </Base>
);

export const IconShapes = (p: P) => (
  <Base {...p}>
    <rect x={3.5} y={3.5} width={11} height={11} rx={1.5} />
    <circle cx={15.5} cy={15.5} r={5} />
  </Base>
);

export const IconText = (p: P) => (
  <Base {...p}>
    <path d="M5 6.5V5h14v1.5M12 5v14M9.5 19h5" />
  </Base>
);

export const IconPen = (p: P) => (
  <Base {...p}>
    <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 013 3L8 19l-4 1z" />
    <path d="M14.5 6.5l3 3" />
  </Base>
);

export const IconConnector = (p: P) => (
  <Base {...p}>
    <path d="M5 19L17.6 6.4" />
    <path d="M11.5 5.5H18.5V12.5" />
  </Base>
);

export const IconUndo = (p: P) => (
  <Base {...p}>
    <path d="M8.5 13.5L4 9l4.5-4.5" />
    <path d="M4 9h10a6 6 0 010 12h-3" />
  </Base>
);

export const IconRedo = (p: P) => (
  <Base {...p}>
    <path d="M15.5 13.5L20 9l-4.5-4.5" />
    <path d="M20 9H10a6 6 0 000 12h3" />
  </Base>
);

export const IconTrash = (p: P) => (
  <Base {...p}>
    <path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13h9l1-13" />
    <path d="M10.5 10.5v5.5M13.5 10.5v5.5" />
  </Base>
);

export const IconCopy = (p: P) => (
  <Base {...p}>
    <rect x={8.5} y={8.5} width={11} height={11} rx={2} />
    <path d="M5 15.5h-.5a2 2 0 01-2-2v-7a2 2 0 012-2h7a2 2 0 012 2V7" />
  </Base>
);

export const IconPlus = (p: P) => (
  <Base {...p}>
    <path d="M12 5v14M5 12h14" />
  </Base>
);

export const IconMinus = (p: P) => (
  <Base {...p}>
    <path d="M5 12h14" />
  </Base>
);

export const IconFit = (p: P) => (
  <Base {...p}>
    <path d="M4 9V5.5A1.5 1.5 0 015.5 4H9M15 4h3.5A1.5 1.5 0 0120 5.5V9M20 15v3.5a1.5 1.5 0 01-1.5 1.5H15M9 20H5.5A1.5 1.5 0 014 18.5V15" />
  </Base>
);

export const IconBack = (p: P) => (
  <Base {...p}>
    <path d="M14.5 5.5L8 12l6.5 6.5" />
  </Base>
);

export const IconFront = (p: P) => (
  <Base {...p}>
    <rect
      x={9}
      y={3.5}
      width={11.5}
      height={11.5}
      rx={1.5}
      fill="currentColor"
      stroke="none"
      opacity={0.85}
    />
    <rect x={3.5} y={9} width={11.5} height={11.5} rx={1.5} />
  </Base>
);

export const IconBackZ = (p: P) => (
  <Base {...p}>
    <rect x={9} y={3.5} width={11.5} height={11.5} rx={1.5} />
    <rect
      x={3.5}
      y={9}
      width={11.5}
      height={11.5}
      rx={1.5}
      fill="currentColor"
      stroke="none"
      opacity={0.85}
    />
  </Base>
);

export const IconEdit = (p: P) => (
  <Base {...p}>
    <path d="M4 20l.8-3.2L15.5 6.1a1.9 1.9 0 012.7 2.7L7.5 19.5 4 20z" />
  </Base>
);

export const IconBoard = (p: P) => (
  <Base {...p}>
    <rect x={3.5} y={4.5} width={17} height={13} rx={2} />
    <path d="M12 17.5V21M8.5 21h7" />
    <path d="M7.5 8.5h4M7.5 11.5h6" />
  </Base>
);

export function IconArrowStyle({ kind, ...p }: P & { kind: "none" | "end" | "both" }) {
  return (
    <Base {...p}>
      <path d="M5 17L19 7" />
      {(kind === "end" || kind === "both") && <path d="M14.5 6.5H19.5V11.5" />}
      {kind === "both" && <path d="M9.5 17.5H4.5V12.5" />}
    </Base>
  );
}

export function IconShapeKind({
  kind,
  ...p
}: P & {
  kind: "rect" | "round" | "ellipse" | "diamond" | "triangle" | "parallelogram";
}) {
  return (
    <Base {...p}>
      {kind === "rect" && <rect x={4} y={5.5} width={16} height={13} rx={1} />}
      {kind === "round" && <rect x={4} y={5.5} width={16} height={13} rx={5} />}
      {kind === "ellipse" && <ellipse cx={12} cy={12} rx={8.5} ry={6.5} />}
      {kind === "diamond" && <path d="M12 4l8 8-8 8-8-8z" />}
      {kind === "triangle" && <path d="M12 5l8.5 14h-17z" />}
      {kind === "parallelogram" && <path d="M8 5.5h12l-4 13H4z" />}
    </Base>
  );
}
