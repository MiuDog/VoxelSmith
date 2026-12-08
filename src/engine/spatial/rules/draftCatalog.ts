/**
 * DRAFT catalogue (2026-12-08), narrowed to what VoxelDreamer's reels show: three core
 * brushes (building, porch, canopy). Each brush becomes different forms next to its
 * neighbours (see `cellForms.ts`), which is where the variety comes from. The stair stays
 * defined for later but is not offered as a brush (owner: no stairs for now).
 *
 * Every structure works with every style: variety comes from the combination, not from
 * per-style structures.
 */
import { NEUTRAL_RENDERER } from "@/engine/spatial/voxelize";
import { MASSING_RENDERER } from "@/engine/spatial/massing";
import { MEDIEVAL_STYLE } from "@/engine/spatial/styles/medieval";
import type { Archetype, MaterialRole, RuleSet, StyleGrammar, StyleSpec, WeightedBlock } from "@/engine/spatial/types";

const archetypes: Archetype[] = [
  // Rooms. Stacking makes more storeys (towers are tall buildings); a room may also hang
  // off a neighbour or stand on posts, so side support is allowed.
  { id: "building", label: "房屋", sockets: { up: "solid", down: "solid", side: "solid" }, rules: { support: "below_or_side", maxStack: 8 } },
  // Ground: porch / platform. On a roof: terrace. In the air: balcony, bridge or deck on posts.
  { id: "porch", label: "門廊", sockets: { up: "none", down: "deck", side: "deck" }, rules: { support: "below_or_side" } },
  // Against a wall: awning. Between two walls: covered walk. Free standing: stall.
  { id: "canopy", label: "遮棚", sockets: { up: "solid", down: "none", side: "frame" }, rules: { support: "below" } },
  {
    id: "stair",
    label: "樓梯",
    sockets: { up: "none", down: "deck", side: "none", front: "deck", back: "deck" },
    rules: { support: "below_or_side" },
    hidden: true,
  },
];

/** Archetypes of the first draft (8 brushes) mapped onto the three core ones. */
const aliases: Record<string, string> = {
  tower: "building",
  walkway: "porch",
  courtyard: "porch",
  colonnade: "canopy",
};

const b = (...ids: Array<string | [string, number]>): WeightedBlock[] =>
  ids.map((x) => (typeof x === "string" ? { block: `minecraft:${x}` } : { block: `minecraft:${x[0]}`, weight: x[1] }));

function style(id: string, label: string, m: Record<MaterialRole, WeightedBlock[]>, grammar: StyleGrammar, render: StyleSpec["render"]): StyleSpec {
  return { id, label, materials: m, grammar, render };
}

/**
 * Owner's direction (2026-12-08): the default white model is a massing model, plain
 * solid-colour shapes per structure, used first to validate the adjacency algorithm.
 * Every style must cover every structural state, which the type system enforces.
 */
const styles: StyleSpec[] = [
  style(
    "neutral",
    "純模型",
    {
      wall: b("white_terracotta"), // rooms
      wall_upper: b("white_terracotta"),
      floor: b("light_gray_concrete"), // deck slabs
      railing: b("white_concrete"), // deck rims
      structure: b("smooth_stone"), // posts under decks and rooms
      trim: b("light_gray_concrete"), // covered-porch roof
      roof: b("lime_concrete"), // canopies
      base: b("light_gray_concrete"),
      opening: b("white_terracotta"),
      glass: b("white_terracotta"),
    },
    { roof: "flat", corner: "flush", floorBand: false, windowRhythm: "none", base: "none", eave: "flush" },
    MASSING_RENDERER
  ),
  // The slot-by-slot white box from the first draft: the starting point for detailed styles.
  style(
    "draft-detail",
    "細節草稿",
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
    { roof: "gable", corner: "post", floorBand: true, windowRhythm: "every", base: "plinth", eave: "flush" },
    NEUTRAL_RENDERER
  ),
  MEDIEVAL_STYLE,
];

export const DRAFT_CATALOG: RuleSet = {
  id: "draft-2026-12",
  archetypes: Object.fromEntries(archetypes.map((a) => [a.id, a])),
  aliases,
  styles: Object.fromEntries(styles.map((s) => [s.id, s])),
};
