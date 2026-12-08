"use client";

import React from "react";
import { CameraProjection, CameraViewPreset } from "@/shared/types/editor";

interface ViewportGizmoProps {
  projection: CameraProjection;
  onSelectView: (preset: CameraViewPreset) => void;
  onToggleProjection: () => void;
}

const VIEWS: Array<{ id: CameraViewPreset; label: string; title: string }> = [
  { id: "top", label: "TOP", title: "Top View (Alt+1)" },
  { id: "front", label: "FRONT", title: "Front View (Alt+2)" },
  { id: "right", label: "RIGHT", title: "Right View (Alt+3)" },
  { id: "iso", label: "ISO", title: "Isometric View (Alt+4)" },
];

export function ViewportGizmo({
  projection,
  onSelectView,
  onToggleProjection,
}: ViewportGizmoProps) {
  return (
    <div className="pointer-events-auto absolute right-3 top-3 z-20 flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-1 rounded-lg border border-black/10 bg-white/85 p-1 backdrop-blur-md">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            title={v.title}
            onClick={() => onSelectView(v.id)}
            className="rounded px-2 py-1 text-[10px] font-bold tracking-wider text-[#1f2937] hover:bg-black/[0.06] hover:text-[#111827] cursor-pointer"
          >
            {v.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1 rounded-lg border border-black/10 bg-white/85 p-1 backdrop-blur-md">
        <button
          type="button"
          title="Toggle Perspective / Orthographic (O)"
          onClick={onToggleProjection}
          className={`rounded px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
            projection === "orthographic"
              ? "bg-black/[0.05] text-[#a16207]"
              : "text-[#6b7280] hover:text-[#111827]"
          }`}
        >
          {projection === "orthographic" ? "ORTHO" : "PERSP"}
        </button>
      </div>
    </div>
  );
}
