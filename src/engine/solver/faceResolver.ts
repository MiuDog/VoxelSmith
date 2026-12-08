import { GridConfig, MacroCell, SemanticFace } from "@/engine/core/types";

export type ResolvedFaceKind =
  | "none"
  | "exterior_wall"
  | "doorway"
  | "open_passage"
  | "railing"
  | "floor_slab"
  | "foundation_floor"
  | "ceiling_slab"
  | "roof"
  | "canopy_roof";

export function getGridStrides(cfg: GridConfig): {
  cellSizeXZ: number;
  storyHeight: number;
  strideXZ: number;
  strideY: number;
} {
  const cellSizeXZ = cfg.cellSizeXZ || 7;
  const storyHeight = cfg.storyHeight || 7;
  const overlap = cfg.overlap ?? 1;
  return {
    cellSizeXZ,
    storyHeight,
    strideXZ: Math.max(1, cellSizeXZ - overlap),
    strideY: Math.max(1, storyHeight - overlap),
  };
}

export function oppositeSemanticFace(face: SemanticFace): SemanticFace {
  switch (face) {
    case "north":
      return "south";
    case "south":
      return "north";
    case "east":
      return "west";
    case "west":
      return "east";
    case "top":
      return "bottom";
    case "bottom":
      return "top";
  }
}

export function isFaceErased(
  cell: MacroCell,
  neighbor: MacroCell | undefined,
  face: SemanticFace
): boolean {
  if (cell.faces?.[face]?.mode === "erased") return true;
  if (neighbor?.faces?.[oppositeSemanticFace(face)]?.mode === "erased") return true;
  return false;
}

/**
 * Pairwise 6-face resolution: decides how the shared boundary face between
 * center type `centerA` and adjacent center type `centerB` ('air' if empty)
 * should be synthesized.
 */
export function resolvePairwiseFace(
  centerA: string,
  centerB: string | "air",
  face: SemanticFace,
  cy: number
): ResolvedFaceKind {
  if (face === "bottom") {
    if (centerA === "building" || centerA === "tower") {
      return cy === 0 && centerB === "air" ? "foundation_floor" : "floor_slab";
    }
    if (centerA === "porch" || centerA === "bridge" || centerA === "courtyard") {
      return "floor_slab";
    }
    return "none";
  }

  if (face === "top") {
    if (centerA === "building") {
      return centerB === "building" ? "ceiling_slab" : "roof";
    }
    if (centerA === "tower") {
      return centerB === "tower" ? "ceiling_slab" : "roof";
    }
    if (centerA === "porch") {
      return cy === 0 && centerB === "air" ? "ceiling_slab" : "none";
    }
    if (centerA === "canopy" || centerA === "market_stall") {
      return "canopy_roof";
    }
    return "none";
  }

  // Horizontal cardinal faces (north, south, east, west)
  if (centerA === "building") {
    if (centerB === "building") return "open_passage";
    if (centerB === "porch" || centerB === "bridge" || centerB === "courtyard" || centerB === "tower") {
      return "doorway";
    }
    return "exterior_wall";
  }

  if (centerA === "tower") {
    if (centerB === "tower") return "open_passage";
    if (centerB === "building" || centerB === "porch" || centerB === "bridge") {
      return "doorway";
    }
    return "exterior_wall";
  }

  if (centerA === "porch") {
    if (centerB === "building" || centerB === "tower") return "none";
    if (centerB === "porch" || centerB === "bridge" || centerB === "courtyard") return "open_passage";
    return "railing";
  }

  if (centerA === "bridge") {
    if (centerB === "building" || centerB === "tower" || centerB === "porch" || centerB === "bridge") {
      return "open_passage";
    }
    return "railing";
  }

  if (centerA === "courtyard") {
    if (centerB === "courtyard" || centerB === "building" || centerB === "porch" || centerB === "market_stall") {
      return "open_passage";
    }
    return "railing";
  }

  return "none";
}
