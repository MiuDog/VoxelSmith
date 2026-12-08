/** Open / Save / Save As for the /build editor, on top of projectFileStore. */
import { saveProjectFile } from "@/platform/files/localProjectFiles";
import { useEditorStore } from "./editorStore";
import {
  APP_VERSION,
  adoptDroppedProject,
  linkFor,
  pickAndAdoptProject,
  useProjectFileStore,
  withBusy,
} from "./projectFileStore";

/** Editor: Open… — reads a local file and replaces the editor document. */
export async function openProjectInEditor(): Promise<void> {
  const doc = await pickAndAdoptProject();
  if (!doc) return;
  useEditorStore.getState().openDocument(doc);
}

export async function openDroppedProjectInEditor(dt: DataTransfer): Promise<void> {
  const doc = await adoptDroppedProject(dt);
  if (!doc) return;
  useEditorStore.getState().openDocument(doc);
}

/**
 * Editor: Save (writes back to the linked file when possible) or Save As.
 * Browsers without the File System Access API download a fresh copy.
 */
export async function saveProjectFromEditor(saveAs = false): Promise<void> {
  await withBusy(async () => {
    const doc = useEditorStore.getState().doc;
    const current = linkFor(doc, useProjectFileStore.getState().link);
    const result = await saveProjectFile(doc, {
      handle: current?.handle ?? null,
      saveAs,
      appVersion: APP_VERSION,
    });
    if (result.status === "cancelled") return;
    useProjectFileStore.setState({
      link: {
        docId: doc.id,
        fileName: result.fileName,
        handle: result.handle,
        savedRevision: doc.updatedAt,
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
