"use client";

import React, { useState } from "react";
import {
  Box,
  Castle,
  Columns3,
  Footprints,
  Grid3x3,
  Home,
  Landmark,
  Route,
  Sparkles,
  Tent,
  Trees,
  Umbrella,
} from "lucide-react";
import { SPATIAL_BRUSHES } from "@/engine";
import { EditorOperation } from "@/shared/types/editor";

interface BottomContextBarProps {
  activeOperation: EditorOperation;
  selectedStructure: string;
  /** True for spatial-model documents (they use the spatial structure set). */
  spatial: boolean;
  onSelectStructure: (id: string) => void;
}

export const CORE_BAR_STRUCTURES: Array<{
  id: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "building", label: "Building", Icon: Home },
  { id: "porch", label: "Porch", Icon: Columns3 },
  { id: "canopy", label: "Canopy", Icon: Umbrella },
  { id: "gazebo", label: "Gazebo", Icon: Tent },
  { id: "stair", label: "Stair", Icon: Footprints },
  { id: "tower", label: "Tower", Icon: Castle },
  { id: "bridge", label: "Bridge", Icon: Route },
  { id: "courtyard", label: "Courtyard", Icon: Trees },
  { id: "timber_frame", label: "Timber Frame", Icon: Grid3x3 },
  { id: "floating_island", label: "Floating Island", Icon: Sparkles },
];

const SPATIAL_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  building: Home,
  tower: Castle,
  porch: Columns3,
  walkway: Route,
  stair: Footprints,
  canopy: Umbrella,
  colonnade: Landmark,
  courtyard: Trees,
};

/** Structures for the spatial model (new documents), in catalogue order. */
export const SPATIAL_BAR_STRUCTURES = SPATIAL_BRUSHES.map((b) => ({
  id: b.id,
  label: b.label,
  Icon: SPATIAL_ICONS[b.id] ?? Box,
}));

/** The structure bar for a document: spatial documents get the 8 spatial structures. */
export function barStructuresFor(spatial: boolean) {
  return spatial ? SPATIAL_BAR_STRUCTURES : CORE_BAR_STRUCTURES;
}

export function BottomContextBar({
  activeOperation,
  selectedStructure,
  spatial,
  onSelectStructure,
}: BottomContextBarProps) {
  const [hoveredStructure, setHoveredStructure] = useState<string | null>(null);

  if (activeOperation !== "place") return null;

  return (
      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center px-4">
        <div
          className="pointer-events-auto flex items-center gap-1.5 vs-glass !rounded-2xl px-2.5 py-1.5"
          onMouseLeave={() => setHoveredStructure(null)}
        >
          {barStructuresFor(spatial).map(({ id, label, Icon }) => {
            const active = selectedStructure === id;
            const isHovered = hoveredStructure === id;
            return (
              <div
                key={id}
                className="relative"
                onMouseEnter={() => setHoveredStructure(id)}
              >
                {isHovered && (
                  <div className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-black/10 bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-[#111827] shadow-lg">
                    {label}
                  </div>
                )}
                <button
                  type="button"
                  aria-label={label}
                  onClick={() => onSelectStructure(id)}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                    active
                      ? "bg-[#3b7a42] text-white shadow-sm"
                      : "bg-black/[0.05] text-[#1f2937] hover:bg-black/[0.06] hover:text-[#111827]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
}
