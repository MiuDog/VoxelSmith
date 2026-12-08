"use client";

import React, { useEffect, useState } from "react";
import { Eraser, Footprints, Home, Landmark, Tent } from "lucide-react";
import { ToolType } from "../../engine/types";

interface BrushDockProps {
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
}

const TOOLS: Array<{
  id: ToolType;
  label: string;
  shortcut: string;
  Icon: React.ComponentType<{ className?: string }>;
  dividerBefore?: boolean;
}> = [
  { id: "building", label: "Building", shortcut: "1", Icon: Home },
  { id: "porch", label: "Porch", shortcut: "2", Icon: Landmark },
  { id: "canopy", label: "Canopy", shortcut: "3", Icon: Tent },
  { id: "stair", label: "Stair", shortcut: "4", Icon: Footprints },
  { id: "erase", label: "Erase", shortcut: "5", Icon: Eraser, dividerBefore: true },
];

export function BrushDock({ activeTool, onSelectTool }: BrushDockProps) {
  const [hovered, setHovered] = useState<ToolType | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const match = TOOLS.find((t) => t.shortcut === e.key);
      if (match) {
        onSelectTool(match.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onSelectTool]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-20 flex justify-center px-4">
      <div className="vs-pill pointer-events-auto flex items-center gap-1.5 rounded-2xl px-2.5 py-2">
        {TOOLS.map(({ id, label, shortcut, Icon, dividerBefore }) => {
          const isActive = activeTool === id;
          const showTip = hovered === id || isActive;
          return (
            <React.Fragment key={id}>
              {dividerBefore && (
                <div className="mx-1 h-7 w-px bg-[#b8bbad]/75" aria-hidden="true" />
              )}
              <div className="relative flex flex-col items-center">
                {showTip && (
                  <div
                    className={`pointer-events-none absolute -top-10 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-bold shadow-md transition-opacity ${
                      hovered === id || isActive
                        ? "bg-[#294a2b] text-[#fff8e8]"
                        : "opacity-0"
                    }`}
                  >
                    {label}
                  </div>
                )}
                <button
                  type="button"
                  aria-label={`${label} (${shortcut})`}
                  onMouseEnter={() => setHovered(id)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => onSelectTool(id)}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl transition-all cursor-pointer ${
                    isActive
                      ? "bg-[#294a2b] text-[#fff8e8] shadow-sm"
                      : "text-[#17331f] hover:bg-[#ddd7c9]"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </button>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
