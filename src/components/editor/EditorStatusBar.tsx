"use client";

import React from "react";
import { MinecraftVersion } from "@/engine/core/types";
import { CameraNavMode, CameraProjection, EditorOperation, ViewportCursorInfo } from "@/shared/types/editor";

interface EditorStatusBarProps {
  operation: EditorOperation;
  mcVersion: MinecraftVersion;
  navMode: CameraNavMode;
  projection: CameraProjection;
  cursorInfo: ViewportCursorInfo | null;
  cellCount: number;
  triangleCount: number;
}

export function EditorStatusBar({
  operation,
  mcVersion,
  navMode,
  projection,
  cursorInfo,
  cellCount,
  triangleCount,
}: EditorStatusBarProps) {
  return (
    <footer className="z-30 flex h-7 shrink-0 items-center justify-between border-t border-[#2b303b] bg-[#14161a] px-3 text-[11px] text-[#9ca3af]">
      {/* Left: Live Cursor Coordinates */}
      <div className="flex items-center gap-3 font-mono">
        {cursorInfo ? (
          <>
            <span>
              XYZ:{" "}
              <strong className="text-[#e5e7eb]">
                {cursorInfo.wx}, {cursorInfo.wy}, {cursorInfo.wz}
              </strong>
            </span>
            {cursorInfo.cx !== undefined && (
              <span className="hidden sm:inline">
                Block:{" "}
                <strong className="text-[#e5e7eb]">
                  ({cursorInfo.cx}, {cursorInfo.cy}, {cursorInfo.cz})
                </strong>
              </span>
            )}
            {cursorInfo.face && (
              <span className="hidden md:inline">
                Face: <strong className="text-[#fde047]">{cursorInfo.face}</strong>
              </span>
            )}
          </>
        ) : (
          <span>Hover viewport for coordinates</span>
        )}
      </div>

      {/* Center: Navigation Hint */}
      <div className="hidden truncate px-2 lg:block">
        {navMode === "fly"
          ? "Fly Mode: WASD Move · Q/E Down/Up · Shift Fast · Right-drag Look · Tab Orbit"
          : operation === "paint_style"
          ? "Left-drag Paint · V 表面/實心 · Right-drag Rotate · Shift+Right Pan"
          : operation === "erase_face"
          ? "Left-click Face to Erase · Right-drag Rotate · Shift+Right Pan"
          : operation === "move"
          ? "Click Source Block then Destination · Esc Cancel · Right-drag Rotate"
          : "Left-click Place · Right-drag Rotate · Shift+Right Pan · Scroll Zoom"}
      </div>

      {/* Right: Scene Stats */}
      <div className="flex items-center gap-3 font-mono">
        <span>
          Blocks: <strong className="text-[#e5e7eb]">{cellCount}</strong>
        </span>
        <span className="hidden sm:inline">
          Tris: <strong className="text-[#e5e7eb]">{triangleCount.toLocaleString()}</strong>
        </span>
        <span className="hidden md:inline text-[#93c5fd]">MC {mcVersion}</span>
        <span className="uppercase text-[#86efac]">
          {projection === "orthographic" ? "ORTHO" : "PERSP"} · {navMode}
        </span>
      </div>
    </footer>
  );
}
