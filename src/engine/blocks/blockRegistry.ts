import { BlockState, MinecraftVersion } from "@/engine/core/types";

export type BlockShape =
  | "air"
  | "full"
  | "stairs"
  | "slab"
  | "fence"
  | "wall"
  | "trapdoor"
  | "door"
  | "pane"
  | "lantern"
  | "torch"
  | "flower_pot"
  | "decorated_pot"
  | "fence_gate";

export interface BlockTextures {
  all?: string;
  top?: string;
  bottom?: string;
  side?: string;
}

export interface BedrockBlockMapping {
  name: string;
  states: Record<string, string | number | boolean>;
}

export interface BlockDefinition {
  id: string;
  shape: BlockShape;
  isOpaque: boolean;
  luminance: number; // 0..15
  textures: BlockTextures;
  minVersion?: MinecraftVersion;
  fallbackId?: string;
  toBedrock: (props?: Record<string, string>) => BedrockBlockMapping;
}

function bedrockFacingCardinal(facing = "north"): number {
  switch (facing) {
    case "east":
      return 0;
    case "west":
      return 1;
    case "south":
      return 2;
    case "north":
    default:
      return 3;
  }
}

function bedrockCardinalDirection(facing = "north"): string {
  return facing;
}

function makeFull(
  id: string,
  textures: string | BlockTextures,
  bedrockName?: string,
  bedrockStates: Record<string, string | number | boolean> = {}
): BlockDefinition {
  return {
    id,
    shape: "full",
    isOpaque: true,
    luminance: 0,
    textures: typeof textures === "string" ? { all: textures } : textures,
    toBedrock: () => ({
      name: bedrockName ?? id,
      states: bedrockStates,
    }),
  };
}

function makeStairs(id: string, tex: string, bedrockName?: string): BlockDefinition {
  return {
    id,
    shape: "stairs",
    isOpaque: false,
    luminance: 0,
    textures: { all: tex },
    toBedrock: (props) => ({
      name: bedrockName ?? id,
      states: {
        weirdo_direction: bedrockFacingCardinal(props?.facing),
        upside_down_bit: props?.half === "top",
      },
    }),
  };
}

function makeSlab(id: string, tex: string | BlockTextures, bedrockName?: string): BlockDefinition {
  return {
    id,
    shape: "slab",
    isOpaque: false,
    luminance: 0,
    textures: typeof tex === "string" ? { all: tex } : tex,
    toBedrock: (props) => ({
      name: bedrockName ?? id,
      states: {
        "minecraft:vertical_half": props?.type === "top" ? "top" : "bottom",
      },
    }),
  };
}

function makeFence(id: string, tex: string): BlockDefinition {
  return {
    id,
    shape: "fence",
    isOpaque: false,
    luminance: 0,
    textures: { all: tex },
    toBedrock: () => ({
      name: id,
      states: {},
    }),
  };
}

function makeWall(id: string, tex: string): BlockDefinition {
  return {
    id,
    shape: "wall",
    isOpaque: false,
    luminance: 0,
    textures: { all: tex },
    toBedrock: () => ({
      name: id,
      states: {
        wall_connection_type_east: "none",
        wall_connection_type_north: "none",
        wall_connection_type_south: "none",
        wall_connection_type_west: "none",
        wall_post_bit: true,
      },
    }),
  };
}

function makeTrapdoor(id: string, tex: string): BlockDefinition {
  return {
    id,
    shape: "trapdoor",
    isOpaque: false,
    luminance: 0,
    textures: { all: tex },
    toBedrock: (props) => ({
      name: id,
      states: {
        direction: bedrockFacingCardinal(props?.facing),
        open_bit: props?.open === "true",
        upside_down_bit: props?.half === "top",
      },
    }),
  };
}

function makeDoor(id: string, tex: string): BlockDefinition {
  return {
    id,
    shape: "door",
    isOpaque: false,
    luminance: 0,
    textures: { all: tex },
    toBedrock: (props) => ({
      name: id,
      states: {
        "minecraft:cardinal_direction": bedrockCardinalDirection(props?.facing),
        open_bit: props?.open === "true",
        upper_block_bit: props?.half === "upper",
        door_hinge_bit: props?.hinge === "right",
      },
    }),
  };
}

