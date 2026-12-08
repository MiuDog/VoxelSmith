import { useCallback, useEffect, useState } from "react";

/** Resizable left rail / right inspector widths, persisted in localStorage. */
export function usePanelWidths() {
  const [leftRailWidth, setLeftRailWidth] = useState<number>(() => {
    if (typeof localStorage === "undefined") return 56;
    try {
      const saved = localStorage.getItem("voxelsmith:panel-widths:v1");
      if (saved) {
        const parsed = JSON.parse(saved) as { left?: number };
        if (typeof parsed.left === "number") return Math.max(56, Math.min(200, parsed.left));
      }
    } catch {
      // ignore
    }
    return 56;
  });

  const [rightPanelWidth, setRightPanelWidth] = useState<number>(() => {
    if (typeof localStorage === "undefined") return 288;
    try {
      const saved = localStorage.getItem("voxelsmith:panel-widths:v1");
      if (saved) {
        const parsed = JSON.parse(saved) as { right?: number };
        if (typeof parsed.right === "number") return Math.max(220, Math.min(520, parsed.right));
      }
    } catch {
      // ignore
    }
    return 288;
  });

  useEffect(() => {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(
        "voxelsmith:panel-widths:v1",
        JSON.stringify({ left: leftRailWidth, right: rightPanelWidth })
      );
    } catch {
      // ignore
    }
  }, [leftRailWidth, rightPanelWidth]);

  const startResizeSide = useCallback(
    (side: "left" | "right", startX: number) => {
      const startW = side === "left" ? leftRailWidth : rightPanelWidth;
      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        if (side === "left") {
          setLeftRailWidth(Math.max(56, Math.min(200, startW + dx)));
        } else {
          setRightPanelWidth(Math.max(220, Math.min(520, startW - dx)));
        }
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [leftRailWidth, rightPanelWidth]
  );

  return { leftRailWidth, rightPanelWidth, startResizeSide };
}
