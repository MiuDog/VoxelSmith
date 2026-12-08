"use client";

import React from "react";
import { MinecraftVersion } from "@/engine";
import { CameraProjection, ViewportCursorInfo } from "@/shared/types/editor";

interface EditorStatusBarProps {
  mcVersion: MinecraftVersion;
  projection: CameraProjection;
  cursorInfo: ViewportCursorInfo | null;
  cellCount: number;
  triangleCount: number;
}

export function EditorStatusBar({
  mcVersion,
  projection,
  cursorInfo,
  cellCount,
  triangleCount,
}: EditorStatusBarProps) {
  return (
    <div className="vs-glass pointer-events-none absolute bottom-3 left-3 z-20 max-w-[380px] !rounded-xl px-2.5 py-1.5 font-mono text-[10.5px] leading-tight text-[#374151]">
      <div className="flex gap-2.5 truncate">
        {cursorInfo ? (
          <span>
            XYZ {cursorInfo.wx}, {cursorInfo.wy}, {cursorInfo.wz}
            {cursorInfo.cx !== undefined && ` · 格 ${cursorInfo.cx}, ${cursorInfo.cy}, ${cursorInfo.cz}`}
          </span>
        ) : null}
        <span>{cellCount} 格</span>
        <span className="hidden sm:inline">{triangleCount.toLocaleString()} tris</span>
        <span className="hidden md:inline">MC {mcVersion}</span>
        {projection === "orthographic" && <span>正交</span>}
      </div>
    </div>
  );
}
