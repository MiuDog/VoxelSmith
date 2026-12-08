/**
 * Spatial model contracts (cell lattice v2).
 *
 * Three layers, each only reading the one before it:
 *
 *  1. Authored state – only the parameters of each cell center (`CellSpec`). Faces, edges,
 *     corners and junctions are never stored. This is what gets saved.
 *  2. Rule set      – a small catalogue of structure archetypes and styles plus strict
 *     architectural rules (`./rules`). Pure data, swappable.
 *  3. Resolved state – what every slot *becomes* (`SlotResolution`), derived from 1 + 2
 *     by `resolveSpatial()`. Never saved; recomputed incrementally after edits.
 */
import type { Dir, LatticeMetrics, SlotCoord } from "./lattice";

// ---------------------------------------------------------------------------
// 1. Authored state
// ---------------------------------------------------------------------------

/** Quarter turns around +y (0..3). Rotates an archetype's front/back/left/right sockets. */
export type QuarterTurn = 0 | 1 | 2 | 3;

/** What the user placed in one cell center. Air cells simply have no CellSpec. */
export interface CellSpec {
  /** Structure archetype id from the active rule set. */
  structure: string;
  /** Style id; falls back to the document default. */
  style?: string;
  rotation?: QuarterTurn;
  /** Per-cell seed for deterministic variant picks (window rhythm, material weights...). */
  variant?: number;
}

/** Serializable authored state. Embedded in the project file as `TownDocument.spatial`. */
export interface SpatialDocumentData {
  schema: "voxelsmith.spatial";
  version: 1;
  metrics: LatticeMetrics;
  ruleSetId: string;
  defaultStyle: string;
  /** [cx, cy, cz, spec] – sorted by key for stable diffs. */
  cells: Array<[number, number, number, CellSpec]>;
}

// ---------------------------------------------------------------------------
// 2. Rule-set vocabulary
// ---------------------------------------------------------------------------

/**
 * What one side of a structure presents to its neighbour. Face forms are decided by
 * socket pairs, not by structure-type pairs, so adding an archetype never needs an
 * N×N table.
 *
 *  solid – enclosed volume (rooms, tower interiors)
 *  deck  – open walkable surface (porch, bridge deck, plaza)
 *  frame – open structure that bears load but encloses nothing (colonnade, scaffold)
 *  none  – contributes nothing on this side
 */
export type Socket = "solid" | "deck" | "frame" | "none";

/** Local sides of an archetype before rotation. `side` is the default for all four. */
export interface SocketSpec {
  up: Socket;
  down: Socket;
  side: Socket;
  front?: Socket;
  back?: Socket;
  left?: Socket;
  right?: Socket;
}

/** Where a cell's load must go. */
export type SupportRule = "ground" | "below" | "below_or_side" | "any";

export interface ArchetypeRules {
  support: SupportRule;
  /** Max number of this archetype stacked directly on top of each other. */
  maxStack?: number;
  /** Archetype ids that may not share a face with this one. */
  forbiddenNeighbors?: string[];
}

export interface Archetype {
  id: string;
  label: string;
  sockets: SocketSpec;
  rules: ArchetypeRules;
  /** Kept so saved cells still resolve, but not offered as a brush. */
  hidden?: boolean;
}

/** Material slots that a style fills. Generators ask for a role, never a block id. */
export type MaterialRole =
  | "structure" // posts, beams, corner posts
  | "wall"
  | "wall_upper"
  | "roof"
  | "floor"
  | "trim" // floor bands, eaves, sills
  | "opening" // doors, window frames
  | "glass"
  | "railing"
  | "base"; // plinth / foundation

export interface WeightedBlock {
  block: string;
  weight?: number;
}

/** A style is a palette plus a handful of discrete form choices, not dozens of parameters. */
export interface StyleGrammar {
  roof: "gable" | "hip" | "flat" | "mansard";
  /** Roofs: one row of roof blocks past the wall line on eave sides. */
  roofOverhang?: boolean;
  /** One chimney per roof region, on a gable end, in the `base` material. */
  chimney?: boolean;
  corner: "post" | "flush" | "quoin";
  floorBand: boolean;
  windowRhythm: "every" | "alternate" | "center_only" | "none";
  base: "plinth" | "none";
  eave: "overhang" | "flush";
}