const REGISTRY = new Map<string, BlockDefinition>();

function register(def: BlockDefinition) {
  REGISTRY.set(def.id, def);
}

// Air
register({
  id: "minecraft:air",
  shape: "air",
  isOpaque: false,
  luminance: 0,
  textures: { all: "air" },
  toBedrock: () => ({ name: "minecraft:air", states: {} }),
});

// Masonry & Stone
register(makeFull("minecraft:stone_bricks", "stone_bricks"));
register(makeFull("minecraft:cracked_stone_bricks", "cracked_stone_bricks"));
register(makeFull("minecraft:mossy_stone_bricks", "mossy_stone_bricks"));
register(makeFull("minecraft:cobblestone", "cobblestone"));
register(makeFull("minecraft:andesite", "andesite"));
register(makeFull("minecraft:bricks", "bricks"));
register(makeFull("minecraft:terracotta", "terracotta"));
register(makeFull("minecraft:white_terracotta", "white_terracotta"));
register(makeFull("minecraft:white_concrete", "white_concrete"));
register(makeFull("minecraft:white_concrete_powder", "white_concrete_powder"));
register(makeFull("minecraft:light_gray_concrete", "light_gray_concrete"));
register(makeFull("minecraft:gray_concrete", "gray_concrete"));
register(makeFull("minecraft:lime_concrete", "lime_concrete"));
register(makeFull("minecraft:smooth_stone", "smooth_stone"));
register(makeFull("minecraft:calcite", "calcite"));

// Version-specific Masonry & Stone (1.18.2 -> 1.21.4)
register(makeFull("minecraft:deepslate_bricks", "deepslate_bricks"));
register(makeStairs("minecraft:deepslate_brick_stairs", "deepslate_bricks"));
register(makeSlab("minecraft:deepslate_brick_slab", "deepslate_bricks"));
register(makeFull("minecraft:deepslate_tiles", "deepslate_tiles"));
register(makeStairs("minecraft:deepslate_tile_stairs", "deepslate_tiles"));
register(makeSlab("minecraft:deepslate_tile_slab", "deepslate_tiles"));

register({
  ...makeFull("minecraft:mud_bricks", "mud_bricks"),
  minVersion: "1.19.4",
  fallbackId: "minecraft:stone_bricks",
});
register({
  ...makeStairs("minecraft:mud_brick_stairs", "mud_bricks"),
  minVersion: "1.19.4",
  fallbackId: "minecraft:stone_brick_stairs",
});
register({
  ...makeSlab("minecraft:mud_brick_slab", "mud_bricks"),
  minVersion: "1.19.4",
  fallbackId: "minecraft:stone_brick_slab",
});
register({
  ...makeWall("minecraft:mud_brick_wall", "mud_bricks"),
  minVersion: "1.19.4",
  fallbackId: "minecraft:stone_brick_wall",
});

register({
  ...makeFull("minecraft:tuff_bricks", "tuff_bricks"),
  minVersion: "1.21.1",
  fallbackId: "minecraft:stone_bricks",
});
register({
  ...makeStairs("minecraft:tuff_brick_stairs", "tuff_bricks"),
  minVersion: "1.21.1",
  fallbackId: "minecraft:stone_brick_stairs",
});
register({
  ...makeSlab("minecraft:tuff_brick_slab", "tuff_bricks"),
  minVersion: "1.21.1",
  fallbackId: "minecraft:stone_brick_slab",
});
register({
  ...makeWall("minecraft:tuff_brick_wall", "tuff_bricks"),
  minVersion: "1.21.1",
  fallbackId: "minecraft:stone_brick_wall",
});

register({
  ...makeFull("minecraft:resin_bricks", "resin_bricks"),
  minVersion: "1.21.4",
  fallbackId: "minecraft:bricks",
});
register({
  ...makeStairs("minecraft:resin_brick_stairs", "resin_bricks"),
  minVersion: "1.21.4",
  fallbackId: "minecraft:brick_stairs",
});
register({
  ...makeSlab("minecraft:resin_brick_slab", "resin_bricks"),
  minVersion: "1.21.4",
  fallbackId: "minecraft:brick_slab",
});

