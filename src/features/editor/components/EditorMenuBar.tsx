"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Box,
  Compass,
  Download,
  FileDown,
  FolderArchive,
  FolderOpen,
  Grid3X3,
  PanelRight,
  Redo2,
  Undo2,
} from "lucide-react";
import { listExporters, MinecraftVersion, SUPPORTED_MC_VERSIONS } from "@/engine";
import { CameraProjection, ViewportShading } from "@/shared/types/editor";
import { ResourcePackStatus, SaveStatus } from "@/features/editor/store/editorStore";
import { ViewControlsModal } from "./ViewControlsModal";

interface EditorMenuBarProps {
  projectName: string;
  minecraftVersion: MinecraftVersion;
  resourcePackStatus: ResourcePackStatus;
  saveStatus: SaveStatus;
  canUndo: boolean;
  canRedo: boolean;
  showGrid: boolean;
  shading: ViewportShading;
  projection: CameraProjection;
  rightPanelOpen: boolean;
  exportDisabled: boolean;
  exportingFormat: string | null;
  onRename: (name: string) => void;
  onChangeMcVersion: (version: MinecraftVersion) => void;
  onUploadResourcePack: (bytes: Uint8Array) => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleGrid: () => void;
  onToggleShading: () => void;
  onToggleProjection: () => void;
  onToggleRightPanel: () => void;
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
  minecraftVersion,
  resourcePackStatus,
  saveStatus,
  canUndo,
  canRedo,
  showGrid,
  shading,
  projection,
  rightPanelOpen,
  exportDisabled,
  exportingFormat,
  onRename,
  onChangeMcVersion,
  onUploadResourcePack,
  onUndo,
  onRedo,
  onToggleGrid,
  onToggleShading,
  onToggleProjection,
  onToggleRightPanel,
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
    { label: "Open project file…", hint: "Ctrl+O", onClick: onOpenFile },
    { label: fileName ? `Save to ${fileName}` : "Save project file…", hint: "Ctrl+S", onClick: onSaveFile },
    { label: "Save as…", hint: "Ctrl+Shift+S", onClick: onSaveFileAs },
  ];
  const zipInputRef = useRef<HTMLInputElement>(null);
  const exporters = listExporters();

  const statusText =
    saveStatus === "updating"
      ? "Solving..."
      : saveStatus === "refining"
      ? "Baking light..."
      : "Saved";

  const texLabel = resourcePackStatus.loading
    ? "Loading textures..."
    : resourcePackStatus.source === "zip"
    ? `ZIP (${resourcePackStatus.loadedCount})`
    : resourcePackStatus.source === "cdn"
    ? `Vanilla (${resourcePackStatus.loadedCount})`
    : "Built-in";

  return (
    <header className="z-40 flex h-11 shrink-0 items-center justify-between border-b border-black/10 bg-white/70 px-3 text-xs text-[#1f2937]">
      {/* Left: Back + Project Name + Save Indicator */}
      <div className="flex min-w-0 items-center gap-2.5">
        <Link
          href="/"
          onClick={(e) => {
            // beforeunload does not fire for in-app navigation.
            if (
              fileBehind &&
              !window.confirm(
                `Changes are not saved to ${fileName ?? "the project file"} yet (they are still kept in this browser). Leave the editor?`
              )
            ) {
              e.preventDefault();
            }
          }}
          title="Back to Projects"
          className="flex h-7 items-center gap-1.5 rounded-md border border-black/10 bg-white/80 px-2.5 font-semibold text-[#1f2937] hover:bg-black/[0.06] hover:text-[#111827]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Projects</span>
        </Link>

        <input
          type="text"
          value={projectName}
          onChange={(e) => onRename(e.target.value)}
          aria-label="Project name"
          className="w-32 truncate rounded-md border border-transparent bg-transparent px-2 py-1 text-xs font-bold text-[#111827] outline-none hover:border-black/10 focus:border-[#4c8c53] focus:bg-white sm:w-44"
        />

        <span className="hidden items-center gap-1.5 text-[11px] text-[#6b7280] lg:flex">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              saveStatus === "updating"
                ? "animate-pulse bg-[#eab308]"
                : saveStatus === "refining"
                ? "animate-pulse bg-[#4ade80]"
                : "bg-[#4c8c53]"
            }`}
          />
          {statusText}
        </span>

        <span
          className="hidden items-center gap-1 truncate text-[11px] text-[#6b7280] md:flex"
          title={
            fileName
              ? fileBehind
                ? `Changes not yet saved to ${fileName} (still kept in this browser)`
                : `Saved to ${fileName}`
              : "Kept in this browser only. Save a project file to keep a copy on your computer."
          }
        >
          <FileDown className="h-3 w-3 shrink-0" />
          <span className="max-w-40 truncate">{fileName ?? "Browser only"}</span>
          {fileBehind && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#eab308]" />}
        </span>
      </div>

      {/* Center: Minecraft Version + Resource Pack */}
      <div className="flex items-center gap-1.5 rounded-lg border border-black/10 bg-white/50 px-2 py-1">
        <span className="hidden text-[11px] font-semibold text-[#6b7280] sm:inline">
          MC
        </span>
        <select
          aria-label="Minecraft Version"
          value={minecraftVersion}
          onChange={(e) => onChangeMcVersion(e.target.value as MinecraftVersion)}
          className="rounded bg-white/80 px-1.5 py-0.5 text-xs font-bold text-[#2f6b36] outline-none cursor-pointer"
        >
          {SUPPORTED_MC_VERSIONS.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>

        <div className="h-3.5 w-px bg-black/10" />

        <input
          ref={zipInputRef}
          type="file"
          accept=".zip,.jar"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const buf = await file.arrayBuffer();
            onUploadResourcePack(new Uint8Array(buf));
            e.target.value = "";
          }}
        />
        <button
          type="button"
          title="Upload Vanilla Resource Pack (.zip)"
          onClick={() => zipInputRef.current?.click()}
          className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[#1f2937] hover:bg-black/[0.06] hover:text-[#111827] cursor-pointer"
        >
          <FolderArchive className="h-3.5 w-3.5 text-[#1d4ed8]" />
          <span className="hidden md:inline">{texLabel}</span>
        </button>
      </div>

      {/* Right: Quick Actions + Viewport Toggles + Export */}
      <div className="flex items-center gap-1">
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
            <span className="hidden lg:inline">{fileBusy ? "Working…" : "File"}</span>
          </button>

          {fileMenuOpen && (
            <div className="absolute right-0 top-9 z-50 w-64 rounded-xl border border-black/10 bg-white/80 p-1.5 shadow-2xl">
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
                Edits are autosaved in this browser. A .voxelsmith file keeps a copy on your computer that you can reopen anywhere.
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
            <span>{exportingFormat ? "Exporting..." : "Export"}</span>
          </button>

          {exportOpen && !exportDisabled && (
            <div className="absolute right-0 top-9 z-50 w-56 rounded-xl border border-black/10 bg-white/80 p-1.5 shadow-2xl">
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

        <button
          type="button"
          onClick={onToggleRightPanel}
          title="Toggle Inspector (\)"
          className={`flex h-7 w-7 items-center justify-center rounded-md cursor-pointer ${
            rightPanelOpen
              ? "bg-black/[0.05] text-[#111827]"
              : "text-[#6b7280] hover:bg-black/[0.06]"
          }`}
        >
          <PanelRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
