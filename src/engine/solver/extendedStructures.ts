import { CellRotation, MacroCell, SemanticFace, SemanticRole } from "@/engine/core/types";

export interface BlueprintWriter {
  set(
    x: number,
    y: number,
    z: number,
    role: SemanticRole,
    props?: Record<string, string>,
    variant?: number,
    cellId?: string,
    face?: SemanticFace
  ): void;
}

export function rotateLocalXZ(
  lx: number,
  lz: number,
  size: number,
  rotation: CellRotation = 0
): [number, number] {
  const max = size - 1;
  switch (rotation) {
    case 90:
      return [max - lz, lx];
    case 180:
      return [max - lx, max - lz];
    case 270:
      return [lz, max - lx];
    case 0:
    default:
      return [lx, lz];
  }
}

export const EXTENDED_STRUCTURE_TYPES = new Set<string>([
  "cliff_house",
  "courtyard_pavilion",
  "atelier_loft",
  "timber_frame",
  "steel_truss",
  "scaffolding_rig",
  "crane_frame",
  "rib_vault_frame",
  "floating_island",
  "sky_lantern_balloon",
  "portal_ring",
  "cantilever_spire",
  "celestial_astrolabe",
  "viaduct_arch",
  "wooden_walkway",
  "ancient_gate",
  "steampunk_windmill",
  "watch_beacon",
  "rampart_wall",
  "ruined_colonnade",
  "mosaic_fountain",
  "overgrown_shrine",
  "gazebo",
]);

