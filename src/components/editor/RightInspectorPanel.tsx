"use client";

import React, { useState } from "react";
import {
  Copy,
  Eye,
  EyeOff,
  History,
  Layers,
  Leaf,
  Plus,
  RotateCcw,
  RotateCw,
  ShieldOff,
  Sliders,
  Snowflake,
  Sparkles,
  Sun,
  Trash2,
} from "lucide-react";
import { getBlocksForVersion } from "@/engine/blocks/blockRegistry";
import {
  CLUSTER_PRESETS,
  ClusterGeneratorOptions,
  ClusterPresetId,
} from "@/engine/generator/clusterGenerator";
import { getGridStrides } from "@/engine/solver/faceResolver";
import { getStructureDefinition } from "@/engine/structures/structureRegistry";
import { CoreBrushType, HistoryEntry, LayerVisibility, MinecraftVersion, RoofStyle, SeasonMode, TownDocument } from "@/engine/core/types";
import { EditorOperation } from "@/shared/types/editor";
import { ResourcePackStatus } from "@/store/editorStore";

interface RightInspectorPanelProps {
  width: number;
  doc: TownDocument;
  activeOperation: EditorOperation;
  selectedStructure: CoreBrushType | string;
  selectedCellKeys: string[];
  moveSourceCell: { cx: number; cy: number; cz: number } | null;
  ignoreConstraints: boolean;
  clusterOptions: ClusterGeneratorOptions;
  layers: LayerVisibility;
  resourcePackStatus: ResourcePackStatus;
  savedTowns: TownDocument[];
  historyState: {
    past: HistoryEntry[];
    current: HistoryEntry;
    future: HistoryEntry[];
  };
  onCancelMove: () => void;
  onRotateSelection: (clockwise: boolean) => void;
  onDuplicateSelection: () => void;
  onDeleteSelection: () => void;
  onClearSelection: () => void;
  onToggleIgnoreConstraints: (ignore: boolean) => void;
  onChangeClusterOptions: (patch: Partial<ClusterGeneratorOptions>) => void;
  onRunClusterGenerator: () => void;
  onClearStyleOverrides: () => void;
  onRestoreAllFaces: () => void;
  onChangeRoofStyle: (roofStyle: RoofStyle) => void;
  onSelectSeason: (season: SeasonMode) => void;
  onToggleLayer: (layer: keyof LayerVisibility) => void;
  onJumpHistory: (delta: number) => void;
  onNewTown: (mcVersion?: MinecraftVersion) => void;
  onLoadTown: (id: string) => void;
}

