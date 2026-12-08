import { RefObject, useCallback, useEffect, useRef } from "react";
import type { MinecraftVersion } from "@/engine";
import {
  loadVanillaAtlasFromCdn,
  loadVanillaAtlasFromZip,
} from "@/platform/browser/vanillaResourcePack";
import { VoxelViewportEngine } from "@/renderer/VoxelViewportEngine";
import { useEditorStore } from "@/features/editor/store/editorStore";

/**
 * Loads vanilla textures for the document's Minecraft version (falls back to the
 * procedural atlas) and returns a handler for user-uploaded resource pack zips.
 */
export function useResourcePack(
  engineRef: RefObject<VoxelViewportEngine | null>,
  mcVersion: MinecraftVersion
): (bytes: Uint8Array) => Promise<void> {
  const setResourcePackStatus = useEditorStore((s) => s.setResourcePackStatus);
  // Each load (CDN or uploaded zip) takes a ticket; only the newest one may apply its atlas.
  const latestRequestRef = useRef(0);

  // Auto-load vanilla resource pack textures from CDN when Minecraft version changes
  useEffect(() => {
    let cancelled = false;
    const request = ++latestRequestRef.current;
    setResourcePackStatus({
      source: "procedural",
      loadedCount: 0,
      totalCount: 0,
      loading: true,
    });
    void loadVanillaAtlasFromCdn(mcVersion).then((res) => {
      if (cancelled || request !== latestRequestRef.current) return;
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
  }, [mcVersion, setResourcePackStatus, engineRef]);

  const handleUploadResourcePack = useCallback(
    async (bytes: Uint8Array) => {
      const request = ++latestRequestRef.current;
      setResourcePackStatus({
        source: "zip",
        loadedCount: 0,
        totalCount: 0,
        loading: true,
      });
      const res = await loadVanillaAtlasFromZip(bytes);
      if (request !== latestRequestRef.current) return;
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
    [engineRef, setResourcePackStatus]
  );

  return handleUploadResourcePack;
}
