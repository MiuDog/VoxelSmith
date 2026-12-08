import { RefObject, useEffect } from "react";
import { VoxelViewportEngine } from "@/renderer/VoxelViewportEngine";
import { useEditorStore } from "@/features/editor/store/editorStore";

/**
 * Mounts the three.js viewport into `containerRef` and routes viewport input
 * (clicks, face erase, style paint strokes, cursor) to the editor store.
 */
export function useViewportEngine(
  containerRef: RefObject<HTMLDivElement | null>,
  engineRef: RefObject<VoxelViewportEngine | null>
): void {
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
          useEditorStore.getState().handleBlockClick(target);
        },
        onPaintBucket: () => useEditorStore.getState().applyStyleBrushToAll(),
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
          useEditorStore.getState().handleEraseFace(target);
        },
        onStylePaint: (target) => {
          useEditorStore.getState().handleStyleBrushStroke({ cellKey: target.cellKey, face: target.face });
        },
        onStrokeStart: () => {
          useEditorStore.getState().beginBrushStroke();
        },
        onStrokeEnd: () => {
          useEditorStore.getState().endBrushStroke();
        },
        onRectPreview: (info) => {
          useEditorStore.getState().setRectPreview(info);
        },
        onRectCommit: (op, cells, ignoreConstraints) => {
          useEditorStore.getState().applyRectOperation(op, cells, ignoreConstraints);
        },
        onRectSelect: (columns, additive) => {
          useEditorStore.getState().selectColumns(columns, additive);
        },
        onMoveSelection: (dx, dz) => {
          useEditorStore.getState().nudgeSelectedCells(dx, 0, dz);
        },
        onCursorMove: (info) => {
          useEditorStore.getState().setCursorInfo(info);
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
  }, [containerRef, engineRef]);
}
