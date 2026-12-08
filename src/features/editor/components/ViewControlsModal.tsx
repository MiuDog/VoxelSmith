"use client";

import React, { useEffect, useState } from "react";
import { Mouse, RotateCcw, X } from "lucide-react";
import {
  CONTROL_PRESETS,
  ControlPresetId,
  ControlsConfig,
  isReservedCameraKey,
  KeyBindings,
  PanBindingMode,
  RotateMouseButton,
} from "@/shared/settings/controlsConfig";
import { useEditorStore } from "@/features/editor/store/editorStore";

const KEY_LABELS: Array<{ key: keyof KeyBindings; label: string }> = [
  { key: "op_select", label: "Operation: 選取 (Select)" },
  { key: "op_place", label: "Operation: 放置 (Place)" },
  { key: "op_erase_block", label: "Operation: 擦除結構" },
  { key: "op_erase_face", label: "Operation: 擦除面" },
  { key: "op_paint_style", label: "Operation: 粉刷風格" },
  { key: "op_paint_bucket", label: "Operation: 油漆桶" },
  { key: "op_cluster", label: "Operation: 建築群生成" },
  { key: "rotate_cw", label: "Rotate Selection CW" },
  { key: "delete_selected", label: "Delete Selection" },
  { key: "toggle_scope", label: "Toggle 表面 / 實心" },
  { key: "toggle_ortho", label: "Toggle Persp / Ortho" },
  { key: "toggle_grid", label: "Toggle World Grid" },
  { key: "toggle_wireframe", label: "Toggle Wireframe" },
  { key: "reroll_seed", label: "Reroll Seed" },
  { key: "frame_camera", label: "Frame Camera" },
];

