"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Boxes,
  Download,
  FileUp,
  FolderOpen,
  Home,
  Plus,
  Trash2,
} from "lucide-react";
import { defaultTownRepository } from "@/platform/persistence/townRepository";
import { getBlocksForVersion } from "@/engine/blocks/blockRegistry";
import { importFileToTownDocument } from "@/engine/formats/importers/fileImporter";
import { isProjectFileName } from "@/engine/formats/project/projectFile";
import { pickAnyFile, readProjectFile, type ProjectFileHandle } from "@/platform/files/localProjectFiles";
import {
  adoptDroppedProject,
  adoptOpenedProject,
  downloadProject,
  pickAndAdoptProject,
  useProjectFileStore,
} from "@/store/projectFileStore";
import { ProjectFileToast } from "@/components/ProjectFileToast";
import { EXAMPLE_PRESETS } from "@/engine/presets/exampleTowns";
import { MinecraftVersion, SUPPORTED_MC_VERSIONS, TownDocument } from "@/engine/core/types";

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}

export default function ProjectMenuPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [savedTowns, setSavedTowns] = useState<TownDocument[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<MinecraftVersion>("1.21.4");
  const [loading, setLoading] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const refreshTowns = useCallback(async () => {
    const list = await defaultTownRepository.listTowns();
    setSavedTowns(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refreshTowns();
  }, [refreshTowns]);

  const openInEditor = (id: string) => router.push(`/build?town=${encodeURIComponent(id)}`);

  const handleFiles = async (files: FileList | File[] | null, handle: ProjectFileHandle | null = null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setUploadError(null);
    setImporting(true);
    try {
      if (isProjectFileName(file.name)) {
        // Opening a project keeps its identity and links it, so Save in the editor
        // updates the same project (download-only on browsers without file access).
        const doc = await adoptOpenedProject(await readProjectFile(file, handle));
        openInEditor(doc.id);
        return;
      }
      const buf = await file.arrayBuffer();
      const doc = importFileToTownDocument(file.name, new Uint8Array(buf));
      await defaultTownRepository.saveTown(doc);
      openInEditor(doc.id);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Failed to import file."
      );
      setImporting(false);
    }
  };

  const handleDrop = async (dt: DataTransfer) => {
    const first = dt.files?.[0];
    if (first && isProjectFileName(first.name)) {
      setUploadError(null);
      const doc = await adoptDroppedProject(dt);
      if (doc) openInEditor(doc.id);
      return;
    }
    await handleFiles(dt.files);
  };

  // Click on the drop zone: use the system picker when available so an opened
  // project keeps a writable handle (Save then writes back to it).
  const handleZoneClick = async () => {
    try {
      const picked = await pickAnyFile(
        {
          "application/x-voxelsmith-project": [".voxelsmith"],
          "application/octet-stream": [".schem", ".litematic", ".nbt"],
          "application/json": [".json"],
        },
        ".voxelsmith,.json,.schem,.litematic,.nbt"
      );
      if (picked) await handleFiles([picked.file], picked.handle);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Failed to open file.");
    }
  };

  const handleOpenProject = async () => {
    setUploadError(null);
    const doc = await pickAndAdoptProject();
    if (doc) openInEditor(doc.id);
  };

  const fileBusy = useProjectFileStore((st) => st.busy);

  const handleDelete = async (id: string) => {
    await defaultTownRepository.deleteTown(id);
    await refreshTowns();
  };

  return (
    <div className="min-h-screen bg-[#f2efe6] text-[#17331f]">
      {/* Compact Workspace Header */}
      <header className="sticky top-0 z-30 border-b border-[#b8bbad]/70 bg-[#f2efe6]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#294a2b] text-[#fff8e8] shadow-sm">
              <Home className="h-5 w-5" />
            </span>
            <div>
              <span className="font-[var(--font-display)] text-2xl font-bold leading-none text-[#17331f]">
                VoxelSmith
              </span>
              <span className="ml-2.5 hidden rounded-full bg-[#e7e3d8] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#526451] sm:inline-block">
                Project Workspace
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/examples"
              className="text-sm font-bold text-[#17331f] hover:text-[#294a2b]"
            >
              Examples
            </Link>
            <Link href="/build" className="vs-btn-primary text-sm">
              <Plus className="h-4 w-4" /> Blank canvas
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-5 py-8">
        {/* Top Launcher Row: New Project + Upload File */}
        <section className="grid gap-6 lg:grid-cols-12">
          {/* New Architecture Project Card */}
          <div className="flex flex-col justify-between rounded-3xl border border-[#b8bbad] bg-[#e7e3d8]/70 p-6 lg:col-span-7">
            <div>
              <h1 className="text-3xl font-bold text-[#17331f]">
                Start a new architecture build
              </h1>
              <p className="mt-1 text-sm text-[#526451]">
                7×7×7 overlapping blocks (stride 6) with 6-face pairwise solving and Minecraft version-bound vanilla blocks.
              </p>

              <div className="mt-5">
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#526451]">
                  Target Minecraft Version
                </label>
                <div className="flex flex-wrap gap-2">
                  {SUPPORTED_MC_VERSIONS.map((v) => {
                    const active = selectedVersion === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setSelectedVersion(v)}
                        className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? "bg-[#294a2b] text-[#fff8e8] shadow-sm"
                            : "border border-[#b8bbad] bg-[#f2efe6] text-[#17331f] hover:border-[#294a2b]"
                        }`}
                      >
                        MC {v}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-[#526451]">
                  {getBlocksForVersion(selectedVersion).length} vanilla blocks enabled for{" "}
                  <strong className="text-[#17331f]">Minecraft {selectedVersion}</strong> (auto-loads vanilla textures).
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href={`/build?mc=${encodeURIComponent(selectedVersion)}`}
                className="vs-btn-primary flex-1 text-sm"
              >
                <Boxes className="h-4 w-4" /> Create Architecture Project <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Upload File to Edit */}
          <div className="flex flex-col justify-between rounded-3xl border border-[#b8bbad] bg-[#e7e3d8]/70 p-6 lg:col-span-5">
            <div>
              <h2 className="text-2xl font-bold text-[#17331f]">
                Open or import a file
              </h2>
              <p className="mt-1 text-sm text-[#526451]">
                Open a <code className="font-mono text-xs">.voxelsmith</code>{" "}
                project file from your computer, or import a Minecraft schematic (<code className="font-mono text-xs">.schem</code>,{" "}
                <code className="font-mono text-xs">.litematic</code>,{" "}
                <code className="font-mono text-xs">.nbt</code>) to view and edit.
              </p>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void handleDrop(e.dataTransfer);
              }}
              onClick={() => void handleZoneClick()}
              className={`mt-4 flex flex-1 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
                dragging
                  ? "border-[#294a2b] bg-[#689838]/15"
                  : "border-[#b8bbad] bg-[#f2efe6] hover:border-[#294a2b]"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".voxelsmith,.json,.schem,.litematic,.nbt"
                className="hidden"
                onChange={(e) => void handleFiles(e.target.files)}
              />
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#294a2b] text-[#fff8e8]">
                <FileUp className="h-6 w-6" />
              </div>
              <div className="text-sm font-bold text-[#17331f]">
                {importing
                  ? "Importing file..."
                  : "Drop file here or click to upload"}
              </div>
              <div className="mt-1 text-xs text-[#526451]">
                Supports .voxelsmith, .schem, .litematic, .nbt (and older .voxelsmith.json)
              </div>
            </div>

            <button
              type="button"
              disabled={fileBusy}
              onClick={() => void handleOpenProject()}
              className="vs-btn-secondary mt-3 text-sm disabled:opacity-50"
            >
              <FolderOpen className="h-4 w-4" /> Open project file…
            </button>

            {uploadError && (
              <div className="mt-3 rounded-xl border border-[#9b392f]/40 bg-[#f2dcd5] px-3.5 py-2 text-xs font-semibold text-[#9b392f]">
                {uploadError}
              </div>
            )}
          </div>
        </section>

        {/* Saved Local Projects */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-5 w-5 text-[#294a2b]" />
              <h2 className="text-2xl font-bold text-[#17331f]">
                Saved Projects ({savedTowns.length})
              </h2>
            </div>
          </div>

          {loading ? (
            <div className="rounded-3xl border border-[#b8bbad] bg-[#e7e3d8]/45 p-6 text-sm text-[#526451]">
              Loading local projects...
            </div>
          ) : savedTowns.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#b8bbad] bg-[#e7e3d8]/40 p-8 text-center text-sm text-[#526451]">
              No saved projects yet. Start a new build above or upload an existing file.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {savedTowns.map((town) => {
                const cellCount = Object.keys(town.cells).length;
                const elCount = town.elements?.length ?? 0;
                return (
                  <div
                    key={town.id}
                    className="flex flex-col justify-between rounded-3xl border border-[#b8bbad] bg-[#e7e3d8]/65 p-5 shadow-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-[#294a2b]/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#294a2b]">
                            {town.styleId === "none" ? "White-Box" : town.styleId}
                          </span>
                          <span className="rounded-full bg-[#689838]/15 px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-[#3b611d]">
                            MC {town.minecraftVersion ?? "1.21.4"}
                          </span>
                        </div>
                        <span className="text-xs text-[#526451]">
                          {formatRelativeTime(town.updatedAt)}
                        </span>
                      </div>
                      <h3 className="mt-2.5 truncate text-xl font-bold text-[#17331f]">
                        {town.name}
                      </h3>
                      <p className="mt-1 text-xs text-[#526451]">
                        {cellCount} macro cells
                        {elCount > 0 ? ` · ${elCount} custom object${elCount > 1 ? "s" : ""}` : ""}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <Link
                        href={`/build?town=${encodeURIComponent(town.id)}`}
                        className="vs-btn-primary min-h-[38px] flex-1 rounded-xl px-3 text-xs"
                      >
                        Open <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        type="button"
                        title="Download as .voxelsmith project file"
                        onClick={() => void downloadProject(town)}
                        className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#b9b5a7] bg-[#f2efe6] text-[#17331f] hover:bg-[#ddd7c9] cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Delete project"
                        onClick={() => void handleDelete(town.id)}
                        className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#b9b5a7] bg-[#f2efe6] text-[#9b392f] hover:bg-[#f2dcd5] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Starter Templates */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-2xl font-bold text-[#17331f]">
              Starter Templates
            </h2>
            <Link
              href="/examples"
              className="text-sm font-bold text-[#294a2b] hover:underline"
            >
              Browse gallery →
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {EXAMPLE_PRESETS.map((ex) => (
              <div
                key={ex.slug}
                className="flex flex-col justify-between rounded-3xl border border-[#b8bbad] bg-[#e7e3d8]/55 p-5"
              >
                <div>
                  <span className="inline-block rounded-full bg-[#294a2b]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#294a2b]">
                    {ex.styleLabel}
                  </span>
                  <h3 className="mt-2 text-xl font-bold text-[#17331f]">
                    {ex.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#526451]">
                    {ex.subtitle}
                  </p>
                </div>

                <div className="mt-4 flex gap-2">
                  <Link
                    href={`/build?example=${ex.slug}`}
                    className="vs-btn-primary min-h-[38px] flex-1 rounded-xl px-3 text-xs"
                  >
                    Edit template
                  </Link>
                  <Link
                    href={`/examples/brush/${ex.slug}`}
                    className="vs-btn-secondary min-h-[38px] rounded-xl px-3 text-xs"
                  >
                    3D View
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
      <ProjectFileToast theme="light" />
    </div>
  );
}
