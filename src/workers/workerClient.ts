import { bakeVoxelLighting } from "@/engine/lighting/voxelRaytraceBaker";
import { buildProceduralAtlas } from "@/engine/blocks/proceduralAtlas";
import { meshVoxelGrid } from "@/engine/meshing/voxelMesher";
import { solveTown } from "@/engine/pipeline/solveTown";
import { BakeResult, LayerVisibility, MacroGridAnalysis, MeshData, TownDocument, VoxelGrid } from "@/engine/core/types";
import type { WorkerRequest, WorkerResponse } from "./engine.worker";

export interface SolveCallbacks {
  onSolved: (data: {
    jobId: number;
    grid: VoxelGrid;
    analysis: MacroGridAnalysis;
    mesh: MeshData;
  }) => void;
  onBakedStage: (data: { jobId: number; result: BakeResult }) => void;
  onError?: (err: string) => void;
}

export class EngineWorkerClient {
  private worker: Worker | null = null;
  private latestJobId = 0;
  private callbacks: SolveCallbacks | null = null;

  constructor(callbacks?: SolveCallbacks) {
    if (callbacks) this.callbacks = callbacks;
    if (typeof window !== "undefined" && typeof Worker !== "undefined") {
      try {
        this.worker = new Worker(
          new URL("./engine.worker.ts", import.meta.url),
          { type: "module" }
        );
        this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
          this.handleMessage(e.data);
        };
        this.worker.onerror = (e) => {
          this.callbacks?.onError?.(e.message || "Worker execution error");
        };
      } catch {
        this.worker = null;
      }
    }
  }

  setCallbacks(callbacks: SolveCallbacks): void {
    this.callbacks = callbacks;
  }

  private handleMessage(msg: WorkerResponse): void {
    if (msg.jobId !== this.latestJobId) return;
    if (msg.type === "SOLVED") {
      this.callbacks?.onSolved({
        jobId: msg.jobId,
        grid: msg.grid,
        analysis: msg.analysis,
        mesh: msg.mesh,
      });
      // Kick off progressive baking in background
      if (this.worker && msg.mesh.quadCount > 0) {
        const bakeReq: WorkerRequest = {
          type: "BAKE_PROGRESSIVE",
          jobId: msg.jobId,
          grid: msg.grid,
          mesh: msg.mesh,
        };
        this.worker.postMessage(bakeReq);
      }
    } else if (msg.type === "BAKED_STAGE") {
      this.callbacks?.onBakedStage({
        jobId: msg.jobId,
        result: msg.result,
      });
    } else if (msg.type === "ERROR") {
      this.callbacks?.onError?.(msg.message);
    }
  }

  solveAndBake(doc: TownDocument, layers?: LayerVisibility): number {
    const jobId = ++this.latestJobId;

    if (this.worker) {
      const req: WorkerRequest = {
        type: "SOLVE_AND_MESH",
        jobId,
        doc,
        layers,
      };
      this.worker.postMessage(req);
      return jobId;
    }

    // Synchronous main-thread fallback
    setTimeout(() => {
      if (jobId !== this.latestJobId) return;
      const atlas = buildProceduralAtlas();
      const { grid, analysis } = solveTown(doc, { layers });
      const mesh = meshVoxelGrid(grid, atlas.tileMap);
      this.callbacks?.onSolved({ jobId, grid, analysis, mesh });
      if (mesh.quadCount > 0) {
        const draft = bakeVoxelLighting(
          grid,
          mesh,
          "draft",
          () => jobId !== this.latestJobId
        );
        if (draft && jobId === this.latestJobId) {
          this.callbacks?.onBakedStage({ jobId, result: draft });
        }
      }
    }, 0);

    return jobId;
  }

  dispose(): void {
    this.latestJobId++;
    this.worker?.terminate();
    this.worker = null;
  }
}
