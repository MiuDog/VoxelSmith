"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Dices,
  Equal,
  Mountain,
  Paintbrush,
  Sliders,
  Trash2,
  Waves,
  X,
} from "lucide-react";
import { TerrainPresetId } from "../../engine/terrain/terrainEngine";
import {
  TerrainBrushSettings,
  TerrainBrushType,
  TerrainConfig,
  TerrainSurfaceType,
} from "../../engine/types";

interface TerrainDockProps {
  terrain: TerrainConfig | undefined;
  brush: TerrainBrushSettings;
  onChangeBrush: (patch: Partial<TerrainBrushSettings>) => void;
  onGenerate: (params: {
    preset?: TerrainPresetId;
    seed?: number;
    amplitude?: number;
    frequency?: number;
    octaves?: number;
    waterLevel?: number;
    baseHeight?: number;
    flat?: boolean;
  }) => void;
  onClearTerrain: () => void;
}

const BRUSHES: Array<{
  id: TerrainBrushType;
  label: string;
  shortcut: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "raise", label: "Raise", shortcut: "1", Icon: ArrowUpFromLine },
  { id: "lower", label: "Lower", shortcut: "2", Icon: ArrowDownToLine },
  { id: "smooth", label: "Smooth", shortcut: "3", Icon: Waves },
  { id: "flatten", label: "Flatten", shortcut: "4", Icon: Equal },
  { id: "paint_surface", label: "Surface", shortcut: "5", Icon: Paintbrush },
];

const SURFACES: Array<{ id: TerrainSurfaceType; label: string; swatch: string }> = [
  { id: "grass", label: "Grass", swatch: "#6aa038" },
  { id: "dirt", label: "Dirt", swatch: "#886242" },
  { id: "stone", label: "Stone", swatch: "#848686" },
  { id: "sand", label: "Sand", swatch: "#e2d4a2" },
  { id: "snow", label: "Snow", swatch: "#f2f6fa" },
  { id: "gravel", label: "Gravel", swatch: "#8e8a86" },
];

const PRESETS: Array<{ id: TerrainPresetId; label: string }> = [
  { id: "meadow", label: "Meadow Hills" },
  { id: "alpine", label: "Alpine Peaks" },
  { id: "desert_dunes", label: "Desert Dunes" },
  { id: "flat", label: "Flat Base" },
];

