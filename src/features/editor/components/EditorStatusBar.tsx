"use client";

import React from "react";
import { MinecraftVersion } from "@/engine";
import { CameraProjection, EditorOperation, ViewportCursorInfo } from "@/shared/types/editor";

interface EditorStatusBarProps {
  operation: EditorOperation;
  mcVersion: MinecraftVersion;
  projection: CameraProjection;
  cursorInfo: ViewportCursorInfo | null;
  cellCount: number;
  triangleCount: number;
}

export function EditorStatusBar({
  operation,
  mcVersion,
  projection,
  cursorInfo,
  cellCount,
  triangleCount,
}: EditorStatusBarProps) {
  return (
    <footer className="z-30 flex h-7 shrink-0 items-center justify-between border-t border-black/10 bg-white/50 px-3 text-[11px] text-[#6b7280]">
      {/* Left: Live Cursor Coordinates */}
      <div className="flex items-center gap-3 font-mono">
        {cursorInfo ? (
          <>
            <span>
              XYZ:{" "}
              <strong className="text-[#1f2937]">
                {cursorInfo.wx}, {cursorInfo.wy}, {cursorInfo.wz}
              </strong>
            </span>
            {cursorInfo.cx !== undefined && (
              <span className="hidden sm:inline">
                Block:{" "}
                <strong className="text-[#1f2937]">
                  ({cursorInfo.cx}, {cursorInfo.cy}, {cursorInfo.cz})
                </strong>
              </span>
            )}
            {cursorInfo.face && (
              <span className="hidden md:inline">
                Face: <strong className="text-[#a16207]">{cursorInfo.face}</strong>
              </span>
            )}
          </>
        ) : (
          <span>Hover viewport for coordinates</span>
        )}
      </div>

      {/* Center: Navigation Hint */}
      <div className="hidden truncate px-2 lg:block">
        {operation === "place"
          ? "點一下放一格 · 拖曳放一個矩形 · Alt+點擊忽略規則 · 右鍵拖曳轉動視角 · WASD 移動"
          : operation === "erase_block"
          ? "點一下擦一格 · 拖曳擦一個矩形 · 右鍵拖曳轉動視角 · WASD 移動"
          : operation === "paint_style"
          ? "拖曳塗刷 · V 表面／實心 · 右鍵拖曳轉動視角 · WASD 移動"
          : operation === "erase_face"
          ? "點擊要擦除的面 · 右鍵拖曳轉動視角 · WASD 移動"
          : operation === "move"
          ? "先點來源再點目的地 · Esc 取消 · 右鍵拖曳轉動視角"
          : "右鍵拖曳轉動視角 · WASD 移動 · 空白鍵／Shift 升降 · 滾輪縮放"}
      </div>

      {/* Right: Scene Stats */}
      <div className="flex items-center gap-3 font-mono">
        <span>
          Blocks: <strong className="text-[#1f2937]">{cellCount}</strong>
        </span>
        <span className="hidden sm:inline">
          Tris: <strong className="text-[#1f2937]">{triangleCount.toLocaleString()}</strong>
        </span>
        <span className="hidden md:inline text-[#1d4ed8]">MC {mcVersion}</span>
        <span className="uppercase text-[#2f6b36]">
          {projection === "orthographic" ? "ORTHO" : "PERSP"}
        </span>
      </div>
    </footer>
  );
}