// Terrain blocks
register(
  makeFull("minecraft:grass_block", {
    top: "grass_top",
    bottom: "dirt",
    side: "grass_side",
  })
);
register(makeFull("minecraft:dirt", "dirt"));
register(makeFull("minecraft:stone", "stone"));
register(makeFull("minecraft:sand", "sand"));
register(makeFull("minecraft:gravel", "gravel"));
register(makeFull("minecraft:snow_block", "snow_block"));
register({
  id: "minecraft:water",
  shape: "full",
  isOpaque: false,
  luminance: 0,
  textures: { all: "water" },
  toBedrock: () => ({ name: "minecraft:water", states: {} }),
});

// Sandstone family
register(
  makeFull("minecraft:sandstone", {
    top: "sandstone_top",
    bottom: "sandstone_top",
    side: "sandstone_side",
  })
);
register(makeFull("minecraft:smooth_sandstone", "sandstone_top"));
register(
  makeFull("minecraft:cut_sandstone", {
    top: "sandstone_top",
    bottom: "sandstone_top",
    side: "cut_sandstone",
  })
);
register(
  makeFull("minecraft:chiseled_sandstone", {
    top: "sandstone_top",
    bottom: "sandstone_top",
    side: "chiseled_sandstone",
  })
);

// Logs & Planks
register(
  makeFull("minecraft:oak_log", {
    top: "oak_log_top",
    bottom: "oak_log_top",
    side: "oak_log_side",
  })
);
register(
  makeFull("minecraft:stripped_oak_log", {
    top: "stripped_oak_log_top",
    bottom: "stripped_oak_log_top",
    side: "stripped_oak_log_side",
  })
);
register(
  makeFull("minecraft:spruce_log", {
    top: "spruce_log_top",
    bottom: "spruce_log_top",
    side: "spruce_log_side",
  })
);
register(
  makeFull("minecraft:stripped_spruce_log", {
    top: "stripped_spruce_log_top",
    bottom: "stripped_spruce_log_top",
    side: "stripped_spruce_log_side",
  })
);
register(
  makeFull("minecraft:dark_oak_log", {
    top: "dark_oak_log_top",
    bottom: "dark_oak_log_top",
    side: "dark_oak_log_side",
  })
);
register(
  makeFull("minecraft:stripped_dark_oak_log", {
    top: "stripped_dark_oak_log_top",
    bottom: "stripped_dark_oak_log_top",
    side: "stripped_dark_oak_log_side",
  })
);
register(makeFull("minecraft:oak_planks", "oak_planks"));
register(makeFull("minecraft:spruce_planks", "spruce_planks"));
register(makeFull("minecraft:dark_oak_planks", "dark_oak_planks"));
register(makeFull("minecraft:birch_planks", "birch_planks"));

// 1.19.4 Mangrove woodset
register({
  ...makeFull("minecraft:mangrove_log", {
    top: "mangrove_log_top",
    bottom: "mangrove_log_top",
    side: "mangrove_log_side",
  }),
  minVersion: "1.19.4",
  fallbackId: "minecraft:dark_oak_log",
});
register({
  ...makeFull("minecraft:mangrove_planks", "mangrove_planks"),
  minVersion: "1.19.4",
  fallbackId: "minecraft:dark_oak_planks",
});
register({
  ...makeStairs("minecraft:mangrove_stairs", "mangrove_planks"),
  minVersion: "1.19.4",
  fallbackId: "minecraft:dark_oak_stairs",
});
register({
  ...makeSlab("minecraft:mangrove_slab", "mangrove_planks"),
  minVersion: "1.19.4",
  fallbackId: "minecraft:dark_oak_slab",
});
register({
  ...makeFence("minecraft:mangrove_fence", "mangrove_planks"),
  minVersion: "1.19.4",
  fallbackId: "minecraft:dark_oak_fence",
});
register({
  ...makeDoor("minecraft:mangrove_door", "mangrove_door"),
  minVersion: "1.19.4",
  fallbackId: "minecraft:dark_oak_door",
});
register({
  ...makeTrapdoor("minecraft:mangrove_trapdoor", "mangrove_trapdoor"),
  minVersion: "1.19.4",
  fallbackId: "minecraft:dark_oak_trapdoor",
});

