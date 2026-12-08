/**
 * Resolves authored cells into a form for every slot.
 *
 * Order (each step reads only earlier steps, so there are no cycles):
 *   centers → faces (socket pairs + window rhythm) → doors (one per room component)
 *   → edges → corners → junctions (air cells next to volumes)
 *
 * `SpatialResolver.update()` recomputes only the neighbourhood of dirty cells.
 */
import {
  CellCoord,
  DIRS,
  Dir,
  HORIZONTAL_DIRS,
  OPPOSITE,
  SlotCoord,
  SlotKey,
  axisDir,
  cellKeyOf,
  cellNeighbor,
  cellSlots,
  centerOf,
  faceCells,
  faceOf,
  incidentCells,
  slotAxis,
  slotKey,
  slotKind,
} from "./lattice";
import { cornerFormOf, cornerMask, edgeClassOf, edgeFormOf, edgeMask, junctionClassOf, junctionFormOf } from "./classify";
import { SOCKET_PRIORITY, horizontalFaceForm, verticalFaceForm, worldSockets } from "./rules/sockets";
import { hashSlot } from "./hash";
import { CellFormQuery, cellFormOf, familyOf } from "./cellForms";
import type { SpatialModel } from "./spatialModel";
import type {
  CenterResolution,
  FaceForm,
  FaceResolution,
  RuleSet,
  RuleViolation,
  SlotResolution,
  Socket,
} from "./types";

const NONE_SOCKETS: Record<Dir, Socket> = { "+x": "none", "-x": "none", "+y": "none", "-y": "none", "+z": "none", "-z": "none" };

export class SpatialResolver {
  private slots = new Map<SlotKey, SlotResolution>();
  /** Faces turned into doors by the one-entrance-per-room rule (so they can be undone). */
  private autoDoors = new Set<SlotKey>();
  violations: RuleViolation[] = [];

  constructor(
    private model: SpatialModel,
    private rules: RuleSet
  ) {}

  /** Neighbour queries used by cell-form classification (and by massing styles). */
  readonly formQuery: CellFormQuery = {
    occupied: (c) => !!this.archetypeOf(c),
    sockets: (c) => this.socketsOf(c),
  };

  get(s: SlotCoord): SlotResolution | undefined {
    return this.slots.get(slotKey(s));
  }

  /** True when the cell presents solid walls (an enclosed volume). */
  isSolidCell(c: CellCoord): boolean {
    return this.isSolid(c);
  }

  all(): IterableIterator<SlotResolution> {
    return this.slots.values();
  }

  /** Full recompute. */
  resolveAll(): void {
    this.model.takeDirty();
    this.slots.clear();
    this.autoDoors.clear();
    const region = new Map<SlotKey, SlotCoord>();
    for (const [c] of this.model.eachCell()) for (const n of neighbourhood(c)) addSlots(region, n);
    this.resolveRegion(region);
    this.placeDoors([...this.model.eachCell()].map(([c]) => c));
  }

  /** Incremental recompute after edits. Returns the slots that were recomputed. */
  update(): SlotCoord[] {
    const dirty = this.model.takeDirty();
    const region = new Map<SlotKey, SlotCoord>();
    for (const c of dirty.cells) for (const n of neighbourhood(c)) addSlots(region, n);
    // A deck's bridge status depends on its whole run and on which houses the rooms at its
    // ends belong to, which a far edit can change: re-resolve every deck (they are few).
    if (dirty.cells.length) {
      for (const [c, spec] of this.model.eachCell()) {
        const a = this.rules.archetypes[spec.structure];
        if (a && familyOf(this.socketsOf(c)) === "deck") region.set(slotKey(centerOf(c)), centerOf(c));
      }
    }
    for (const k of region.keys()) this.slots.delete(k);
    this.resolveRegion(region);
    const seeds: CellCoord[] = [];
    for (const c of dirty.cells) seeds.push(c, ...DIRS.map((d) => cellNeighbor(c, d)));
    this.placeDoors(seeds);
    return [...region.values()];
  }

