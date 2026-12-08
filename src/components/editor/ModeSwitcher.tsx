"use client";

import React from "react";
import { Boxes, Mountain, Paintbrush } from "lucide-react";
import { EditorMode } from "../../engine/types";

interface ModeSwitcherProps {
  mode: EditorMode;
  hasTerrain: boolean;
  styleId: string;
  onSelectMode: (mode: EditorMode) => void;
}

const MODES: Array<{
  id: EditorMode;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "terrain", label: "Terrain", Icon: Mountain },
  { id: "structure", label: "Structure", Icon: Boxes },
  { id: "style", label: "Style", Icon: Paintbrush },
];

export function ModeSwitcher({
  mode,
  hasTerrain,
  styleId,
  onSelectMode,
}: ModeSwitcherProps) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-30 flex justify-center px-4">
      <div className="vs-pill pointer-events-auto flex items-center gap-1 rounded-full p-1">
        {MODES.map(({ id, label, Icon }) => {
          const active = mode === id;
          const showDot =
            (id === "terrain" && hasTerrain) ||
            (id === "style" && styleId !== "none");
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectMode(id)}
              className={`relative flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                active
                  ? "bg-[#294a2b] text-[#fff8e8] shadow-sm"
                  : "text-[#17331f] hover:bg-[#ddd7c9]/80"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
              {showDot && (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    active ? "bg-[#a7d47c]" : "bg-[#689838]"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