// 1.20.4 Cherry & Bamboo woodsets
register({
  ...makeFull("minecraft:cherry_log", {
    top: "cherry_log_top",
    bottom: "cherry_log_top",
    side: "cherry_log_side",
  }),
  minVersion: "1.20.4",
  fallbackId: "minecraft:oak_log",
});
register({
  ...makeFull("minecraft:cherry_planks", "cherry_planks"),
  minVersion: "1.20.4",
  fallbackId: "minecraft:oak_planks",
});
register({
  ...makeStairs("minecraft:cherry_stairs", "cherry_planks"),
  minVersion: "1.20.4",
  fallbackId: "minecraft:oak_stairs",
});
register({
  ...makeSlab("minecraft:cherry_slab", "cherry_planks"),
  minVersion: "1.20.4",
  fallbackId: "minecraft:oak_slab",
});
register({
  ...makeFence("minecraft:cherry_fence", "cherry_planks"),
  minVersion: "1.20.4",
  fallbackId: "minecraft:oak_fence",
});
register({
  ...makeDoor("minecraft:cherry_door", "cherry_door"),
  minVersion: "1.20.4",
  fallbackId: "minecraft:oak_door",
});
register({
  ...makeTrapdoor("minecraft:cherry_trapdoor", "cherry_trapdoor"),
  minVersion: "1.20.4",
  fallbackId: "minecraft:oak_trapdoor",
});
register({
  ...makeFull("minecraft:bamboo_planks", "bamboo_planks"),
  minVersion: "1.20.4",
  fallbackId: "minecraft:oak_planks",
});

// 1.21.4 Pale Oak woodset
register({
  ...makeFull("minecraft:pale_oak_log", {
    top: "pale_oak_log_top",
    bottom: "pale_oak_log_top",
    side: "pale_oak_log_side",
  }),
  minVersion: "1.21.4",
  fallbackId: "minecraft:birch_log",
});
register({
  ...makeFull("minecraft:pale_oak_planks", "pale_oak_planks"),
  minVersion: "1.21.4",
  fallbackId: "minecraft:birch_planks",
});
register({
  ...makeStairs("minecraft:pale_oak_stairs", "pale_oak_planks"),
  minVersion: "1.21.4",
  fallbackId: "minecraft:birch_stairs",
});
register({
  ...makeSlab("minecraft:pale_oak_slab", "pale_oak_planks"),
  minVersion: "1.21.4",
  fallbackId: "minecraft:birch_slab",
});
register({
  ...makeFence("minecraft:pale_oak_fence", "pale_oak_planks"),
  minVersion: "1.21.4",
  fallbackId: "minecraft:birch_fence",
});
register({
  ...makeDoor("minecraft:pale_oak_door", "pale_oak_door"),
  minVersion: "1.21.4",
  fallbackId: "minecraft:birch_door",
});
register({
  ...makeTrapdoor("minecraft:pale_oak_trapdoor", "pale_oak_trapdoor"),
  minVersion: "1.21.4",
  fallbackId: "minecraft:birch_trapdoor",
});

// Wool (Desert & Market striped awnings)
register(makeFull("minecraft:white_wool", "white_wool"));
register(makeFull("minecraft:light_gray_wool", "light_gray_wool"));
register(makeFull("minecraft:red_wool", "red_wool"));
register(makeFull("minecraft:blue_wool", "blue_wool"));
register(makeFull("minecraft:yellow_wool", "yellow_wool"));
register(makeFull("minecraft:green_wool", "green_wool"));
register(makeFull("minecraft:orange_wool", "orange_wool"));

// Props & Foliage
register(
  makeFull("minecraft:barrel", {
    top: "barrel_top",
    bottom: "barrel_bottom",
    side: "barrel_side",
  })
);
register(
  makeFull("minecraft:hay_block", {
    top: "hay_top",
    bottom: "hay_top",
    side: "hay_side",
  })
);
register(
  makeFull("minecraft:bookshelf", {
    top: "oak_planks",
    bottom: "oak_planks",
    side: "bookshelf",
  })
);
register({
  id: "minecraft:oak_leaves",
  shape: "full",
  isOpaque: false,
  luminance: 0,
  textures: { all: "oak_leaves" },
  toBedrock: () => ({ name: "minecraft:oak_leaves", states: { persistent_bit: true } }),
});

