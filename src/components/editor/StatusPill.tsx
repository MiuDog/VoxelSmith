"use client";

import React from "react";
import { SaveStatus } from "../../store/editorStore";

interface StatusPillProps {
  status: SaveStatus;
  cellCount: number;
}

export function StatusPill({ status, cellCount }: StatusPillProps) {
  let label = "Click the meadow to place your first shape";
  if (cellCount > 0 || status !== "idle") {
    if (status === "updating") {
      label = "Saved · updating building";
    } else if (status === "refining") {
      label = "Saved · refining light";
    } else {
      label = "Saved";
    }
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-20 flex justify-center px-4">
      <div className="vs-pill flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-semibold text-[#17331f]">
        <span
          className={`h-2 w-2 rounded-full ${
            status === "updating"
              ? "animate-pulse bg-[#c89848]"
              : status === "refining"
              ? "animate-pulse bg-[#689838]"
              : "bg-[#294a2b]"
          }`}
        />
        <span>{label}</span>
      </div>
    </div>
  );
}
