import { cellKey } from "@/engine/macro/macroGrid";
import { hashCoords } from "@/engine/rng";
import { MacroCell, TownDocument } from "@/engine/core/types";

export interface ExamplePresetMeta {
  slug: string;
  title: string;
  subtitle: string;
  styleLabel: string;
  description: string;
  highlights: string[];
  document: TownDocument;
}

function buildCells(
  seed: number,
  defs: Array<Pick<MacroCell, "cx" | "cy" | "cz" | "type" | "facing">>
): Record<string, MacroCell> {
  const out: Record<string, MacroCell> = {};
  for (const d of defs) {
    out[cellKey(d.cx, d.cy, d.cz)] = {
      ...d,
      variantSeed: hashCoords(seed, d.cx, d.cy, d.cz, 77),
    };
  }
  return out;
}

const WOODLAND_SEED = 104729;
const TOWNHOUSE_SEED = 224737;
const DESERT_SEED = 350377;

export const EXAMPLE_PRESETS: ExamplePresetMeta[] = [
  {
    slug: "woodland-house",
    title: "Woodland house",
    subtitle: "Medieval timber house with porch, upper balcony, canopy & stair",
    styleLabel: "Medieval",
    description:
      "An L-shaped half-timbered cottage nestled in the meadow. Ground-level stone foundations support two stacked stories with pitched dormer gables, a covered side porch topped by a fenced upper terrace, an entrance canopy, and an exterior wooden staircase.",
    highlights: [
      "Merged L-shaped pitched roof with cross-gable valley",
      "Stacked ground porch + upper balcony with fence railings",
      "Exterior staircase connecting directly to second-floor door",
      "Shuttered windows, flower pots, lanterns & stone chimney",
    ],
    document: {
      id: "example-woodland-house",
      name: "Woodland house",
      styleId: "medieval",
      paletteId: "woodland",
      seed: WOODLAND_SEED,
      gridConfig: { cellSizeXZ: 7, storyHeight: 5 },
      season: "summer",
      createdAt: 1731801600000,
      updatedAt: 1731801600000,
      elements: [],
      cells: buildCells(WOODLAND_SEED, [
        { cx: 0, cy: 0, cz: 0, type: "building" },
        { cx: 1, cy: 0, cz: 0, type: "building" },
        { cx: 0, cy: 0, cz: 1, type: "building" },
        { cx: 0, cy: 1, cz: 0, type: "building" },
        { cx: 1, cy: 1, cz: 0, type: "building" },
        { cx: 1, cy: 0, cz: 1, type: "porch" },
        { cx: 1, cy: 1, cz: 1, type: "porch" },
        { cx: -1, cy: 0, cz: 0, type: "canopy" },
        { cx: 2, cy: 0, cz: 1, type: "stair", facing: "west" },
      ]),
    },
  },
  {
    slug: "tall-townhouse",
    title: "Tall townhouse",
    subtitle: "Three-story medieval townhouse with stepped stone gables & skybridge",
    styleLabel: "Medieval",
    description:
      "A vertical three-story townhouse showcasing dark oak timber framing, warm plank walls, terracotta brick roofs flanked by stepped cobblestone gable parapets, upper balconies, and an exterior stair.",
    highlights: [
      "3-story stacked building cells with stepped stone gables",
      "Dark oak framing & terracotta brick roof tiles",
      "Upper-story terrace balcony & exterior stairs",
    ],
    document: {
      id: "example-tall-townhouse",
      name: "Tall townhouse",
      styleId: "medieval",
      paletteId: "townhouse",
      seed: TOWNHOUSE_SEED,
      gridConfig: { cellSizeXZ: 7, storyHeight: 5 },
      season: "summer",
      createdAt: 1731801600000,
      updatedAt: 1731801600000,
      elements: [],
      cells: buildCells(TOWNHOUSE_SEED, [
        { cx: 0, cy: 0, cz: 0, type: "building" },
        { cx: 1, cy: 0, cz: 0, type: "building" },
        { cx: 0, cy: 0, cz: 1, type: "building" },
        { cx: 0, cy: 1, cz: 0, type: "building" },
        { cx: 1, cy: 1, cz: 0, type: "building" },
        { cx: 0, cy: 2, cz: 0, type: "building" },
        { cx: 1, cy: 2, cz: 0, type: "building" },
        { cx: 1, cy: 0, cz: 1, type: "porch" },
        { cx: 1, cy: 1, cz: 1, type: "porch" },
        { cx: -1, cy: 0, cz: 1, type: "stair", facing: "east" },
      ]),
    },
  },
  {
    slug: "desert-courtyard",
    title: "Desert courtyard",
    subtitle: "U-shaped sandstone compound with towers, roof terraces & striped awnings",
    styleLabel: "Desert",
    description:
      "A sunlit desert courtyard framed by layered sandstone wings and a two-story corner tower. Features crenellated merlon parapets, a wooden rooftop pergola, recessed lattice windows, and striped wool awnings shading the courtyard.",
    highlights: [
      "Multi-height sandstone towers with crenellated parapets",
      "Wooden rooftop pergolas & upper sandstone terrace",
      "Two-color striped wool market canopies & courtyard colonnade",
    ],
    document: {
      id: "example-desert-courtyard",
      name: "Desert courtyard",
      styleId: "desert",
      paletteId: "sandstone-courtyard",
      seed: DESERT_SEED,
      gridConfig: { cellSizeXZ: 7, storyHeight: 5 },
      season: "summer",
      createdAt: 1731801600000,
      updatedAt: 1731801600000,
      elements: [],
      cells: buildCells(DESERT_SEED, [
        { cx: 0, cy: 0, cz: 0, type: "building" },
        { cx: 1, cy: 0, cz: 0, type: "building" },
        { cx: 2, cy: 0, cz: 0, type: "building" },
        { cx: 0, cy: 0, cz: 1, type: "building" },
        { cx: 0, cy: 0, cz: 2, type: "building" },
        { cx: 2, cy: 0, cz: 1, type: "building" },
        { cx: 0, cy: 1, cz: 0, type: "building" },
        { cx: 1, cy: 1, cz: 0, type: "porch" },
        { cx: 1, cy: 0, cz: 1, type: "porch" },
        { cx: 2, cy: 0, cz: 2, type: "canopy" },
        { cx: -1, cy: 0, cz: 0, type: "stair", facing: "east" },
      ]),
    },
  },
];

export function getExamplePreset(slug: string): ExamplePresetMeta | undefined {
  return EXAMPLE_PRESETS.find((e) => e.slug === slug);
}
