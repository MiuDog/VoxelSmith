"use client";

import React from "react";
import {
  CameraNavMode,
  CameraProjection,
  CameraViewPreset,
} from "../../engine/types";

interface ViewportGizmoProps {
  projection: CameraProjection;
  navMode: CameraNavMode;
  onSelectView: (preset: CameraViewPreset) => void;
  onToggleProjection: () => void;
  onToggleNavMode: () => void;
}

const VIEWS: Array<{ id: CameraViewPreset; label: string; title: string }> = [
  { id: "top", label: "TOP", title: "Top View (Alt+1)" },
  { id: "front", label: "FRONT", title: "Front View (Alt+2)" },
  { id: "right", label: "RIGHT", title: "Right View (Alt+3)" },
  { id: "iso", label: "ISO", title: "Isometric View (Alt+4)" },
];

export function ViewportGizmo({
  projection,
  navMode,
  onSelectView,
  onToggleProjection,
  onToggleNavMode,
}: ViewportGizmoProps) {
  return (
    <div className="pointer-events-auto absolute right-3 top-3 z-20 flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-1 rounded-lg border border-[#2f3542] bg-[#181a1f]/90 p-1 backdrop-blur-md">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            title={v.title}
            onClick={() => onSelectView(v.id)}
            className="rounded px-2 py-1 text-[10px] font-bold tracking-wider text-[#d1d5db] hover:bg-[#2a2f3a] hover:text-white cursor-pointer"
          >
            {v.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1 rounded-lg border border-[#2f3542] bg-[#181a1f]/90 p-1 backdrop-blur-md">
        <button
          type="button"
          title="Toggle Perspective / Orthographic (O)"
          onClick={onToggleProjection}
          className={`rounded px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
            projection === "orthographic"
              ? "bg-[#2a2f3a] text-[#fde047]"
              : "text-[#9ca3af] hover:text-white"
          }`}
        >
          {projection === "orthographic" ? "ORTHO" : "PERSP"}
        </button>
        <button
          type="button"
          title="Toggle Orbit / Fly Mode (Tab)"
          onClick={onToggleNavMode}
          className={`rounded px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
            navMode === "fly"
              ? "bg-[#3b7a42] text-white"
              : "text-[#9ca3af] hover:text-white"
          }`}
        >
          {navMode === "fly" ? "FLY (WASD)" : "ORBIT"}
        </button>
      </div>
    </div>
  );
}
