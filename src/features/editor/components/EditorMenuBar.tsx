"use client";

import React, { useState } from "react";
import {
  Box,
  Compass,
  Download,
  FolderOpen,
  Grid3X3,
  LayoutGrid,
  Redo2,
  Undo2,
} from "lucide-react";
import { listExporters } from "@/engine";
import { CameraProjection, ViewportShading } from "@/shared/types/editor";
import { SaveStatus } from "@/features/editor/store/editorStore";
import { ViewControlsModal } from "./ViewControlsModal";

interface EditorMenuBarProps {
  projectName: string;
  saveStatus: SaveStatus;
  canUndo: boolean;
  canRedo: boolean;
  showGrid: boolean;
  shading: ViewportShading;
  projection: CameraProjection;
  exportDisabled: boolean;
  exportingFormat: string | null;
  onRename: (name: string) => void;
  onOpenProjects: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleGrid: () => void;
  onToggleShading: () => void;
  onToggleProjection: () => void;
  /** Name of the linked local .voxelsmith file, if any. */
  fileName: string | null;
  /** True when the linked file is older than the editor state. */
  fileBehind: boolean;
  fileBusy: boolean;
  onOpenFile: () => void;
  onSaveFile: () => void;
  onSaveFileAs: () => void;
  onExport: (exporterId: string) => void;
}

