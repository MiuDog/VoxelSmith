/** Open / Save / Save As for the /build editor, on top of projectFileStore. */
import { saveProjectFile } from "@/platform/files/localProjectFiles";
import type { TownDocument } from "@/engine";
import { useEditorStore } from "@/features/editor/store/editorStore";
import {
  APP_VERSION,
  adoptDroppedProject,
  linkFor,
  pickAndAdoptProject,
  useProjectFileStore,
  withBusy,
} from "./projectFileStore";

function showInEditor(doc: TownDocument): void {
  useEditorStore.getState().openDocument(doc);
  // Keep the URL pointing at the opened project so a reload reopens it.
  const url = new URL(window.location.href);
  for (const key of ["example", "new", "mc"]) url.searchParams.delete(key);
  url.searchParams.set("town", doc.id);
  window.history.replaceState(window.history.state, "", url);
}

/** Editor: Open… — reads a local file and replaces the editor document. */
export async function openProjectInEditor(): Promise<void> {
  const doc = await pickAndAdoptProject();
  if (doc) showInEditor(doc);
}

export async function openDroppedProjectInEditor(dt: DataTransfer): Promise<void> {
  const doc = await adoptDroppedProject(dt);
  if (doc) showInEditor(doc);
}

/**
 * Editor: Save (writes back to the linked file when possible) or Save As.
 * Browsers without the File System Access API download a fresh copy.
 */
export async function saveProjectFromEditor(saveAs = false): Promise<void> {
  await withBusy(async () => {
    const doc = useEditorStore.getState().doc;
    const current = linkFor(doc, useProjectFileStore.getState().link);
    let result = await saveProjectFile(doc, {
      handle: current?.handle ?? null,
      saveAs,
      appVersion: APP_VERSION,
      expectedLastModified: current?.fileLastModified,
    });
    if (result.status === "conflict") {
      // Another tab or app changed the file: never overwrite it silently.
      useProjectFileStore.getState().setNotice({
        kind: "info",
        text: `${current?.fileName ?? "The file"} was changed elsewhere since you opened it. Choose where to save this version.`,
      });
      result = await saveProjectFile(doc, { saveAs: true, appVersion: APP_VERSION });
    }
    if (result.status === "cancelled" || result.status === "conflict") return;
    useProjectFileStore.setState({
      link: {
        docId: doc.id,
        fileName: result.fileName,
        handle: result.handle,
        savedRevision: doc.updatedAt,
        fileLastModified: result.lastModified,
        savedAt: Date.now(),
      },
    });
    useProjectFileStore.getState().setNotice({
      kind: "success",
      text:
        result.method === "handle"
          ? `Saved to ${result.fileName}`
          : `Downloaded ${result.fileName}`,
    });
  });
}