// Stairs
register(makeStairs("minecraft:spruce_stairs", "spruce_planks"));
register(makeStairs("minecraft:dark_oak_stairs", "dark_oak_planks"));
register(makeStairs("minecraft:oak_stairs", "oak_planks"));
register(makeStairs("minecraft:brick_stairs", "bricks"));
register(makeStairs("minecraft:stone_brick_stairs", "stone_bricks"));
register(makeStairs("minecraft:stone_stairs", "stone"));
register(makeStairs("minecraft:cobblestone_stairs", "cobblestone"));
register(makeStairs("minecraft:sandstone_stairs", "sandstone_side"));

// Slabs
register(makeSlab("minecraft:spruce_slab", "spruce_planks"));
register(makeSlab("minecraft:dark_oak_slab", "dark_oak_planks"));
register(makeSlab("minecraft:oak_slab", "oak_planks"));
register(makeSlab("minecraft:brick_slab", "bricks"));
register(makeSlab("minecraft:stone_brick_slab", "stone_bricks"));
register(makeSlab("minecraft:stone_slab", "stone"));
register(makeSlab("minecraft:smooth_stone_slab", "smooth_stone"));
register(makeSlab("minecraft:cobblestone_slab", "cobblestone"));
register(makeSlab("minecraft:sandstone_slab", "sandstone_side"));

// Fences & Gates
register(makeFence("minecraft:oak_fence", "oak_planks"));
register(makeFence("minecraft:spruce_fence", "spruce_planks"));
register(makeFence("minecraft:dark_oak_fence", "dark_oak_planks"));
register(makeFence("minecraft:birch_fence", "birch_planks"));
register({
  id: "minecraft:birch_fence_gate",
  shape: "fence_gate",
  isOpaque: false,
  luminance: 0,
  textures: { all: "birch_planks" },
  toBedrock: (props) => ({
    name: "minecraft:birch_fence_gate",
    states: { "minecraft:cardinal_direction": bedrockCardinalDirection(props?.facing) },
  }),
});
register({
  id: "minecraft:oak_fence_gate",
  shape: "fence_gate",
  isOpaque: false,
  luminance: 0,
  textures: { all: "oak_planks" },
  toBedrock: (props) => ({
    name: "minecraft:fence_gate",
    states: { "minecraft:cardinal_direction": bedrockCardinalDirection(props?.facing) },
  }),
});
register({
  id: "minecraft:spruce_fence_gate",
  shape: "fence_gate",
  isOpaque: false,
  luminance: 0,
  textures: { all: "spruce_planks" },
  toBedrock: (props) => ({
    name: "minecraft:spruce_fence_gate",
    states: { "minecraft:cardinal_direction": bedrockCardinalDirection(props?.facing) },
  }),
});

// Walls
register(makeWall("minecraft:stone_brick_wall", "stone_bricks"));
register(makeWall("minecraft:cobblestone_wall", "cobblestone"));
register(makeWall("minecraft:sandstone_wall", "sandstone_side"));

// Trapdoors & Doors
register(makeTrapdoor("minecraft:oak_trapdoor", "oak_trapdoor"));
register(makeTrapdoor("minecraft:spruce_trapdoor", "spruce_trapdoor"));
register(makeTrapdoor("minecraft:dark_oak_trapdoor", "dark_oak_trapdoor"));
register(makeTrapdoor("minecraft:birch_trapdoor", "birch_trapdoor"));
register(makeDoor("minecraft:oak_door", "oak_door"));
register(makeDoor("minecraft:spruce_door", "spruce_door"));
register(makeDoor("minecraft:dark_oak_door", "dark_oak_door"));
register(makeDoor("minecraft:birch_door", "birch_door"));