/**
 * A style decides how each structural state is presented, not only which blocks it uses.
 * `render` must give a recipe for every face, edge and corner form (the type system
 * enforces it), so designing a style means designing every state. Start from
 * `NEUTRAL_RENDERER` and replace the recipes the style presents differently.
 */
export interface StyleSpec {
  id: string;
  label: string;
  materials: Record<MaterialRole, WeightedBlock[]>;
  grammar: StyleGrammar;
  /**
   * Coordinated sub-palettes. Each building (connected rooms, plus the decks and covers
   * attached to them) picks one by seed; neighbouring buildings avoid the same one. A
   * palette overrides only the roles it lists; `materials` fills the rest.
   */
  palettes?: StylePalette[];
  /** Detailed styles draw every slot; massing styles draw one solid shape per cell form. */
  render: StyleRenderer | MassingRenderer;
}

export interface StylePalette {
  /** `<style id>.<name>`, e.g. "medieval.oak_plaster". */
  id: string;
  label: string;
  materials: Partial<Record<MaterialRole, WeightedBlock[]>>;
}

/** Which band of its building a storey is in: ground storey, middle storeys or top storey. */
export type StoreyBand = "base" | "body" | "top";

/**
 * Massing presentation ("純模型"): each cell becomes one plain, solid-coloured shape in the
 * proportions of its cell form (box for a room, slab for a deck, posts + top for a cover).
 * Used first to check that adjacency picks the right form, before any detail is drawn.
 * Must give a recipe for every cell form.
 */
export interface MassingRenderer {
  kind: "massing";
  cell: Record<CellForm, CellRecipe>;
}

export function isMassingRenderer(r: StyleRenderer | MassingRenderer): r is MassingRenderer {
  return (r as MassingRenderer).kind === "massing";
}

/** What a cell recipe may do. Unlike slot recipes, writes are not clipped to a box. */
export interface CellRecipeContext {
  style: StyleSpec;
  cell: { cx: number; cy: number; cz: number };
  /** Whole cell, boundary planes included: [c*stride, c*stride + stride] on each axis. */
  box: { min: [number, number, number]; max: [number, number, number] };
  stride: { xz: number; y: number };
  pick(role: MaterialRole): string;
  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, role: MaterialRole): void;
  /** Set one voxel; not clipped. */
  set(x: number, y: number, z: number, block: string, props?: Record<string, string>): void;
  /** True if the voxel already holds a block (so extras can avoid overwriting walls). */
  has(x: number, y: number, z: number): boolean;
  /** Seed of the building this cell belongs to (stable per building). */
  seed: number;
  /** Horizontal directions whose neighbour is an enclosed volume. */
  wallSides: Dir[];
  /** Sides the cell leans on: `wallSides`, or for a corner deck the two runs it joins. */
  leanSides: Dir[];
  /** Empty storeys straight below this cell before ground or another structure (0 = supported). */
  dropBelow: number;
  /** True when the cell right below has a solid top or walls (so this cell sits on a roof). */
  onMass: boolean;
  resolve(s: SlotCoord): SlotResolution | undefined;
}

export type CellRecipe = (ctx: CellRecipeContext, r: CenterResolution) => void;

/** What a recipe may do. Writes are clipped to the slot's own voxel box. */
export interface RecipeContext {
  style: StyleSpec;
  slot: SlotCoord;
  box: { min: [number, number, number]; max: [number, number, number] };
  /** Weighted material pick for a role, stable per slot. */
  pick(role: MaterialRole): string;
  /** Fill the whole slot box with a role's material. */
  fill(role: MaterialRole): void;
  /** Set one voxel (world coordinates); ignored outside the slot box. */
  set(x: number, y: number, z: number, block: string, props?: Record<string, string>): void;
  /** World position of (u, v) on a vertical face: u along the wall, v up from its bottom. */
  faceLocal(u: number, v: number): [number, number, number];
  /** "wall" on the ground storey, "wall_upper" above. */
  wallRole(): MaterialRole;
  /** Band of the room this slot belongs to (base = bottom storey, top = top storey). */
  storey(): StoreyBand;
  /** Seed of the building this slot belongs to. */
  seed: number;
  /** Role of the horizontal surface next to this edge/corner (roof / base / floor). */
  surfaceRole(fallback: MaterialRole): MaterialRole;
  /** Read any other slot's resolution, e.g. to look at neighbours. */
  resolve(s: SlotCoord): SlotResolution | undefined;
}