export function RightInspectorPanel({
  width,
  doc,
  activeOperation,
  selectedStructure,
  selectedCellKeys,
  moveSourceCell,
  ignoreConstraints,
  clusterOptions,
  layers,
  resourcePackStatus,
  savedTowns,
  historyState,
  onCancelMove,
  onRotateSelection,
  onDuplicateSelection,
  onDeleteSelection,
  onClearSelection,
  onToggleIgnoreConstraints,
  onChangeClusterOptions,
  onRunClusterGenerator,
  onClearStyleOverrides,
  onRestoreAllFaces,
  onChangeRoofStyle,
  onSelectSeason,
  onToggleLayer,
  onJumpHistory,
  onNewTown,
  onLoadTown,
}: RightInspectorPanelProps) {
  const [tab, setTab] = useState<"properties" | "layers" | "history">("properties");

  const mcVersion: MinecraftVersion = doc.minecraftVersion ?? "1.21.4";
  const supportedBlocks = getBlocksForVersion(mcVersion).length;
  const strides = getGridStrides(doc.gridConfig);
  const activeStructureDef = getStructureDefinition(
    selectedStructure,
    doc.customStructures
  );
  const overrideCount = Object.keys(doc.styleOverrides ?? {}).length;
  const erasedFaceCount = Object.values(doc.cells).reduce((acc, c) => {
    if (!c.faces) return acc;
    return (
      acc +
      Object.values(c.faces).filter((f) => f?.mode === "erased").length
    );
  }, 0);

  return (
    <aside
      style={{ width }}
      className="z-20 flex shrink-0 flex-col border-l border-[#2b303b] bg-[#181a1f] text-xs text-[#d1d5db]"
    >
      {/* Tab Header */}
      <div className="grid grid-cols-3 border-b border-[#2b303b] bg-[#14161a]">
        <button
          type="button"
          onClick={() => setTab("properties")}
          className={`flex items-center justify-center gap-1 py-2.5 font-semibold cursor-pointer ${
            tab === "properties"
              ? "border-b-2 border-[#4c8c53] bg-[#1f2229] text-white"
              : "text-[#9ca3af] hover:text-white"
          }`}
        >
          <Sliders className="h-3.5 w-3.5" /> Props
        </button>
        <button
          type="button"
          onClick={() => setTab("layers")}
          className={`flex items-center justify-center gap-1 py-2.5 font-semibold cursor-pointer ${
            tab === "layers"
              ? "border-b-2 border-[#4c8c53] bg-[#1f2229] text-white"
              : "text-[#9ca3af] hover:text-white"
          }`}
        >
          <Layers className="h-3.5 w-3.5" /> Layers
        </button>
        <button
          type="button"
          onClick={() => setTab("history")}
          className={`flex items-center justify-center gap-1 py-2.5 font-semibold cursor-pointer ${
            tab === "history"
              ? "border-b-2 border-[#4c8c53] bg-[#1f2229] text-white"
              : "text-[#9ca3af] hover:text-white"
          }`}
        >
          <History className="h-3.5 w-3.5" /> History
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {tab === "properties" && (
          <>
            {/* Context-sensitive Operation Panel */}
            {(activeOperation === "select" ||
              activeOperation === "box_select" ||
              activeOperation === "rotate") && (
              <div className="space-y-2.5 rounded-xl border border-[#2f3542] bg-[#1f2229] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9ca3af]">
                    選取與變換 ({selectedCellKeys.length})
                  </span>
                  {selectedCellKeys.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearSelection}
                      className="text-[10px] text-[#9ca3af] hover:text-white cursor-pointer"
                    >
                      取消選取
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#9ca3af]">
                  {activeOperation === "box_select"
                    ? "點選對角兩點以框選 3D 範圍內的建築區塊。"
                    : activeOperation === "rotate"
                      ? "點選區塊（或先選取多個區塊）即可順時針旋轉 90°（Shift 反轉）。"
                      : "點擊選取區塊（Shift 加選），支援方向鍵移動、R 旋轉、Ctrl+D 複製、Del 刪除。"}
                </p>
                {selectedCellKeys.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onRotateSelection(true)}
                      className="flex items-center justify-center gap-1 rounded-lg bg-[#252932] py-1.5 font-semibold text-white hover:bg-[#2d323d] cursor-pointer"
                    >
                      <RotateCw className="h-3.5 w-3.5" /> 順轉 90° (R)
                    </button>
                    <button
                      type="button"
                      onClick={() => onRotateSelection(false)}
                      className="flex items-center justify-center gap-1 rounded-lg bg-[#252932] py-1.5 font-semibold text-white hover:bg-[#2d323d] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> 逆轉 90°
                    </button>
                    <button
                      type="button"
                      onClick={onDuplicateSelection}
                      className="flex items-center justify-center gap-1 rounded-lg bg-[#252932] py-1.5 font-semibold text-white hover:bg-[#2d323d] cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" /> 複製 (Ctrl+D)
                    </button>
                    <button
                      type="button"
                      onClick={onDeleteSelection}
                      className="flex items-center justify-center gap-1 rounded-lg bg-[#7f1d1d]/60 py-1.5 font-semibold text-[#fecaca] hover:bg-[#991b1b] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> 刪除 (Del)
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeOperation === "place" && activeStructureDef && (
              <div className="space-y-2.5 rounded-xl border border-[#2f3542] bg-[#1f2229] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9ca3af]">
                    目前結構規格
                  </span>
                  <span className="rounded bg-[#252932] px-1.5 py-0.5 text-[10px] text-[#86efac]">
                    {activeStructureDef.dimensions.join("×")}
                  </span>
                </div>
                <div className="font-bold text-white">{activeStructureDef.label}</div>
                <p className="text-[11px] text-[#9ca3af]">
                  {activeStructureDef.constraints.summaryZh}
                </p>
                <label className="flex items-center justify-between rounded-lg border border-[#2f3542] bg-[#181a1f] px-2.5 py-2 cursor-pointer">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e5e7eb]">
                    <ShieldOff className="h-3.5 w-3.5 text-[#f59e0b]" />
                    忽略結構限制 (自由模式)
                  </span>
                  <input
                    type="checkbox"
                    checked={ignoreConstraints}
                    onChange={(e) => onToggleIgnoreConstraints(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#4c8c53]"
                  />
                </label>
              </div>
            )}

            {activeOperation === "generate_cluster" && (
              <div className="space-y-3 rounded-xl border border-[#7c3aed]/40 bg-[#1f2229] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#c4b5fd]">
                    建築群生成演算法
                  </span>
                  <span className="rounded bg-[#7c3aed]/30 px-1.5 py-0.5 text-[9px] font-bold text-[#e9d5ff]">
                    實驗性
                  </span>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-[#9ca3af]">
                    聚落演算法預設
                  </label>
                  <select
                    value={clusterOptions.preset}
                    onChange={(e) =>
                      onChangeClusterOptions({ preset: e.target.value as ClusterPresetId })
                    }
                    className="w-full rounded-lg border border-[#2f3542] bg-[#14161a] px-2.5 py-1.5 text-white"
                  >
                    {CLUSTER_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-[#9ca3af]">
                    {CLUSTER_PRESETS.find((p) => p.id === clusterOptions.preset)?.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-[#9ca3af]">半徑 ({clusterOptions.radius})</label>
                    <input
                      type="range"
                      min={1}
                      max={4}
                      value={clusterOptions.radius}
                      onChange={(e) => onChangeClusterOptions({ radius: Number(e.target.value) })}
                      className="w-full accent-[#7c3aed]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[#9ca3af]">最大層數 ({clusterOptions.maxHeight})</label>
                    <input
                      type="range"
                      min={2}
                      max={6}
                      value={clusterOptions.maxHeight}
                      onChange={(e) => onChangeClusterOptions({ maxHeight: Number(e.target.value) })}
                      className="w-full accent-[#7c3aed]"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between text-[11px] text-[#d1d5db] cursor-pointer">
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
                  <Sparkles className="h-3.5 w-3.5" /> 立即生成建築群
                </button>
              </div>
            )}

            {activeOperation === "move" && (
              <div className="space-y-2 rounded-xl border border-[#2f3542] bg-[#1f2229] p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#9ca3af]">
                  Move Block
                </div>
                {moveSourceCell ? (
                  <div className="space-y-2">
                    <div className="text-[#e0f2fe]">
                      Selected: ({moveSourceCell.cx}, {moveSourceCell.cy},{" "}
                      {moveSourceCell.cz})
                    </div>
                    <button
                      type="button"
                      onClick={onCancelMove}
                      className="w-full rounded-lg bg-[#2a2f3a] py-1.5 font-semibold text-white hover:bg-[#343a47] cursor-pointer"
                    >
                      Cancel Selection (Esc)
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#9ca3af]">
                    Click an existing 7×7×7 block to pick it up, then click a destination slot.
                  </p>
                )}
              </div>
            )}

            {(activeOperation === "erase_block" || activeOperation === "erase_face") && (
              <div className="space-y-2 rounded-xl border border-[#2f3542] bg-[#1f2229] p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#9ca3af]">
                  {activeOperation === "erase_face" ? "Erase Face" : "Erase Block"}
                </div>
                <p className="text-[11px] text-[#9ca3af]">
                  {activeOperation === "erase_face"
                    ? "Click any wall, floor, or roof face to erase only that face."
                    : "Click any 7×7×7 block to remove it and re-solve adjacent seams."}
                </p>
                {erasedFaceCount > 0 && (
                  <button
                    type="button"
                    onClick={onRestoreAllFaces}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2a2f3a] py-1.5 font-semibold text-white hover:bg-[#343a47] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Restore All Faces (
                    {erasedFaceCount})
                  </button>
                )}
              </div>
            )}

            {activeOperation === "paint_style" && (
              <div className="space-y-2 rounded-xl border border-[#2f3542] bg-[#1f2229] p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#9ca3af]">
                  局部風格覆寫
                </div>
                <p className="text-[11px] text-[#9ca3af]">
                  請於下方風格橫列選擇風格、色板與粉刷範圍（表面／整塊／套用全部）。
                </p>
                {overrideCount > 0 && (
                  <button
                    type="button"
                    onClick={onClearStyleOverrides}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#2f3542] bg-[#2a2f3a] py-1.5 text-[11px] font-semibold text-[#d1d5db] hover:bg-[#343a47] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" /> 清除局部覆寫 ({overrideCount})
                  </button>
                )}
              </div>
            )}

            {/* Block & Grid Spec (non-duplicated fields only) */}
            <div className="space-y-2 rounded-xl border border-[#2f3542] bg-[#1f2229] p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9ca3af]">
                Architecture Spec
              </div>
              <div className="flex justify-between">
                <span className="text-[#9ca3af]">Vanilla Blocks</span>
                <span className="font-bold text-white">{supportedBlocks}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9ca3af]">Texture Source</span>
                <span className="font-bold text-[#93c5fd]">
                  {resourcePackStatus.loading
                    ? "Loading..."
                    : resourcePackStatus.source.toUpperCase()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9ca3af]">Block / Stride</span>
                <span className="font-mono text-white">
                  {strides.cellSizeXZ}×{strides.storyHeight}×{strides.cellSizeXZ} (s
                  {strides.strideXZ})
                </span>
              </div>
              <div className="space-y-1 pt-1">
                <div className="text-[11px] text-[#9ca3af]">Roof Style</div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: "auto", label: "Auto" },
                      { id: "gable", label: "雙坡" },
                      { id: "hipped", label: "廡殿" },
                      { id: "stepped_gable", label: "階梯" },
                      { id: "spire", label: "尖頂" },
                      { id: "flat_parapet", label: "平頂" },
                      { id: "east_asian_upturned", label: "飛簷" },
                      { id: "dome", label: "穹頂" },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onChangeRoofStyle(r.id)}
                      className={`rounded py-1 text-[10px] font-semibold cursor-pointer ${
                        (doc.roofStyle ?? "auto") === r.id
                          ? "bg-[#3b7a42] text-white"
                          : "bg-[#2a2f3a] text-[#d1d5db] hover:bg-[#343a47]"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9ca3af]">Seed</span>
                <span className="font-mono text-white">{doc.seed}</span>
              </div>
            </div>
          </>
        )}

        {tab === "layers" && (
          <div className="space-y-4">
            <div className="space-y-1.5 rounded-xl border border-[#2f3542] bg-[#1f2229] p-3">
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#9ca3af]">
                Architecture Layers
              </div>
              {(
                [
                  {
                    key: "structures",
                    label: "Structures (7×7×7)",
                    meta: `${Object.keys(doc.cells).length} blocks`,
                  },
                  {
                    key: "elements",
                    label: "Custom Elements",
                    meta: `${doc.elements.length} items`,
                  },
                ] as const
              ).map((item) => {
                const visible = layers[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onToggleLayer(item.key)}
                    className="flex w-full items-center justify-between rounded-lg bg-[#252932] px-2.5 py-2 hover:bg-[#2d323d] cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      {visible ? (
                        <Eye className="h-3.5 w-3.5 text-[#86efac]" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 text-[#6b7280]" />
                      )}
                      <span className={visible ? "font-semibold text-white" : "text-[#6b7280]"}>
                        {item.label}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#9ca3af]">{item.meta}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 rounded-xl border border-[#2f3542] bg-[#1f2229] p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9ca3af]">
                Environment &amp; Display
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "spring", label: "Spring", Icon: Leaf },
                    { id: "summer", label: "Summer", Icon: Sun },
                    { id: "autumn", label: "Autumn", Icon: Leaf },
                    { id: "winter", label: "Winter", Icon: Snowflake },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectSeason(id)}
                    className={`flex items-center justify-center gap-1 rounded-md py-1.5 font-semibold cursor-pointer ${
                      doc.season === id
                        ? "bg-[#3b7a42] text-white"
                        : "bg-[#2a2f3a] text-[#d1d5db]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[#2f3542] bg-[#1f2229] p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#9ca3af]">
                  Projects ({savedTowns.length})
                </span>
                <button
                  type="button"
                  onClick={() => onNewTown(mcVersion)}
                  className="flex items-center gap-0.5 rounded bg-[#3b7a42] px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> New
                </button>
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {savedTowns.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onLoadTown(t.id)}
                    className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left cursor-pointer ${
                      t.id === doc.id
                        ? "bg-[#3b7a42]/25 font-bold text-white"
                        : "hover:bg-[#2a2f3a]"
                    }`}
                  >
                    <span className="truncate">{t.name}</span>
                    <span className="ml-2 text-[10px] text-[#9ca3af]">
                      {Object.keys(t.cells).length}b
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "history" && (
          <div className="space-y-1">
            {historyState.past.map((entry, idx) => {
              const delta = idx - historyState.past.length;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onJumpHistory(delta)}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[#9ca3af] hover:bg-[#252932] hover:text-white cursor-pointer"
                >
                  <span className="truncate">{entry.label}</span>
                  <span className="text-[10px] opacity-60">{delta}</span>
                </button>
              );
            })}

            <div className="flex items-center justify-between rounded-md border border-[#4c8c53]/60 bg-[#3b7a42]/25 px-2.5 py-1.5 font-bold text-white">
              <span className="truncate">{historyState.current.label}</span>
              <span className="text-[10px] text-[#86efac]">Current</span>
            </div>

            {historyState.future.map((entry, idx) => {
              const delta = idx + 1;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onJumpHistory(delta)}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[#6b7280] hover:bg-[#252932] hover:text-white cursor-pointer"
                >
                  <span className="truncate">{entry.label}</span>
                  <span className="text-[10px] opacity-60">+{delta}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