export function synthesizeExtendedStructure(
  bp: BlueprintWriter,
  cell: MacroCell,
  x0: number,
  y0: number,
  z0: number,
  size: number,
  height: number,
  ck: string
): boolean {
  if (!EXTENDED_STRUCTURE_TYPES.has(cell.type)) return false;

  const rot: CellRotation = cell.rotation ?? 0;
  const max = size - 1; // 6 for 7x7

  const put = (
    lx: number,
    ly: number,
    lz: number,
    role: SemanticRole,
    props?: Record<string, string>,
    face: SemanticFace = "bottom"
  ) => {
    const [rx, rz] = rotateLocalXZ(lx, lz, size, rot);
    bp.set(x0 + rx, y0 + ly, z0 + rz, role, props, undefined, ck, face);
  };

  const fillBox = (
    lx0: number,
    ly0: number,
    lz0: number,
    lx1: number,
    ly1: number,
    lz1: number,
    role: SemanticRole,
    props?: Record<string, string>,
    face: SemanticFace = "bottom"
  ) => {
    for (let ly = Math.min(ly0, ly1); ly <= Math.max(ly0, ly1); ly++) {
      for (let lz = Math.min(lz0, lz1); lz <= Math.max(lz0, lz1); lz++) {
        for (let lx = Math.min(lx0, lx1); lx <= Math.max(lx0, lx1); lx++) {
          put(lx, ly, lz, role, props, face);
        }
      }
    }
  };

  switch (cell.type) {
    // ── Residential / Specialized Buildings ──────────────────────────────────
    case "cliff_house": {
      // Diagonal underside struts + cantilevered timber floor + warm pitched roof
      for (let i = 0; i < 3; i++) {
        put(1, i, 1 + i, "beam");
        put(max - 1, i, 1 + i, "beam");
      }
      fillBox(0, 2, 0, max, 2, max, "floor");
      for (const [cx, cz] of [[0, 0], [max, 0], [0, max], [max, max]]) {
        for (let y = 3; y <= 5; y++) put(cx, y, cz, "pillar");
      }
      for (let y = 3; y <= 4; y++) {
        for (let x = 1; x < max; x++) {
          put(x, y, 0, "wall_upper", undefined, "north");
          put(x, y, max, x === 3 ? "window" : "wall_upper", undefined, "south");
        }
        for (let z = 1; z < max; z++) {
          put(0, y, z, z === 3 ? "window" : "wall_upper", undefined, "west");
          put(max, y, z, z === 3 ? "window" : "wall_upper", undefined, "east");
        }
      }
      // Pitched gable roof
      for (let x = 0; x <= max; x++) {
        put(x, 5, 0, "roof_slope", { facing: "south" }, "top");
        put(x, 5, max, "roof_slope", { facing: "north" }, "top");
        put(x, 6, 1, "roof_slope", { facing: "south" }, "top");
        put(x, 6, max - 1, "roof_slope", { facing: "north" }, "top");
        fillBox(x, 6, 2, x, 6, max - 2, "roof_block", undefined, "top");
      }
      put(3, 4, max + 1 > max ? max : max, "light", { hanging: "true" }, "south");
      return true;
    }

    case "courtyard_pavilion": {
      // Dark timber corner pavilion with glowing pink cherry tree inside
      fillBox(1, 0, 1, max - 1, 0, max - 1, "foundation");
      for (const [cx, cz] of [[1, 1], [max - 1, 1], [1, max - 1], [max - 1, max - 1]]) {
        for (let y = 1; y <= 4; y++) put(cx, y, cz, "pillar");
      }
      // Central sakura trunk & glowing blossom canopy
      put(3, 1, 3, "pillar");
      put(3, 2, 3, "pillar");
      fillBox(2, 3, 2, 4, 4, 4, "foliage", undefined, "top");
      put(3, 5, 3, "foliage", undefined, "top");
      put(2, 2, 2, "light", { hanging: "true" });
      put(4, 2, 4, "light", { hanging: "true" });
      // Pagoda curved eaves
      fillBox(0, 5, 0, max, 5, max, "roof_slab", { type: "bottom" }, "top");
      fillBox(1, 6, 1, max - 1, 6, max - 1, "roof_block", undefined, "top");
      put(3, 7, 3, "roof_trim", undefined, "top");
      return true;
    }

    case "atelier_loft": {
      // Tall glass bay studio loft
      fillBox(0, 0, 0, max, 0, max, "floor");
      for (const [cx, cz] of [[0, 0], [max, 0], [0, max], [max, max]]) {
        for (let y = 1; y <= 5; y++) put(cx, y, cz, "pillar");
      }
      for (let y = 1; y <= 4; y++) {
        for (let x = 1; x < max; x++) {
          put(x, y, 0, y >= 2 ? "window" : "wall_ground", undefined, "north");
          put(x, y, max, y >= 2 && x !== 3 ? "window" : x === 3 && y <= 2 ? "door" : "wall_ground", undefined, "south");
        }
        for (let z = 1; z < max; z++) {
          put(0, y, z, y >= 2 ? "window" : "wall_ground", undefined, "west");
          put(max, y, z, y >= 2 ? "window" : "wall_ground", undefined, "east");
        }
      }
      fillBox(0, 5, 0, max, 5, max, "roof_slab", { type: "top" }, "top");
      fillBox(2, 6, 2, 4, 6, 4, "window", undefined, "top");
      put(3, 4, 3, "light", { hanging: "true" });
      return true;
    }

    // ── Pure Skeleton / Frame Structures ─────────────────────────────────────
    case "timber_frame": {
      // Pure open timber frame: 4 corner pillars, top & bottom ring beams, diagonal knee braces
      for (const [cx, cz] of [[0, 0], [max, 0], [0, max], [max, max]]) {
        for (let y = 0; y < height; y++) put(cx, y, cz, "pillar");
      }
      for (let i = 1; i < max; i++) {
        // Bottom & top ring beams
        put(i, 0, 0, "beam");
        put(i, 0, max, "beam");
        put(0, 0, i, "beam");
        put(max, 0, i, "beam");
        put(i, height - 1, 0, "beam", undefined, "top");
        put(i, height - 1, max, "beam", undefined, "top");
        put(0, height - 1, i, "beam", undefined, "top");
        put(max, height - 1, i, "beam", undefined, "top");
      }
      // Knee braces at corners
      for (const [bx, bz] of [[1, 0], [max - 1, 0], [1, max], [max - 1, max]]) {
        put(bx, height - 2, bz, "fence");
      }
      for (const [bx, bz] of [[0, 1], [0, max - 1], [max, 1], [max, max - 1]]) {
        put(bx, height - 2, bz, "fence");
      }
      return true;
    }

    case "steel_truss": {
      // Industrial truss frame with lattice cross-members and catwalk rim
      for (const [cx, cz] of [[0, 0], [max, 0], [0, max], [max, max]]) {
        for (let y = 0; y < height; y++) put(cx, y, cz, "wall_parapet");
      }
      for (let i = 0; i <= max; i++) {
        put(i, 0, 0, "beam");
        put(i, 0, max, "beam");
        put(0, 0, i, "beam");
        put(max, 0, i, "beam");
        put(i, height - 1, 0, "beam", undefined, "top");
        put(i, height - 1, max, "beam", undefined, "top");
        put(0, height - 1, i, "beam", undefined, "top");
        put(max, height - 1, i, "beam", undefined, "top");
      }
      // Cross diagonals
      for (let y = 1; y < height - 1; y++) {
        put(y, y, 0, "fence");
        put(max - y, y, max, "fence");
        put(0, y, y, "fence");
        put(max, y, max - y, "fence");
      }
      put(3, height - 2, 3, "light", { hanging: "true" });
      return true;
    }

    case "scaffolding_rig": {
      // Multi-tier construction scaffolding with plank decks
      for (const [cx, cz] of [[0, 0], [max, 0], [0, max], [max, max]]) {
        for (let y = 0; y < height; y++) put(cx, y, cz, "fence");
      }
      fillBox(0, 0, 0, max, 0, 1, "floor_slab", { type: "bottom" });
      fillBox(0, 3, 0, max, 3, max, "floor_slab", { type: "bottom" });
      for (let y = 1; y <= 5; y++) put(1, y, 1, "stair");
      put(max - 1, 4, max - 1, "prop_barrel");
      put(0, 4, 3, "light", { hanging: "false" });
      return true;
    }

    case "crane_frame": {
      // Tall mast + horizontal cantilevered jib + hanging chain & cargo
      for (let y = 0; y < height; y++) {
        put(1, y, 3, "pillar");
        put(2, y, 3, "fence");
      }
      // Counterweight
      fillBox(0, 5, 2, 1, 5, 4, "foundation");
      // Horizontal jib arm
      for (let x = 1; x <= max; x++) {
        put(x, 6, 3, "beam", undefined, "top");
      }
      // Hanging hook
      for (let y = 3; y <= 5; y++) put(max, y, 3, "fence");
      put(max, 2, 3, "prop_barrel");
      put(max, 5, 3, "light", { hanging: "true" });
      return true;
    }

    case "rib_vault_frame": {
      // Gothic pointed rib vault skeleton
      for (const [cx, cz] of [[0, 0], [max, 0], [0, max], [max, max]]) {
        for (let y = 0; y <= 4; y++) put(cx, y, cz, "pillar");
      }
      // Diagonal ribs rising to central keystone at (3, 6, 3)
      for (let step = 1; step <= 2; step++) {
        const y = 3 + step;
        put(step, y, step, "beam", undefined, "top");
        put(max - step, y, step, "beam", undefined, "top");
        put(step, y, max - step, "beam", undefined, "top");
        put(max - step, y, max - step, "beam", undefined, "top");
      }
      put(3, 6, 3, "foundation_alt", undefined, "top");
      put(3, 5, 3, "light", { hanging: "true" }, "top");
      return true;
    }

    // ── Floating & Fantasy Structures ────────────────────────────────────────
    case "floating_island": {
      // Tapered underside rock cone + lush grass top deck + hanging glowing crystals
      put(3, 0, 3, "foundation_alt");
      fillBox(2, 1, 2, 4, 1, 4, "foundation_alt");
      fillBox(1, 2, 1, max - 1, 3, max - 1, "foundation");
      fillBox(0, 4, 0, max, 4, max, "foliage", undefined, "top");
      // Hanging glowing lantern & vines
      put(1, 1, 1, "light", { hanging: "true" });
      put(max - 1, 1, max - 1, "light", { hanging: "true" });
      put(0, 3, 2, "foliage");
      put(max, 3, 4, "foliage");
      return true;
    }

    case "sky_lantern_balloon": {
      // Glowing jellyfish-like sky lantern balloon with tentacles & basket
      fillBox(2, 0, 2, 4, 0, 4, "floor");
      put(2, 1, 2, "fence");
      put(4, 1, 2, "fence");
      put(2, 1, 4, "fence");
      put(4, 1, 4, "fence");
      // Glowing dome
      fillBox(1, 3, 1, max - 1, 5, max - 1, "awning_a", undefined, "top");
      fillBox(2, 6, 2, 4, 6, 4, "awning_b", undefined, "top");
      put(3, 4, 3, "light", { hanging: "false" });
      // Hanging light tentacles
      put(1, 2, 1, "light", { hanging: "true" });
      put(max - 1, 2, 1, "light", { hanging: "true" });
      put(1, 2, max - 1, "light", { hanging: "true" });
      put(max - 1, 2, max - 1, "light", { hanging: "true" });
      return true;
    }

    case "portal_ring": {
      // Circular plinth + vertical glowing arcane ring
      fillBox(1, 0, 1, max - 1, 0, max - 1, "foundation");
      const ringCoords: Array<[number, number]> = [
        [2, 1], [3, 1], [4, 1],
        [1, 2], [5, 2],
        [1, 3], [5, 3],
        [1, 4], [5, 4],
        [2, 5], [3, 5], [4, 5],
      ];
      for (const [rx, ry] of ringCoords) {
        put(rx, ry, 3, "wall_accent");
      }
      // Inner glow core
      for (let y = 2; y <= 4; y++) {
        for (let x = 2; x <= 4; x++) {
          put(x, y, 3, x === 3 && y === 3 ? "light" : "window");
        }
      }
      return true;
    }

    case "cantilever_spire": {
      // Side-supported cantilevered turret with steep spirelet
      for (let i = 0; i < 3; i++) {
        put(1 + i, i, 3, "beam");
      }
      fillBox(2, 2, 2, max - 1, 2, max - 1, "floor");
      fillBox(2, 3, 2, max - 1, 4, max - 1, "wall_upper");
      put(3, 3, max - 1, "window");
      fillBox(2, 5, 2, max - 1, 5, max - 1, "roof_block", undefined, "top");
      put(3, 6, 3, "roof_block", undefined, "top");
      put(4, 6, 4, "roof_block", undefined, "top");
      put(3, 7, 3, "light", { hanging: "false" }, "top");
      return true;
    }

    case "celestial_astrolabe": {
      // Intersecting astronomical rings with central glowing star
      put(3, 0, 3, "foundation");
      for (let i = 1; i <= 5; i++) {
        put(i, 3, 1, "beam");
        put(i, 3, 5, "beam");
        put(1, 3, i, "beam");
        put(5, 3, i, "beam");
        put(3, i, 1, "wall_accent");
        put(3, i, 5, "wall_accent");
      }
      put(3, 1, 2, "wall_accent");
      put(3, 1, 4, "wall_accent");
      put(3, 5, 2, "wall_accent");
      put(3, 5, 4, "wall_accent");
      put(3, 3, 3, "light", { hanging: "false" });
      return true;
    }

    // ── Infrastructure ───────────────────────────────────────────────────────
    case "viaduct_arch": {
      // Tall stone arch viaduct with mossy piers
      for (let y = 0; y <= 4; y++) {
        put(0, y, 1, "foundation");
        put(0, y, max - 1, "foundation");
        put(max, y, 1, "foundation");
        put(max, y, max - 1, "foundation");
      }
      // Arch curve
      for (let x = 1; x < max; x++) {
        const archY = x === 3 ? 4 : 3;
        for (let z = 1; z <= max - 1; z++) {
          put(x, archY, z, "foundation_alt");
        }
      }
      fillBox(0, 5, 1, max, 5, max - 1, "floor", undefined, "top");
      for (let x = 0; x <= max; x++) {
        put(x, 6, 1, "wall_parapet", undefined, "north");
        put(x, 6, max - 1, "wall_parapet", undefined, "south");
      }
      return true;
    }

    case "wooden_walkway": {
      // Narrow cantilevered wooden catwalk along north edge
      for (let x = 0; x <= max; x++) {
        put(x, 0, 0, "beam");
        put(x, 1, 0, "floor");
        put(x, 1, 1, "floor");
        put(x, 1, 2, "floor_slab", { type: "top" });
        put(x, 2, 2, "fence", undefined, "south");
      }
      put(0, 3, 2, "light", { hanging: "false" });
      put(max, 3, 2, "light", { hanging: "false" });
      return true;
    }

    case "ancient_gate": {
      // Monumental twin-pillar stone archway with overgrown foliage & lanterns
      for (let y = 0; y <= 5; y++) {
        fillBox(0, y, 2, 1, y, 4, "foundation");
        fillBox(max - 1, y, 2, max, y, 4, "foundation");
      }
      fillBox(1, 5, 2, max - 1, 6, 4, "foundation_alt", undefined, "top");
      put(2, 4, 3, "light", { hanging: "true" });
      put(max - 2, 4, 3, "light", { hanging: "true" });
      put(0, 5, 1, "foliage");
      put(max, 4, 5, "foliage");
      return true;
    }

    // ── Defense & Steampunk Machinery ────────────────────────────────────────
    case "steampunk_windmill": {
      // Tapered tower core + protruding axle + 4 angled windmill sails
      fillBox(1, 0, 1, max - 1, 4, max - 1, "wall_upper");
      for (const [cx, cz] of [[1, 1], [max - 1, 1], [1, max - 1], [max - 1, max - 1]]) {
        for (let y = 0; y <= 5; y++) put(cx, y, cz, "pillar");
      }
      fillBox(1, 5, 1, max - 1, 5, max - 1, "roof_block", undefined, "top");
      // Protruding axle on south face (z = max)
      put(3, 4, max, "beam", undefined, "south");
      // 4 windmill sails on z = max
      for (let i = 1; i <= 3; i++) {
        put(3, 4 + i > 6 ? 6 : 4 + i, max, "awning_a", undefined, "south");
        put(3, 4 - i < 1 ? 1 : 4 - i, max, "awning_a", undefined, "south");
        put(3 - i < 0 ? 0 : 3 - i, 4, max, "awning_b", undefined, "south");
        put(3 + i > max ? max : 3 + i, 4, max, "awning_b", undefined, "south");
      }
      put(3, 2, max, "light", { hanging: "true" }, "south");
      return true;
    }

    case "watch_beacon": {
      // Open 4-pillar belfry with glowing brazier at top
      fillBox(1, 0, 1, max - 1, 0, max - 1, "foundation");
      for (const [cx, cz] of [[1, 1], [max - 1, 1], [1, max - 1], [max - 1, max - 1]]) {
        for (let y = 1; y <= 5; y++) put(cx, y, cz, "pillar");
      }
      fillBox(2, 3, 2, 4, 3, 4, "foundation_alt");
      put(3, 4, 3, "light", { hanging: "false" });
      fillBox(1, 6, 1, max - 1, 6, max - 1, "roof_slab", { type: "bottom" }, "top");
      return true;
    }

    case "rampart_wall": {
      // Thick defensive wall with merlons & walkway
      fillBox(0, 0, 1, max, 3, max - 1, "foundation");
      fillBox(0, 4, 1, max, 4, max - 1, "floor", undefined, "top");
      for (let x = 0; x <= max; x++) {
        if (x % 2 === 0) {
          put(x, 5, 1, "wall_parapet", undefined, "north");
          put(x, 5, max - 1, "wall_parapet", undefined, "south");
        }
      }
      put(3, 5, 3, "light", { hanging: "false" });
      return true;
    }

    case "ruined_colonnade": {
      // Broken ancient columns of staggered heights + mossy rubble
      fillBox(0, 0, 0, max, 0, max, "foundation_alt");
      const heights = [5, 3, 4, 2];
      const corners: Array<[number, number]> = [[1, 1], [max - 1, 1], [1, max - 1], [max - 1, max - 1]];
      corners.forEach(([cx, cz], idx) => {
        for (let y = 1; y <= heights[idx]; y++) put(cx, y, cz, "pillar");
      });
      put(2, 1, 1, "foliage");
      put(max - 2, 1, max - 1, "foliage");
      put(3, 1, 3, "prop_flower");
      return true;
    }

    // ── Civic & Plaza ────────────────────────────────────────────────────────
    case "mosaic_fountain": {
      // Semicircular mossy stone alcove + blue mosaic basin + water jet
      fillBox(0, 0, 0, max, 0, max, "foundation");
      // Back alcove wall
      for (let y = 1; y <= 4; y++) {
        for (let x = 1; x <= max - 1; x++) {
          put(x, y, 0, "foundation_alt", undefined, "north");
        }
        put(0, y, 1, "foundation_alt", undefined, "west");
        put(max, y, 1, "foundation_alt", undefined, "east");
      }
      // Water mosaic basin
      fillBox(2, 1, 2, 4, 1, 4, "window");
      put(3, 2, 3, "window");
      put(3, 3, 3, "light", { hanging: "false" });
      put(1, 4, 1, "foliage");
      put(max - 1, 4, 1, "foliage");
      return true;
    }

    case "overgrown_shrine": {
      // Dark timber torii/shrine gate wrapped in foliage & glowing lanterns
      fillBox(1, 0, 2, max - 1, 0, 4, "foundation");
      for (let y = 1; y <= 4; y++) {
        put(1, y, 3, "pillar");
        put(max - 1, y, 3, "pillar");
      }
      fillBox(0, 5, 2, max, 5, 4, "roof_block", undefined, "top");
      put(1, 3, 2, "light", { hanging: "true" });
      put(max - 1, 3, 4, "light", { hanging: "true" });
      put(2, 6, 3, "foliage", undefined, "top");
      put(4, 6, 3, "foliage", undefined, "top");
      put(3, 1, 3, "prop_flower");
      return true;
    }

    case "gazebo": {
      // Open 4-pillar gazebo pavilion with seating rails, pitched roof & central hanging lantern
      fillBox(0, 0, 0, max, 0, max, "floor");
      for (const [cx, cz] of [[1, 1], [max - 1, 1], [1, max - 1], [max - 1, max - 1]]) {
        for (let y = 1; y <= 4; y++) put(cx, y, cz, "pillar");
      }
      // Corner seating rails (leaving middle entrances open)
      for (const [rx, rz] of [[2, 1], [4, 1], [2, max - 1], [4, max - 1], [1, 2], [1, 4], [max - 1, 2], [max - 1, 4]]) {
        put(rx, 1, rz, "fence");
      }
      // Pitched gazebo roof + lantern
      fillBox(0, 4, 0, max, 4, max, "roof_slab", { type: "bottom" }, "top");
      fillBox(1, 5, 1, max - 1, 5, max - 1, "roof_block", undefined, "top");
      put(3, 6, 3, "roof_trim", undefined, "top");
      put(3, 3, 3, "light", { hanging: "true" }, "top");
      return true;
    }

    default:
      return false;
  }
}
