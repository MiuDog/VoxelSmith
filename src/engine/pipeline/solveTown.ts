import { base64ToBytes, parseStructureNbt } from "@/engine/formats/nbt/nbtReader";
import { analyzeMacroGrid } from "@/engine/document/macroGrid";
import { SeededRng } from "@/engine/core/rng";
import { getStructureDefinition } from "@/engine/structures/structureRegistry";
import { getPaletteForStyle } from "@/engine/styles/styleRegistry";
import { ArchitectureSolver, LayerVisibility, MacroGridAnalysis, TownDocument, VoxelGrid } from "@/engine/core/types";
import { VoxelGridBuilder } from "@/engine/voxel/voxelGridBuilder";
import { synthesizeSceneElements } from "./elementSynthesizers";
import { rotateLocalXZ } from "@/engine/primitives/blueprintWriter";
import { getGridStrides } from "@/engine/core/faceResolver";
import { getStructureGenerator } from "@/engine/generators/structureGenerator";
import { getStylePainter, NEUTRAL_WHITEBOX_PALETTE } from "@/engine/styles/stylePainter";
import { isSpatialDocument, voxelizeSpatialDocument } from "@/engine/spatial/townAdapter";

export function solveWithLayers(
  doc: TownDocument,
  analysis: MacroGridAnalysis,
  layers: LayerVisibility = { terrain: false, structures: true, elements: true }
): VoxelGrid {
  const builder = new VoxelGridBuilder();
  const spatial = isSpatialDocument(doc);
  const isWhitebox = doc.styleId === "none" || spatial;
  const mcVersion = doc.minecraftVersion ?? "1.21.4";
  const palette = isWhitebox
    ? NEUTRAL_WHITEBOX_PALETTE
    : getPaletteForStyle(doc.styleId, doc.paletteId);

  if (layers.structures && spatial) {
    // Spatial model v2: cells hold only center parameters; faces/edges/roofs are derived.
    voxelizeSpatialDocument(doc, builder);
  } else if (layers.structures) {
    const structureGen = getStructureGenerator(doc.structureGeneratorId);
    const blueprint = structureGen.generate(doc, analysis, () => 0);

    const painter = getStylePainter();
    painter.paint(
      blueprint,
      doc.styleId,
      doc.paletteId,
      builder,
      doc.seed,
      doc.styleOverrides,
      mcVersion
    );

    // Stamp any custom NBT-backed structures
    const { cellSizeXZ, strideXZ, strideY } = getGridStrides(doc.gridConfig);
    for (const cell of Object.values(doc.cells)) {
      const def = getStructureDefinition(cell.type, doc.customStructures);
      if (def?.generatorMode === "nbt_template" && def.nbtBase64) {
        try {
          const parsed = parseStructureNbt(base64ToBytes(def.nbtBase64));
          const x0 = cell.cx * strideXZ;
          const y0 = cell.cy * strideY;
          const z0 = cell.cz * strideXZ;
          const sizeXZ = Math.max(cellSizeXZ, parsed.size[0], parsed.size[2]);
          for (const b of parsed.blocks) {
            const st = parsed.palette[b.state];
            if (!st || st.id === "minecraft:air") continue;
            const [rx, rz] = rotateLocalXZ(
              b.pos[0],
              b.pos[2],
              sizeXZ,
              cell.rotation ?? 0
            );
            builder.set(x0 + rx, y0 + b.pos[1], z0 + rz, st.id, st.props);
          }
        } catch {
          // ignore malformed custom NBT template
        }
      }
    }
  }

  if (layers.elements && doc.elements.length > 0) {
    const rng = new SeededRng(doc.seed ^ 0x3b71);
    synthesizeSceneElements(doc.elements, builder, {
      styleId: doc.styleId,
      palette,
      rng,
    });
  }

  return builder.finalize(true);
}

export const defaultProceduralSolver: ArchitectureSolver = {
  id: "voxelsmith-procedural-v1",
  solve(doc: TownDocument, analysis: MacroGridAnalysis): VoxelGrid {
    return solveWithLayers(doc, analysis);
  },
};

let activeSolver: ArchitectureSolver = defaultProceduralSolver;

export function setArchitectureSolver(solver: ArchitectureSolver): void {
  activeSolver = solver;
}

export function getArchitectureSolver(): ArchitectureSolver {
  return activeSolver;
}

export function solveTown(
  doc: TownDocument,
  options?: { layers?: LayerVisibility }
): {
  grid: VoxelGrid;
  analysis: MacroGridAnalysis;
} {
  const analysis = analyzeMacroGrid(doc);
  const layers = options?.layers;
  const hasLayerFilter =
    layers && (!layers.terrain || !layers.structures || !layers.elements);
  const grid =
    hasLayerFilter && activeSolver === defaultProceduralSolver
      ? solveWithLayers(doc, analysis, layers)
      : activeSolver.solve(doc, analysis);
  return { grid, analysis };
}
