/**
 * Authored spatial state: sparse cell-center parameters only, with dirty tracking so the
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
} from "./lattice";
import type { CellSpec, SpatialDocumentData } from "./types";

export class SpatialModel {
  readonly metrics: LatticeMetrics;
  ruleSetId: string;
  defaultStyle: string;
  private cells = new Map<SlotKey, CellSpec>();
  /** Cells whose spec changed since the last `takeDirtyCells()`. */
  private dirtyCells = new Set<SlotKey>();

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

  // -- dirty tracking ------------------------------------------------------
  takeDirty(): { cells: CellCoord[] } {
    const out = { cells: [...this.dirtyCells].map(cellFromKey) };
    this.dirtyCells.clear();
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
    return {
      schema: "voxelsmith.spatial",
      version: 1,
      metrics: { ...this.metrics },
      ruleSetId: this.ruleSetId,
      defaultStyle: this.defaultStyle,
      cells,
    };
  }

  static fromJSON(data: SpatialDocumentData): SpatialModel {
    if (data.schema !== "voxelsmith.spatial" || data.version !== 1) {
      throw new Error(`Unsupported spatial data: ${data.schema} v${data.version}`);
    }
    const m = new SpatialModel({ metrics: data.metrics, ruleSetId: data.ruleSetId, defaultStyle: data.defaultStyle });
    for (const [cx, cy, cz, spec] of data.cells) m.cells.set(cellKeyOf({ cx, cy, cz }), { ...spec });
    return m;
  }

  /** Center slot of a cell, convenience for callers working in slot space. */
  static center(c: CellCoord): SlotCoord {
    return centerOf(c);
  }
}
