import { RefObject, useEffect } from "react";
import { CORE_BAR_STRUCTURES } from "@/features/editor/components/BottomContextBar";
import { VoxelViewportEngine } from "@/renderer/VoxelViewportEngine";
import { useEditorStore } from "@/features/editor/store/editorStore";
import { openProjectInEditor, saveProjectFromEditor } from "@/features/projects/projectFileEditorActions";

/** Global desktop keyboard shortcuts for the editor (undo/redo, clipboard, tools, camera). */
export function useEditorShortcuts(engineRef: RefObject<VoxelViewportEngine | null>): void {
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
        useEditorStore.getState().undo();
        return;
      }
      if ((mod && key === "y") || (mod && key === "z" && e.shiftKey)) {
        e.preventDefault();
        useEditorStore.getState().redo();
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
        useEditorStore.getState().selectAllCells();
        return;
      }
      if (mod && key === "c") {
        e.preventDefault();
        useEditorStore.getState().copySelectedCells();
        return;
      }
      if (mod && key === "v") {
        e.preventDefault();
        useEditorStore.getState().pasteClipboardCells();
        return;
      }
      if (mod && key === "d") {
        e.preventDefault();
        useEditorStore.getState().duplicateSelectedCells();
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
        useEditorStore.getState().cancelMove();
        useEditorStore.getState().clearSelection();
        useEditorStore.getState().clearConstraintToast();
        return;
      }

      const selCount = useEditorStore.getState().selectedCellKeys.length;
      if (selCount > 0) {
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          useEditorStore.getState().deleteSelectedCells();
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          useEditorStore.getState().nudgeSelectedCells(0, 0, -1);
          return;
        }
        if (e.key === "ArrowDown") {
          e.preventDefault();
          useEditorStore.getState().nudgeSelectedCells(0, 0, 1);
          return;
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          useEditorStore.getState().nudgeSelectedCells(-1, 0, 0);
          return;
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          useEditorStore.getState().nudgeSelectedCells(1, 0, 0);
          return;
        }
        if (e.key === "PageUp") {
          e.preventDefault();
          useEditorStore.getState().nudgeSelectedCells(0, 1, 0);
          return;
        }
        if (e.key === "PageDown") {
          e.preventDefault();
          useEditorStore.getState().nudgeSelectedCells(0, -1, 0);
          return;
        }
      }

      const kb = useEditorStore.getState().controlsConfig.keyBindings;
      const matchKey = (bound: string) =>
        bound.length === 1 ? key === bound.toLowerCase() : e.key === bound;

      if (matchKey(kb.op_select)) useEditorStore.getState().setActiveOperation("select");
      else if (matchKey(kb.op_box_select)) useEditorStore.getState().setActiveOperation("box_select");
      else if (matchKey(kb.op_place)) useEditorStore.getState().setActiveOperation("place");
      else if (matchKey(kb.op_move)) useEditorStore.getState().setActiveOperation("move");
      else if (matchKey(kb.op_rotate)) useEditorStore.getState().setActiveOperation("rotate");
      else if (matchKey(kb.op_erase_block)) useEditorStore.getState().setActiveOperation("erase_block");
      else if (matchKey(kb.op_erase_face)) useEditorStore.getState().setActiveOperation("erase_face");
      else if (matchKey(kb.op_paint_style)) useEditorStore.getState().setActiveOperation("paint_style");
      else if (matchKey(kb.op_cluster)) useEditorStore.getState().setActiveOperation("generate_cluster");
      else if (e.key === "[" || e.key === "]") {
        const idx = CORE_BAR_STRUCTURES.findIndex(
          (s) => s.id === useEditorStore.getState().selectedStructure
        );
        const curIdx = idx >= 0 ? idx : 0;
        const nextIdx =
          (curIdx + (e.key === "]" ? 1 : CORE_BAR_STRUCTURES.length - 1)) %
          CORE_BAR_STRUCTURES.length;
        useEditorStore.getState().setSelectedStructure(CORE_BAR_STRUCTURES[nextIdx].id);
      } else if (matchKey(kb.rotate_cw) && selCount > 0) {
        e.preventDefault();
        useEditorStore.getState().rotateSelectedCells(!e.shiftKey);
      } else if (matchKey(kb.delete_selected) && selCount > 0) {
        e.preventDefault();
        useEditorStore.getState().deleteSelectedCells();
      } else if (matchKey(kb.toggle_fly)) {
        e.preventDefault();
        const cur = useEditorStore.getState().cameraNavMode;
        useEditorStore.getState().setCameraNavMode(cur === "orbit" ? "fly" : "orbit");
      } else if (matchKey(kb.toggle_ortho)) {
        const cur = useEditorStore.getState().cameraProjection;
        useEditorStore.getState().setCameraProjection(cur === "perspective" ? "orthographic" : "perspective");
      } else if (matchKey(kb.toggle_grid)) {
        useEditorStore.getState().setShowGrid(!useEditorStore.getState().showGrid);
      } else if (matchKey(kb.toggle_wireframe)) {
        const cur = useEditorStore.getState().viewportShading;
        useEditorStore.getState().setViewportShading(cur === "lit" ? "wireframe" : "lit");
      } else if (matchKey(kb.toggle_inspector)) {
        useEditorStore.getState().setRightPanelOpen(!useEditorStore.getState().rightPanelOpen);
      } else if (matchKey(kb.toggle_scope)) {
        const cur = useEditorStore.getState().styleBrush.scope;
        useEditorStore.getState().setStyleBrush({ scope: cur === "surface" ? "volume" : "surface" });
      } else if (matchKey(kb.reroll_seed)) {
        useEditorStore.getState().rerollSeed();
      } else if (matchKey(kb.frame_camera)) {
        engineRef.current?.reframeCurrent();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [engineRef]);
}
