import { RefObject, useCallback, useEffect, useRef } from "react";
import type { MinecraftVersion } from "@/engine";
import {
  loadVanillaAtlasFromCdn,
  loadVanillaAtlasFromZip,
} from "@/platform/browser/vanillaResourcePack";
import { VoxelViewportEngine } from "@/renderer/VoxelViewportEngine";
import { useEditorStore } from "@/features/editor/store/editorStore";

/**
 * Each load (CDN or uploaded zip) takes a ticket; only the newest one may apply
 * its atlas. The counter is module-wide so a load started by an editor that has
 * since unmounted cannot overwrite the status of the editor mounted after it.
 */
let latestResourcePackRequest = 0;

/**
 * Loads vanilla textures for the document's Minecraft version (falls back to the
 * procedural atlas) and returns a handler for user-uploaded resource pack zips.
 */
export function useResourcePack(
  engineRef: RefObject<VoxelViewportEngine | null>,
  mcVersion: MinecraftVersion
): (bytes: Uint8Array) => Promise<void> {
  const setResourcePackStatus = useEditorStore((s) => s.setResourcePackStatus);
  const mcVersionRef = useRef(mcVersion);
  mcVersionRef.current = mcVersion;
  // The newest ticket this editor issued, so unmounting only drops its own work.
  const ownRequestRef = useRef(0);
  const takeTicket = useCallback(() => {
    const request = ++latestResourcePackRequest;
    ownRequestRef.current = request;
    return request;
  }, []);

  const loadFromCdn = useCallback(
    (version: MinecraftVersion) => {
      const request = takeTicket();
      setResourcePackStatus({
        source: "procedural",
        loadedCount: 0,
        totalCount: 0,
        loading: true,
      });
      void loadVanillaAtlasFromCdn(version).then((res) => {
        if (request !== latestResourcePackRequest) return;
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
    },
    [engineRef, setResourcePackStatus, takeTicket]
  );

  // Auto-load vanilla resource pack textures from CDN when Minecraft version changes
  useEffect(() => {
    loadFromCdn(mcVersion);
  }, [mcVersion, loadFromCdn]);

  // Results that arrive after unmount are dropped, unless a newer editor has
  // already taken over the ticket.
  useEffect(() => {
    return () => {
      if (latestResourcePackRequest === ownRequestRef.current) latestResourcePackRequest++;
    };
  }, []);

  const handleUploadResourcePack = useCallback(
    async (bytes: Uint8Array) => {
      const previous = useEditorStore.getState().resourcePackStatus;
      const request = takeTicket();
      setResourcePackStatus({
        source: "zip",
        loadedCount: 0,
        totalCount: 0,
        loading: true,
      });
      let res: Awaited<ReturnType<typeof loadVanillaAtlasFromZip>>;
      try {
        res = await loadVanillaAtlasFromZip(bytes);
        // A zip with no usable textures would only swap in the procedural atlas.
        if (res.loadedCount === 0) throw new Error("No usable block textures in the resource pack.");
      } catch (err) {
        if (request === latestResourcePackRequest) {
          if (previous.loading) {
            // This upload superseded a load that was still running; restart the
            // vanilla load so the editor does not stay stuck on "loading".
            loadFromCdn(mcVersionRef.current);
          } else {
            setResourcePackStatus(previous);
          }
        }
        console.warn("Failed to read resource pack zip", err);
        return;
      }
      if (request !== latestResourcePackRequest) return;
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
    [engineRef, loadFromCdn, setResourcePackStatus, takeTicket]
  );

  return handleUploadResourcePack;
}