export type FaceRecipe = (ctx: RecipeContext, r: FaceResolution) => void;
export type EdgeRecipe = (ctx: RecipeContext, r: EdgeResolution) => void;
export type CornerRecipe = (ctx: RecipeContext, r: CornerResolution) => void;

export interface StyleRenderer {
  face: Record<FaceForm, FaceRecipe>;
  edge: Record<EdgeForm, EdgeRecipe>;
  corner: Record<CornerForm, CornerRecipe>;
  /**
   * Extras drawn per cell form after all slots (brackets under a jetty, a porch roof, a
   * bridge roof, stilts...). A style that needs no extra for a form leaves it out.
   */
  cell?: Partial<Record<CellForm, CellRecipe>>;
  /** Extras drawn in air cells between structures (alleys, corner nooks, courtyards...). */
  junction?: Partial<Record<JunctionForm, JunctionRecipe>>;
}

export type JunctionRecipe = (ctx: CellRecipeContext, r: JunctionResolution) => void;

export interface RuleSet {
  id: string;
  archetypes: Record<string, Archetype>;
  /** Retired archetype ids → the archetype that replaces them when a document is loaded. */
  aliases?: Record<string, string>;
  styles: Record<string, StyleSpec>;
}

// ---------------------------------------------------------------------------
// 3. Resolved state
// ---------------------------------------------------------------------------

/** Fixed structural vocabulary for faces. Styles decide how each one looks. */
export type FaceForm =
  | "none"
  | "wall" // solid | outside
  | "window" // a wall with an opening chosen by the style rhythm
  | "door" // a wall with an entrance (rule-placed or manual)
  | "passage" // solid | solid, interior opening (rooms merge)
  | "partition" // solid | solid where the archetypes differ: interior wall with door
  | "railing" // deck | outside
  | "open" // deck | deck, frame | anything open
  | "floor" // horizontal face between two storeys
  | "roof" // top of a solid volume with nothing on it
  | "foundation" // bottom of a ground-floor volume
  | "soffit"; // underside of an overhanging volume

/** 2×2 occupancy pattern of the four cells around an edge. */
export type EdgeClass = "empty" | "convex" | "flat" | "diagonal" | "concave" | "interior";

export type EdgeForm =
  | "none"
  | "corner_post" // vertical convex corner
  | "inner_corner" // vertical concave corner (L-shape inside)
  | "double_corner" // two volumes touching only at an edge
  | "pilaster" // vertical edge along a flat wall run (style may draw nothing)
  | "eave" // top convex edge: roof meets wall
  | "roof_seam" // two roofs meeting flat
  | "setback" // upper volume steps back over a lower roof (concave horizontal)
  | "floor_band" // wall continues across a storey line
  | "plinth" // bottom convex edge on the ground
  | "overhang" // bottom convex edge in the air
  | "floor_seam" // two floors / deck surfaces meeting flat
  | "rail_joint"; // railing continues along a deck edge

export type CornerForm =
  | "none"
  | "post_cap" // top end of a corner post
  | "post_base" // bottom end of a corner post on the ground
  | "post_hang" // bottom end of a corner post in the air
  | "post_joint" // a corner post continues through a storey line
  | "inner_joint" // concave corner continues or ends
  | "roof_joint" // point inside or on the rim of a roof surface
  | "floor_joint" // point inside or on the rim of a floor / foundation / deck surface
  | "wall_joint"; // point inside a wall surface (storey line on a flat wall)

/**
 * Junction = an air cell whose neighbours' faces meet at it (the user's "交界處").
 * Described by which of its six sides are bounded by a neighbour volume.
 */
