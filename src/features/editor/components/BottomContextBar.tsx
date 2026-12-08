"use client";

import React, { useState } from "react";
import {
  Box,
  PaintBucket,
  Castle,
  Cog,
  Columns3,
  Footprints,
  Grid3x3,
  Home,
  Landmark,
  Route,
  Sparkles,
  Sun,
  Tent,
  Trees,
  Umbrella,
} from "lucide-react";
import { getStyleArchitectureProfile, listStylePacks, SPATIAL_BRUSHES } from "@/engine";
import { EditorOperation, StyleBrushSettings } from "@/shared/types/editor";

interface BottomContextBarProps {
  activeOperation: EditorOperation;
  selectedStructure: string;
  /** True for spatial-model documents (they use the spatial structure set). */
  spatial: boolean;
  styleBrush: StyleBrushSettings;
  onSelectStructure: (id: string) => void;
  onChangeStyleBrush: (patch: Partial<StyleBrushSettings>) => void;
  onApplyStyleAll: () => void;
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

interface StyleGroupDef {
  id: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  styleIds: string[];
}

const STYLE_GROUPS: StyleGroupDef[] = [
  {
    id: "whitebox",
    label: "白模 (無風格)",
    Icon: Box,
    styleIds: ["none"],
  },
  {
    id: "european",
    label: "西歐與古典風格",
    Icon: Castle,
    styleIds: ["medieval", "castle", "rustic", "gothic_euro", "baroque_med", "nordic_viking"],
  },
  {
    id: "east_asian",
    label: "東亞古建風格",
    Icon: Landmark,
    styleIds: ["chinese_imperial", "japanese_traditional", "arcane_sakura"],
  },
  {
    id: "desert_moorish",
    label: "沙漠與伊斯蘭摩爾",
    Icon: Sun,
    styleIds: ["desert", "islamic_moorish"],
  },
  {
    id: "steampunk_ruins",
    label: "蒸氣龐克與苔蘚遺跡",
    Icon: Cog,
    styleIds: ["steampunk", "overgrown_ruins"],
  },
];

/** Display order of styles in the flat style row. */
const STYLE_ORDER = STYLE_GROUPS.flatMap((g) => g.styleIds);

export function BottomContextBar({
  activeOperation,
  selectedStructure,
  spatial,
  styleBrush,
  onSelectStructure,
  onChangeStyleBrush,
  onApplyStyleAll,
}: BottomContextBarProps) {
  const [hoveredStructure, setHoveredStructure] = useState<string | null>(null);

  if (activeOperation !== "place" && activeOperation !== "paint_style" && activeOperation !== "paint_bucket") {
    return null;
  }

  if (activeOperation === "place") {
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

  // Paint brush / paint bucket: one flat row of styles (no drop-down menus).
  const packs = listStylePacks();
  const styles = STYLE_ORDER.map((id) =>
    id === "none"
      ? { id, label: "白模", title: "白模（純幾何、無材質）", paletteId: undefined as string | undefined }
      : (() => {
          const pack = packs.find((p) => p.id === id);
          return pack
            ? { id, label: pack.displayName, title: `${pack.displayName} · ${getStyleArchitectureProfile(id).labelZh}`, paletteId: pack.palettes[0]?.id }
            : null;
        })()
  ).filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-1.5 px-4">
      {activeOperation === "paint_style" && (
        <div className="vs-glass pointer-events-auto flex items-center gap-1 !rounded-xl p-1 text-[11px] font-semibold">
          {(
            [
              { id: "surface", label: "表面" },
              { id: "volume", label: "整塊" },
            ] as const
          ).map((o) => (
            <button
              key={o.id}
              type="button"
              title="V 切換"
              onClick={() => onChangeStyleBrush({ scope: o.id })}
              className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                styleBrush.scope === o.id ? "bg-[#3b7a42] text-white" : "text-[#1f2937] hover:bg-black/[0.06]"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
      {activeOperation === "paint_bucket" && (
        <button
          type="button"
          onClick={onApplyStyleAll}
          className="pointer-events-auto flex items-center gap-1.5 rounded-xl bg-[#3b7a42] px-4 py-1.5 text-xs font-bold text-white shadow-lg hover:bg-[#316837] cursor-pointer"
        >
          <PaintBucket className="h-3.5 w-3.5" /> 套用到全部
        </button>
      )}
      <div className="vs-glass pointer-events-auto flex max-w-[max(360px,calc(100vw-680px))] items-center gap-1 !rounded-2xl px-2 py-1.5">
        <div
          className="vs-no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto"
          onWheel={(e) => {
            // Mouse wheel over the row scrolls it sideways.
            const el = e.currentTarget;
            if (el.scrollWidth > el.clientWidth) el.scrollLeft += e.deltaY + e.deltaX;
          }}
        >
        {styles.map((st) => {
          const active = styleBrush.styleId === st.id;
          return (
            <button
              key={st.id}
              type="button"
              title={activeOperation === "paint_bucket" ? `${st.title}（再點畫面套用到全部建築）` : st.title}
              onClick={() => onChangeStyleBrush({ styleId: st.id, paletteId: st.paletteId })}
              className={`shrink-0 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                active
                  ? "bg-[#3b7a42] text-white shadow-sm"
                  : "bg-black/[0.05] text-[#1f2937] hover:bg-black/[0.09]"
              }`}
            >
              {st.label}
            </button>
          );
        })}
        </div>
      </div>
    </div>
  );
}
