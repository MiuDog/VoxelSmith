/// <reference lib="webworker" />
import { bakeVoxelLighting } from "@/engine/lighting/voxelRaytraceBaker";
import { buildProceduralAtlas } from "@/engine/blocks/proceduralAtlas";
import { meshVoxelGrid } from "@/engine/meshing/voxelMesher";
import { solveTown } from "@/engine/pipeline/solveTown";
import { BakeResult, LayerVisibility, MacroGridAnalysis, MeshData, TownDocument, VoxelGrid } from "@/engine/core/types";

export type WorkerRequest =
  | {
      type: "SOLVE_AND_MESH";
      jobId: number;
      doc: TownDocument;
      layers?: LayerVisibility;
    }
  | {
      type: "BAKE_PROGRESSIVE";
      jobId: number;
      grid: VoxelGrid;
      mesh: MeshData;
    }
  | {
      type: "CANCEL_BAKE";
      jobId: number;
    };

export type WorkerResponse =
  | {
      type: "SOLVED";
      jobId: number;
      grid: VoxelGrid;
      analysis: MacroGridAnalysis;
      mesh: MeshData;
    }
  | {
      type: "BAKED_STAGE";
      jobId: number;
      result: BakeResult;
    }
  | {
      type: "ERROR";
      jobId: number;
      message: string;
    };

let activeBakeJobId = 0;
let lastSolvedDocId: string | null = null;
let lastSolvedGrid: VoxelGrid | null = null;

function yieldMacrotask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === "CANCEL_BAKE") {
      if (msg.jobId >= activeBakeJobId) {
        activeBakeJobId = msg.jobId + 1;
      }
      return;
    }

    if (msg.type === "SOLVE_AND_MESH") {
      activeBakeJobId = msg.jobId; // cancels older bakes
      const atlas = buildProceduralAtlas();
      const { grid, analysis } = solveTown(msg.doc, { layers: msg.layers });
      const prevGrid = lastSolvedDocId === msg.doc.id ? lastSolvedGrid : null;
      const mesh = meshVoxelGrid(grid, atlas.tileMap, prevGrid);
      lastSolvedDocId = msg.doc.id;
      lastSolvedGrid = grid;

      const response: WorkerResponse = {
        type: "SOLVED",
        jobId: msg.jobId,
        grid,
        analysis,
        mesh,
      };
      self.postMessage(response);
      return;
    }

    if (msg.type === "BAKE_PROGRESSIVE") {
      const jobId = msg.jobId;
      activeBakeJobId = jobId;
      const isCancelled = () => activeBakeJobId !== jobId;

      const stages = ["draft", "quick", "refined"] as const;
      for (const stage of stages) {
        if (isCancelled()) return;
        const result = bakeVoxelLighting(msg.grid, msg.mesh, stage, isCancelled);
        if (!result || isCancelled()) return;
        const response: WorkerResponse = {
          type: "BAKED_STAGE",
          jobId,
          result,
        };
        self.postMessage(response, [
          result.presentationLight.buffer,
          result.groundLight.buffer,
        ]);
        await yieldMacrotask();
      }
    }
  } catch (err) {
    const response: WorkerResponse = {
      type: "ERROR",
      jobId: msg.jobId,
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
};
