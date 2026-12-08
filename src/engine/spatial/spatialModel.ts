/**
 * Authored spatial state: sparse cells + slot overrides, with dirty tracking so the
 * resolver only recomputes slots an edit can affect.
 */
import {
  CellCoord,
  DEFAULT_METRICS,
  LatticeMetrics,
  SlotCoord,
  SlotKey,
  cellFromKey,
  cellKeyOf,
  centerOf,
  slotFromKey,
  slotKey,
} from "./lattice";
import type { CellSpec, SlotOverride, SpatialDocumentData } from "./types";

export class SpatialModel {
  readonly metrics: LatticeMetrics;
  ruleSetId: string;
  defaultStyle: string;
  private cells = new Map<SlotKey, CellSpec>();
  private overrides = new Map<SlotKey, SlotOverride>();
  /** Cells whose spec changed since the last `takeDirtyCells()`. */
  private dirtyCells = new Set<SlotKey>();
  private dirtyOverrides = new Set<SlotKey>();

  constructor(opts: { metrics?: LatticeMetrics; ruleSetId: string; defaultStyle: string }) {
    this.metrics = opts.metrics ?? DEFAULT_METRICS;
    this.ruleSetId = opts.ruleSetId;
    this.defaultStyle = opts.defaultStyle;
  }

  // -- cells ---------------------------------------------------------------
  getCell(c: CellCoord): CellSpec | undefined {
    return this.cells.get(cellKeyOf(c));
  }

  getCellByKey(k: SlotKey): CellSpec | undefined {
    return this.cells.get(k);
  }

  setCell(c: CellCoord, spec: CellSpec | null): void {
    const k = cellKeyOf(c);
    if (spec) this.cells.set(k, { ...spec });
    else this.cells.delete(k);
    this.dirtyCells.add(k);
  }

  *eachCell(): IterableIterator<[CellCoord, CellSpec]> {
    for (const [k, spec] of this.cells) yield [cellFromKey(k), spec];
  }

  get cellCount(): number {
    return this.cells.size;
  }

  // -- overrides -----------------------------------------------------------
  getOverride(s: SlotCoord): SlotOverride | undefined {
    return this.overrides.get(slotKey(s));
  }

  setOverride(s: SlotCoord, o: SlotOverride | null): void {
    const k = slotKey(s);
    if (o && (o.form !== undefined || o.style !== undefined)) this.overrides.set(k, { ...o });
    else this.overrides.delete(k);
    this.dirtyOverrides.add(k);
  }

  // -- dirty tracking ------------------------------------------------------
  takeDirty(): { cells: CellCoord[]; overrides: SlotCoord[] } {
    const out = {
      cells: [...this.dirtyCells].map(cellFromKey),
      overrides: [...this.dirtyOverrides].map(slotFromKey),
    };
    this.dirtyCells.clear();
    this.dirtyOverrides.clear();
    return out;
  }

  // -- serialization -------------------------------------------------------
  toJSON(): SpatialDocumentData {
    const cells = [...this.cells.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([k, spec]) => {
        const c = cellFromKey(k);
        return [c.cx, c.cy, c.cz, spec] as [number, number, number, CellSpec];
      });
    const overrides = [...this.overrides.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([k, o]) => {
        const s = slotFromKey(k);
        return [s.lx, s.ly, s.lz, o] as [number, number, number, SlotOverride];
      });
    return {
      schema: "voxelsmith.spatial",
      version: 1,
      metrics: { ...this.metrics },
      ruleSetId: this.ruleSetId,
      defaultStyle: this.defaultStyle,
      cells,
      overrides,
    };
  }

  static fromJSON(data: SpatialDocumentData): SpatialModel {
    if (data.schema !== "voxelsmith.spatial" || data.version !== 1) {
      throw new Error(`Unsupported spatial data: ${data.schema} v${data.version}`);
    }
    const m = new SpatialModel({ metrics: data.metrics, ruleSetId: data.ruleSetId, defaultStyle: data.defaultStyle });
    for (const [cx, cy, cz, spec] of data.cells) m.cells.set(cellKeyOf({ cx, cy, cz }), { ...spec });
    for (const [lx, ly, lz, o] of data.overrides) m.overrides.set(slotKey({ lx, ly, lz }), { ...o });
    return m;
  }

  /** Center slot of a cell, convenience for callers working in slot space. */
  static center(c: CellCoord): SlotCoord {
    return centerOf(c);
  }
}
