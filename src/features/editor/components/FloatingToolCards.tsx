"use client";

import React from "react";
import { Copy, RotateCcw, RotateCw, Sparkles, Trash2, X } from "lucide-react";
import { CLUSTER_PRESETS, ClusterGeneratorOptions, ClusterPresetId, TownDocument } from "@/engine";
import { EditorOperation } from "@/shared/types/editor";

const BTN =
  "flex items-center justify-center gap-1 rounded-lg bg-black/[0.05] px-2 py-1.5 text-[11px] font-semibold text-[#111827] hover:bg-black/[0.09] cursor-pointer";

interface SelectionCardProps {
  count: number;
  onRotate: (clockwise: boolean) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClear: () => void;
}

/** Small card shown only while cells are selected. */
export function SelectionCard({ count, onRotate, onDuplicate, onDelete, onClear }: SelectionCardProps) {
  return (
    <div className="vs-glass pointer-events-auto w-56 space-y-2 p-2.5 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-bold text-[#111827]">已選取 {count} 格</span>
        <button
          type="button"
          title="取消選取 (Esc)"
          onClick={onClear}
          className="rounded p-0.5 text-[#6b7280] hover:bg-black/[0.06] hover:text-[#111827] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" title="順時針旋轉 (R)" onClick={() => onRotate(true)} className={BTN}>
          <RotateCw className="h-3.5 w-3.5" /> 順轉
        </button>
        <button type="button" title="逆時針旋轉 (Shift+R)" onClick={() => onRotate(false)} className={BTN}>
          <RotateCcw className="h-3.5 w-3.5" /> 逆轉
        </button>
        <button type="button" title="複製 (Ctrl+D)" onClick={onDuplicate} className={BTN}>
          <Copy className="h-3.5 w-3.5" /> 複製
        </button>
        <button
          type="button"
          title="刪除 (Del)"
          onClick={onDelete}
          className={`${BTN} !bg-[#fee2e2] !text-[#b91c1c] hover:!bg-[#fecaca]`}
        >
          <Trash2 className="h-3.5 w-3.5" /> 刪除
        </button>
      </div>
      <p className="text-[10px] leading-snug text-[#6b7280]">拖曳選取範圍可移動 · 方向鍵微調</p>
    </div>
  );
}

interface ToolOptionsCardProps {
  doc: TownDocument;
  activeOperation: EditorOperation;
  clusterOptions: ClusterGeneratorOptions;
  onChangeClusterOptions: (patch: Partial<ClusterGeneratorOptions>) => void;
  onRunClusterGenerator: () => void;
  onClearStyleOverrides: () => void;
  onRestoreAllFaces: () => void;
}

/**
 * Options for the active tool, shown only when the tool has something to
 * set: cluster generator parameters, or undoing paint / face erasing in bulk.
 */
export function ToolOptionsCard({
  doc,
  activeOperation,
  clusterOptions,
  onChangeClusterOptions,
  onRunClusterGenerator,
  onClearStyleOverrides,
  onRestoreAllFaces,
}: ToolOptionsCardProps) {
  if (activeOperation === "generate_cluster") {
    return (
      <div className="vs-glass pointer-events-auto w-60 space-y-2.5 p-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-bold text-[#6d28d9]">建築群生成</span>
          <span className="rounded bg-[#7c3aed]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#6d28d9]">進階</span>
        </div>
        <select
          aria-label="聚落演算法預設"
          value={clusterOptions.preset}
          onChange={(e) => onChangeClusterOptions({ preset: e.target.value as ClusterPresetId })}
          className="w-full rounded-lg border border-black/10 bg-white/70 px-2 py-1.5 text-[#111827]"
        >
          {CLUSTER_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <p className="text-[10px] text-[#6b7280]">
          {CLUSTER_PRESETS.find((p) => p.id === clusterOptions.preset)?.description}
        </p>
        <label className="block text-[10px] text-[#6b7280]">
          半徑 {clusterOptions.radius}
          <input
            type="range"
            min={1}
            max={4}
            value={clusterOptions.radius}
            onChange={(e) => onChangeClusterOptions({ radius: Number(e.target.value) })}
            className="w-full accent-[#7c3aed]"
          />
        </label>
        <label className="block text-[10px] text-[#6b7280]">
          最大層數 {clusterOptions.maxHeight}
          <input
            type="range"
            min={2}
            max={6}
            value={clusterOptions.maxHeight}
            onChange={(e) => onChangeClusterOptions({ maxHeight: Number(e.target.value) })}
            className="w-full accent-[#7c3aed]"
          />
        </label>
        <label className="flex items-center justify-between text-[11px] text-[#1f2937] cursor-pointer">
          <span>生成前清空現有建築</span>
          <input
            type="checkbox"
            checked={clusterOptions.clearExisting}
            onChange={(e) => onChangeClusterOptions({ clearExisting: e.target.checked })}
            className="accent-[#7c3aed]"
          />
        </label>
        <button
          type="button"
          onClick={onRunClusterGenerator}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#7c3aed] py-2 font-bold text-white hover:bg-[#6d28d9] cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" /> 生成
        </button>
        <p className="text-[10px] text-[#6b7280]">或在地圖上點一下，以該處為中心生成。</p>
      </div>
    );
  }

  if (activeOperation === "paint_style") {
    const overrideCount = Object.keys(doc.styleOverrides ?? {}).length;
    if (overrideCount === 0) return null;
    return (
      <button
        type="button"
        onClick={onClearStyleOverrides}
        className="vs-glass pointer-events-auto flex items-center gap-1.5 px-3 py-2 text-[11px] font-semibold hover:bg-white cursor-pointer"
      >
        <RotateCcw className="h-3.5 w-3.5" /> 清除局部粉刷（{overrideCount}）
      </button>
    );
  }

  if (activeOperation === "erase_face") {
    const erased = Object.values(doc.cells).reduce(
      (acc, c) => acc + Object.values(c.faces ?? {}).filter((f) => f?.mode === "erased").length,
      0
    );
    if (erased === 0) return null;
    return (
      <button
        type="button"
        onClick={onRestoreAllFaces}
        className="vs-glass pointer-events-auto flex items-center gap-1.5 px-3 py-2 text-[11px] font-semibold hover:bg-white cursor-pointer"
      >
        <RotateCcw className="h-3.5 w-3.5" /> 復原所有擦除的面（{erased}）
      </button>
    );
  }

  return null;
}
