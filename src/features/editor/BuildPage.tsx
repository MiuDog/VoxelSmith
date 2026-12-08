"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BottomContextBar } from "@/features/editor/components/BottomContextBar";
import { EditorMenuBar } from "@/features/editor/components/EditorMenuBar";
import { EditorStatusBar } from "@/features/editor/components/EditorStatusBar";
import { LeftToolRail } from "@/features/editor/components/LeftToolRail";
import { SelectionCard, ToolOptionsCard } from "@/features/editor/components/FloatingToolCards";
import { ViewportGizmo } from "@/features/editor/components/ViewportGizmo";
import { isSpatialDocument, type MinecraftVersion } from "@/engine";
import { barStructuresFor } from "@/features/editor/components/BottomContextBar";
import { VoxelViewportEngine } from "@/renderer/VoxelViewportEngine";
import { useEditorShortcuts } from "@/features/editor/hooks/useEditorShortcuts";
import { useResourcePack } from "@/features/editor/hooks/useResourcePack";
import { useViewportEngine } from "@/features/editor/hooks/useViewportEngine";
import { useViewportSync } from "@/features/editor/hooks/useViewportSync";
import { useEditorStore } from "@/features/editor/store/editorStore";
import { ProjectFileToast } from "@/features/projects/ProjectFileToast";
import { ProjectOverlay } from "@/features/projects/ProjectOverlay";
import { defaultTownRepository } from "@/platform/persistence/townRepository";
import { isFileBehind, linkFor, useProjectFileStore } from "@/features/projects/projectFileStore";
import {
  openDroppedProjectInEditor,
  openProjectInEditor,
  saveProjectFromEditor,
} from "@/features/projects/projectFileEditorActions";

