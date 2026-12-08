"use client";

import React, { useEffect, useRef } from "react";
import { buildProceduralAtlas } from "@/engine/blocks/proceduralAtlas";
import { bakeVoxelLighting } from "@/engine/lighting/voxelRaytraceBaker";
import { meshVoxelGrid } from "@/engine/meshing/voxelMesher";
import { solveTown } from "@/engine/pipeline/solveTown";
import { TownDocument } from "@/engine/core/types";
import { VoxelViewportEngine } from "@/renderer/VoxelViewportEngine";

interface ExampleViewerCanvasProps {
  doc: TownDocument;
}

export function ExampleViewerCanvas({ doc }: ExampleViewerCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = new VoxelViewportEngine(el, { interactive: false });
    const atlas = buildProceduralAtlas();
    const { grid } = solveTown(doc);
    const mesh = meshVoxelGrid(grid, atlas.tileMap);
    engine.updateBuildingMesh(mesh, grid.foundationCells, { autoReframe: true });

    // Run progressive draft -> quick bake asynchronously so viewer opens instantaneously
    let cancelled = false;
    const t1 = setTimeout(() => {
      if (cancelled) return;
      const draft = bakeVoxelLighting(grid, mesh, "draft", () => cancelled);
      if (draft && !cancelled) engine.applyBakeResult(draft);

      const t2 = setTimeout(() => {
        if (cancelled) return;
        const quick = bakeVoxelLighting(grid, mesh, "quick", () => cancelled);
        if (quick && !cancelled) engine.applyBakeResult(quick);
      }, 30);
      return () => clearTimeout(t2);
    }, 20);

    return () => {
      cancelled = true;
      clearTimeout(t1);
      engine.dispose();
    };
  }, [doc]);

  return (
    <div
      ref={containerRef}
      aria-label="Interactive Minecraft building preview"
      className="h-full w-full cursor-grab active:cursor-grabbing"
    />
  );
}
