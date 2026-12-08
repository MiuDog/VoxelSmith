/**
 * DRAFT catalogue (2026-12-08): structures modelled on VoxelDreamer's brush set (floors,
 * porch, canopy, stairs, tower, walkway, courtyard), plus one neutral white-box style.
 *
 * Every structure works with every style: variety comes from the combination, not from
 * per-style structures.
 */
import { NEUTRAL_RENDERER } from "@/engine/spatial/voxelize";
import type { Archetype, MaterialRole, RuleSet, StyleGrammar, StyleSpec, WeightedBlock } from "@/engine/spatial/types";

const archetypes: Archetype[] = [
  { id: "building", label: "房屋", sockets: { up: "solid", down: "solid", side: "solid" }, rules: { support: "below", maxStack: 4 } },
  { id: "tower", label: "塔樓", sockets: { up: "solid", down: "solid", side: "solid" }, rules: { support: "below", maxStack: 8 } },
  { id: "porch", label: "門廊／露台", sockets: { up: "none", down: "deck", side: "deck" }, rules: { support: "below_or_side" } },
  { id: "walkway", label: "走道／橋", sockets: { up: "none", down: "deck", side: "deck" }, rules: { support: "below_or_side" } },
  { id: "stair", label: "樓梯", sockets: { up: "none", down: "deck", side: "none", front: "deck", back: "deck" }, rules: { support: "below_or_side" } },
  { id: "canopy", label: "遮棚", sockets: { up: "solid", down: "none", side: "frame" }, rules: { support: "below" } },
  { id: "colonnade", label: "柱廊", sockets: { up: "frame", down: "frame", side: "frame" }, rules: { support: "below", maxStack: 2 } },
  { id: "courtyard", label: "庭院", sockets: { up: "none", down: "deck", side: "deck" }, rules: { support: "ground" } },
];

const b = (...ids: Array<string | [string, number]>): WeightedBlock[] =>
  ids.map((x) => (typeof x === "string" ? { block: `minecraft:${x}` } : { block: `minecraft:${x[0]}`, weight: x[1] }));

function style(id: string, label: string, m: Record<MaterialRole, WeightedBlock[]>, grammar: StyleGrammar, render = NEUTRAL_RENDERER): StyleSpec {
  return { id, label, materials: m, grammar, render };
}

/**
 * Owner's direction (2026-12-08): start with pure architecture and no style, then add
 * styles one at a time. Every style must cover every structural state, which the type
 * system enforces (all material roles, all grammar knobs) and `voxelize.ts` renders.
 */
const styles: StyleSpec[] = [
  style(
    "neutral",
    "白模",
    {
      structure: b("light_gray_concrete"),
      wall: b("white_concrete"),
      wall_upper: b("white_concrete"),
      roof: b("gray_concrete"),
      floor: b("smooth_stone"),
      trim: b("light_gray_concrete"),
      opening: b("birch_door"),
      glass: b("glass_pane"),
      railing: b("birch_fence"),
      base: b("stone"),
    },
    { roof: "gable", corner: "post", floorBand: true, windowRhythm: "every", base: "plinth", eave: "flush" }
  ),
];

export const DRAFT_CATALOG: RuleSet = {
  id: "draft-2026-12",
  archetypes: Object.fromEntries(archetypes.map((a) => [a.id, a])),
  styles: Object.fromEntries(styles.map((s) => [s.id, s])),
};