export function ViewControlsModal() {
  const [open, setOpen] = useState(false);
  const [capturingKey, setCapturingKey] = useState<keyof KeyBindings | null>(null);

  const controlsConfig = useEditorStore((s) => s.controlsConfig);
  const setControlsConfig = useEditorStore((s) => s.setControlsConfig);
  const resetControlsConfig = useEditorStore((s) => s.resetControlsConfig);

  useEffect(() => {
    if (!capturingKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setCapturingKey(null);
        return;
      }
      // WASD, space and shift move the camera; they cannot be bound to tools.
      if (isReservedCameraKey(e.key)) return;
      const nextKey = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      setControlsConfig({
        keyBindings: {
          ...controlsConfig.keyBindings,
          [capturingKey]: nextKey,
        },
      });
      setCapturingKey(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [capturingKey, controlsConfig.keyBindings, setControlsConfig]);

  const applyPreset = (id: ControlPresetId) => {
    setControlsConfig(CONTROL_PRESETS[id].patch as Partial<ControlsConfig>);
  };

  return (
    <>
      <button
        type="button"
        aria-label="Controls & Keybindings Settings"
        title="操作設定與快捷鍵"
        onClick={() => setOpen(true)}
        className="flex h-7 w-7 items-center justify-center rounded-md text-[#1f2937] hover:bg-black/[0.06] cursor-pointer"
      >
        <Mouse className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-white/30 px-4 backdrop-blur-[2px]"
          onClick={() => {
            setCapturingKey(null);
            setOpen(false);
          }}
        >
          <div
            className="max-h-[85vh] w-full max-w-xl overflow-y-auto vs-glass !bg-white/85 p-5 text-xs text-[#1f2937] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-black/10 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#111827]">
                  Controls &amp; Keybindings
                </h3>
                <p className="text-[11px] text-[#6b7280]">
                  Customize mouse navigation, drag behavior, and editor shortcuts.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetControlsConfig}
                  className="flex items-center gap-1 rounded-md border border-black/10 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-[#1f2937] hover:bg-black/[0.06] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
                <button
                  type="button"
                  aria-label="Close controls settings"
                  onClick={() => {
                    setCapturingKey(null);
                    setOpen(false);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-black/[0.06] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {/* Presets */}
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
                  Control Presets
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(CONTROL_PRESETS) as ControlPresetId[]).map((id) => {
                    const p = CONTROL_PRESETS[id];
                    const active = controlsConfig.preset === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => applyPreset(id)}
                        className={`flex flex-col rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? "border-[#4c8c53] bg-[#3b7a42]/25 text-[#111827]"
                            : "border-black/10 bg-white/80 text-[#1f2937] hover:bg-black/[0.06]"
                        }`}
                      >
                        <span className="font-bold">{p.label}</span>
                        <span className="mt-1 text-[10px] text-[#6b7280]">
                          {p.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mouse & Navigation */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-black/10 bg-white/80 p-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#6b7280]">
                    Rotate Camera
                  </label>
                  <select
                    value={controlsConfig.rotateButton}
                    onChange={(e) =>
                      setControlsConfig({
                        rotateButton: e.target.value as RotateMouseButton,
                      })
                    }
                    className="w-full rounded-md border border-black/10 bg-white/50 px-2 py-1.5 font-semibold text-[#111827] outline-none"
                  >
                    <option value="right">Right-drag</option>
                    <option value="middle">Middle-drag</option>
                    <option value="left">Left-drag (click to place)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#6b7280]">
                    Pan Camera
                  </label>
                  <select
                    value={controlsConfig.panBinding}
                    onChange={(e) =>
                      setControlsConfig({
                        panBinding: e.target.value as PanBindingMode,
                      })
                    }
                    className="w-full rounded-md border border-black/10 bg-white/50 px-2 py-1.5 font-semibold text-[#111827] outline-none"
                  >
                    <option value="middle_or_shift_right">Middle / Shift+Right</option>
                    <option value="right">Right-drag</option>
                    <option value="middle">Middle-drag</option>
                  </select>
                </div>

                <label className="flex items-center justify-between rounded-lg bg-white/50 px-2.5 py-2 cursor-pointer">
                  <span className="font-semibold">Invert Scroll Zoom</span>
                  <input
                    type="checkbox"
                    checked={controlsConfig.invertZoom}
                    onChange={(e) =>
                      setControlsConfig({ invertZoom: e.target.checked })
                    }
                    className="accent-[#4c8c53]"
                  />
                </label>

                <label className="flex items-center justify-between rounded-lg bg-white/50 px-2.5 py-2 cursor-pointer">
                  <span className="font-semibold">粉刷時連續塗刷</span>
                  <input
                    type="checkbox"
                    checked={controlsConfig.continuousDragPaint}
                    onChange={(e) =>
                      setControlsConfig({ continuousDragPaint: e.target.checked })
                    }
                    className="accent-[#4c8c53]"
                  />
                </label>

                <div className="col-span-2 space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-semibold text-[#6b7280]">視角轉動靈敏度（右鍵拖曳）</span>
                    <span className="font-bold text-[#111827]">
                      ×{(controlsConfig.lookSensitivity ?? 1).toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="視角轉動靈敏度（右鍵拖曳）"
                    min={0.2}
                    max={3}
                    step={0.1}
                    value={controlsConfig.lookSensitivity ?? 1}
                    onChange={(e) => setControlsConfig({ lookSensitivity: Number(e.target.value) })}
                    className="w-full accent-[#4c8c53]"
                  />
                </div>

                <div className="col-span-2 space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-semibold text-[#6b7280]">縮放靈敏度（滾輪）</span>
                    <span className="font-bold text-[#111827]">
                      ×{(controlsConfig.zoomSensitivity ?? 1).toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="縮放靈敏度（滾輪）"
                    min={0.2}
                    max={3}
                    step={0.1}
                    value={controlsConfig.zoomSensitivity ?? 1}
                    onChange={(e) => setControlsConfig({ zoomSensitivity: Number(e.target.value) })}
                    className="w-full accent-[#4c8c53]"
                  />
                </div>

                <div className="col-span-2 space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-semibold text-[#6b7280]">
                      移動速度（WASD／空白鍵／Shift）
                    </span>
                    <span className="font-bold text-[#111827]">
                      {controlsConfig.flySpeed} blk/s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={48}
                    step={2}
                    value={controlsConfig.flySpeed}
                    onChange={(e) =>
                      setControlsConfig({ flySpeed: Number(e.target.value) })
                    }
                    className="w-full accent-[#4c8c53]"
                  />
                </div>
              </div>

              {/* Keybindings */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#6b7280]">
                    Keyboard Shortcuts (Click to Rebind)
                  </span>
                  <span className="text-[10px] text-[#6b7280]">
                    Ctrl+Z Undo · Ctrl+Y Redo · Ctrl+S Save
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-black/10 bg-white/80 p-3">
                  {KEY_LABELS.map(({ key, label }) => {
                    const isCapturing = capturingKey === key;
                    const bound = controlsConfig.keyBindings[key];
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between rounded-md bg-white/50 px-2.5 py-1.5"
                      >
                        <span className="truncate text-[11px] text-[#1f2937]">
                          {label}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCapturingKey(key)}
                          className={`ml-2 min-w-[44px] rounded px-2 py-0.5 text-center font-mono text-[11px] font-bold cursor-pointer ${
                            isCapturing
                              ? "animate-pulse bg-[#3b7a42] text-white"
                              : "bg-black/[0.05] text-[#2f6b36] hover:bg-black/[0.06]"
                          }`}
                        >
                          {isCapturing ? "Press..." : bound.toUpperCase()}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
