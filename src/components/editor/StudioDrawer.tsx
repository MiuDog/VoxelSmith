"use client";

import React, { useState } from "react";
import {
  Dices,
  Download,
  FolderOpen,
  Plus,
  Redo2,
  SlidersHorizontal,
  Snowflake,
  Sun,
  Undo2,
  X,
} from "lucide-react";
import { getStylePack } from "../../engine/styles/styleRegistry";
import { EditorMode, SeasonMode, TownDocument } from "../../engine/types";

interface StudioDrawerProps {
  doc: TownDocument;
  savedTowns: TownDocument[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onRerollSeed: () => void;
  onSelectPalette: (paletteId: string) => void;
  onSelectSeason: (season: SeasonMode) => void;
  onRenameTown: (name: string) => void;
  onNewTown: (mode?: EditorMode) => void;
  onLoadTown: (id: string) => void;
  onSaveJson: () => void;
}

/**
 * Discreet collapsed-by-default VoxelSmith Studio panel so the default HUD
 * preserves VoxelDreamer's 1:1 clean floating aesthetic while exposing
 * seed rerolls, palette variants, seasons, undo/redo, and local town management.
 */
export function StudioDrawer({
  doc,
  savedTowns,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onRerollSeed,
  onSelectPalette,
  onSelectSeason,
  onRenameTown,
  onNewTown,
  onLoadTown,
  onSaveJson,
}: StudioDrawerProps) {
  const [open, setOpen] = useState(false);
  const isWhitebox = doc.styleId === "none";
  const stylePack = isWhitebox ? null : getStylePack(doc.styleId);

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Open studio controls"
        onClick={() => setOpen((o) => !o)}
        className="vs-pill flex h-11 w-11 items-center justify-center rounded-full text-[#17331f] transition-transform hover:-translate-y-0.5 cursor-pointer"
      >
        <SlidersHorizontal className="h-5 w-5" />
      </button>

      {open && (
        <div className="vs-pill absolute bottom-14 left-0 z-40 w-80 rounded-3xl p-4 text-sm text-[#17331f] shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-[var(--font-display)] text-lg font-bold">
              VoxelSmith Studio
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#ddd7c9] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#526451]">
                Town Name
              </label>
              <input
                type="text"
                value={doc.name}
                onChange={(e) => onRenameTown(e.target.value)}
                className="w-full rounded-xl border border-[#b8bbad] bg-[#ece9df] px-3 py-1.5 text-sm font-medium text-[#17331f] outline-none focus:border-[#294a2b]"
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                className="flex items-center justify-center gap-1 rounded-xl border border-[#b9b5a7] bg-[#e7e3d8] px-2.5 py-2 text-xs font-bold disabled:opacity-40 hover:bg-[#ddd7c9] cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" /> Undo
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={onRedo}
                className="flex items-center justify-center gap-1 rounded-xl border border-[#b9b5a7] bg-[#e7e3d8] px-2.5 py-2 text-xs font-bold disabled:opacity-40 hover:bg-[#ddd7c9] cursor-pointer"
              >
                <Redo2 className="h-3.5 w-3.5" /> Redo
              </button>
              <button
                type="button"
                onClick={onRerollSeed}
                className="flex items-center justify-center gap-1 rounded-xl border border-[#b9b5a7] bg-[#e7e3d8] px-2.5 py-2 text-xs font-bold hover:bg-[#ddd7c9] cursor-pointer"
              >
                <Dices className="h-3.5 w-3.5" /> Seed
              </button>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#526451]">
                {stylePack ? `Palette Variant (${stylePack.displayName})` : "Style"}
              </span>
              {stylePack ? (
                <div className="flex flex-wrap gap-1.5">
                  {stylePack.palettes.map((pal) => {
                    const active = (doc.paletteId ?? stylePack.palettes[0]?.id) === pal.id;
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() => onSelectPalette(pal.id)}
                        className={`rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? "bg-[#294a2b] text-[#fff8e8]"
                            : "border border-[#b9b5a7] bg-[#e7e3d8] text-[#17331f] hover:bg-[#ddd7c9]"
                        }`}
                      >
                        {pal.name}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-[#b9b5a7] bg-[#e7e3d8]/70 px-3 py-2 text-xs font-semibold text-[#526451]">
                  White-Box (Unpainted) — switch to Style mode to paint
                </div>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-[#526451]">
                Season
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectSeason("summer")}
                  className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold cursor-pointer ${
                    doc.season === "summer"
                      ? "bg-[#294a2b] text-[#fff8e8]"
                      : "bg-[#e7e3d8] text-[#17331f]"
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" /> Summer
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSeason("winter")}
                  className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold cursor-pointer ${
                    doc.season === "winter"
                      ? "bg-[#294a2b] text-[#fff8e8]"
                      : "bg-[#e7e3d8] text-[#17331f]"
                  }`}
                >
                  <Snowflake className="h-3.5 w-3.5" /> Winter
                </button>
              </div>
            </div>

            <div className="border-t border-[#b8bbad]/70 pt-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-[#526451]">
                  <FolderOpen className="h-3.5 w-3.5" /> Saved ({savedTowns.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onSaveJson}
                    className="flex items-center gap-1 rounded-lg border border-[#b9b5a7] bg-[#e7e3d8] px-2 py-1 text-xs font-bold text-[#17331f] hover:bg-[#ddd7c9] cursor-pointer"
                  >
                    <Download className="h-3 w-3" /> .json
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onNewTown();
                    }}
                    className="flex items-center gap-1 rounded-lg bg-[#294a2b] px-2.5 py-1 text-xs font-bold text-[#fff8e8] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> New
                  </button>
                </div>
              </div>

              {savedTowns.length > 0 && (
                <div className="max-h-28 space-y-1 overflow-y-auto pr-1">
                  {savedTowns.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onLoadTown(t.id);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                        t.id === doc.id
                          ? "bg-[#294a2b]/15 font-bold text-[#17331f]"
                          : "hover:bg-[#e7e3d8]"
                      }`}
                    >
                      <span className="truncate">{t.name}</span>
                      <span className="ml-2 shrink-0 text-[11px] text-[#526451]">
                        {Object.keys(t.cells).length} cells
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
