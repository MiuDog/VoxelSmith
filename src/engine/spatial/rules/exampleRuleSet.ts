/**
 * PLACEHOLDER rule set used by tests and as a template. These three archetypes and two
 * styles are *not* the product catalogue; the final archetype and style list is chosen
 * by the project owner and will replace this file.
 */
import { NEUTRAL_RENDERER } from "@/engine/spatial/voxelize";
import type { RuleSet } from "@/engine/spatial/types";

export const EXAMPLE_RULE_SET: RuleSet = {
  id: "example",
  archetypes: {
    room: {
      id: "room",
      label: "房間",
      sockets: { up: "solid", down: "solid", side: "solid" },
      rules: { support: "below" },
    },
    deck: {
      id: "deck",
      label: "平台",
      sockets: { up: "none", down: "deck", side: "deck" },
      rules: { support: "below_or_side" },
    },
    frame: {
      id: "frame",
      label: "柱廊",
      sockets: { up: "frame", down: "frame", side: "frame" },
      rules: { support: "below", maxStack: 2 },
    },
  },
  styles: {
    plain: {
      id: "plain",
      label: "素面",
      materials: {
        structure: [{ block: "minecraft:stripped_oak_log" }],
        wall: [{ block: "minecraft:white_concrete" }],
        wall_upper: [{ block: "minecraft:white_concrete" }],
        roof: [{ block: "minecraft:spruce_planks" }],
        floor: [{ block: "minecraft:oak_planks" }],
        trim: [{ block: "minecraft:spruce_planks" }],
        opening: [{ block: "minecraft:oak_door" }],
        glass: [{ block: "minecraft:glass_pane" }],
        railing: [{ block: "minecraft:oak_fence" }],
        base: [{ block: "minecraft:cobblestone" }],
      },
      grammar: { roof: "gable", corner: "post", floorBand: true, windowRhythm: "alternate", base: "plinth", eave: "overhang" },
      render: NEUTRAL_RENDERER,
    },
    stone: {
      id: "stone",
      label: "石造",
      materials: {
        structure: [{ block: "minecraft:stone_bricks" }],
        wall: [{ block: "minecraft:stone_bricks", weight: 3 }, { block: "minecraft:mossy_stone_bricks", weight: 1 }],
        wall_upper: [{ block: "minecraft:stone_bricks" }],
        roof: [{ block: "minecraft:deepslate_tiles" }],
        floor: [{ block: "minecraft:spruce_planks" }],
        trim: [{ block: "minecraft:polished_andesite" }],
        opening: [{ block: "minecraft:spruce_door" }],
        glass: [{ block: "minecraft:glass_pane" }],
        railing: [{ block: "minecraft:stone_brick_wall" }],
        base: [{ block: "minecraft:polished_andesite" }],
      },
      grammar: { roof: "hip", corner: "quoin", floorBand: false, windowRhythm: "center_only", base: "plinth", eave: "flush" },
      render: NEUTRAL_RENDERER,
    },
  },
};
