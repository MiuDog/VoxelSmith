"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BottomContextBar, CORE_BAR_STRUCTURES } from "@/components/editor/BottomContextBar";
import { EditorMenuBar } from "@/components/editor/EditorMenuBar";
import { EditorStatusBar } from "@/components/editor/EditorStatusBar";
import { LeftToolRail } from "@/components/editor/LeftToolRail";
import { RightInspectorPanel } from "@/components/editor/RightInspectorPanel";
import { ViewportGizmo } from "@/components/editor/ViewportGizmo";
import { ProjectFileToast } from "@/components/ProjectFileToast";
import {
  loadVanillaAtlasFromCdn,
  loadVanillaAtlasFromZip,
} from "@/platform/browser/vanillaResourcePack";
import { cellKey } from "@/engine/core/grid";
import { MinecraftVersion } from "@/engine/core/types";
import { VoxelViewportEngine } from "@/renderer/VoxelViewportEngine";
import { useEditorStore } from "@/store/editorStore";
import { isFileBehind, linkFor, useProjectFileStore } from "@/store/projectFileStore";
import {
  openDroppedProjectInEditor,
  openProjectInEditor,
  saveProjectFromEditor,
} from "@/store/projectFileEditorActions";

function BuildWorkspaceInner() {
  const searchParams = useSearchParams();
  const exampleSlug = searchParams.get("example");
  const townId = searchParams.get("town");
  const newStyle = searchParams.get("new");
  const mcParam = searchParams.get("mc") as MinecraftVersion | null;

  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<VoxelViewportEngine | null>(null);
  const hasAutoFramedRef = useRef(false);

  const [leftRailWidth, setLeftRailWidth] = useState<number>(() => {
    if (typeof localStorage === "undefined") return 56;
    try {
      const saved = localStorage.getItem("voxelsmith:panel-widths:v1");
      if (saved) {
        const parsed = JSON.parse(saved) as { left?: number };
        if (typeof parsed.left === "number") return Math.max(56, Math.min(200, parsed.left));
      }
    } catch {
      // ignore
    }
    return 56;
  });

  const [rightPanelWidth, setRightPanelWidth] = useState<number>(() => {
    if (typeof localStorage === "undefined") return 288;
    try {
      const saved = localStorage.getItem("voxelsmith:panel-widths:v1");
      if (saved) {
        const parsed = JSON.parse(saved) as { right?: number };
        if (typeof parsed.right === "number") return Math.max(220, Math.min(520, parsed.right));
      }
    } catch {
      // ignore
    }
    return 288;
  });

  useEffect(() => {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(
        "voxelsmith:panel-widths:v1",
        JSON.stringify({ left: leftRailWidth, right: rightPanelWidth })
      );
    } catch {
      // ignore
    }
  }, [leftRailWidth, rightPanelWidth]);

  const startResizeSide = useCallback(
    (side: "left" | "right", startX: number) => {
      const startW = side === "left" ? leftRailWidth : rightPanelWidth;
      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        if (side === "left") {
          setLeftRailWidth(Math.max(56, Math.min(200, startW + dx)));
        } else {
          setRightPanelWidth(Math.max(220, Math.min(520, startW - dx)));
        }
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [leftRailWidth, rightPanelWidth]
  );

  const {
    doc,
    activeOperation,
    selectedStructure,
    moveSourceCell,
    selectedCellKeys,
    boxSelectAnchor,
    ignoreConstraints,
    constraintToast,
    clusterOptions,
    styleBrush,
    cameraNavMode,
    cameraProjection,
    viewportShading,
    showGrid,
    layers,
    cursorInfo,
    rightPanelOpen,
    controlsConfig,
    resourcePackStatus,
    historyState,
    saveStatus,
    exportingFormat,
    canUndo,
    canRedo,
    savedTowns,
    latestMesh,
    latestGrid,
    latestAnalysis,
    latestBake,
    initEditor,
    setActiveOperation,
    setSelectedStructure,
    cancelMove,
    selectAllCells,
    clearSelection,
    deleteSelectedCells,
    rotateSelectedCells,
    nudgeSelectedCells,
    copySelectedCells,
    pasteClipboardCells,
    duplicateSelectedCells,
    setIgnoreConstraints,
    clearConstraintToast,
    setClusterOptions,
    runClusterGenerator,
    setStyleBrush,
    setMinecraftVersion,
    setRoofStyle,
    setResourcePackStatus,
    setCameraNavMode,
    setCameraProjection,
    setViewportShading,
    setShowGrid,
    toggleLayer,
    setCursorInfo,
    setRightPanelOpen,
    jumpHistory,
    clearStyleOverrides,
    restoreAllFaces,
    beginBrushStroke,
    endBrushStroke,
    handleBlockClick,
    handleEraseFace,
    handleStyleBrushStroke,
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

  // Mount Three.js viewport + ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = new VoxelViewportEngine(el, {
      interactive: true,
      callbacks: {
        onOperationClick: (target) => {
          const state = useEditorStore.getState();
          const strideXZ =
            state.doc.gridConfig.cellSizeXZ - (state.doc.gridConfig.overlap ?? 1);
          const strideY =
            state.doc.gridConfig.storyHeight - (state.doc.gridConfig.overlap ?? 1);
          const wx = target.cx * strideXZ + state.doc.gridConfig.cellSizeXZ / 2;
          const wy = target.cy * strideY + state.doc.gridConfig.storyHeight / 2;
          const wz = target.cz * strideXZ + state.doc.gridConfig.cellSizeXZ / 2;

          if (state.activeOperation === "place") {
            engine.spawnPlaceholder(
              target.cx,
              target.cy,
              target.cz,
              state.doc.styleId,
              target.baseY
            );
            engine.spawnVoxelBurst(wx, wy, wz, 0x689838, 10);
          } else if (state.activeOperation === "erase_block") {
            engine.spawnVoxelBurst(wx, wy, wz, 0xd86b56, 12);
          } else if (state.activeOperation === "move" && state.moveSourceCell) {
            engine.spawnVoxelBurst(wx, wy, wz, 0x38bdf8, 12);
          }
          handleBlockClick(target);
        },
        onEraseFace: (target) => {
          const strideXZ =
            useEditorStore.getState().doc.gridConfig.cellSizeXZ -
            (useEditorStore.getState().doc.gridConfig.overlap ?? 1);
          const strideY =
            useEditorStore.getState().doc.gridConfig.storyHeight -
            (useEditorStore.getState().doc.gridConfig.overlap ?? 1);
          engine.spawnVoxelBurst(
            target.cx * strideXZ + 3.5,
            target.cy * strideY + 3.5,
            target.cz * strideXZ + 3.5,
            0xd86b56,
            8
          );
          handleEraseFace(target);
        },
        onStylePaint: (target) => {
          handleStyleBrushStroke({ cellKey: target.cellKey, face: target.face });
        },
        onStrokeStart: () => {
          beginBrushStroke();
        },
        onStrokeEnd: () => {
          endBrushStroke();
        },
        onCursorMove: (info) => {
          setCursorInfo(info);
        },
      },
    });
    engineRef.current = engine;

    const ro = new ResizeObserver(() => {
      engine.handleResize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, [
    handleBlockClick,
    handleEraseFace,
    handleStyleBrushStroke,
    beginBrushStroke,
    endBrushStroke,
    setCursorInfo,
  ]);

  // Auto-load vanilla resource pack textures from CDN when Minecraft version changes
  const mcVersion: MinecraftVersion = doc.minecraftVersion ?? "1.21.4";
  useEffect(() => {
    let cancelled = false;
    setResourcePackStatus({
      source: "procedural",
      loadedCount: 0,
      totalCount: 0,
      loading: true,
    });
    void loadVanillaAtlasFromCdn(mcVersion).then((res) => {
      if (cancelled) return;
      if (res.source === "cdn" && engineRef.current) {
        engineRef.current.updateAlbedoAtlas(res.rgba, res.width, res.height);
      }
      setResourcePackStatus({
        source: res.source,
        loadedCount: res.loadedCount,
        totalCount: res.totalCount,
        loading: false,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [mcVersion, setResourcePackStatus]);

  const handleUploadResourcePack = useCallback(
    async (bytes: Uint8Array) => {
      setResourcePackStatus({
        source: "zip",
        loadedCount: 0,
        totalCount: 0,
        loading: true,
      });
      const res = await loadVanillaAtlasFromZip(bytes);
      if (engineRef.current) {
        engineRef.current.updateAlbedoAtlas(res.rgba, res.width, res.height);
      }
      setResourcePackStatus({
        source: "zip",
        loadedCount: res.loadedCount,
        totalCount: res.totalCount,
        loading: false,
      });
    },
    [setResourcePackStatus]
  );

  // Sync mesh & foundation mask
  useEffect(() => {
    if (!engineRef.current) return;
    if (!latestMesh || !latestGrid) {
      engineRef.current.clearBuilding();
      return;
    }
    const shouldReframe = !hasAutoFramedRef.current && latestMesh.quadCount > 0;
    if (shouldReframe) hasAutoFramedRef.current = true;
    engineRef.current.updateBuildingMesh(latestMesh, latestGrid.foundationCells, {
      autoReframe: shouldReframe,
    });
  }, [latestMesh, latestGrid]);

  // Sync progressive raytrace lightmaps
  useEffect(() => {
    if (!engineRef.current || !latestBake) return;
    engineRef.current.applyBakeResult(latestBake);
  }, [latestBake]);

  // Sync operation, structure selection, move source, cells, and style brush
  useEffect(() => {
    if (!engineRef.current) return;
    const moveKey = moveSourceCell
      ? cellKey(moveSourceCell.cx, moveSourceCell.cy, moveSourceCell.cz)
      : null;
    engineRef.current.setEditorState({
      operation: activeOperation,
      selectedStructure,
      moveSourceKey: moveKey,
      selectedCellKeys,
      boxSelectAnchor,
      ignoreConstraints,
      customStructures: doc.customStructures,
      gridConfig: doc.gridConfig,
      cells: doc.cells,
      stairNodes: latestAnalysis?.validStairNodes ?? [],
      styleBrush,
    });
  }, [
    activeOperation,
    selectedStructure,
    moveSourceCell,
    selectedCellKeys,
    boxSelectAnchor,
    ignoreConstraints,
    doc.customStructures,
    doc.gridConfig,
    doc.cells,
    styleBrush,
    latestAnalysis,
  ]);

  // Sync camera/viewport aids & user-configurable controls
  useEffect(() => {
    engineRef.current?.applyControlsConfig(controlsConfig);
  }, [controlsConfig]);

  useEffect(() => {
    engineRef.current?.setCameraNavMode(cameraNavMode);
  }, [cameraNavMode]);

  useEffect(() => {
    engineRef.current?.setProjection(cameraProjection);
  }, [cameraProjection]);

  useEffect(() => {
    engineRef.current?.setShading(viewportShading);
  }, [viewportShading]);

  useEffect(() => {
    engineRef.current?.setShowGrid(showGrid);
  }, [showGrid]);

  // Sync season
  useEffect(() => {
    engineRef.current?.setSeason(doc.season);
  }, [doc.season]);

  // Reset auto-reframe when starting a blank new project
  useEffect(() => {
    if (Object.keys(doc.cells).length === 0 && doc.elements.length === 0) {
      hasAutoFramedRef.current = false;
    }
  }, [doc.cells, doc.elements]);

  // Global desktop editor keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if ((mod && key === "y") || (mod && key === "z" && e.shiftKey)) {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && key === "s") {
        e.preventDefault();
        void saveProjectFromEditor(e.shiftKey);
        return;
      }
      if (mod && key === "o") {
        e.preventDefault();
        void openProjectInEditor();
        return;
      }
      if (mod && key === "a") {
        e.preventDefault();
        selectAllCells();
        return;
      }
      if (mod && key === "c") {
        e.preventDefault();
        copySelectedCells();
        return;
      }
      if (mod && key === "v") {
        e.preventDefault();
        pasteClipboardCells();
        return;
      }
      if (mod && key === "d") {
        e.preventDefault();
        duplicateSelectedCells();
        return;
      }
      if (mod) return;

      if (e.altKey) {
        if (e.key === "1") {
          e.preventDefault();
          engineRef.current?.setCameraView("top");
        } else if (e.key === "2") {
          e.preventDefault();
          engineRef.current?.setCameraView("front");
        } else if (e.key === "3") {
          e.preventDefault();
          engineRef.current?.setCameraView("right");
        } else if (e.key === "4") {
          e.preventDefault();
          engineRef.current?.setCameraView("iso");
        }
        return;
      }

      if (e.key === "Escape") {
        cancelMove();
        clearSelection();
        clearConstraintToast();
        return;
      }

      const selCount = useEditorStore.getState().selectedCellKeys.length;
      if (selCount > 0) {
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          deleteSelectedCells();
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          nudgeSelectedCells(0, 0, -1);
          return;
        }
        if (e.key === "ArrowDown") {
          e.preventDefault();
          nudgeSelectedCells(0, 0, 1);
          return;
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          nudgeSelectedCells(-1, 0, 0);
          return;
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          nudgeSelectedCells(1, 0, 0);
          return;
        }
        if (e.key === "PageUp") {
          e.preventDefault();
          nudgeSelectedCells(0, 1, 0);
          return;
        }
        if (e.key === "PageDown") {
          e.preventDefault();
          nudgeSelectedCells(0, -1, 0);
          return;
        }
      }

      const kb = useEditorStore.getState().controlsConfig.keyBindings;
      const matchKey = (bound: string) =>
        bound.length === 1 ? key === bound.toLowerCase() : e.key === bound;

      if (matchKey(kb.op_select)) setActiveOperation("select");
      else if (matchKey(kb.op_box_select)) setActiveOperation("box_select");
      else if (matchKey(kb.op_place)) setActiveOperation("place");
      else if (matchKey(kb.op_move)) setActiveOperation("move");
      else if (matchKey(kb.op_rotate)) setActiveOperation("rotate");
      else if (matchKey(kb.op_erase_block)) setActiveOperation("erase_block");
      else if (matchKey(kb.op_erase_face)) setActiveOperation("erase_face");
      else if (matchKey(kb.op_paint_style)) setActiveOperation("paint_style");
      else if (matchKey(kb.op_cluster)) setActiveOperation("generate_cluster");
      else if (e.key === "[" || e.key === "]") {
        const idx = CORE_BAR_STRUCTURES.findIndex(
          (s) => s.id === useEditorStore.getState().selectedStructure
        );
        const curIdx = idx >= 0 ? idx : 0;
        const nextIdx =
          (curIdx + (e.key === "]" ? 1 : CORE_BAR_STRUCTURES.length - 1)) %
          CORE_BAR_STRUCTURES.length;
        setSelectedStructure(CORE_BAR_STRUCTURES[nextIdx].id);
      } else if (matchKey(kb.rotate_cw) && selCount > 0) {
        e.preventDefault();
        rotateSelectedCells(!e.shiftKey);
      } else if (matchKey(kb.delete_selected) && selCount > 0) {
        e.preventDefault();
        deleteSelectedCells();
      } else if (matchKey(kb.toggle_fly)) {
        e.preventDefault();
        const cur = useEditorStore.getState().cameraNavMode;
        setCameraNavMode(cur === "orbit" ? "fly" : "orbit");
      } else if (matchKey(kb.toggle_ortho)) {
        const cur = useEditorStore.getState().cameraProjection;
        setCameraProjection(cur === "perspective" ? "orthographic" : "perspective");
      } else if (matchKey(kb.toggle_grid)) {
        setShowGrid(!useEditorStore.getState().showGrid);
      } else if (matchKey(kb.toggle_wireframe)) {
        const cur = useEditorStore.getState().viewportShading;
        setViewportShading(cur === "lit" ? "wireframe" : "lit");
      } else if (matchKey(kb.toggle_inspector)) {
        setRightPanelOpen(!useEditorStore.getState().rightPanelOpen);
      } else if (matchKey(kb.toggle_scope)) {
        const cur = useEditorStore.getState().styleBrush.scope;
        setStyleBrush({ scope: cur === "surface" ? "volume" : "surface" });
      } else if (matchKey(kb.reroll_seed)) {
        rerollSeed();
      } else if (matchKey(kb.frame_camera)) {
        engineRef.current?.reframeCurrent();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    undo,
    redo,
    setActiveOperation,
    setSelectedStructure,
    cancelMove,
    selectAllCells,
    clearSelection,
    clearConstraintToast,
    deleteSelectedCells,
    rotateSelectedCells,
    nudgeSelectedCells,
    copySelectedCells,
    pasteClipboardCells,
    duplicateSelectedCells,
    setStyleBrush,
    setCameraNavMode,
    setCameraProjection,
    setViewportShading,
    setShowGrid,
    setRightPanelOpen,
    rerollSeed,
  ]);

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
      className="relative flex w-screen flex-col overflow-hidden bg-[#181a1f] select-none"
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
        <div className="pointer-events-none absolute inset-0 z-[60] flex items-center justify-center bg-[#0b0d10]/70">
          <div className="rounded-2xl border-2 border-dashed border-[#4c8c53] bg-[#181a1f] px-8 py-6 text-sm font-bold text-white">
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
        navMode={cameraNavMode}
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
        onToggleNavMode={() =>
          setCameraNavMode(cameraNavMode === "orbit" ? "fly" : "orbit")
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
          className="z-30 w-1.5 shrink-0 cursor-col-resize bg-[#181a1f] transition-colors hover:bg-[#4c8c53]/70 active:bg-[#4c8c53]"
        />

        <main className="relative min-w-0 flex-1 overflow-hidden">
          <div ref={containerRef} className="h-full w-full" />

          <ViewportGizmo
            projection={cameraProjection}
            navMode={cameraNavMode}
            onSelectView={(preset) => engineRef.current?.setCameraView(preset)}
            onToggleProjection={() =>
              setCameraProjection(
                cameraProjection === "perspective" ? "orthographic" : "perspective"
              )
            }
            onToggleNavMode={() =>
              setCameraNavMode(cameraNavMode === "orbit" ? "fly" : "orbit")
            }
          />

          {/* Compact Top-Center Contextual Alert / Hint */}
          {(constraintToast ||
            cursorInfo?.constraintError ||
            boxSelectAnchor ||
            moveSourceCell ||
            selectedCellKeys.length > 0) && (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center px-4">
              {constraintToast || cursorInfo?.constraintError ? (
                <div className="pointer-events-auto rounded-lg border border-[#ef4444]/60 bg-[#7f1d1d]/90 px-3.5 py-1.5 text-xs font-semibold text-[#fee2e2] shadow-lg backdrop-blur-md">
                  ⚠ {constraintToast ?? cursorInfo?.constraintError}
                </div>
              ) : boxSelectAnchor ? (
                <div className="pointer-events-auto rounded-lg border border-[#38bdf8]/40 bg-[#181a1f]/90 px-3.5 py-1.5 text-xs text-[#e0f2fe] shadow-lg backdrop-blur-md">
                  範圍起點 ({boxSelectAnchor.cx}, {boxSelectAnchor.cy}, {boxSelectAnchor.cz}) — 請點擊對角終點 (Esc 取消)
                </div>
              ) : moveSourceCell ? (
                <div className="pointer-events-auto rounded-lg border border-[#38bdf8]/40 bg-[#181a1f]/90 px-3.5 py-1.5 text-xs text-[#e0f2fe] shadow-lg backdrop-blur-md">
                  移動起點 ({moveSourceCell.cx}, {moveSourceCell.cy}, {moveSourceCell.cz}) — 請點擊目標位置 (Esc 取消)
                </div>
              ) : (
                <div className="pointer-events-auto rounded-lg border border-[#38bdf8]/40 bg-[#181a1f]/90 px-3.5 py-1.5 text-xs text-[#bae6fd] shadow-lg backdrop-blur-md">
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
              className="z-30 w-1.5 shrink-0 cursor-col-resize bg-[#181a1f] transition-colors hover:bg-[#4c8c53]/70 active:bg-[#4c8c53]"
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
        navMode={cameraNavMode}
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
        <div className="flex h-screen w-screen items-center justify-center bg-[#181a1f] text-sm font-semibold text-[#d1d5db]">
          Loading VoxelSmith Studio...
        </div>
      }
    >
      <BuildWorkspaceInner />
    </Suspense>
  );
}
