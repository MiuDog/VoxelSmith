"use client";

import React from "react";
import { listStylePacks } from "../../engine/styles/styleRegistry";

interface StylePickerOverlayProps {
  onSelectStyle: (styleId: string) => void;
}

export function StylePickerOverlay({ onSelectStyle }: StylePickerOverlayProps) {
  const styles = listStylePacks();

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col items-center justify-center px-4 backdrop-blur-md"
      style={{ backgroundColor: "rgba(216, 221, 224, 0.56)" }}
    >
      <div className="mb-7 rounded-full bg-[#f2efe6]/95 px-7 py-2.5 shadow-lg border border-[#b8bbad]/70">
        <h2 className="text-2xl sm:text-3xl font-semibold text-[#17331f]">
          Which style will you build?
        </h2>
      </div>

      <div className="grid w-full max-w-2xl grid-cols-1 gap-5 sm:grid-cols-2">
        {styles.map((style) => {
          const isDesert = style.id === "desert";
          return (
            <button
              key={style.id}
              type="button"
              onClick={() => onSelectStyle(style.id)}
              className="group relative flex flex-col overflow-hidden rounded-3xl border-2 border-[#b8bbad]/80 bg-[#f2efe6]/95 p-5 text-left shadow-xl transition-all duration-200 hover:-translate-y-1 hover:border-[#294a2b] hover:shadow-2xl cursor-pointer"
            >
              {/* Stylized architectural preview illustration */}
              <div
                className="relative mb-4 flex h-44 w-full items-center justify-center overflow-hidden rounded-2xl border border-[#b8bbad]/60"
                style={{
                  background: isDesert
                    ? "linear-gradient(180deg, #dce6ed 0%, #e7dec7 65%, #79a749 100%)"
                    : "linear-gradient(180deg, #d7e0e5 0%, #c8d7b8 65%, #689838 100%)",
                }}
              >
                {isDesert ? (
                  <svg viewBox="0 0 220 150" className="h-36 w-52 drop-shadow-md">
                    {/* Desert Courtyard & Striped Canopy */}
                    <rect x="44" y="54" width="60" height="62" fill="#dcc48c" stroke="#9d8556" strokeWidth="2" />
                    <rect x="44" y="46" width="12" height="8" fill="#dcc48c" />
                    <rect x="68" y="46" width="12" height="8" fill="#dcc48c" />
                    <rect x="92" y="46" width="12" height="8" fill="#dcc48c" />
                    <rect x="104" y="72" width="70" height="44" fill="#d3b87e" stroke="#9d8556" strokeWidth="2" />
                    <rect x="104" y="64" width="10" height="8" fill="#d3b87e" />
                    <rect x="124" y="64" width="10" height="8" fill="#d3b87e" />
                    <rect x="144" y="64" width="10" height="8" fill="#d3b87e" />
                    <rect x="164" y="64" width="10" height="8" fill="#d3b87e" />
                    {/* Striped red & white awning */}
                    <polygon points="108,86 168,86 176,102 114,102" fill="#be463c" />
                    <polygon points="120,86 132,86 138,102 126,102" fill="#f3f0e8" />
                    <polygon points="144,86 156,86 162,102 150,102" fill="#f3f0e8" />
                    {/* Dark oak door & lattice windows */}
                    <rect x="64" y="88" width="18" height="28" fill="#523722" />
                    <rect x="64" y="64" width="14" height="14" fill="#6b4a30" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 220 150" className="h-36 w-52 drop-shadow-md">
                    {/* Medieval Timber House & Gable Roof */}
                    <rect x="52" y="92" width="116" height="32" fill="#8b8a84" stroke="#5f5e59" strokeWidth="2" />
                    <rect x="56" y="60" width="108" height="34" fill="#ece6da" stroke="#7d5836" strokeWidth="3" />
                    <rect x="56" y="60" width="8" height="64" fill="#9a6b3f" />
                    <rect x="156" y="60" width="8" height="64" fill="#9a6b3f" />
                    {/* Steep pitched spruce roof */}
                    <polygon points="40,64 110,20 180,64" fill="#7c5432" stroke="#53361e" strokeWidth="2" />
                    <polygon points="62,64 110,32 158,64" fill="#ece6da" stroke="#7d5836" strokeWidth="2" />
                    {/* Door & shuttered window */}
                    <rect x="74" y="96" width="18" height="28" fill="#5d3f25" />
                    <rect x="118" y="68" width="18" height="16" fill="#9fc4d4" stroke="#6f4d2d" strokeWidth="2" />
                    <rect x="148" y="24" width="12" height="24" fill="#85837d" />
                  </svg>
                )}
              </div>

              <div className="flex items-center justify-between">
                <span className="font-[var(--font-display)] text-2xl font-bold text-[#17331f]">
                  {style.displayName}
                </span>
                <span className="rounded-full bg-[#294a2b] px-3.5 py-1 text-xs font-bold text-[#fff8e8] transition-transform group-hover:translate-x-0.5">
                  Start →
                </span>
              </div>
              <p className="mt-1.5 text-sm leading-snug text-[#526451]">
                {style.tagline}
              </p>
            </button>
          );
        })}
      </div>

      <div className="mt-5 w-full max-w-2xl rounded-2xl border border-[#b8bbad]/70 bg-[#e7e3d8]/85 px-5 py-2.5 text-center text-sm font-semibold text-[#526451]">
        More styles coming — architecture plug-in system ready for future style packs
      </div>
    </div>
  );
}
