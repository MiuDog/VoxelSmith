import { cellKey } from "@/engine/core/grid";
import { hashCoords } from "@/engine/core/rng";
import { getGridStrides } from "@/engine/core/faceResolver";
import { SPATIAL_RULESET_ID } from "@/engine/spatial/townAdapter";
import { CellRotation, CoreBrushType, FaceOverrideMode, Facing, HistoryEntry, MacroCell, MacroGridAnalysis, MinecraftVersion, PorchRole, RoofStyle, SceneElement, SemanticFace, StairNode, StructureDefinition, StylePaintEntry, TerrainConfig, TownDocument } from "@/engine/core/types";

const CARDINAL_OFFSETS: Array<{ dx: number; dz: number; facing: Facing; opposite: Facing }> = [
  { dx: 0, dz: -1, facing: "north", opposite: "south" },
  { dx: 0, dz: 1, facing: "south", opposite: "north" },
  { dx: 1, dz: 0, facing: "east", opposite: "west" },
  { dx: -1, dz: 0, facing: "west", opposite: "east" },
];

export function analyzeMacroGrid(doc: TownDocument): MacroGridAnalysis {
  const buildings: MacroCell[] = [];
  const porches: MacroCell[] = [];
  const canopies: MacroCell[] = [];
  const stairs: MacroCell[] = [];
  const towers: MacroCell[] = [];
  const bridges: MacroCell[] = [];
  const courtyards: MacroCell[] = [];
  const marketStalls: MacroCell[] = [];

  const buildingLookup = new Map<string, MacroCell>();
  const porchLookup = new Map<string, MacroCell>();
  const allLookup = new Map<string, MacroCell>();

  for (const cell of Object.values(doc.cells)) {
    const k = cellKey(cell.cx, cell.cy, cell.cz);
    allLookup.set(k, cell);
    if (cell.type === "building") {
      buildings.push(cell);
      buildingLookup.set(k, cell);
    } else if (cell.type === "porch") {
      porches.push(cell);
      porchLookup.set(k, cell);
    } else if (cell.type === "canopy") {
      canopies.push(cell);
    } else if (cell.type === "stair") {
      stairs.push(cell);
    } else if (cell.type === "tower") {
      towers.push(cell);
    } else if (cell.type === "bridge") {
      bridges.push(cell);
    } else if (cell.type === "courtyard") {
      courtyards.push(cell);
    } else if (cell.type === "market_stall") {
      marketStalls.push(cell);
    }
  }

  // Connected components of building cells (6-neighbor in 3D)
  const visited = new Set<string>();
  const buildingComponents: MacroCell[][] = [];
  for (const b of buildings) {
    const startKey = cellKey(b.cx, b.cy, b.cz);
    if (visited.has(startKey)) continue;
    const comp: MacroCell[] = [];
    const queue: MacroCell[] = [b];
    visited.add(startKey);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      comp.push(curr);
      const neighbors: Array<[number, number, number]> = [
        [curr.cx + 1, curr.cy, curr.cz],
        [curr.cx - 1, curr.cy, curr.cz],
        [curr.cx, curr.cy + 1, curr.cz],
        [curr.cx, curr.cy - 1, curr.cz],
        [curr.cx, curr.cy, curr.cz + 1],
        [curr.cx, curr.cy, curr.cz - 1],
      ];
      for (const [nx, ny, nz] of neighbors) {
        const nk = cellKey(nx, ny, nz);
        if (!visited.has(nk) && buildingLookup.has(nk)) {
          visited.add(nk);
          queue.push(buildingLookup.get(nk)!);
        }
      }
    }
    buildingComponents.push(comp);
  }

  // Classify each porch cell
  const porchRoles = new Map<string, PorchRole>();
  for (const p of porches) {
    const pk = cellKey(p.cx, p.cy, p.cz);
    if (p.cy === 0) {
      porchRoles.set(pk, "ground_porch");
      continue;
    }

    const belowKey = cellKey(p.cx, p.cy - 1, p.cz);
    const hasSupportBelow = buildingLookup.has(belowKey) || porchLookup.has(belowKey);
    if (hasSupportBelow) {
      porchRoles.set(pk, "upper_balcony");
      continue;
    }

    // Unsupported upper porch: check if spanning or extending off upper structures
    let connectedSides = 0;
    for (const { dx, dz } of CARDINAL_OFFSETS) {
      const nk = cellKey(p.cx + dx, p.cy, p.cz + dz);
      if (buildingLookup.has(nk) || porchLookup.has(nk)) {
        connectedSides++;
      }
    }
    if (connectedSides >= 2) {
      porchRoles.set(pk, "skybridge");
    } else {
      porchRoles.set(pk, "skybridge");
    }
  }

  // Compute valid directional stair attachment nodes
  // A stair at (cx, cy, cz) climbs from level `cy` to `cy + 1` toward `facing`,
  // meaning at `(cx + dx, cy + 1, cz + dz)` there must be a building or porch!
  const validStairNodes: StairNode[] = [];
  const seenNodes = new Set<string>();
  const { cellSizeXZ, strideXZ, strideY } = getGridStrides(doc.gridConfig);

  for (const target of [...buildings, ...porches, ...towers, ...bridges]) {
    if (target.cy < 1) continue; // climbs onto cy >= 1 (2nd floor or upper balcony)
    const stairCy = target.cy - 1;
    for (const { dx, dz, opposite } of CARDINAL_OFFSETS) {
      // Neighbor cell where stair sits
      const sx = target.cx + dx;
      const sz = target.cz + dz;
      const sk = cellKey(sx, stairCy, sz);
      // Must be empty at stairCy and empty at target.cy (so stair isn't buried inside another building)
      if (allLookup.has(sk)) continue;
      // Also allow stair if ground is clear (for stairCy === 0) or supported below (for stairCy > 0)
      if (stairCy > 0) {
        const belowStair = allLookup.get(cellKey(sx, stairCy - 1, sz));
        if (!belowStair) continue;
      }

      const nodeKey = `${sk}:${opposite}`;
      if (seenNodes.has(nodeKey)) continue;
      seenNodes.add(nodeKey);

      const wx = sx * strideXZ + cellSizeXZ / 2;
      const wy = stairCy * strideY + strideY * 0.55;
      const wz = sz * strideXZ + cellSizeXZ / 2;

      validStairNodes.push({
        cx: sx,
        cy: stairCy,
        cz: sz,
        facing: opposite, // ascending from (sx, sz) toward target
        targetWorldPos: [wx, wy, wz],
      });
    }
  }

  return {
    buildings,
    porches,
    canopies,
    stairs,
    towers,
    bridges,
    courtyards,
    marketStalls,
    buildingLookup,
    porchLookup,
    allLookup,
    buildingComponents,
    porchRoles,
    validStairNodes,
  };
}