export function EditorMenuBar({
  projectName,
  saveStatus,
  canUndo,
  canRedo,
  showGrid,
  shading,
  projection,
  exportDisabled,
  exportingFormat,
  onRename,
  onOpenProjects,
  onUndo,
  onRedo,
  onToggleGrid,
  onToggleShading,
  onToggleProjection,
  fileName,
  fileBehind,
  fileBusy,
  onOpenFile,
  onSaveFile,
  onSaveFileAs,
  onExport,
}: EditorMenuBarProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const fileMenuItems: Array<{ label: string; hint: string; onClick: () => void }> = [
    { label: "開啟專案檔…", hint: "Ctrl+O", onClick: onOpenFile },
    { label: fileName ? `儲存到 ${fileName}` : "儲存專案檔…", hint: "Ctrl+S", onClick: onSaveFile },
    { label: "另存新檔…", hint: "Ctrl+Shift+S", onClick: onSaveFileAs },
  ];
  const exporters = listExporters();

  const statusText =
    saveStatus === "updating"
      ? "計算中…"
      : saveStatus === "refining"
      ? "烘焙光照…"
      : fileName
      ? fileBehind
        ? `${fileName} · 未存檔`
        : fileName
      : "已自動保存";

  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-40 flex items-start justify-between gap-3 text-xs text-[#1f2937]">
      {/* Left: Projects + name + save state */}
      <div className="vs-glass pointer-events-auto flex min-w-0 items-center gap-2 px-1.5 py-1.5">
        <button
          type="button"
          onClick={onOpenProjects}
          title="專案：新建、開啟、最近、設定"
          className="flex h-7 items-center gap-1.5 rounded-lg bg-[#3b7a42] px-2.5 font-bold text-white hover:bg-[#316837] cursor-pointer"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span>專案</span>
        </button>

        <input
          type="text"
          value={projectName}
          onChange={(e) => onRename(e.target.value)}
          aria-label="Project name"
          className="w-32 truncate rounded-md border border-transparent bg-transparent px-1.5 py-1 text-xs font-bold text-[#111827] outline-none hover:border-black/10 focus:border-[#4c8c53] focus:bg-white sm:w-44"
        />

        <span
          className="hidden items-center gap-1.5 pr-1.5 text-[11px] text-[#6b7280] md:flex"
          title={
            fileName
              ? fileBehind
                ? `尚未存到 ${fileName}（瀏覽器內已自動保存）`
                : `已存到 ${fileName}`
              : "只保存在這個瀏覽器。用「檔案 → 儲存」可在電腦上留一份。"
          }
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
              saveStatus === "updating" || saveStatus === "refining"
                ? "animate-pulse bg-[#eab308]"
                : fileBehind
                ? "bg-[#eab308]"
                : "bg-[#4c8c53]"
            }`}
          />
          <span className="max-w-36 truncate">{statusText}</span>
        </span>
      </div>

      {/* Right: Quick Actions + Viewport Toggles + Export */}
      <div className="vs-glass pointer-events-auto flex items-center gap-1 px-1.5 py-1.5">
        <button
          type="button"
          disabled={!canUndo}
          onClick={onUndo}
          title="Undo (Ctrl+Z)"
          className="flex h-7 w-7 items-center justify-center rounded-md text-[#1f2937] hover:bg-black/[0.06] disabled:opacity-35 cursor-pointer"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={!canRedo}
          onClick={onRedo}
          title="Redo (Ctrl+Y)"
          className="flex h-7 w-7 items-center justify-center rounded-md text-[#1f2937] hover:bg-black/[0.06] disabled:opacity-35 cursor-pointer"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>

        <div className="mx-1 h-4 w-px bg-black/10" />

        <button
          type="button"
          onClick={onToggleGrid}
          title="Toggle World Grid (G)"
          className={`flex h-7 items-center gap-1 rounded-md px-2 font-semibold cursor-pointer ${
            showGrid
              ? "bg-black/[0.05] text-[#2f6b36]"
              : "text-[#6b7280] hover:bg-black/[0.06]"
          }`}
        >
          <Grid3X3 className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">Grid</span>
        </button>

        <button
          type="button"
          onClick={onToggleShading}
          title="Toggle Wireframe (Z)"
          className={`flex h-7 items-center gap-1 rounded-md px-2 font-semibold cursor-pointer ${
            shading === "wireframe"
              ? "bg-black/[0.05] text-[#1d4ed8]"
              : "text-[#6b7280] hover:bg-black/[0.06]"
          }`}
        >
          <Box className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">
            {shading === "wireframe" ? "Wire" : "Lit"}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleProjection}
          title="Toggle Perspective / Orthographic (O)"
          className={`hidden h-7 items-center gap-1 rounded-md px-2 font-semibold sm:flex cursor-pointer ${
            projection === "orthographic"
              ? "bg-black/[0.05] text-[#a16207]"
              : "text-[#6b7280] hover:bg-black/[0.06]"
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">
            {projection === "orthographic" ? "Ortho" : "Persp"}
          </span>
        </button>

        <div className="mx-1 h-4 w-px bg-black/10" />

        <ViewControlsModal />

        <div className="relative">
          <button
            type="button"
            disabled={fileBusy}
            onClick={() => setFileMenuOpen((o) => !o)}
            title="Open or save a local .voxelsmith project file"
            className="flex h-7 items-center gap-1 rounded-md border border-black/10 bg-white/80 px-2 font-semibold text-[#1f2937] hover:bg-black/[0.06] disabled:opacity-50 cursor-pointer"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">{fileBusy ? "處理中…" : "檔案"}</span>
          </button>

          {fileMenuOpen && (
            <div className="absolute right-0 top-10 z-50 w-64 vs-glass !bg-white/90 p-1.5">
              {fileMenuItems.map((item) => (
                <button
                  key={item.hint}
                  type="button"
                  onClick={() => {
                    setFileMenuOpen(false);
                    item.onClick();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-black/[0.06] cursor-pointer"
                >
                  <span className="truncate text-xs font-bold text-[#111827]">{item.label}</span>
                  <span className="shrink-0 font-mono text-[10px] text-[#6b7280]">{item.hint}</span>
                </button>
              ))}
              <p className="px-2.5 pb-1 pt-1.5 text-[10px] leading-snug text-[#6b7280]">
                編輯內容會自動保存在瀏覽器；.voxelsmith 檔可以在電腦上留一份，隨時再開。
              </p>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            disabled={exportDisabled || Boolean(exportingFormat)}
            onClick={() => setExportOpen((o) => !o)}
            className="flex h-7 items-center gap-1.5 rounded-md bg-[#3b7a42] px-2.5 font-bold text-white hover:bg-[#316837] disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exportingFormat ? "匯出中…" : "匯出"}</span>
          </button>

          {exportOpen && !exportDisabled && (
            <div className="absolute right-0 top-10 z-50 w-56 vs-glass !bg-white/90 p-1.5">
              {exporters.map((exp) => (
                <button
                  key={exp.id}
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onExport(exp.id);
                  }}
                  className="flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left hover:bg-black/[0.06] cursor-pointer"
                >
                  <span className="text-xs font-bold text-[#111827]">
                    {exp.label} ({exp.extension})
                  </span>
                  <span className="text-[10px] text-[#6b7280]">{exp.subtitle}</span>
                </button>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
