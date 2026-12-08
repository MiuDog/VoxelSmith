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
  const hint =
    operation === "place"
      ? "點一下放一格 · 拖曳放矩形 · Alt+點擊忽略規則"
      : operation === "erase_block"
      ? "點一下擦一格 · 拖曳擦矩形"
      : operation === "paint_style"
      ? "拖曳塗刷 · V 表面／實心"
      : operation === "paint_bucket"
      ? "選好下方的風格，在畫面上點一下套用到全部建築"
      : operation === "erase_face"
      ? "點擊要擦除的面"
      : operation === "generate_cluster"
      ? "點一下以該處為中心生成"
      : "點選或拖曳框選 · 拖曳已選範圍移動";

  return (
    <div className="vs-glass pointer-events-none absolute bottom-3 left-3 z-20 max-w-[300px] space-y-0.5 !rounded-xl px-2.5 py-1.5 font-mono text-[10.5px] leading-tight text-[#374151]">
      <div className="truncate font-sans">{hint}</div>
      <div className="truncate font-sans text-[#6b7280]">右鍵拖曳轉視角 · WASD 移動 · 空白鍵／Shift 升降 · 滾輪縮放</div>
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
