/**
 * Non-reactive editor runtime shared by the store slices: the active command bus
 * (document + undo history) and the engine worker client.
 */
import type { StoreApi } from "zustand";
import { TownCommandBus } from "@/engine";
import type { TownDocument } from "@/engine";
import { defaultTownRepository } from "@/platform/persistence/townRepository";
import { EngineWorkerClient } from "@/workers/workerClient";
import type { EditorState } from "./types";

export const runtime: {
  commandBus: TownCommandBus | null;
  workerClient: EngineWorkerClient | null;
} = {
  commandBus: null,
  workerClient: null,
};

export function makeId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `arch-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

/** Publishes a new document to the store, autosaves it and re-solves it in the worker. */
export function createDispatchSolve(
  set: StoreApi<EditorState>["setState"],
  get: StoreApi<EditorState>["getState"]
): (doc: TownDocument) => void {
  return (doc: TownDocument) => {
    const layers = get().layers;
    set({
      doc,
      saveStatus: "updating",
      bakeStage: "none",
      canUndo: runtime.commandBus?.canUndo() ?? false,
      canRedo: runtime.commandBus?.canRedo() ?? false,
      historyState: runtime.commandBus?.getHistory() ?? get().historyState,
    });
    void defaultTownRepository.saveTown(doc).then(async () => {
      const list = await defaultTownRepository.listTowns();
      set({ savedTowns: list });
    });
    runtime.workerClient?.solveAndBake(doc, layers);
  };
}
