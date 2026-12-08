"use client";

import React, { useState } from "react";
import {
  Box,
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
  const [hoveredStyleGroup, setHoveredStyleGroup] = useState<string | null>(null);

  if (activeOperation !== "place" && activeOperation !== "paint_style") {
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

  // activeOperation === "paint_style"
  const allStyles = listStylePacks();

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center px-4">
      <div
        className="pointer-events-auto flex items-center gap-1.5 vs-glass !rounded-2xl px-2.5 py-1.5"
        onMouseLeave={() => setHoveredStyleGroup(null)}
      >
        {STYLE_GROUPS.map((grp) => {
          const isHovered = hoveredStyleGroup === grp.id;
          const hasActive = grp.styleIds.includes(styleBrush.styleId);
          const Icon = grp.Icon;
          const groupPacks = grp.styleIds
            .filter((id) => id !== "none")
            .map((id) => allStyles.find((p) => p.id === id))
            .filter(Boolean);

          return (
            <div
              key={grp.id}
              className="relative"
              onMouseEnter={() => setHoveredStyleGroup(grp.id)}
            >
              {isHovered && (
                <div className="absolute bottom-full left-1/2 z-30 w-80 -translate-x-1/2 pb-2">
                  <div className="max-h-80 overflow-y-auto rounded-xl border border-black/10 bg-white/85 p-2.5 shadow-2xl backdrop-blur-md">
                    <div className="mb-2 flex items-center justify-between border-b border-black/10 pb-1.5 text-[11px] font-bold text-[#111827]">
                      <span>{grp.label}</span>
                      <span className="text-[9px] font-normal text-[#6b7280]">
                        選擇色板與編輯方式
                      </span>
                    </div>

                    <div className="mb-2.5 space-y-1.5 rounded-lg border border-black/10 bg-white/80 p-2">
                      <div className="text-[10px] font-bold text-[#6b7280]">
                        編輯方式 (快捷鍵 V 切換範圍)
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          onClick={() => onChangeStyleBrush({ scope: "surface" })}
                          className={`rounded py-1 text-[10px] font-semibold cursor-pointer ${
                            styleBrush.scope === "surface"
                              ? "bg-[#3b7a42] text-white"
                              : "bg-black/[0.05] text-[#1f2937] hover:bg-black/[0.06]"
                          }`}
                        >
                          表面粉刷
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeStyleBrush({ scope: "volume" })}
                          className={`rounded py-1 text-[10px] font-semibold cursor-pointer ${
                            styleBrush.scope === "volume"
                              ? "bg-[#3b7a42] text-white"
                              : "bg-black/[0.05] text-[#1f2937] hover:bg-black/[0.06]"
                          }`}
                        >
                          整塊粉刷
                        </button>
                        <button
                          type="button"
                          onClick={onApplyStyleAll}
                          className="flex items-center justify-center gap-0.5 rounded bg-[#0ea5e9]/20 py-1 text-[10px] font-bold text-[#075985] hover:bg-[#0ea5e9]/30 cursor-pointer"
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          套用全部
                        </button>
                      </div>
                    </div>

                    {grp.styleIds.includes("none") ? (
                      <button
                        type="button"
                        onClick={() => {
                          onChangeStyleBrush({ styleId: "none", paletteId: undefined });
                          setHoveredStyleGroup(null);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[11px] font-semibold cursor-pointer ${
                          styleBrush.styleId === "none"
                            ? "bg-[#e5e7eb] text-[#181a1f]"
                            : "bg-white/80 text-[#1f2937] hover:bg-black/[0.06]"
                        }`}
                      >
                        <span>白模結構（純幾何無材質）</span>
                        <span className="text-[9px] opacity-75">套用</span>
                      </button>
                    ) : (
                      <div className="space-y-2">
                        {groupPacks.map((pack) => {
                          if (!pack) return null;
                          const profile = getStyleArchitectureProfile(pack.id);
                          return (
                            <div
                              key={pack.id}
                              className="rounded-lg border border-black/10 bg-white/80 p-2"
                            >
                              <div className="mb-1 flex items-center justify-between gap-1">
                                <span className="text-[11px] font-bold text-[#111827]">
                                  {pack.displayName}
                                </span>
                                <span className="rounded bg-[#3b7a42]/20 px-1.5 py-0.5 text-[9px] font-semibold text-[#2f6b36]">
                                  {profile.labelZh}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {pack.palettes.map((pal) => {
                                  const active =
                                    styleBrush.styleId === pack.id &&
                                    styleBrush.paletteId === pal.id;
                                  return (
                                    <button
                                      key={pal.id}
                                      type="button"
                                      title={pal.description}
                                      onClick={() => {
                                        onChangeStyleBrush({
                                          styleId: pack.id,
                                          paletteId: pal.id,
                                        });
                                        setHoveredStyleGroup(null);
                                      }}
                                      className={`rounded px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                                        active
                                          ? "bg-[#3b7a42] text-white"
                                          : "bg-black/[0.05] text-[#1f2937] hover:bg-black/[0.06]"
                                      }`}
                                    >
                                      {pal.name}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <button
                type="button"
                aria-label={grp.label}
                onClick={() => setHoveredStyleGroup(isHovered ? null : grp.id)}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  isHovered || hasActive
                    ? "bg-[#3b7a42] text-white"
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
