"use client";

import React from "react";
import { Eraser, Maximize2, MousePointer, PaintBucket, Paintbrush, PlusSquare, Scissors, Sparkles } from "lucide-react";
import { EditorOperation } from "@/shared/types/editor";

interface LeftToolRailProps {
  activeOperation: EditorOperation;
  selectedCount: number;
  /** Tools to leave out (e.g. erase-face on documents without editable faces). */
  hiddenTools?: EditorOperation[];
  onSelectOperation: (op: EditorOperation) => void;
  onFrameCamera: () => void;
}

export const RAIL_TOOLS: Array<{
  id: EditorOperation;
  label: string;
  hint: string;
  shortcut: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "place", label: "新增", hint: "點一下放一格，拖曳放一個矩形", shortcut: "1", Icon: PlusSquare },
  { id: "erase_block", label: "擦除", hint: "點一下擦一格，拖曳擦一個矩形", shortcut: "2", Icon: Eraser },
  { id: "select", label: "選取", hint: "點選或拖曳框選；拖曳已選範圍可移動", shortcut: "3", Icon: MousePointer },
  { id: "paint_style", label: "粉刷", hint: "手動在單一結構上塗上風格", shortcut: "4", Icon: Paintbrush },
  { id: "paint_bucket", label: "油漆桶", hint: "選一個風格，點一下套用到全部建築", shortcut: "5", Icon: PaintBucket },
  { id: "generate_cluster", label: "建築群生成", hint: "進階：一次生成一群建築", shortcut: "6", Icon: Sparkles },
  { id: "erase_face", label: "擦除面", hint: "只擦掉牆、地板或屋頂的一個面（舊版文件）", shortcut: "7", Icon: Scissors },
];

/** Tools that now live inside "select" and map back to it for highlighting. */
const SELECT_ALIASES: EditorOperation[] = ["box_select", "move", "rotate"];

export function LeftToolRail({
  activeOperation,
  selectedCount,
  hiddenTools = [],
  onSelectOperation,
  onFrameCamera,
}: LeftToolRailProps) {
  const current = SELECT_ALIASES.includes(activeOperation) ? "select" : activeOperation;
  return (
    <div className="pointer-events-none absolute left-3 top-1/2 z-30 -translate-y-1/2">
      <div className="vs-glass pointer-events-auto flex flex-col items-center gap-1 p-1.5">
        {RAIL_TOOLS.filter((t) => !hiddenTools.includes(t.id)).map(({ id, label, hint, shortcut, Icon }) => {
          const active = current === id;
          return (
            <button
              key={id}
              type="button"
              aria-label={label}
              aria-pressed={active}
              title={`${label}（${shortcut}）— ${hint}`}
              onClick={() => onSelectOperation(id)}
              className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                active
                  ? id === "generate_cluster"
                    ? "bg-[#7c3aed] text-white shadow-sm"
                    : "bg-[#3b7a42] text-white shadow-sm"
                  : "text-[#4b5563] hover:bg-black/[0.07] hover:text-[#111827]"
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span className="absolute bottom-0.5 right-1 text-[9px] font-bold opacity-70">{shortcut}</span>
              {id === "select" && selectedCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#38bdf8] px-1 text-[9px] font-extrabold text-[#0b1120]">
                  {selectedCount}
                </span>
              )}
            </button>
          );
        })}
        <div className="my-0.5 h-px w-7 bg-black/10" />
        <button
          type="button"
          aria-label="對焦視角"
          title="對焦視角（F）"
          onClick={onFrameCamera}
          className="flex h-9 w-9 items-center justify-center rounded-xl text-[#4b5563] hover:bg-black/[0.07] hover:text-[#111827] cursor-pointer"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
