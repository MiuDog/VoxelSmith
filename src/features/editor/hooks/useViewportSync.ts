import { RefObject, useEffect, useRef } from "react";
import { cellKey } from "@/engine";
import { VoxelViewportEngine } from "@/renderer/VoxelViewportEngine";
import { useEditorStore } from "@/features/editor/store/editorStore";

/** Pushes store state (mesh, lightmaps, editor tools, camera aids, season) into the viewport. */
export function useViewportSync(engineRef: RefObject<VoxelViewportEngine | null>): void {
  const hasAutoFramedRef = useRef(false);
  const doc = useEditorStore((s) => s.doc);
  const latestMesh = useEditorStore((s) => s.latestMesh);
  const latestGrid = useEditorStore((s) => s.latestGrid);
  const latestBake = useEditorStore((s) => s.latestBake);
  const latestAnalysis = useEditorStore((s) => s.latestAnalysis);
  const activeOperation = useEditorStore((s) => s.activeOperation);
  const selectedStructure = useEditorStore((s) => s.selectedStructure);
  const moveSourceCell = useEditorStore((s) => s.moveSourceCell);
  const selectedCellKeys = useEditorStore((s) => s.selectedCellKeys);
  const boxSelectAnchor = useEditorStore((s) => s.boxSelectAnchor);
  const ignoreConstraints = useEditorStore((s) => s.ignoreConstraints);
  const styleBrush = useEditorStore((s) => s.styleBrush);
  const controlsConfig = useEditorStore((s) => s.controlsConfig);
  const cameraProjection = useEditorStore((s) => s.cameraProjection);
  const viewportShading = useEditorStore((s) => s.viewportShading);
  const showGrid = useEditorStore((s) => s.showGrid);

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
  }, [latestMesh, latestGrid, engineRef]);

  // Sync progressive raytrace lightmaps
  useEffect(() => {
    if (!engineRef.current || !latestBake) return;
    engineRef.current.applyBakeResult(latestBake);
  }, [latestBake, engineRef]);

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
    engineRef,
  ]);

  // Sync camera/viewport aids & user-configurable controls
  useEffect(() => {
    engineRef.current?.applyControlsConfig(controlsConfig);
  }, [controlsConfig, engineRef]);

  useEffect(() => {
    engineRef.current?.setProjection(cameraProjection);
  }, [cameraProjection, engineRef]);

  useEffect(() => {
    engineRef.current?.setShading(viewportShading);
  }, [viewportShading, engineRef]);

  useEffect(() => {
    engineRef.current?.setShowGrid(showGrid);
  }, [showGrid, engineRef]);

  // Sync season
  useEffect(() => {
    engineRef.current?.setSeason(doc.season);
  }, [doc.season, engineRef]);

  // Frame the camera once when a project with content is opened. A project
  // that starts empty never auto-frames: placing the first structure must not
  // move the view.
  const docIsEmpty = Object.keys(doc.cells).length === 0 && doc.elements.length === 0;
  const docEmptyRef = useRef(docIsEmpty);
  docEmptyRef.current = docIsEmpty;
  useEffect(() => {
    hasAutoFramedRef.current = docEmptyRef.current;
  }, [doc.id]);
}