// Glass Panes
register({
  id: "minecraft:glass_pane",
  shape: "pane",
  isOpaque: false,
  luminance: 0,
  textures: { all: "glass_pane" },
  toBedrock: () => ({ name: "minecraft:glass_pane", states: {} }),
});
register({
  id: "minecraft:brown_stained_glass_pane",
  shape: "pane",
  isOpaque: false,
  luminance: 0,
  textures: { all: "brown_stained_glass_pane" },
  toBedrock: () => ({ name: "minecraft:stained_glass_pane", states: { color: "brown" } }),
});

// Lights & Pots
register({
  id: "minecraft:lantern",
  shape: "lantern",
  isOpaque: false,
  luminance: 15,
  textures: { all: "lantern" },
  toBedrock: (props) => ({
    name: "minecraft:lantern",
    states: { hanging: props?.hanging === "true" },
  }),
});
register({
  id: "minecraft:torch",
  shape: "torch",
  isOpaque: false,
  luminance: 14,
  textures: { all: "torch" },
  toBedrock: () => ({
    name: "minecraft:torch",
    states: { torch_facing_direction: "top" },
  }),
});
register({
  id: "minecraft:potted_poppy",
  shape: "flower_pot",
  isOpaque: false,
  luminance: 0,
  textures: { all: "potted_poppy" },
  toBedrock: () => ({ name: "minecraft:flower_pot", states: {} }),
});
register({
  id: "minecraft:flower_pot",
  shape: "flower_pot",
  isOpaque: false,
  luminance: 0,
  textures: { all: "flower_pot" },
  toBedrock: () => ({ name: "minecraft:flower_pot", states: {} }),
});
register({
  id: "minecraft:decorated_pot",
  shape: "decorated_pot",
  isOpaque: false,
  luminance: 0,
  minVersion: "1.20.4",
  fallbackId: "minecraft:flower_pot",
  textures: { all: "decorated_pot" },
  toBedrock: () => ({ name: "minecraft:decorated_pot", states: {} }),
});

export function getBlockDef(id: string): BlockDefinition {
  return (
    REGISTRY.get(id) ?? {
      id,
      shape: "full",
      isOpaque: true,
      luminance: 0,
      textures: { all: "stone_bricks" },
      toBedrock: () => ({ name: id, states: {} }),
    }
  );
}

export function getAllRegisteredBlockIds(): string[] {
  return Array.from(REGISTRY.keys());
}

function parseMcVersion(v: MinecraftVersion): [number, number, number] {
  const [maj, min, pat] = v.split(".").map(Number);
  return [maj || 1, min || 0, pat || 0];
}

export function compareMcVersion(a: MinecraftVersion, b: MinecraftVersion): number {
  const [a0, a1, a2] = parseMcVersion(a);
  const [b0, b1, b2] = parseMcVersion(b);
  if (a0 !== b0) return a0 - b0;
  if (a1 !== b1) return a1 - b1;
  return a2 - b2;
}

export function isBlockSupportedInVersion(
  id: string,
  version: MinecraftVersion
): boolean {
  const def = REGISTRY.get(id);
  if (!def || !def.minVersion) return true;
  return compareMcVersion(version, def.minVersion) >= 0;
}

export function resolveBlockForVersion(
  id: string,
  version: MinecraftVersion = "1.21.4"
): string {
  let curr = id;
  for (let i = 0; i < 4; i++) {
    const def = REGISTRY.get(curr);
    if (!def || !def.minVersion || compareMcVersion(version, def.minVersion) >= 0) {
      return curr;
    }
    if (!def.fallbackId) return "minecraft:stone_bricks";
    curr = def.fallbackId;
  }
  return curr;
}

export function getBlocksForVersion(version: MinecraftVersion): BlockDefinition[] {
  return Array.from(REGISTRY.values()).filter((def) =>
    def.minVersion ? compareMcVersion(version, def.minVersion) >= 0 : true
  );
}

export function isBlockOpaque(state: BlockState | undefined): boolean {
  if (!state || state.id === "minecraft:air") return false;
  return getBlockDef(state.id).isOpaque;
}

export function formatBlockStateKey(state: BlockState): string {
  if (!state.props || Object.keys(state.props).length === 0) return state.id;
  const entries = Object.entries(state.props)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`);
  return `${state.id}[${entries.join(",")}]`;
}