function BuildWorkspaceInner() {
  const searchParams = useSearchParams();
  const exampleSlug = searchParams.get("example");
  const townId = searchParams.get("town");
  const newStyle = searchParams.get("new");
  const mcParam = searchParams.get("mc") as MinecraftVersion | null;

  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<VoxelViewportEngine | null>(null);

  const {
    doc,
    activeOperation,
    selectedStructure,
    moveSourceCell,
    selectedCellKeys,
    boxSelectAnchor,
    constraintToast,
    rectPreview,
    clusterOptions,
    styleBrush,
    cameraProjection,
    viewportShading,
    showGrid,
    cursorInfo,
    saveStatus,
    exportingFormat,
    canUndo,
    canRedo,
    latestMesh,
    latestGrid,
    projectOverlay,
    setProjectOverlay,
    initEditor,
    setActiveOperation,
    setSelectedStructure,
    clearSelection,
    deleteSelectedCells,
    rotateSelectedCells,
    duplicateSelectedCells,
    setClusterOptions,
    runClusterGenerator,
    setStyleBrush,
    setCameraProjection,
    setViewportShading,
    setShowGrid,
    clearStyleOverrides,
    restoreAllFaces,
    applyStyleBrushToAll,
    undo,
    redo,
    renameTown,
    exportTown,
    dispose,
  } = useEditorStore();

  useEffect(() => {
    void initEditor({ exampleSlug, townId, newStyle, mcVersion: mcParam });
    // Landing on the editor with nothing to open: offer the project overlay.
    if (!exampleSlug && !townId && !newStyle && !mcParam) {
      void defaultTownRepository.listTowns().then((towns) => {
        useEditorStore.getState().setProjectOverlay(towns.length > 0 ? "recent" : "new");
      });
    }
    return () => {
      dispose();
    };
  }, [exampleSlug, townId, newStyle, mcParam, initEditor, dispose]);

  useViewportEngine(containerRef, engineRef);

  const mcVersion: MinecraftVersion = doc.minecraftVersion ?? "1.21.4";
  const handleUploadResourcePack = useResourcePack(engineRef, mcVersion);

  useViewportSync(engineRef);

  useEditorShortcuts(engineRef);

  const spatial = isSpatialDocument(doc);
  // Keep the active tool and structure valid for the document type.
  useEffect(() => {
    if (!spatial) return;
    const st = useEditorStore.getState();
    if (st.activeOperation === "erase_face") st.setActiveOperation("select");
    if (!barStructuresFor(true).some((b) => b.id === st.selectedStructure)) st.setSelectedStructure("building");
  }, [spatial, doc.id]);

  const hasContent =
    Object.keys(doc.cells).length > 0 || doc.elements.length > 0;

  const fileLink = useProjectFileStore((s) => s.link);
  const fileBusy = useProjectFileStore((s) => s.busy);
  const linkedFile = linkFor(doc, fileLink);
  const fileBehind = isFileBehind(doc, fileLink);

  // Edits are autosaved in the browser, but warn before leaving when the
  // linked local file has not been saved since the last change.
  useEffect(() => {
    if (!fileBehind) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [fileBehind]);

  // Drop a .voxelsmith file anywhere on the editor to open it.
  const [fileDragOver, setFileDragOver] = useState(false);
  const dragDepthRef = useRef(0);
  const isFileDrag = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes("Files");

  return (
    <div
      className="relative w-screen overflow-hidden bg-[#eef1f4] select-none"
      style={{ height: "var(--build-viewport-height)" }}
      onDragEnter={(e) => {
        if (!isFileDrag(e)) return;
        dragDepthRef.current += 1;
        setFileDragOver(true);
      }}
      onDragOver={(e) => {
        if (isFileDrag(e)) e.preventDefault();
      }}
      onDragLeave={(e) => {
        if (!isFileDrag(e)) return;
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setFileDragOver(false);
      }}
      onDrop={(e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        dragDepthRef.current = 0;
        setFileDragOver(false);
        void openDroppedProjectInEditor(e.dataTransfer);
      }}
    >
      {/* Full-screen 3D view; every panel floats on top of it. */}
      <div ref={containerRef} className="absolute inset-0" />

      {fileDragOver && (
        <div className="pointer-events-none absolute inset-0 z-[80] flex items-center justify-center bg-white/50">
          <div className="vs-glass border-2 border-dashed !border-[#4c8c53] px-8 py-6 text-sm font-bold text-[#111827]">
            放開以開啟 .voxelsmith 專案檔
          </div>
        </div>
      )}
      <ProjectFileToast theme="light" />

      <EditorMenuBar
        projectName={doc.name}
        saveStatus={saveStatus}
        canUndo={canUndo}
        canRedo={canRedo}
        showGrid={showGrid}
        shading={viewportShading}
        projection={cameraProjection}
        exportDisabled={!latestGrid || !hasContent}
        exportingFormat={exportingFormat}
        onRename={renameTown}
        onOpenProjects={() => setProjectOverlay("recent")}
        onUndo={undo}
        onRedo={redo}
        onToggleGrid={() => setShowGrid(!showGrid)}
        onToggleShading={() =>
          setViewportShading(viewportShading === "lit" ? "wireframe" : "lit")
        }
        onToggleProjection={() =>
          setCameraProjection(
            cameraProjection === "perspective" ? "orthographic" : "perspective"
          )
        }
        fileName={linkedFile?.fileName ?? null}
        fileBehind={fileBehind}
        fileBusy={fileBusy}
        onOpenFile={() => void openProjectInEditor()}
        onSaveFile={() => void saveProjectFromEditor(false)}
        onSaveFileAs={() => void saveProjectFromEditor(true)}
        onExport={exportTown}
      />

      <LeftToolRail
        activeOperation={activeOperation}
        selectedCount={selectedCellKeys.length}
        hiddenTools={spatial ? ["erase_face"] : []}
        onSelectOperation={setActiveOperation}
        onFrameCamera={() => engineRef.current?.reframeCurrent()}
      />

      <ViewportGizmo onSelectView={(preset) => engineRef.current?.setCameraView(preset)} />

      {/* Right column: only shows what the current selection / tool needs. */}
      <div className="pointer-events-none absolute right-3 top-[100px] z-20 flex flex-col items-end gap-2">
        {selectedCellKeys.length > 0 && (
          <SelectionCard
            count={selectedCellKeys.length}
            onRotate={rotateSelectedCells}
            onDuplicate={duplicateSelectedCells}
            onDelete={deleteSelectedCells}
            onClear={clearSelection}
          />
        )}
        <ToolOptionsCard
          doc={doc}
          activeOperation={activeOperation}
          clusterOptions={clusterOptions}
          onChangeClusterOptions={setClusterOptions}
          onRunClusterGenerator={() => runClusterGenerator()}
          onClearStyleOverrides={clearStyleOverrides}
          onRestoreAllFaces={restoreAllFaces}
        />
      </div>

      {/* Top-centre contextual hint */}
      {(rectPreview ||
        constraintToast ||
        cursorInfo?.constraintError ||
        boxSelectAnchor ||
        moveSourceCell) && (
        <div className="pointer-events-none absolute inset-x-0 top-[60px] z-20 flex justify-center px-4">
          {rectPreview ? (
            <div className="vs-glass px-3.5 py-1.5 text-xs font-semibold text-[#111827]">
              {rectPreview.op === "move"
                ? `移動 ${rectPreview.w}, ${rectPreview.d}`
                : `${{ place: "放置", erase_block: "擦除", select: "框選" }[rectPreview.op]} ${rectPreview.w} × ${rectPreview.d}`}
              {rectPreview.skipped > 0 && (
                <span className="text-[#b91c1c]"> · 會略過 {rectPreview.skipped} 格</span>
              )}
              <span className="font-normal text-[#6b7280]">
                {" · "}放開{{ place: "建立", erase_block: "擦除", select: "選取", move: "移動" }[rectPreview.op]} · Esc 或右鍵取消
              </span>
            </div>
          ) : constraintToast || cursorInfo?.constraintError ? (
            <div className="rounded-[14px] border border-[#ef4444]/50 bg-[#fee2e2]/90 px-3.5 py-1.5 text-xs font-semibold text-[#991b1b] shadow-lg backdrop-blur-md">
              ⚠ {constraintToast ?? cursorInfo?.constraintError}
            </div>
          ) : boxSelectAnchor ? (
            <div className="vs-glass px-3.5 py-1.5 text-xs text-[#075985]">
              範圍起點 ({boxSelectAnchor.cx}, {boxSelectAnchor.cy}, {boxSelectAnchor.cz}) — 請點擊對角終點（Esc 取消）
            </div>
          ) : moveSourceCell ? (
            <div className="vs-glass px-3.5 py-1.5 text-xs text-[#075985]">
              移動起點 ({moveSourceCell.cx}, {moveSourceCell.cy}, {moveSourceCell.cz}) — 請點擊目標位置（Esc 取消）
            </div>
          ) : null}
        </div>
      )}

      <BottomContextBar
        activeOperation={activeOperation}
        selectedStructure={selectedStructure}
        spatial={spatial}
        styleBrush={styleBrush}
        onSelectStructure={setSelectedStructure}
        onChangeStyleBrush={setStyleBrush}
        onApplyStyleAll={applyStyleBrushToAll}
      />

      <EditorStatusBar
        operation={activeOperation}
        mcVersion={mcVersion}
        projection={cameraProjection}
        cursorInfo={cursorInfo}
        cellCount={Object.keys(doc.cells).length}
        triangleCount={latestMesh?.triangleCount ?? 0}
      />

      {projectOverlay && (
        <ProjectOverlay
          tab={projectOverlay}
          onChangeTab={setProjectOverlay}
          onClose={() => setProjectOverlay(null)}
          onUploadResourcePack={handleUploadResourcePack}
        />
      )}
    </div>
  );
}

export default function BuildPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-screen items-center justify-center bg-[#eef1f4] text-sm font-semibold text-[#1f2937]">
          正在載入 VoxelSmith…
        </div>
      }
    >
      <BuildWorkspaceInner />
    </Suspense>
  );
}
