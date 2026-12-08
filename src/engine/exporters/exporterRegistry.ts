import { ExporterContext, ExporterPlugin } from "@/engine/core/types";
import { glbExporterPlugin } from "./glbExporter";
import { litematicExporterPlugin } from "./litematicExporter";
import { mcstructureExporterPlugin } from "./mcstructureExporter";
import { schemExporterPlugin } from "./schemExporter";
import { structureNbtExporterPlugin } from "./structureNbtExporter";

const EXPORTERS: ExporterPlugin[] = [
  glbExporterPlugin,
  structureNbtExporterPlugin,
  litematicExporterPlugin,
  schemExporterPlugin,
  mcstructureExporterPlugin,
];

/**
 * Extension Seam: Register additional exporters (e.g. Axiom .bp blueprint packs).
 */
export function registerExporter(plugin: ExporterPlugin): void {
  const existing = EXPORTERS.findIndex((e) => e.id === plugin.id);
  if (existing >= 0) {
    EXPORTERS[existing] = plugin;
  } else {
    EXPORTERS.push(plugin);
  }
}

export function listExporters(): ExporterPlugin[] {
  return [...EXPORTERS];
}

export function getExporter(id: string): ExporterPlugin | undefined {
  return EXPORTERS.find((e) => e.id === id);
}

export function runExporter(id: string, ctx: ExporterContext): {
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
} {
  const plugin = getExporter(id);
  if (!plugin) {
    throw new Error(`Unknown exporter: ${id}`);
  }
  const safeName =
    ctx.townName
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-|-$/g, "") || "voxelsmith-build";
  return {
    bytes: plugin.export(ctx),
    filename: `${safeName}.${plugin.extension}`,
    mimeType: plugin.mimeType,
  };
}