export function TerrainDock({
  terrain,
  brush,
  onChangeBrush,
  onGenerate,
  onClearTerrain,
}: TerrainDockProps) {
  const [showGen, setShowGen] = useState(false);
  const [preset, setPreset] = useState<TerrainPresetId>("meadow");
  const [seed, setSeed] = useState<number>(terrain?.seed ?? 42197);
  const [amplitude, setAmplitude] = useState<number>(terrain?.amplitude ?? 5);
  const [frequency, setFrequency] = useState<number>(terrain?.frequency ?? 0.055);
  const [waterLevel, setWaterLevel] = useState<number>(terrain?.waterLevel ?? 2);

  useEffect(() => {
    if (!terrain?.enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const match = BRUSHES.find((b) => b.shortcut === e.key);
      if (match) {
        onChangeBrush({ tool: match.id });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [terrain?.enabled, onChangeBrush]);

  if (!terrain?.enabled) {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-20 flex justify-center px-4">
        <div className="vs-pill pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl px-3.5 py-2.5">
          <span className="mr-1 text-xs font-bold text-[#526451]">
            No terrain yet
          </span>
          <button
            type="button"
            onClick={() => onGenerate({ preset: "meadow" })}
            className="flex items-center gap-1.5 rounded-xl bg-[#294a2b] px-3.5 py-2 text-xs font-bold text-[#fff8e8] transition-colors hover:bg-[#1f3b21] cursor-pointer"
          >
            <Mountain className="h-3.5 w-3.5" />
            生成程序地形
          </button>
          <button
            type="button"
            onClick={() => onGenerate({ flat: true, baseHeight: 3 })}
            className="flex items-center gap-1.5 rounded-xl border border-[#b9b5a7] bg-[#e7e3d8] px-3.5 py-2 text-xs font-bold text-[#17331f] transition-colors hover:bg-[#ddd7c9] cursor-pointer"
          >
            平坦地基
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-20 flex flex-col items-center gap-2 px-4">
      {showGen && (
        <div className="vs-pill pointer-events-auto w-80 rounded-3xl p-4 text-xs text-[#17331f] shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-[var(--font-display)] text-base font-bold">
              Terrain Generator
            </span>
            <button
              type="button"
              onClick={() => setShowGen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#ddd7c9] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPreset(p.id);
                    onGenerate({ preset: p.id, seed });
                  }}
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    preset === p.id
                      ? "bg-[#294a2b] text-[#fff8e8]"
                      : "border border-[#b9b5a7] bg-[#e7e3d8] text-[#17331f] hover:bg-[#ddd7c9]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label className="w-16 font-bold text-[#526451]">Seed</label>
              <input
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value) || 1)}
                className="flex-1 rounded-lg border border-[#b8bbad] bg-[#ece9df] px-2 py-1 text-xs font-semibold"
              />
              <button
                type="button"
                title="Reroll Seed"
                onClick={() => {
                  const s = Math.floor(Math.random() * 999999) + 1;
                  setSeed(s);
                  onGenerate({ preset, seed: s, amplitude, frequency, waterLevel });
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#b9b5a7] bg-[#e7e3d8] hover:bg-[#ddd7c9] cursor-pointer"
              >
                <Dices className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-bold text-[#526451]">
                <span>Amplitude</span>
                <span>{amplitude}</span>
              </div>
              <input
                type="range"
                min={0}
                max={18}
                step={1}
                value={amplitude}
                onChange={(e) => setAmplitude(Number(e.target.value))}
                className="w-full accent-[#294a2b]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-bold text-[#526451]">
                <span>Frequency</span>
                <span>{frequency.toFixed(3)}</span>
              </div>
              <input
                type="range"
                min={0.02}
                max={0.14}
                step={0.005}
                value={frequency}
                onChange={(e) => setFrequency(Number(e.target.value))}
                className="w-full accent-[#294a2b]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-bold text-[#526451]">
                <span>Water Level</span>
                <span>{waterLevel === 0 ? "Off" : waterLevel}</span>
              </div>
              <input
                type="range"
                min={0}
                max={8}
                step={1}
                value={waterLevel}
                onChange={(e) => setWaterLevel(Number(e.target.value))}
                className="w-full accent-[#294a2b]"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  onGenerate({ preset, seed, amplitude, frequency, waterLevel })
                }
                className="flex-1 rounded-xl bg-[#294a2b] py-2 text-xs font-bold text-[#fff8e8] hover:bg-[#1f3b21] cursor-pointer"
              >
                Regenerate
              </button>
              <button
                type="button"
                title="Clear Terrain"
                onClick={() => {
                  setShowGen(false);
                  onClearTerrain();
                }}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#b9b5a7] bg-[#f2dcd5] text-[#9b392f] hover:bg-[#eabfb5] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {brush.tool === "paint_surface" && (
        <div className="vs-pill pointer-events-auto flex items-center gap-1.5 rounded-2xl px-2.5 py-1.5">
          {SURFACES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onChangeBrush({ surface: s.id })}
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                brush.surface === s.id
                  ? "bg-[#294a2b] text-[#fff8e8]"
                  : "text-[#17331f] hover:bg-[#ddd7c9]"
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full border border-black/20"
                style={{ backgroundColor: s.swatch }}
              />
              {s.label}
            </button>
          ))}
        </div>
      )}

      <div className="vs-pill pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl px-2.5 py-2">
        <div className="flex items-center gap-1">
          {BRUSHES.map(({ id, label, shortcut, Icon }) => {
            const active = brush.tool === id;
            return (
              <button
                key={id}
                type="button"
                title={`${label} (${shortcut})`}
                onClick={() => onChangeBrush({ tool: id })}
                className={`flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? "bg-[#294a2b] text-[#fff8e8] shadow-sm"
                    : "text-[#17331f] hover:bg-[#ddd7c9]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>

        <div className="h-7 w-px bg-[#b8bbad]/75" aria-hidden="true" />

        <div className="flex items-center gap-3 px-1 text-xs font-bold text-[#526451]">
          <label className="flex items-center gap-1.5">
            <span>R {brush.radius}</span>
            <input
              type="range"
              min={1}
              max={10}
              step={1}
              value={brush.radius}
              onChange={(e) => onChangeBrush({ radius: Number(e.target.value) })}
              className="w-16 accent-[#294a2b]"
            />
          </label>
          {brush.tool !== "paint_surface" && (
            <label className="hidden items-center gap-1.5 sm:flex">
              <span>S {brush.strength.toFixed(1)}</span>
              <input
                type="range"
                min={0.2}
                max={3.0}
                step={0.2}
                value={brush.strength}
                onChange={(e) => onChangeBrush({ strength: Number(e.target.value) })}
                className="w-16 accent-[#294a2b]"
              />
            </label>
          )}
        </div>

        <div className="h-7 w-px bg-[#b8bbad]/75" aria-hidden="true" />

        <button
          type="button"
          onClick={() => setShowGen((v) => !v)}
          className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors cursor-pointer ${
            showGen
              ? "bg-[#294a2b] text-[#fff8e8]"
              : "border border-[#b9b5a7] bg-[#e7e3d8] text-[#17331f] hover:bg-[#ddd7c9]"
          }`}
        >
          <Sliders className="h-4 w-4" />
          <span className="hidden sm:inline">Generator</span>
        </button>
      </div>

      <div className="text-[11px] font-semibold text-[#526451]/90">
        Left-drag to sculpt · Right-drag to rotate · [ / ] brush size
      </div>
    </div>
  );
}
