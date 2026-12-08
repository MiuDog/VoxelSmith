/**
 * Regression tests for document-switch races: stale async loads and in-flight
 * solves must not overwrite the document the user switched to.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEmptyTownDocument } from "@/engine";
import type { TownDocument } from "@/engine";
import { useEditorStore } from "@/features/editor/store/editorStore";
import { defaultTownRepository } from "@/platform/persistence/townRepository";

function town(id: string): TownDocument {
  return createEmptyTownDocument({ id, name: `Town ${id}`, styleId: "medieval" });
}

function delayed<T>(value: T, ms: number): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

afterEach(() => {
  vi.restoreAllMocks();
  useEditorStore.getState().dispose();
});

describe("document switch races", () => {
  it("a slower, older loadSavedTown does not replace a newer one", async () => {
    vi.spyOn(defaultTownRepository, "loadTown").mockImplementation((id: string) =>
      delayed(town(id), id === "slow" ? 40 : 5)
    );
    const s = useEditorStore.getState();
    const first = s.loadSavedTown("slow");
    const second = s.loadSavedTown("fast");
    await Promise.all([first, second]);
    expect(useEditorStore.getState().doc.id).toBe("fast");
  });

  it("an older initEditor does not override a newer route", async () => {
    vi.spyOn(defaultTownRepository, "listTowns").mockResolvedValue([]);
    vi.spyOn(defaultTownRepository, "loadTown").mockImplementation((id: string) =>
      delayed(town(id), id === "old" ? 40 : 5)
    );
    const s = useEditorStore.getState();
    const first = s.initEditor({ townId: "old" });
    const second = s.initEditor({ townId: "new" });
    await Promise.all([first, second]);
    expect(useEditorStore.getState().doc.id).toBe("new");
  });

  it("createNewTown wins over a still-pending initEditor load", async () => {
    vi.spyOn(defaultTownRepository, "listTowns").mockResolvedValue([]);
    vi.spyOn(defaultTownRepository, "loadTown").mockImplementation((id: string) => delayed(town(id), 30));
    const pending = useEditorStore.getState().initEditor({ townId: "old" });
    useEditorStore.getState().createNewTown("1.21.4");
    const freshId = useEditorStore.getState().doc.id;
    await pending;
    expect(useEditorStore.getState().doc.id).toBe(freshId);
  });

  it("openDocument (local .voxelsmith file) wins over a still-pending initEditor load", async () => {
    vi.spyOn(defaultTownRepository, "listTowns").mockResolvedValue([]);
    vi.spyOn(defaultTownRepository, "loadTown").mockImplementation((id: string) => delayed(town(id), 30));
    const pending = useEditorStore.getState().initEditor({ townId: "old" });
    useEditorStore.getState().openDocument(town("from-file"));
    await pending;
    await sleep(50);
    expect(useEditorStore.getState().doc.id).toBe("from-file");
  });

  it("createNewTown drops the in-flight solve of the previous town", async () => {
    vi.spyOn(defaultTownRepository, "listTowns").mockResolvedValue([]);
    await useEditorStore.getState().initEditor({ mcVersion: "1.21.4" });
    const s = useEditorStore.getState();
    s.setSelectedStructure("building");
    s.handleBlockClick({ cx: 0, cy: 0, cz: 0 }); // schedules a solve
    useEditorStore.getState().createNewTown("1.21.4");
    await sleep(200);
    const after = useEditorStore.getState();
    expect(Object.keys(after.doc.cells)).toHaveLength(0);
    expect(after.latestGrid).toBeNull();
    expect(after.latestMesh).toBeNull();
  });

  it("a missing saved town does not cancel the current document's solve", async () => {
    vi.spyOn(defaultTownRepository, "listTowns").mockResolvedValue([]);
    await useEditorStore.getState().initEditor({ mcVersion: "1.21.4" });
    const s = useEditorStore.getState();
    s.setSelectedStructure("building");
    s.handleBlockClick({ cx: 0, cy: 0, cz: 0 }); // schedules a solve
    vi.spyOn(defaultTownRepository, "loadTown").mockResolvedValue(null);
    await useEditorStore.getState().loadSavedTown("missing");
    await sleep(200);
    expect(useEditorStore.getState().latestGrid).not.toBeNull();
  });

  it("an edit made while a fresh-project initEditor is pending does not leak into the new project", async () => {
    // listTowns resolves on a microtask, so the fresh project is installed
    // before the edit's solve result comes back (as with a real worker).
    vi.spyOn(defaultTownRepository, "listTowns").mockResolvedValue([]);
    await useEditorStore.getState().initEditor({ mcVersion: "1.21.4" });
    const pending = useEditorStore.getState().initEditor({ mcVersion: "1.21.4" });
    const s = useEditorStore.getState();
    s.setSelectedStructure("building");
    s.handleBlockClick({ cx: 0, cy: 0, cz: 0 }); // edits the still-visible document
    await pending;
    await sleep(200);
    const after = useEditorStore.getState();
    expect(Object.keys(after.doc.cells)).toHaveLength(0);
    expect(after.latestGrid).toBeNull();
  });

  it("loading a saved town clears the previous project's mesh right away", async () => {
    vi.spyOn(defaultTownRepository, "listTowns").mockResolvedValue([]);
    await useEditorStore.getState().initEditor({ mcVersion: "1.21.4" });
    const s = useEditorStore.getState();
    s.setSelectedStructure("building");
    s.handleBlockClick({ cx: 0, cy: 0, cz: 0 });
    await sleep(200);
    expect(useEditorStore.getState().latestGrid).not.toBeNull();
    vi.spyOn(defaultTownRepository, "loadTown").mockResolvedValue(town("other"));
    await useEditorStore.getState().loadSavedTown("other");
    expect(useEditorStore.getState().doc.id).toBe("other");
    expect(useEditorStore.getState().latestGrid).toBeNull();
    expect(useEditorStore.getState().latestMesh).toBeNull();
  });

  it("dispose stops a pending initEditor from replacing the document", async () => {
    vi.spyOn(defaultTownRepository, "listTowns").mockResolvedValue([]);
    const loadTown = vi
      .spyOn(defaultTownRepository, "loadTown")
      .mockImplementation((id: string) => delayed(town(id), 100));
    const before = useEditorStore.getState().doc.id;
    const pending = useEditorStore.getState().initEditor({ townId: "abandoned" });
    // Dispose while the town load itself is in flight, not before it starts.
    await vi.waitFor(() => expect(loadTown).toHaveBeenCalled(), { interval: 1 });
    useEditorStore.getState().dispose();
    await pending;
    expect(useEditorStore.getState().doc.id).toBe(before);
  });
});