  // -------------------------------------------------------------------------

  private archetypeOf(c: CellCoord) {
    const spec = this.model.getCell(c);
    if (!spec) return undefined;
    return this.rules.archetypes[spec.structure];
  }

  private socketsOf(c: CellCoord): Record<Dir, Socket> {
    const spec = this.model.getCell(c);
    const a = spec && this.rules.archetypes[spec.structure];
    return a ? worldSockets(a, spec.rotation ?? 0) : NONE_SOCKETS;
  }

  private styleOf(c: CellCoord): string {
    return this.model.getCell(c)?.style ?? this.model.defaultStyle;
  }

  private isSolid = (c: CellCoord): boolean => {
    const s = this.socketsOf(c);
    return s["+x"] === "solid" || s["+z"] === "solid" || s["-x"] === "solid" || s["-z"] === "solid";
  };

  /** Has a solid top or solid walls: contributes to roof and floor surfaces. */
  private hasMass = (c: CellCoord): boolean => this.isSolid(c) || this.socketsOf(c)["+y"] === "solid";

  /** Has a walkable deck surface at its bottom face. */
  private isDeck = (c: CellCoord): boolean => this.socketsOf(c)["-y"] === "deck";

  private isOpenStructure = (c: CellCoord): boolean => {
    if (!this.model.getCell(c) || this.isSolid(c)) return false;
    return DIRS.some((d) => this.socketsOf(c)[d] !== "none");
  };

  private resolveRegion(region: Map<SlotKey, SlotCoord>): void {
    // Faces before edges/corners is not required (they read occupancy only), but faces
    // before window rhythm is: rhythm reads neighbouring faces' base form.
    const ordered = [...region.values()].sort((a, b) => kindRank(a) - kindRank(b));
    for (const s of ordered) {
      const r = this.resolveSlot(s);
      const k = slotKey(s);
      if (r) this.slots.set(k, r);
      else this.slots.delete(k);
    }
  }

  private resolveSlot(s: SlotCoord): SlotResolution | null {
    switch (slotKind(s)) {
      case "center":
        return this.resolveCenter(s);
      case "face":
        return this.resolveFace(s);
      case "edge":
        return this.resolveEdge(s);
      case "corner":
        return this.resolveCorner(s);
    }
  }

  private resolveCenter(s: SlotCoord): SlotResolution | null {
    const c = incidentCells(s)[0];
    const spec = this.model.getCell(c);
    if (spec && this.rules.archetypes[spec.structure]) {
      const res: CenterResolution = {
        kind: "center",
        slot: s,
        structure: spec.structure,
        style: this.styleOf(c),
        sockets: this.socketsOf(c),
        ...cellFormOf(this.formQuery, c),
      };
      return res;
    }
    // Air cell: junction if neighbouring volumes present faces toward it. Below ground is never air.
    if (c.cy < 0) return null;
    const bounded: Dir[] = [];
    for (const d of DIRS) {
      const n = cellNeighbor(c, d);
      if (this.socketsOf(n)[OPPOSITE[d]] !== "none") bounded.push(d);
    }
    if (bounded.length === 0) return null;
    const cls = junctionClassOf(bounded);
    const covered = bounded.includes("+y");
    const grounded = c.cy === 0 || bounded.includes("-y");
    return { kind: "junction", slot: s, cls, bounded, covered, grounded, form: junctionFormOf(cls, covered) };
  }