export type JunctionClass =
  | "free" // no bounded horizontal side
  | "facing" // 1 side
  | "corner" // 2 perpendicular sides
  | "alley" // 2 opposite sides
  | "pocket" // 3 sides
  | "enclosed"; // 4 sides

export type JunctionForm =
  | "none"
  | "corner_nook" // inner corner of an L: column / planter / downpipe
  | "alley" // gap between two volumes
  | "arcade" // covered alley / covered passage
  | "courtyard" // enclosed on all four sides, open sky
  | "atrium" // enclosed and covered
  | "cove"; // pocket open on one side

/**
 * What a cell becomes from its own structure family plus its neighbours (VoxelDreamer's
 * core idea: one brush, several results). Picked in `cellForms.ts`.
 *
 *  volume family (building)
 *   room          – on the ground or on another structure
 *   jetty         – nothing below, hangs off a neighbouring room (cantilever / overhang)
 *   stilted_room  – nothing below and no room beside it: carried on posts to the ground
 *  deck family (porch)
 *   porch         – on the ground beside a wall (or at the outer corner of a porch run
 *                   wrapping a building): covered porch
 *   platform      – on the ground, no wall beside it: open platform
 *   terrace       – on top of a room or cover: roof terrace with railing
 *   balcony       – nothing below, beside a wall (or at the corner of a run): balcony
 *   bridge        – above the ground, a run of decks (straight or turning) touching rooms
 *                   of two different houses, whatever is below: skybridge
 *   gallery       – on another deck, beside a wall: upper gallery over a porch
 *   stilted_deck  – nothing below, away from walls: deck on posts to the ground
 *  cover family (canopy)
 *   awning        – against one wall: sloped awning
 *   corner_awning – against two perpendicular walls (inner corner): slopes away from both
 *   covered_walk  – between two facing walls: flat roof over the gap
 *   stall         – free standing: posts + flat top (market stall)
 *  (Specification: docs/adjacency-scenarios.md.)
 *  stair
 */
export type CellForm =
  | "room"
  | "jetty"
  | "stilted_room"
  | "porch"
  | "platform"
  | "terrace"
  | "balcony"
  | "bridge"
  | "gallery"
  | "stilted_deck"
  | "awning"
  | "corner_awning"
  | "covered_walk"
  | "stall"
  | "stair";

export type StructureFamily = "volume" | "deck" | "cover" | "stair";

export interface CenterResolution {
  kind: "center";
  slot: SlotCoord;
  structure: string;
  style: string;
  family: StructureFamily;
  form: CellForm;
  /** Sockets after rotation, by world direction. */
  sockets: Record<Dir, Socket>;
}

export interface FaceResolution {
  kind: "face";
  slot: SlotCoord;
  form: FaceForm;
  /** Direction pointing from the owning (styling) cell outward. */
  outward: Dir;
  /** Style that paints this face: the side that owns it (solid > deck > frame). */
  style: string | null;
}

export interface EdgeResolution {
  kind: "edge";
  slot: SlotCoord;
  cls: EdgeClass;
  /** Occupancy bitmask of the 4 surrounding cells, see `edgeMask` in classify.ts. */
  mask: number;
  form: EdgeForm;
  style: string | null;
}

export interface CornerResolution {
  kind: "corner";
  slot: SlotCoord;
  /** Occupancy bitmask of the 8 surrounding cells (bit = dx + 2dy + 4dz). */
  mask: number;
  form: CornerForm;
  style: string | null;
}

export interface JunctionResolution {
  kind: "junction";
  slot: SlotCoord;
  cls: JunctionClass;
  /** Directions whose neighbour presents a non-`none` socket toward this air cell. */
  bounded: Dir[];
  covered: boolean;
  grounded: boolean;
  form: JunctionForm;
}

export type SlotResolution =
  | CenterResolution
  | FaceResolution
  | EdgeResolution
  | CornerResolution
  | JunctionResolution;



export interface RuleViolation {
  rule: string;
  severity: "error" | "warning";
  slot: SlotCoord;
  message: string;
}
