/**
 * DRAFT catalogue proposed to the project owner (2026-12-08), modelled on VoxelDreamer's
 * brush set (floors, porch, canopy, stairs, tower, walkway, courtyard) and on real
 * architectural traditions mapped to Minecraft block families. Pending owner review.
 *
 * Every structure works with every style: variety comes from the combination, not from
 * per-style structures.
 */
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

function style(id: string, label: string, m: Record<MaterialRole, WeightedBlock[]>, grammar: StyleGrammar): StyleSpec {
  return { id, label, materials: m, grammar };
}

const styles: StyleSpec[] = [
  style(
    "medieval",
    "中世紀木構",
    {
      structure: b("spruce_log"),
      wall: b(["white_terracotta", 3], ["calcite", 1]),
      wall_upper: b("stripped_birch_log"),
      roof: b("dark_oak_planks"),
      floor: b("spruce_planks"),
      trim: b("spruce_planks"),
      opening: b("spruce_door"),
      glass: b("glass_pane"),
      railing: b("spruce_fence"),
      base: b(["cobblestone", 3], ["mossy_cobblestone", 1]),
    },
    { roof: "gable", corner: "post", floorBand: true, windowRhythm: "alternate", base: "plinth", eave: "overhang" }
  ),
  style(
    "classical",
    "古羅馬／希臘",
    {
      structure: b("quartz_pillar"),
      wall: b("smooth_quartz"),
      wall_upper: b("smooth_quartz"),
      roof: b("terracotta"),
      floor: b("polished_diorite"),
      trim: b("chiseled_quartz_block"),
      opening: b("birch_door"),
      glass: b("glass_pane"),
      railing: b("diorite_wall"),
      base: b("smooth_stone"),
    },
    { roof: "gable", corner: "quoin", floorBand: true, windowRhythm: "center_only", base: "plinth", eave: "flush" }
  ),
  style(
    "chinese",
    "中式",
    {
      structure: b("stripped_mangrove_log"),
      wall: b("white_concrete"),
      wall_upper: b("mangrove_planks"),
      roof: b("deepslate_tiles"),
      floor: b("dark_oak_planks"),
      trim: b("gold_block"),
      opening: b("mangrove_door"),
      glass: b("mangrove_trapdoor"),
      railing: b("mangrove_fence"),
      base: b("stone_bricks"),
    },
    { roof: "hip", corner: "post", floorBand: false, windowRhythm: "every", base: "plinth", eave: "overhang" }
  ),
  style(
    "desert",
    "沙漠／中東",
    {
      structure: b("cut_sandstone"),
      wall: b(["smooth_sandstone", 3], ["sandstone", 1]),
      wall_upper: b("smooth_sandstone"),
      roof: b("smooth_sandstone"),
      floor: b("cut_sandstone"),
      trim: b("chiseled_sandstone"),
      opening: b("jungle_door"),
      glass: b("jungle_trapdoor"),
      railing: b("sandstone_wall"),
      base: b("cut_red_sandstone"),
    },
    { roof: "flat", corner: "flush", floorBand: false, windowRhythm: "center_only", base: "none", eave: "flush" }
  ),
];

export const DRAFT_CATALOG: RuleSet = {
  id: "draft-2026-12",
  archetypes: Object.fromEntries(archetypes.map((a) => [a.id, a])),
  styles: Object.fromEntries(styles.map((s) => [s.id, s])),
};
