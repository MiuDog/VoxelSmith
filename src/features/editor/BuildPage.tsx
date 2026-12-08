"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BottomContextBar } from "@/features/editor/components/BottomContextBar";
import { EditorMenuBar } from "@/features/editor/components/EditorMenuBar";
import { EditorStatusBar } from "@/features/editor/components/EditorStatusBar";
import { LeftToolRail } from "@/features/editor/components/LeftToolRail";
import { RightInspectorPanel } from "@/features/editor/components/RightInspectorPanel";
import { ViewportGizmo } from "@/features/editor/components/ViewportGizmo";
import type { MinecraftVersion } from "@/engine";
import { VoxelViewportEngine } from "@/renderer/VoxelViewportEngine";
import { useEditorShortcuts } from "@/features/editor/hooks/useEditorShortcuts";
import { usePanelWidths } from "@/features/editor/hooks/usePanelWidths";
import { useResourcePack } from "@/features/editor/hooks/useResourcePack";
import { useViewportEngine } from "@/features/editor/hooks/useViewportEngine";
import { useViewportSync } from "@/features/editor/hooks/useViewportSync";
import { useEditorStore } from "@/features/editor/store/editorStore";
import { ProjectFileToast } from "@/features/projects/ProjectFileToast";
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

  const { leftRailWidth, rightPanelWidth, startResizeSide } = usePanelWidths();

  const {
    doc,
    activeOperation,
    selectedStructure,
    moveSourceCell,
    selectedCellKeys,
    boxSelectAnchor,
    ignoreConstraints,
    constraintToast,
    rectPreview,
    clusterOptions,
    styleBrush,
    cameraProjection,
    viewportShading,
    showGrid,
    layers,
    cursorInfo,
    rightPanelOpen,
    resourcePackStatus,
    historyState,
    saveStatus,
    exportingFormat,
    canUndo,
    canRedo,
    savedTowns,
    latestMesh,
    latestGrid,
    initEditor,
    setActiveOperation,
    setSelectedStructure,
    cancelMove,
    clearSelection,
    deleteSelectedCells,
    rotateSelectedCells,
    duplicateSelectedCells,
    setIgnoreConstraints,
    setClusterOptions,
    runClusterGenerator,
    setStyleBrush,
    setMinecraftVersion,
    setRoofStyle,
    setCameraProjection,
    setViewportShading,
    setShowGrid,
    toggleLayer,
    setRightPanelOpen,
    jumpHistory,
    clearStyleOverrides,
    restoreAllFaces,
    applyStyleBrushToAll,
    undo,
    redo,
    rerollSeed,
    setSeason,
    renameTown,
    createNewTown,
    loadSavedTown,
    exportTown,
    dispose,
  } = useEditorStore();

  useEffect(() => {
    void initEditor({ exampleSlug, townId, newStyle, mcVersion: mcParam });
    return () => {
      dispose();
    };
  }, [exampleSlug, townId, newStyle, mcParam, initEditor, dispose]);

  useViewportEngine(containerRef, engineRef);

  const mcVersion: MinecraftVersion = doc.minecraftVersion ?? "1.21.4";
  const handleUploadResourcePack = useResourcePack(engineRef, mcVersion);

  useViewportSync(engineRef);

  useEditorShortcuts(engineRef);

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
      className="relative flex w-screen flex-col overflow-hidden bg-white/70 select-none"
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
      {fileDragOver && (
        <div className="pointer-events-none absolute inset-0 z-[60] flex items-center justify-center bg-white/60">
          <div className="rounded-2xl border-2 border-dashed border-[#4c8c53] bg-white/70 px-8 py-6 text-sm font-bold text-[#111827]">
            Drop a .voxelsmith file to open it
          </div>
        </div>
      )}
      <ProjectFileToast />
      <EditorMenuBar
        projectName={doc.name}
        minecraftVersion={mcVersion}
        resourcePackStatus={resourcePackStatus}
        saveStatus={saveStatus}
        canUndo={canUndo}
        canRedo={canRedo}
        showGrid={showGrid}
        shading={viewportShading}
        projection={cameraProjection}
        rightPanelOpen={rightPanelOpen}
        exportDisabled={!latestGrid || !hasContent}
        exportingFormat={exportingFormat}
        onRename={renameTown}
        onChangeMcVersion={setMinecraftVersion}
        onUploadResourcePack={handleUploadResourcePack}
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
        onToggleRightPanel={() => setRightPanelOpen(!rightPanelOpen)}
        fileName={linkedFile?.fileName ?? null}
        fileBehind={fileBehind}
        fileBusy={fileBusy}
        onOpenFile={() => void openProjectInEditor()}
        onSaveFile={() => void saveProjectFromEditor(false)}
        onSaveFileAs={() => void saveProjectFromEditor(true)}
        onExport={exportTown}
      />

      <div className="flex min-h-0 flex-1">
        <LeftToolRail
          width={leftRailWidth}
          activeOperation={activeOperation}
          selectedCount={selectedCellKeys.length}
          onSelectOperation={setActiveOperation}
          onFrameCamera={() => engineRef.current?.reframeCurrent()}
          onRerollSeed={rerollSeed}
        />

        {/* Left Sidebar Resize Handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          title="拖曳調整左側工具列寬度"
          onPointerDown={(e) => {
            e.preventDefault();
            startResizeSide("left", e.clientX);
          }}
          className="z-30 w-1.5 shrink-0 cursor-col-resize bg-white/70 transition-colors hover:bg-[#4c8c53]/70 active:bg-[#4c8c53]"
        />

        <main className="relative min-w-0 flex-1 overflow-hidden">
          <div ref={containerRef} className="h-full w-full" />

          <ViewportGizmo
            projection={cameraProjection}
                onSelectView={(preset) => engineRef.current?.setCameraView(preset)}
            onToggleProjection={() =>
              setCameraProjection(
                cameraProjection === "perspective" ? "orthographic" : "perspective"
              )
            }
          />

          {/* Compact Top-Center Contextual Alert / Hint */}
          {(rectPreview ||
            constraintToast ||
            cursorInfo?.constraintError ||
            boxSelectAnchor ||
            moveSourceCell ||
            selectedCellKeys.length > 0) && (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center px-4">
              {rectPreview ? (
                <div className="pointer-events-auto rounded-lg border border-white/30 bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-[#111827] shadow-lg backdrop-blur-md">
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
                <div className="pointer-events-auto rounded-lg border border-[#ef4444]/60 bg-[#fee2e2]/95 px-3.5 py-1.5 text-xs font-semibold text-[#991b1b] shadow-lg backdrop-blur-md">
                  ⚠ {constraintToast ?? cursorInfo?.constraintError}
                </div>
              ) : boxSelectAnchor ? (
                <div className="pointer-events-auto rounded-lg border border-[#38bdf8]/40 bg-white/85 px-3.5 py-1.5 text-xs text-[#075985] shadow-lg backdrop-blur-md">
                  範圍起點 ({boxSelectAnchor.cx}, {boxSelectAnchor.cy}, {boxSelectAnchor.cz}) — 請點擊對角終點 (Esc 取消)
                </div>
              ) : moveSourceCell ? (
                <div className="pointer-events-auto rounded-lg border border-[#38bdf8]/40 bg-white/85 px-3.5 py-1.5 text-xs text-[#075985] shadow-lg backdrop-blur-md">
                  移動起點 ({moveSourceCell.cx}, {moveSourceCell.cy}, {moveSourceCell.cz}) — 請點擊目標位置 (Esc 取消)
                </div>
              ) : (
                <div className="pointer-events-auto rounded-lg border border-[#38bdf8]/40 bg-white/85 px-3.5 py-1.5 text-xs text-[#075985] shadow-lg backdrop-blur-md">
                  已選取 {selectedCellKeys.length} 個區塊 · 方向鍵移動 · R 旋轉 · Ctrl+D 複製 · Del 刪除 · Esc 取消
                </div>
              )}
            </div>
          )}

          <BottomContextBar
            activeOperation={activeOperation}
            selectedStructure={selectedStructure}
            styleBrush={styleBrush}
            onSelectStructure={setSelectedStructure}
            onChangeStyleBrush={setStyleBrush}
            onApplyStyleAll={applyStyleBrushToAll}
          />
        </main>

        {rightPanelOpen && (
          <>
            {/* Right Sidebar Resize Handle */}
            <div
              role="separator"
              aria-orientation="vertical"
              title="拖曳調整右側屬性欄寬度"
              onPointerDown={(e) => {
                e.preventDefault();
                startResizeSide("right", e.clientX);
              }}
              className="z-30 w-1.5 shrink-0 cursor-col-resize bg-white/70 transition-colors hover:bg-[#4c8c53]/70 active:bg-[#4c8c53]"
            />
            <RightInspectorPanel
              width={rightPanelWidth}
              doc={doc}
              activeOperation={activeOperation}
              selectedStructure={selectedStructure}
              selectedCellKeys={selectedCellKeys}
              moveSourceCell={moveSourceCell}
              ignoreConstraints={ignoreConstraints}
              clusterOptions={clusterOptions}
              layers={layers}
              resourcePackStatus={resourcePackStatus}
              savedTowns={savedTowns}
              historyState={historyState}
              onCancelMove={cancelMove}
              onRotateSelection={rotateSelectedCells}
              onDuplicateSelection={duplicateSelectedCells}
              onDeleteSelection={deleteSelectedCells}
              onClearSelection={clearSelection}
              onToggleIgnoreConstraints={setIgnoreConstraints}
              onChangeClusterOptions={setClusterOptions}
              onRunClusterGenerator={() => runClusterGenerator()}
              onClearStyleOverrides={clearStyleOverrides}
              onRestoreAllFaces={restoreAllFaces}
              onChangeRoofStyle={setRoofStyle}
              onSelectSeason={setSeason}
              onToggleLayer={toggleLayer}
              onJumpHistory={jumpHistory}
              onNewTown={createNewTown}
              onLoadTown={loadSavedTown}
            />
          </>
        )}
      </div>

      <EditorStatusBar
        operation={activeOperation}
        mcVersion={mcVersion}
        projection={cameraProjection}
        cursorInfo={cursorInfo}
        cellCount={Object.keys(doc.cells).length}
        triangleCount={latestMesh?.triangleCount ?? 0}
      />
    </div>
  );
}

export default function BuildPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-screen items-center justify-center bg-white/70 text-sm font-semibold text-[#1f2937]">
          Loading VoxelSmith Studio...
        </div>
      }
    >
      <BuildWorkspaceInner />
    </Suspense>
  );
}
