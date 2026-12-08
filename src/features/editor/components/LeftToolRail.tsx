"use client";

import React from "react";
import {
  BoxSelect,
  Dices,
  Eraser,
  Maximize2,
  MousePointer,
  Move,
  Paintbrush,
  PlusSquare,
  RotateCw,
  Scissors,
  Sparkles,
} from "lucide-react";
import { EditorOperation } from "@/shared/types/editor";

interface LeftToolRailProps {
  width: number;
  activeOperation: EditorOperation;
  selectedCount: number;
  onSelectOperation: (op: EditorOperation) => void;
  onFrameCamera: () => void;
  onRerollSeed: () => void;
}

const TOOL_GROUPS: Array<{
  group: string;
  items: Array<{
    id: EditorOperation;
    label: string;
    shortcut: string;
    Icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }>;
}> = [
  {
    group: "選取與變換",
    items: [
      { id: "select", label: "選取 (Select)", shortcut: "1", Icon: MousePointer },
      { id: "box_select", label: "範圍選取 (Box Select)", shortcut: "B", Icon: BoxSelect },
      { id: "move", label: "移動 (Move)", shortcut: "", Icon: Move },
      { id: "rotate", label: "旋轉 (Rotate)", shortcut: "", Icon: RotateCw },
    ],
  },
  {
    group: "建造與編輯",
    items: [
      { id: "place", label: "放置結構 (Place)", shortcut: "2", Icon: PlusSquare },
      { id: "erase_block", label: "擦除結構 (Erase Block)", shortcut: "3", Icon: Eraser },
      { id: "erase_face", label: "擦除面 (Erase Face)", shortcut: "4", Icon: Scissors },
      { id: "paint_style", label: "粉刷風格 (Paint Style)", shortcut: "5", Icon: Paintbrush },
    ],
  },
  {
    group: "演算法實驗",
    items: [
      {
        id: "generate_cluster",
        label: "建築群生成 [實驗性] (Cluster)",
        shortcut: "6",
        Icon: Sparkles,
        badge: "EXP",
      },
    ],
  },
];

export function LeftToolRail({
  width,
  activeOperation,
  selectedCount,
  onSelectOperation,
  onFrameCamera,
  onRerollSeed,
}: LeftToolRailProps) {
  const expanded = width >= 120;
  return (
    <aside
      style={{ width }}
      className="z-20 flex shrink-0 flex-col justify-between border-r border-black/10 bg-white/70 py-2.5 text-[#1f2937]"
    >
      <div className={`flex flex-col gap-2 overflow-y-auto px-1.5 ${expanded ? "items-stretch" : "items-center"}`}>
        {TOOL_GROUPS.map((g, gi) => (
          <React.Fragment key={g.group}>
            {gi > 0 && <div className={`my-0.5 h-px bg-black/10 ${expanded ? "w-full" : "w-8 self-center"}`} />}
            {expanded && (
              <div className="px-1.5 text-[9px] font-bold uppercase tracking-wider text-[#6b7280]">
                {g.group}
              </div>
            )}
            <div className={`flex flex-col gap-1 ${expanded ? "items-stretch" : "items-center"}`}>
              {g.items.map(({ id, label, shortcut, Icon, badge }) => {
                const active = activeOperation === id;
                return (
                  <button
                    key={id}
                    type="button"
                    title={shortcut ? `${label} (${shortcut})` : label}
                    onClick={() => onSelectOperation(id)}
                    className={`relative flex items-center rounded-lg transition-colors cursor-pointer ${
                      expanded
                        ? "h-8.5 w-full justify-between px-2.5 text-[11px] font-semibold"
                        : "h-10 w-10 justify-center"
                    } ${
                      active
                        ? id === "generate_cluster"
                          ? "bg-[#7c3aed] text-white shadow-sm"
                          : "bg-[#3b7a42] text-white shadow-sm"
                        : "text-[#6b7280] hover:bg-black/[0.06] hover:text-[#111827]"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Icon className="h-4 w-4 shrink-0" />
                      {expanded && <span className="truncate">{label.replace(/\s*\(.*?\)/, "")}</span>}
                    </span>
                    {!shortcut ? null : expanded ? (
                      <span className="ml-1 shrink-0 rounded bg-black/25 px-1 text-[9px] font-bold opacity-80">
                        {shortcut}
                      </span>
                    ) : (
                      <span className="absolute bottom-0.5 right-1 text-[9px] font-bold opacity-75">
                        {shortcut}
                      </span>
                    )}
                    {!expanded && badge && (
                      <span className="absolute left-0.5 top-0.5 rounded bg-[#a855f7]/30 px-0.5 text-[7px] font-extrabold text-[#6d28d9]">
                        {badge}
                      </span>
                    )}
                    {id === "select" && selectedCount > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#38bdf8] px-1 text-[9px] font-extrabold text-[#0b1120]">
                        {selectedCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </React.Fragment>
        ))}
      </div>

      <div className={`flex flex-col gap-1.5 border-t border-black/10 px-1.5 pt-2 ${expanded ? "items-stretch" : "items-center"}`}>
        <button
          type="button"
          title="Frame Camera (F)"
          onClick={onFrameCamera}
          className={`flex items-center rounded-lg text-[#6b7280] hover:bg-black/[0.06] hover:text-[#111827] cursor-pointer ${
            expanded ? "h-8 w-full justify-between px-2.5 text-[11px] font-semibold" : "h-9 w-9 justify-center"
          }`}
        >
          <span className="flex items-center gap-2">
            <Maximize2 className="h-4 w-4" />
            {expanded && <span>對焦視角</span>}
          </span>
          {expanded && <span className="text-[9px] opacity-70">F</span>}
        </button>
        <button
          type="button"
          title="Reroll Seed (K)"
          onClick={onRerollSeed}
          className={`flex items-center rounded-lg text-[#6b7280] hover:bg-black/[0.06] hover:text-[#111827] cursor-pointer ${
            expanded ? "h-8 w-full justify-between px-2.5 text-[11px] font-semibold" : "h-9 w-9 justify-center"
          }`}
        >
          <span className="flex items-center gap-2">
            <Dices className="h-4 w-4" />
            {expanded && <span>重骰種子</span>}
          </span>
          {expanded && <span className="text-[9px] opacity-70">K</span>}
        </button>
      </div>
    </aside>
  );
}
