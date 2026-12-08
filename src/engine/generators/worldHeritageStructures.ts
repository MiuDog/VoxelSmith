import { CellRotation, MacroCell, SemanticFace, SemanticRole } from "@/engine/core/types";
import { BlueprintWriter, rotateLocalXZ } from "@/engine/primitives/blueprintWriter";

export const WORLD_HERITAGE_STRUCTURE_TYPES = new Set<string>([
  "gothic_flying_buttress",
  "gothic_rose_facade",
  "tudor_gabled_house",
  "baroque_cupola",
  "chinese_dougong_hall",
  "chinese_paifang_gate",
  "chinese_pagoda_tier",
  "japanese_torii_gate",
  "japanese_tenshu_roof",
  "japanese_zen_garden",
  "nordic_stave_spire",
  "moorish_dome_court",
]);

export function synthesizeWorldHeritageStructure(
  bp: BlueprintWriter,
  cell: MacroCell,
  x0: number,
  y0: number,
  z0: number,
  size: number,
  height: number,
  ck: string
): boolean {
  if (!WORLD_HERITAGE_STRUCTURE_TYPES.has(cell.type)) return false;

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
    case "gothic_flying_buttress": {
      // Outer pier + pinnacle + two tiered flying arch ribs connecting to neighbor wall
      for (let y = 0; y <= 5; y++) {
        put(0, y, 2, "foundation");
        put(0, y, 4, "foundation");
        put(1, y, 3, "pillar");
      }
      put(0, 6, 3, "roof_trim", undefined, "top");
      // Lower & upper flying arch ribs
      for (let x = 2; x <= max; x++) {
        const yLow = x <= 3 ? 2 : 3;
        const yHigh = x <= 3 ? 4 : 5;
        put(x, yLow, 3, "beam");
        put(x, yHigh, 3, "beam", undefined, "top");
      }
      put(max, 1, 3, "pillar");
      return true;
    }

    case "gothic_rose_facade": {
      // Tall gothic facade with twin corner buttress piers & stained-glass rose window
      fillBox(0, 0, 0, max, 0, max, "foundation");
      for (const [cx, cz] of [[0, 0], [max, 0], [0, max], [max, max]]) {
        for (let y = 1; y <= 6; y++) put(cx, y, cz, "pillar");
      }
      // Side walls + pointed arch doorway on south (z = max)
      for (let y = 1; y <= 5; y++) {
        for (let x = 1; x < max; x++) {
          put(x, y, 0, y === 3 && x === 3 ? "window" : "wall_ground", undefined, "north");
          if (y <= 2 && x === 3) {
            put(x, y, max, "door", undefined, "south");
          } else {
            put(x, y, max, "wall_upper", undefined, "south");
          }
        }
        for (let z = 1; z < max; z++) {
          put(0, y, z, y >= 2 && y <= 4 && z === 3 ? "window" : "wall_ground", undefined, "west");
          put(max, y, z, y >= 2 && y <= 4 && z === 3 ? "window" : "wall_ground", undefined, "east");
        }
      }
      // Circular stained-glass rose window on upper south facade
      const rosePts: Array<[number, number]> = [
        [3, 3], [2, 4], [3, 4], [4, 4], [3, 5],
      ];
      for (const [rx, ry] of rosePts) {
        put(rx, ry, max, "window", undefined, "south");
      }
      put(3, 6, max, "roof_trim", undefined, "top");
      fillBox(0, 6, 0, max, 6, max - 1, "roof_block", undefined, "top");
      return true;
    }

    case "tudor_gabled_house": {
      // Stone/brick ground floor + overhanging jetted upper half-timbered gable + brick chimney
      fillBox(1, 0, 1, max - 1, 0, max - 1, "foundation");
      for (let y = 1; y <= 2; y++) {
        for (let x = 1; x <= max - 1; x++) {
          put(x, y, 1, "wall_ground", undefined, "north");
          put(x, y, max - 1, x === 3 ? "door" : "wall_ground", undefined, "south");
        }
        for (let z = 2; z < max - 1; z++) {
          put(1, y, z, "wall_ground", undefined, "west");
          put(max - 1, y, z, "wall_ground", undefined, "east");
        }
      }
      // Jetted overhanging upper floor (0..max) with half-timbered pillars & beams
      fillBox(0, 3, 0, max, 3, max, "beam");
      for (let y = 4; y <= 5; y++) {
        for (let x = 0; x <= max; x++) {
          const isPost = x === 0 || x === 3 || x === max;
          put(x, y, 0, isPost ? "pillar" : "wall_upper", undefined, "north");
          put(x, y, max, isPost ? "pillar" : x === 2 || x === 4 ? "window" : "wall_upper", undefined, "south");
        }
        for (let z = 1; z < max; z++) {
          const isPost = z === 3;
          put(0, y, z, isPost ? "pillar" : "wall_upper", undefined, "west");
          put(max, y, z, isPost ? "pillar" : "wall_upper", undefined, "east");
        }
      }
      // Steep gable roof + chimney
      for (let z = 0; z <= max; z++) {
        put(0, 6, z, "roof_slope", { facing: "east" }, "top");
        put(max, 6, z, "roof_slope", { facing: "west" }, "top");
        fillBox(1, 6, z, max - 1, 6, z, "roof_block", undefined, "top");
      }
      put(1, 7, 1, "roof_chimney", undefined, "top");
      put(1, 8, 1, "roof_chimney_cap", undefined, "top");
      return true;
    }

    case "baroque_cupola": {
      // Octagonal drum + ribbed dome + central lantern finial
      fillBox(1, 0, 1, max - 1, 0, max - 1, "foundation");
      for (let y = 1; y <= 2; y++) {
        for (let x = 1; x <= max - 1; x++) {
          put(x, y, 1, x === 3 ? "window" : "wall_upper", undefined, "north");
          put(x, y, max - 1, x === 3 ? "window" : "wall_upper", undefined, "south");
        }
        for (let z = 2; z < max - 1; z++) {
          put(1, y, z, z === 3 ? "window" : "wall_upper", undefined, "west");
          put(max - 1, y, z, z === 3 ? "window" : "wall_upper", undefined, "east");
        }
      }
      fillBox(1, 3, 1, max - 1, 3, max - 1, "roof_block", undefined, "top");
      fillBox(2, 4, 2, max - 2, 5, max - 2, "roof_block", undefined, "top");
      put(3, 6, 3, "light", { hanging: "false" }, "top");
      put(3, 7, 3, "roof_trim", undefined, "top");
      return true;
    }

    case "chinese_dougong_hall": {
      // Elevated stone plinth + exposed corner pillars + recessed white walls + upturned corner eaves
      fillBox(0, 0, 0, max, 0, max, "foundation");
      for (const [cx, cz] of [[0, 0], [max, 0], [0, max], [max, max]]) {
        for (let y = 1; y <= 4; y++) put(cx, y, cz, "pillar");
      }
      // Recessed walls (1..max-1)
      for (let y = 1; y <= 3; y++) {
        for (let x = 1; x <= max - 1; x++) {
          put(x, y, 1, "wall_ground", undefined, "north");
          put(x, y, max - 1, x === 3 && y <= 2 ? "door" : "wall_ground", undefined, "south");
        }
        for (let z = 2; z < max - 1; z++) {
          put(1, y, z, z === 3 ? "window" : "wall_ground", undefined, "west");
          put(max - 1, y, z, z === 3 ? "window" : "wall_ground", undefined, "east");
        }
      }
      // Dougong bracket ring at y=4 + sweeping upturned eaves at y=4..6
      fillBox(0, 4, 0, max, 4, max, "beam", undefined, "top");
      fillBox(1, 5, 1, max - 1, 5, max - 1, "roof_block", undefined, "top");
      fillBox(2, 6, 2, max - 2, 6, max - 2, "roof_block", undefined, "top");
      // Upturned corner tips
      for (const [cx, cz] of [[0, 0], [max, 0], [0, max], [max, max]]) {
        put(cx, 5, cz, "roof_slab", { type: "bottom" }, "top");
      }
      put(3, 4, max, "light", { hanging: "true" }, "south");
      return true;
    }

    case "chinese_paifang_gate": {
      // Traditional 4-pillar Chinese Paifang archway with tiered upturned roofs
      for (let y = 0; y <= 4; y++) {
        put(0, y, 3, "pillar");
        put(2, y, 3, "pillar");
        put(4, y, 3, "pillar");
        put(max, y, 3, "pillar");
      }
      // Cross lintel beams
      for (let x = 0; x <= max; x++) {
        put(x, 3, 3, "beam");
        put(x, 4, 3, "beam");
      }
      // Side lower roofs + tall central upturned roof
      fillBox(0, 4, 2, 2, 4, 4, "roof_slab", { type: "bottom" }, "top");
      fillBox(4, 4, 2, max, 4, 4, "roof_slab", { type: "bottom" }, "top");
      fillBox(1, 5, 2, max - 1, 5, 4, "roof_block", undefined, "top");
      put(1, 6, 3, "roof_slab", { type: "bottom" }, "top");
      put(max - 1, 6, 3, "roof_slab", { type: "bottom" }, "top");
      put(3, 6, 3, "roof_block", undefined, "top");
      put(3, 2, 3, "light", { hanging: "true" });
      return true;
    }

    case "chinese_pagoda_tier": {
      // Octagonal-silhouette pagoda story with wraparound balcony & sweeping eaves
      fillBox(1, 0, 1, max - 1, 0, max - 1, "floor");
      for (const [cx, cz] of [[1, 1], [max - 1, 1], [1, max - 1], [max - 1, max - 1]]) {
        for (let y = 1; y <= 4; y++) put(cx, y, cz, "pillar");
      }
      for (let y = 1; y <= 3; y++) {
        for (let x = 2; x <= max - 2; x++) {
          put(x, y, 1, x === 3 ? "window" : "wall_upper", undefined, "north");
          put(x, y, max - 1, x === 3 && y <= 2 ? "door" : "wall_upper", undefined, "south");
        }
        for (let z = 2; z <= max - 2; z++) {
          put(1, y, z, z === 3 ? "window" : "wall_upper", undefined, "west");
          put(max - 1, y, z, z === 3 ? "window" : "wall_upper", undefined, "east");
        }
      }
      // Sweeping octagonal eave ring + upturned corners
      fillBox(0, 4, 1, max, 4, max - 1, "roof_slab", { type: "bottom" }, "top");
      fillBox(1, 4, 0, max - 1, 4, max, "roof_slab", { type: "bottom" }, "top");
      fillBox(1, 5, 1, max - 1, 5, max - 1, "roof_block", undefined, "top");
      for (const [cx, cz] of [[0, 0], [max, 0], [0, max], [max, max]]) {
        put(cx, 5, cz, "roof_slab", { type: "bottom" }, "top");
      }
      return true;
    }

    case "japanese_torii_gate": {
      // Classic Shinto Torii gate: stone bases, twin pillars, nuki tie-beam, upturned kasagi top
      put(1, 0, 3, "foundation");
      put(max - 1, 0, 3, "foundation");
      for (let y = 1; y <= 4; y++) {
        put(1, y, 3, "pillar");
        put(max - 1, y, 3, "pillar");
      }
      // Nuki tie-beam
      for (let x = 0; x <= max; x++) {
        put(x, 3, 3, "beam");
      }
      // Central tablet + Kasagi top lintel with upturned tips
      put(3, 4, 3, "wall_accent");
      for (let x = 0; x <= max; x++) {
        put(x, 5, 3, "roof_block", undefined, "top");
      }
      put(0, 6, 3, "roof_slab", { type: "bottom" }, "top");
      put(max, 6, 3, "roof_slab", { type: "bottom" }, "top");
      put(1, 1, 2, "light", { hanging: "false" });
      put(max - 1, 1, 2, "light", { hanging: "false" });
      return true;
    }

    case "japanese_tenshu_roof": {
      // Japanese castle Tenshu tier with stone base, white shoji wall & sweeping black tile eaves
      fillBox(1, 0, 1, max - 1, 0, max - 1, "foundation");
      for (let y = 1; y <= 3; y++) {
        for (let x = 1; x <= max - 1; x++) {
          put(x, y, 1, x === 3 ? "window" : "wall_upper", undefined, "north");
          put(x, y, max - 1, x === 3 ? "window" : "wall_upper", undefined, "south");
        }
        for (let z = 2; z < max - 1; z++) {
          put(1, y, z, z === 3 ? "window" : "wall_upper", undefined, "west");
          put(max - 1, y, z, z === 3 ? "window" : "wall_upper", undefined, "east");
        }
      }
      // Heavy overhanging eaves + chidori-hafu front gable accent
      fillBox(0, 4, 0, max, 4, max, "roof_slab", { type: "bottom" }, "top");
      fillBox(1, 5, 1, max - 1, 5, max - 1, "roof_block", undefined, "top");
      put(3, 5, 0, "wall_upper", undefined, "north");
      put(3, 6, 0, "roof_trim", undefined, "top");
      put(3, 5, max, "wall_upper", undefined, "south");
      put(3, 6, max, "roof_trim", undefined, "top");
      return true;
    }

    case "japanese_zen_garden": {
      // Raked sand/gravel courtyard with moss island, viewing stones & stone lantern
      fillBox(0, 0, 0, max, 0, max, "foundation_alt");
      for (let x = 0; x <= max; x++) {
        put(x, 1, 0, "wall_parapet", undefined, "north");
        put(x, 1, max, "wall_parapet", undefined, "south");
      }
      // Moss rock island
      fillBox(2, 1, 2, 3, 1, 3, "foliage");
      put(2, 2, 2, "foundation");
      put(5, 1, 4, "foundation");
      // Toro stone lantern
      put(1, 1, 4, "fence");
      put(1, 2, 4, "light", { hanging: "false" });
      put(1, 3, 4, "roof_slab", { type: "bottom" });
      return true;
    }

    case "nordic_stave_spire": {
      // Steep tiered Norwegian stave church roof with dragon-head ridge finials
      fillBox(1, 0, 1, max - 1, 0, max - 1, "floor");
      for (const [cx, cz] of [[1, 1], [max - 1, 1], [1, max - 1], [max - 1, max - 1]]) {
        for (let y = 1; y <= 2; y++) put(cx, y, cz, "pillar");
      }
      fillBox(0, 2, 0, max, 2, max, "roof_slab", { type: "bottom" }, "top");
      fillBox(1, 3, 1, max - 1, 3, max - 1, "roof_block", undefined, "top");
      fillBox(2, 4, 2, max - 2, 5, max - 2, "roof_block", undefined, "top");
      // Ridge + dragon head finials
      for (let z = 1; z <= max - 1; z++) {
        put(3, 6, z, "beam", undefined, "top");
      }
      put(3, 7, 1, "roof_trim", undefined, "top");
      put(3, 7, max - 1, "roof_trim", undefined, "top");
      return true;
    }

    case "moorish_dome_court": {
      // Horseshoe arch colonnade + central reflecting pool + turquoise dome
      fillBox(0, 0, 0, max, 0, max, "foundation");
      // Reflecting water pool in center
      fillBox(2, 0, 2, 4, 0, 4, "window");
      for (const [cx, cz] of [[0, 0], [max, 0], [0, max], [max, max], [3, 0], [3, max], [0, 3], [max, 3]]) {
        for (let y = 1; y <= 3; y++) put(cx, y, cz, "pillar");
      }
      // Arch lintels
      for (let i = 1; i < max; i++) {
        put(i, 3, 0, "beam");
        put(i, 3, max, "beam");
        put(0, 3, i, "beam");
        put(max, 3, i, "beam");
      }
      // Turquoise dome canopy
      fillBox(1, 4, 1, max - 1, 4, max - 1, "roof_block", undefined, "top");
      fillBox(2, 5, 2, max - 2, 5, max - 2, "roof_block", undefined, "top");
      put(3, 6, 3, "light", { hanging: "false" }, "top");
      return true;
    }

    default:
      return false;
  }
}