  private resolveFace(s: SlotCoord): FaceResolution | null {
    const axis = slotAxis(s)!;
    const [a, b] = faceCells(s); // a = negative side, b = positive side
    const sa = this.socketsOf(a)[axisDir(axis)];
    const sb = this.socketsOf(b)[OPPOSITE[axisDir(axis)]];
    if (sa === "none" && sb === "none") return null;

    let form: FaceForm;
    if (axis === 1) {
      form = verticalFaceForm(a.cy < 0 ? "none" : sa, sb, b.cy === 0);
    } else {
      const same = this.model.getCell(a)?.structure === this.model.getCell(b)?.structure;
      form = horizontalFaceForm(sa, sb, same);
    }
    if (form === "none") return null;

    // Owner = stronger socket; ties go to the lower/negative side for vertical, positive otherwise.
    const aWins = axis === 1 ? SOCKET_PRIORITY[sa] >= SOCKET_PRIORITY[sb] : SOCKET_PRIORITY[sa] > SOCKET_PRIORITY[sb];
    const owner = aWins ? a : b;
    const outward = aWins ? axisDir(axis) : OPPOSITE[axisDir(axis)];
    const style = this.styleOf(owner);

    if (form === "wall") form = this.windowRhythm(owner, outward, style);
    return { kind: "face", slot: s, form, outward, style };
  }

  /** Topology-level style choice: which outward walls get a window. */
  private windowRhythm(owner: CellCoord, outward: Dir, styleId: string): FaceForm {
    const rhythm = this.rules.styles[styleId]?.grammar.windowRhythm ?? "every";
    if (rhythm === "none") return "wall";
    if (rhythm === "every") return "window";
    // Tangent axis along the wall run.
    const along: Dir = outward === "+x" || outward === "-x" ? "+z" : "+x";
    if (rhythm === "alternate") {
      const t = along === "+z" ? owner.cz : owner.cx;
      return ((t + owner.cy) & 1) === 0 ? "window" : "wall";
    }
    // center_only: window unless this face ends its wall run on either side.
    const continues = (d: Dir) => {
      const n = cellNeighbor(owner, d);
      return this.isSolid(n) && !this.isSolid(cellNeighbor(n, outward));
    };
    return continues(along) && continues(OPPOSITE[along]) ? "window" : "wall";
  }

  private resolveEdge(s: SlotCoord): SlotResolution | null {
    const vertical = slotAxis(s) === 1;
    // Vertical edges follow wall massing; horizontal edges follow anything with a solid top
    // (rooms and roofed canopies), so roof and eave lines are continuous.
    let mask = edgeMask(s, vertical ? this.isSolid : this.hasMass);
    let form = edgeFormOf(s, mask);
    if (form === "none" && vertical) {
      // Open structures still need posts at their outer corners and railings along deck edges.
      const open = edgeMask(s, this.isOpenStructure);
      const deck = edgeMask(s, this.isDeck);
      if (edgeClassOf(open) === "convex") {
        mask = open;
        form = "corner_post";
      } else if (edgeClassOf(deck) === "flat") {
        mask = deck;
        form = "rail_joint";
      }
    } else if (form === "none") {
      const deck = edgeMask(s, this.isDeck) & 0b1100; // deck surfaces live in the upper storey
      if (deck) {
        mask = deck;
        form = "floor_seam";
      }
    }
    if (form === "none") return null;
    const styleCell = incidentCells(s).find((c) => this.model.getCell(c));
    return {
      kind: "edge",
      slot: s,
      cls: edgeClassOf(mask),
      mask,
      form,
      style: styleCell ? this.styleOf(styleCell) : null,
    };
  }

  private resolveCorner(s: SlotCoord): SlotResolution | null {
    let form = cornerFormOf(s, this.isSolid);
    let mask = cornerMask(s, this.hasMass);
    if (form === "none" && mask !== 0 && mask !== 0xff) {
      const lower = mask & 0b00110011;
      const upper = mask & 0b11001100;
      form = upper === 0 ? "roof_joint" : lower === 0 ? "floor_joint" : upper === 0b11001100 && lower !== 0b00110011 ? "floor_joint" : "wall_joint";
    }
    if (form === "none") {
      const deck = cornerMask(s, this.isDeck) & 0b11001100;
      if (deck) {
        form = "floor_joint";
        mask = deck;
      }
    }
    if (form === "none") return null;
    const styleCell = incidentCells(s).find((c) => this.model.getCell(c));
    return { kind: "corner", slot: s, mask, form, style: styleCell ? this.styleOf(styleCell) : null };
  }

