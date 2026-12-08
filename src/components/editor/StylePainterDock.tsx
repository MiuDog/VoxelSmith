"use client";

import React from "react";
import { Box, Dices, Layers, Paintbrush, Sparkles } from "lucide-react";
import { getStylePack, listStylePacks } from "../../engine/styles/styleRegistry";
import { StyleBrushSettings, StylePaintScope } from "../../engine/types";

interface StylePainterDockProps {
  brush: StyleBrushSettings;
  onChangeBrush: (patch: Partial<StyleBrushSettings>) => void;
  onApplyAll: () => void;
  onRerollSeed: () => void;
}

export function StylePainterDock({
  brush,
  onChangeBrush,
  onApplyAll,
  onRerollSeed,
}: StylePainterDockProps) {
  const styles = listStylePacks();
  const isNone = brush.styleId === "none";
  const activePack = isNone ? null : getStylePack(brush.styleId);

  const setScope = (scope: StylePaintScope) => onChangeBrush({ scope });

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-20 flex flex-col items-center gap-2 px-4">
      {activePack && (
        <div className="vs-pill pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl px-3 py-1.5">
          {activePack.palettes.map((pal) => {
            const active = (brush.paletteId ?? activePack.palettes[0]?.id) === pal.id;
            return (
              <button
                key={pal.id}
                type="button"
                onClick={() => onChangeBrush({ paletteId: pal.id })}
                className={`rounded-xl px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? "bg-[#294a2b] text-[#fff8e8]"
                    : "text-[#17331f] hover:bg-[#ddd7c9]"
                }`}
              >
                {pal.name}
              </button>
            );
          })}
          <div className="mx-0.5 h-5 w-px bg-[#b8bbad]/75" aria-hidden="true" />
          <button
            type="button"
            onClick={onRerollSeed}
            title="Reroll Seed (R)"
            className="flex items-center gap-1 rounded-xl border border-[#b9b5a7] bg-[#e7e3d8] px-2.5 py-1 text-xs font-bold text-[#17331f] hover:bg-[#ddd7c9] cursor-pointer"
          >
            <Dices className="h-3.5 w-3.5" /> Seed
          </button>
        </div>
      )}

      <div className="vs-pill pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl px-3 py-2">
        <div className="flex items-center rounded-xl border border-[#b9b5a7] bg-[#e7e3d8] p-0.5">
          <button
            type="button"
            title="Paint single face (V)"
            onClick={() => setScope("surface")}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
              brush.scope === "surface"
                ? "bg-[#294a2b] text-[#fff8e8]"
                : "text-[#17331f] hover:bg-[#ddd7c9]"
            }`}
          >
            <Layers className="h-3.5 w-3.5" /> 表面
          </button>
          <button
            type="button"
            title="Paint cell volume (V)"
            onClick={() => setScope("volume")}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
              brush.scope === "volume"
                ? "bg-[#294a2b] text-[#fff8e8]"
                : "text-[#17331f] hover:bg-[#ddd7c9]"
            }`}
          >
            <Box className="h-3.5 w-3.5" /> 實心
          </button>
        </div>

        <div className="mx-0.5 h-6 w-px bg-[#b8bbad]/75" aria-hidden="true" />

        <span className="mr-0.5 flex items-center gap-1 text-xs font-bold text-[#526451]">
          <Paintbrush className="h-3.5 w-3.5" />
        </span>

        <button
          type="button"
          onClick={() => onChangeBrush({ styleId: "none", paletteId: undefined })}
          className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
            isNone
              ? "bg-[#294a2b] text-[#fff8e8] shadow-sm"
              : "border border-[#b9b5a7] bg-[#e7e3d8] text-[#17331f] hover:bg-[#ddd7c9]"
          }`}
        >
          White-Box
        </button>

        {styles.map((style) => {
          const active = brush.styleId === style.id;
          return (
            <button
              key={style.id}
              type="button"
              onClick={() =>
                onChangeBrush({
                  styleId: style.id,
                  paletteId: style.palettes[0]?.id,
                })
              }
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? "bg-[#294a2b] text-[#fff8e8] shadow-sm"
                  : "border border-[#b9b5a7] bg-[#e7e3d8] text-[#17331f] hover:bg-[#ddd7c9]"
              }`}
            >
              {style.displayName}
            </button>
          );
        })}

        <div className="mx-0.5 h-6 w-px bg-[#b8bbad]/75" aria-hidden="true" />

        <button
          type="button"
          onClick={onApplyAll}
          className="flex items-center gap-1 rounded-xl bg-[#294a2b]/12 px-3 py-1.5 text-xs font-bold text-[#17331f] hover:bg-[#294a2b]/22 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" /> 套用到全部
        </button>
      </div>

      <div className="text-[11px] font-semibold text-[#526451]/90">
        Left-drag to paint · Right-drag to rotate · V to switch 表面/實心
      </div>
    </div>
  );
}