export function createEmptyTownDocument(params: {
  id: string;
  name: string;
  styleId?: string;
  paletteId?: string;
  roofStyle?: RoofStyle;
  minecraftVersion?: MinecraftVersion;
  seed?: number;
  terrain?: TerrainConfig;
  /** Rule set for new documents; defaults to the spatial model. Pass null for a legacy document. */
  ruleSetId?: string | null;
}): TownDocument {
  const now = Date.now();
  const ruleSetId = params.ruleSetId === undefined ? SPATIAL_RULESET_ID : params.ruleSetId ?? undefined;
  return {
    id: params.id,
    name: params.name,
    minecraftVersion: params.minecraftVersion ?? "1.21.4",
    styleId: params.styleId ?? "none",
    paletteId: params.paletteId,
    roofStyle: params.roofStyle,
    seed: params.seed ?? Math.floor(Math.random() * 1_000_000) + 1,
    gridConfig: { cellSizeXZ: 7, storyHeight: 7, overlap: 1 },
    cells: {},
    elements: [],
    terrain: params.terrain,
    season: "summer",
    ...(ruleSetId ? { ruleSetId } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Immutable Command Bus supporting Undo/Redo across both fixed macro-cells
 * and arbitrary-shape SceneElements (ready for Prompt-to-Town & custom sculpting).
 */
interface HistorySnapshot {
  doc: TownDocument;
  entry: HistoryEntry;
}

export class TownCommandBus {
  private past: HistorySnapshot[] = [];
  private future: HistorySnapshot[] = [];
  private current: TownDocument;
  private currentEntry: HistoryEntry;
  private nextHistoryId = 1;
  private batchActive = false;
  private batchRecorded = false;

  constructor(initial: TownDocument) {
    this.current = initial;
    this.currentEntry = {
      id: this.nextHistoryId++,
      label: "Initial state",
      timestamp: Date.now(),
    };
  }

  getDocument(): TownDocument {
    return this.current;
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  getHistory(): {
    past: HistoryEntry[];
    current: HistoryEntry;
    future: HistoryEntry[];
  } {
    return {
      past: this.past.map((s) => s.entry),
      current: this.currentEntry,
      future: [...this.future].reverse().map((s) => s.entry),
    };
  }

  reset(doc: TownDocument): TownDocument {
    this.past = [];
    this.future = [];
    this.batchActive = false;
    this.batchRecorded = false;
    this.current = doc;
    this.currentEntry = {
      id: this.nextHistoryId++,
      label: "Initial state",
      timestamp: Date.now(),
    };
    return this.current;
  }

  beginBatch(): void {
    this.batchActive = true;
    this.batchRecorded = false;
  }

  endBatch(): void {
    this.batchActive = false;
    this.batchRecorded = false;
  }

  private commit(next: TownDocument, label = "Edit"): TownDocument {
    if (!this.batchActive || !this.batchRecorded) {
      this.past.push({ doc: this.current, entry: this.currentEntry });
      if (this.past.length > 100) this.past.shift();
      this.future = [];
      this.currentEntry = {
        id: this.nextHistoryId++,
        label,
        timestamp: Date.now(),
      };
      if (this.batchActive) {
        this.batchRecorded = true;
      }
    }
    this.current = { ...next, updatedAt: Date.now() };
    return this.current;
  }

  placeCell(input: {
    cx: number;
    cy: number;
    cz: number;
    type: CoreBrushType | string;
    facing?: Facing;
    rotation?: CellRotation;
    customStructure?: StructureDefinition;
    meta?: Record<string, unknown>;
  }): { changed: boolean; doc: TownDocument } {
    if (input.cy < 0) return { changed: false, doc: this.current };
    const k = cellKey(input.cx, input.cy, input.cz);
    const existing = this.current.cells[k];
    if (
      existing &&
      existing.type === input.type &&
      existing.facing === input.facing &&
      (existing.rotation ?? 0) === (input.rotation ?? 0)
    ) {
      // No-op identical placement
      return { changed: false, doc: this.current };
    }

    const cell: MacroCell = {
      cx: input.cx,
      cy: input.cy,
      cz: input.cz,
      type: input.type,
      facing: input.facing,
      rotation: input.rotation,
      variantSeed: hashCoords(this.current.seed, input.cx, input.cy, input.cz, 77),
      meta: input.meta,
    };

    const nextCustom = input.customStructure
      ? {
          ...(this.current.customStructures ?? {}),
          [input.customStructure.id]: input.customStructure,
        }
      : this.current.customStructures;

    const next: TownDocument = {
      ...this.current,
      cells: {
        ...this.current.cells,
        [k]: cell,
      },
      customStructures: nextCustom,
    };
    return { changed: true, doc: this.commit(next, `Place ${input.type}`) };
  }

  eraseCell(cx: number, cy: number, cz: number): { changed: boolean; doc: TownDocument } {
    const k = cellKey(cx, cy, cz);
    if (!this.current.cells[k]) {
      return { changed: false, doc: this.current };
    }
    const nextCells = { ...this.current.cells };
    delete nextCells[k];
    return {
      changed: true,
      doc: this.commit({ ...this.current, cells: nextCells }, "Erase cell"),
    };
  }

  moveCell(
    from: { cx: number; cy: number; cz: number },
    to: { cx: number; cy: number; cz: number }
  ): { changed: boolean; doc: TownDocument } {
    if (to.cy < 0) return { changed: false, doc: this.current };
    const fromKey = cellKey(from.cx, from.cy, from.cz);
    const toKey = cellKey(to.cx, to.cy, to.cz);
    if (fromKey === toKey) return { changed: false, doc: this.current };
    const source = this.current.cells[fromKey];
    if (!source) return { changed: false, doc: this.current };

    const nextCells = { ...this.current.cells };
    delete nextCells[fromKey];
    nextCells[toKey] = {
      ...source,
      cx: to.cx,
      cy: to.cy,
      cz: to.cz,
    };

    let nextOverrides = this.current.styleOverrides;
    if (nextOverrides) {
      const remapped: Record<string, StylePaintEntry> = {};
      for (const [k, v] of Object.entries(nextOverrides)) {
        if (k === `cell:${fromKey}`) {
          remapped[`cell:${toKey}`] = v;
        } else if (k.startsWith(`face:${fromKey}:`)) {
          const facePart = k.slice(`face:${fromKey}:`.length);
          remapped[`face:${toKey}:${facePart}`] = v;
        } else {
          remapped[k] = v;
        }
      }
      nextOverrides = remapped;
    }

    return {
      changed: true,
      doc: this.commit(
        { ...this.current, cells: nextCells, styleOverrides: nextOverrides },
        `Move ${source.type}`
      ),
    };
  }

  removeCells(keys: string[], label?: string): { changed: boolean; doc: TownDocument } {
    if (keys.length === 0) return { changed: false, doc: this.current };
    const nextCells = { ...this.current.cells };
    let removed = 0;
    for (const k of keys) {
      if (nextCells[k]) {
        delete nextCells[k];
        removed++;
      }
    }
    if (removed === 0) return { changed: false, doc: this.current };
    return {
      changed: true,
      doc: this.commit(
        { ...this.current, cells: nextCells },
        label ?? `Delete ${removed} cell(s)`
      ),
    };
  }

  moveCells(
    keys: string[],
    dx: number,
    dy: number,
    dz: number
  ): { changed: boolean; doc: TownDocument; movedKeys: string[] } {
    if (keys.length === 0 || (dx === 0 && dy === 0 && dz === 0)) {
      return { changed: false, doc: this.current, movedKeys: keys };
    }
    const sources: MacroCell[] = [];
    for (const k of keys) {
      const c = this.current.cells[k];
      if (!c) continue;
      if (c.cy + dy < 0) return { changed: false, doc: this.current, movedKeys: keys };
      sources.push(c);
    }
    if (sources.length === 0) return { changed: false, doc: this.current, movedKeys: keys };

    const nextCells = { ...this.current.cells };
    for (const c of sources) {
      delete nextCells[cellKey(c.cx, c.cy, c.cz)];
    }
    const movedKeys: string[] = [];
    for (const c of sources) {
      const nx = c.cx + dx;
      const ny = c.cy + dy;
      const nz = c.cz + dz;
      const nk = cellKey(nx, ny, nz);
      nextCells[nk] = { ...c, cx: nx, cy: ny, cz: nz };
      movedKeys.push(nk);
    }

    return {
      changed: true,
      doc: this.commit({ ...this.current, cells: nextCells }, `Move ${sources.length} cell(s)`),
      movedKeys,
    };
  }

  rotateCells(
    keys: string[],
    clockwise = true
  ): { changed: boolean; doc: TownDocument; rotatedKeys: string[] } {
    const sources = keys.map((k) => this.current.cells[k]).filter(Boolean) as MacroCell[];
    if (sources.length === 0) return { changed: false, doc: this.current, rotatedKeys: keys };

    const rotateFacing = (f?: Facing): Facing | undefined => {
      if (!f) return undefined;
      const order: Facing[] = ["north", "east", "south", "west"];
      const idx = order.indexOf(f);
      return order[(idx + (clockwise ? 1 : 3)) % 4];
    };
    const rotateRot = (r?: CellRotation): CellRotation => {
      const cur = r ?? 0;
      return (((cur + (clockwise ? 90 : 270)) % 360) as CellRotation);
    };

    const nextCells = { ...this.current.cells };
    for (const c of sources) {
      delete nextCells[cellKey(c.cx, c.cy, c.cz)];
    }

    const rotatedKeys: string[] = [];
    if (sources.length === 1) {
      const c = sources[0];
      const nk = cellKey(c.cx, c.cy, c.cz);
      nextCells[nk] = {
        ...c,
        facing: rotateFacing(c.facing),
        rotation: rotateRot(c.rotation),
      };
      rotatedKeys.push(nk);
    } else {
      const avgX = Math.round(sources.reduce((s, c) => s + c.cx, 0) / sources.length);
      const avgZ = Math.round(sources.reduce((s, c) => s + c.cz, 0) / sources.length);
      for (const c of sources) {
        const relX = c.cx - avgX;
        const relZ = c.cz - avgZ;
        const nx = avgX + (clockwise ? -relZ : relZ);
        const nz = avgZ + (clockwise ? relX : -relX);
        const nk = cellKey(nx, c.cy, nz);
        nextCells[nk] = {
          ...c,
          cx: nx,
          cz: nz,
          facing: rotateFacing(c.facing),
          rotation: rotateRot(c.rotation),
        };
        rotatedKeys.push(nk);
      }
    }

    return {
      changed: true,
      doc: this.commit(
        { ...this.current, cells: nextCells },
        `Rotate ${sources.length} cell(s) ${clockwise ? "CW" : "CCW"}`
      ),
      rotatedKeys,
    };
  }

  pasteCells(
    cells: MacroCell[],
    label = "Paste selection"
  ): { changed: boolean; doc: TownDocument; pastedKeys: string[] } {
    if (cells.length === 0) return { changed: false, doc: this.current, pastedKeys: [] };
    const nextCells = { ...this.current.cells };
    const pastedKeys: string[] = [];
    for (const c of cells) {
      if (c.cy < 0) continue;
      const nk = cellKey(c.cx, c.cy, c.cz);
      nextCells[nk] = { ...c };
      pastedKeys.push(nk);
    }
    return {
      changed: true,
      doc: this.commit({ ...this.current, cells: nextCells }, label),
      pastedKeys,
    };
  }

  applyCluster(
    cells: MacroCell[],
    options: { clearExisting?: boolean; styleId?: string; label?: string } = {}
  ): { changed: boolean; doc: TownDocument } {
    if (cells.length === 0 && !options.clearExisting) {
      return { changed: false, doc: this.current };
    }
    const nextCells: Record<string, MacroCell> = options.clearExisting
      ? {}
      : { ...this.current.cells };
    for (const c of cells) {
      if (c.cy < 0) continue;
      nextCells[cellKey(c.cx, c.cy, c.cz)] = c;
    }
    return {
      changed: true,
      doc: this.commit(
        {
          ...this.current,
          cells: nextCells,
          styleId: options.styleId ?? this.current.styleId,
        },
        options.label ?? `Generate cluster (${cells.length} blocks)`
      ),
    };
  }

  setCellFaceMode(
    cx: number,
    cy: number,
    cz: number,
    face: SemanticFace,
    mode: FaceOverrideMode
  ): { changed: boolean; doc: TownDocument } {
    const k = cellKey(cx, cy, cz);
    const existing = this.current.cells[k];
    if (!existing) return { changed: false, doc: this.current };
    const prevMode = existing.faces?.[face]?.mode ?? "auto";
    if (prevMode === mode) return { changed: false, doc: this.current };

    const nextFaces = { ...(existing.faces ?? {}) };
    nextFaces[face] = { ...(nextFaces[face] ?? {}), mode };
    const nextCells = {
      ...this.current.cells,
      [k]: { ...existing, faces: nextFaces },
    };
    return {
      changed: true,
      doc: this.commit(
        { ...this.current, cells: nextCells },
        mode === "erased" ? `Erase ${face} face` : `Restore ${face} face`
      ),
    };
  }

  restoreAllFaces(): TownDocument {
    const nextCells: Record<string, MacroCell> = {};
    for (const [k, cell] of Object.entries(this.current.cells)) {
      if (cell.faces) {
        const rest = { ...cell };
        delete rest.faces;
        nextCells[k] = rest;
      } else {
        nextCells[k] = cell;
      }
    }
    return this.commit({ ...this.current, cells: nextCells }, "Restore all faces");
  }

  addElement(element: SceneElement): TownDocument {
    return this.commit(
      {
        ...this.current,
        elements: [...this.current.elements, element],
      },
      `Add ${element.role}`
    );
  }

  updateElement(id: string, patch: Partial<SceneElement>): TownDocument {
    return this.commit(
      {
        ...this.current,
        elements: this.current.elements.map((el) =>
          el.id === id ? { ...el, ...patch } : el
        ),
      },
      "Update element"
    );
  }

  removeElement(id: string): TownDocument {
    return this.commit(
      {
        ...this.current,
        elements: this.current.elements.filter((el) => el.id !== id),
      },
      "Remove element"
    );
  }

  applyPlan(plan: {
    cells?: MacroCell[];
    elements?: SceneElement[];
    replace?: boolean;
  }): TownDocument {
    const baseCells = plan.replace ? {} : { ...this.current.cells };
    for (const c of plan.cells ?? []) {
      baseCells[cellKey(c.cx, c.cy, c.cz)] = c;
    }
    const baseElements = plan.replace
      ? [...(plan.elements ?? [])]
      : [...this.current.elements, ...(plan.elements ?? [])];

    return this.commit(
      {
        ...this.current,
        cells: baseCells,
        elements: baseElements,
      },
      "Apply plan"
    );
  }

  setTerrain(terrain: TerrainConfig | undefined): TownDocument {
    return this.commit(
      {
        ...this.current,
        terrain,
      },
      terrain ? "Generate terrain" : "Clear terrain"
    );
  }

  updateTerrain(
    updater: (prev: TerrainConfig | undefined) => TerrainConfig | undefined
  ): TownDocument {
    return this.commit(
      {
        ...this.current,
        terrain: updater(this.current.terrain),
      },
      "Sculpt terrain"
    );
  }

  setStyleOverride(
    key: string,
    entry: StylePaintEntry,
    clearFaceKeysForCell?: string
  ): { changed: boolean; doc: TownDocument } {
    const existing = this.current.styleOverrides?.[key];
    const nextOverrides: Record<string, StylePaintEntry> = {
      ...(this.current.styleOverrides ?? {}),
    };
    let clearedAny = false;
    if (clearFaceKeysForCell) {
      const prefix = `face:${clearFaceKeysForCell}:`;
      for (const k of Object.keys(nextOverrides)) {
        if (k.startsWith(prefix)) {
          delete nextOverrides[k];
          clearedAny = true;
        }
      }
    }
    if (
      !clearedAny &&
      existing &&
      existing.styleId === entry.styleId &&
      existing.paletteId === entry.paletteId
    ) {
      return { changed: false, doc: this.current };
    }
    nextOverrides[key] = entry;
    return {
      changed: true,
      doc: this.commit(
        { ...this.current, styleOverrides: nextOverrides },
        `Paint ${entry.styleId === "none" ? "White-Box" : entry.styleId}`
      ),
    };
  }

  clearStyleOverrides(): TownDocument {
    return this.commit(
      {
        ...this.current,
        styleOverrides: undefined,
      },
      "Clear style overrides"
    );
  }

  updateMeta(patch: Partial<Pick<TownDocument, "name" | "styleId" | "paletteId" | "seed" | "season" | "styleOverrides" | "minecraftVersion" | "roofStyle">>): TownDocument {
    return this.commit(
      {
        ...this.current,
        ...patch,
      },
      "Update settings"
    );
  }

  undo(): TownDocument | null {
    const prev = this.past.pop();
    if (!prev) return null;
    this.future.push({ doc: this.current, entry: this.currentEntry });
    this.current = prev.doc;
    this.currentEntry = prev.entry;
    return this.current;
  }

  redo(): TownDocument | null {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push({ doc: this.current, entry: this.currentEntry });
    this.current = next.doc;
    this.currentEntry = next.entry;
    return this.current;
  }

  jumpToHistory(delta: number): TownDocument | null {
    if (delta === 0) return this.current;
    let res: TownDocument | null = null;
    if (delta < 0) {
      for (let i = 0; i < -delta; i++) {
        const u = this.undo();
        if (!u) break;
        res = u;
      }
    } else {
      for (let i = 0; i < delta; i++) {
        const r = this.redo();
        if (!r) break;
        res = r;
      }
    }
    return res;
  }
}