  // -------------------------------------------------------------------------
  // Rule: every enclosed room component gets at least one entrance.
  // -------------------------------------------------------------------------
  private placeDoors(seeds: CellCoord[]): void {
    const visited = new Set<SlotKey>();
    this.violations = this.violations.filter((v) => v.rule !== "entrance");
    // Re-run for every component, but only components reachable from seeds are reset;
    // others keep their existing auto door and are re-checked cheaply.
    const all = [...this.model.eachCell()].map(([c]) => c).filter(this.isSolid);
    const seedKeys = new Set(seeds.map(cellKeyOf));
    for (const start of all) {
      const sk = cellKeyOf(start);
      if (visited.has(sk)) continue;
      const comp = this.component(start, visited);
      const touched = comp.some((c) => seedKeys.has(cellKeyOf(c)));
      const faces = comp.flatMap((c) => HORIZONTAL_DIRS.map((d) => faceOf(c, d)));
      if (touched) {
        for (const f of faces) {
          const k = slotKey(f);
          if (this.autoDoors.has(k)) {
            this.autoDoors.delete(k);
            const r = this.slots.get(k);
            if (r && r.kind === "face") this.slots.set(k, this.resolveFace(f)!);
          }
        }
      }
      const hasDoor = faces.some((f) => {
        const r = this.slots.get(slotKey(f));
        return r?.kind === "face" && r.form === "door";
      });
      if (hasDoor) continue;

      const minY = Math.min(...comp.map((c) => c.cy));
      const candidates = faces
        .map((f) => this.slots.get(slotKey(f)))
        .filter((r): r is FaceResolution => !!r && r.kind === "face" && (r.form === "wall" || r.form === "window"))
        .filter((r) => {
          const [a, b] = faceCells(r.slot);
          const outside = this.isSolid(a) ? b : a;
          return outside.cy === minY && (outside.cy === 0 || this.socketsOf(cellNeighbor(outside, "-y"))["+y"] !== "none");
        });
      if (candidates.length === 0) {
        this.violations.push({
          rule: "entrance",
          severity: "warning",
          slot: centerOf(start),
          message: "這個封閉空間沒有可以開門的外牆（最低樓層四周都被擋住或懸空）。",
        });
        continue;
      }
      const variant = this.model.getCell(start)?.variant ?? 0;
      candidates.sort((x, y) => hashSlot(x.slot, variant) - hashSlot(y.slot, variant));
      const pick = candidates[0];
      const k = slotKey(pick.slot);
      this.slots.set(k, { ...pick, form: "door" });
      this.autoDoors.add(k);
    }
  }

  /** Solid cells joined through passage/partition faces (i.e. solid–solid adjacency). */
  private component(start: CellCoord, visited: Set<SlotKey>): CellCoord[] {
    const out: CellCoord[] = [];
    const stack = [start];
    visited.add(cellKeyOf(start));
    while (stack.length) {
      const c = stack.pop()!;
      out.push(c);
      for (const d of DIRS) {
        const n = cellNeighbor(c, d);
        const k = cellKeyOf(n);
        if (visited.has(k) || !this.isSolid(n)) continue;
        visited.add(k);
        stack.push(n);
      }
    }
    return out;
  }
}

function kindRank(s: SlotCoord): number {
  const k = slotKind(s);
  return k === "center" ? 0 : k === "face" ? 1 : k === "edge" ? 2 : 3;
}

function neighbourhood(c: CellCoord): CellCoord[] {
  const out: CellCoord[] = [];
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++)
      for (let dz = -1; dz <= 1; dz++) out.push({ cx: c.cx + dx, cy: c.cy + dy, cz: c.cz + dz });
  return out;
}

function addSlots(region: Map<SlotKey, SlotCoord>, c: CellCoord): void {
  for (const s of cellSlots(c)) region.set(slotKey(s), s);
}
