import { describe, expect, it } from "vitest";
import {
  EXAMPLE_RULE_SET,
  SpatialModel,
  SpatialResolver,
  SlotResolution,
  cellSlots,
  centerOf,
  edgeClassOf,
  faceOf,
  incidentCells,
  slotFromKey,
  slotKey,
  slotKind,
  slotOfVoxel,
  slotVoxelBox,
  spatialFromLegacyCells,
  validateSpatial,
} from "@/engine/spatial";

const rules = EXAMPLE_RULE_SET;
const newModel = () => new SpatialModel({ ruleSetId: "example", defaultStyle: "plain" });

function build(cells: Array<[number, number, number, string]>, style = "plain") {
  const m = new SpatialModel({ ruleSetId: "example", defaultStyle: style });
  for (const [cx, cy, cz, structure] of cells) m.setCell({ cx, cy, cz }, { structure });
  const r = new SpatialResolver(m, rules);
  r.resolveAll();
  return { m, r };
}

function countForms(r: SpatialResolver) {
  const out: Record<string, number> = {};
  for (const s of r.all()) {
    const key = `${s.kind}:${s.kind === "center" ? s.structure : s.form}`;
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

function snapshot(r: SpatialResolver): Map<number, string> {
  const out = new Map<number, string>();
  for (const s of r.all()) out.set(slotKey(s.slot), JSON.stringify({ ...s, slot: undefined, bounded: "bounded" in s ? [...s.bounded].sort() : undefined }));
  return out;
}

describe("lattice", () => {
  it("classifies slots by parity and round-trips keys", () => {
    expect(slotKind({ lx: 1, ly: 1, lz: 1 })).toBe("center");
    expect(slotKind({ lx: 0, ly: 1, lz: 1 })).toBe("face");
    expect(slotKind({ lx: 0, ly: 0, lz: 1 })).toBe("edge");
    expect(slotKind({ lx: 0, ly: 0, lz: 0 })).toBe("corner");
    for (const s of [{ lx: -7, ly: 0, lz: 12 }, { lx: 65535, ly: -65535, lz: 3 }]) expect(slotFromKey(slotKey(s))).toEqual(s);
  });

  it("gives 1/2/4/8 incident cells and 27 slots per cell", () => {
    expect(incidentCells({ lx: 1, ly: 1, lz: 1 })).toHaveLength(1);
    expect(incidentCells({ lx: 2, ly: 1, lz: 1 })).toHaveLength(2);
    expect(incidentCells({ lx: 2, ly: 2, lz: 1 })).toHaveLength(4);
    expect(incidentCells({ lx: 2, ly: 2, lz: 2 })).toHaveLength(8);
    const kinds = cellSlots({ cx: 0, cy: 0, cz: 0 }).map(slotKind);
    expect(kinds.filter((k) => k === "face")).toHaveLength(6);
    expect(kinds.filter((k) => k === "edge")).toHaveLength(12);
    expect(kinds.filter((k) => k === "corner")).toHaveLength(8);
  });

  it("partitions voxel space exactly (stride 6)", () => {
    for (let x = -13; x <= 13; x++)
      for (let y = -7; y <= 13; y += 3)
        for (let z = -13; z <= 13; z += 2) {
          const s = slotOfVoxel(x, y, z);
          const b = slotVoxelBox(s);
          expect(x >= b.min[0] && x <= b.max[0] && y >= b.min[1] && y <= b.max[1] && z >= b.min[2] && z <= b.max[2]).toBe(true);
        }
    expect(slotVoxelBox(centerOf({ cx: 0, cy: 0, cz: 0 }))).toEqual({ min: [1, 1, 1], max: [5, 5, 5] });
    expect(slotVoxelBox(faceOf({ cx: 0, cy: 0, cz: 0 }, "+x"))).toEqual({ min: [6, 1, 1], max: [6, 5, 5] });
  });

  it("classifies 2×2 edge occupancy", () => {
    expect(edgeClassOf(0)).toBe("empty");
    expect(edgeClassOf(0b0001)).toBe("convex");
    expect(edgeClassOf(0b0011)).toBe("flat");
    expect(edgeClassOf(0b1001)).toBe("diagonal");
    expect(edgeClassOf(0b0111)).toBe("concave");
    expect(edgeClassOf(0b1111)).toBe("interior");
  });
});

describe("resolver", () => {
  it("resolves a single ground-floor room", () => {
    const { r } = build([[0, 0, 0, "room"]]);
    const f = countForms(r);
    expect(f["face:roof"]).toBe(1);
    expect(f["face:foundation"]).toBe(1);
    expect((f["face:window"] ?? 0) + (f["face:wall"] ?? 0) + (f["face:door"] ?? 0)).toBe(4);
    expect(f["face:door"]).toBe(1); // one-entrance rule
    expect(f["edge:corner_post"]).toBe(4);
    expect(f["edge:eave"]).toBe(4);
    expect(f["edge:plinth"]).toBe(4);
    expect(f["corner:post_base"]).toBe(4);
    expect(f["corner:post_cap"]).toBe(4);
    expect(f["junction:none"]).toBe(5); // 4 sides + above, all "facing"/"free"
  });

  it("merges two rooms and seams their roofs", () => {
    const { r } = build([[0, 0, 0, "room"], [1, 0, 0, "room"]]);
    expect(r.get(faceOf({ cx: 0, cy: 0, cz: 0 }, "+x"))).toMatchObject({ form: "passage" });
    expect(r.get({ lx: 2, ly: 2, lz: 1 })).toMatchObject({ form: "roof_seam" });
    expect(r.get({ lx: 2, ly: 1, lz: 0 })).toMatchObject({ form: "pilaster" });
    expect(countForms(r)["face:door"]).toBe(1);
  });

  it("finds the inner corner and corner nook of an L", () => {
    const { r } = build([[0, 0, 0, "room"], [1, 0, 0, "room"], [0, 0, 1, "room"]]);
    expect(r.get({ lx: 2, ly: 1, lz: 2 })).toMatchObject({ kind: "edge", form: "inner_corner", cls: "concave" });
    expect(r.get(centerOf({ cx: 1, cy: 0, cz: 1 }))).toMatchObject({ kind: "junction", cls: "corner", form: "corner_nook" });
  });

  it("detects a courtyard and an arcade", () => {
    const ring: Array<[number, number, number, string]> = [];
    for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if (x || z) ring.push([x, 0, z, "room"]);
    const { r } = build(ring);
    expect(r.get(centerOf({ cx: 0, cy: 0, cz: 0 }))).toMatchObject({ kind: "junction", cls: "enclosed", form: "courtyard" });

    const { r: r2 } = build([[0, 0, 0, "room"], [2, 0, 0, "room"], [0, 1, 0, "room"], [1, 1, 0, "room"], [2, 1, 0, "room"]]);
    expect(r2.get(centerOf({ cx: 1, cy: 0, cz: 0 }))).toMatchObject({ cls: "alley", covered: true, form: "arcade" });
  });

  it("puts the door toward a deck and railings around it", () => {
    const { r } = build([[0, 0, 0, "room"], [0, 0, 1, "deck"]]);
    expect(r.get(faceOf({ cx: 0, cy: 0, cz: 0 }, "+z"))).toMatchObject({ form: "door", style: "plain" });
    const f = countForms(r);
    expect(f["face:door"]).toBe(1);
    expect(f["face:railing"]).toBe(3);
    expect(r.get(faceOf({ cx: 0, cy: 0, cz: 1 }, "-y"))).toMatchObject({ form: "floor" });
  });

  it("applies the style's window rhythm", () => {
    const row: Array<[number, number, number, string]> = [0, 1, 2, 3, 4].map((x) => [x, 0, 0, "room"]);
    const { r } = build(row, "stone"); // center_only
    const southFaces = [0, 1, 2, 3, 4].map((x) => r.get(faceOf({ cx: x, cy: 0, cz: 0 }, "+z")) as SlotResolution & { form: string });
    expect(southFaces[0].form).not.toBe("window");
    expect(southFaces[4].form).not.toBe("window");
    expect(southFaces.slice(1, 4).filter((s) => s.form === "window").length).toBeGreaterThanOrEqual(2);
  });

  it("incremental update matches a full resolve", () => {
    let seed = 12345;
    const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32);
    const types = ["room", "room", "deck", "frame", null];
    const m = newModel();
    const inc = new SpatialResolver(m, rules);
    inc.resolveAll();
    for (let step = 0; step < 120; step++) {
      const c = { cx: Math.floor(rnd() * 5), cy: Math.floor(rnd() * 3), cz: Math.floor(rnd() * 5) };
      const t = types[Math.floor(rnd() * types.length)];
      m.setCell(c, t ? { structure: t, rotation: Math.floor(rnd() * 4) as 0 | 1 | 2 | 3 } : null);
      inc.update();
      if (step % 10 === 9) {
        const full = new SpatialResolver(SpatialModel.fromJSON(m.toJSON()), rules);
        full.resolveAll();
        const a = snapshot(inc);
        const b = snapshot(full);
        const diff = [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).map((k) => [slotFromKey(k), a.get(k), b.get(k)]);
        expect(diff).toEqual([]);
      }
    }
  });
});

describe("serialization", () => {
  it("round-trips authored state", () => {
    const m = newModel();
    m.setCell({ cx: -3, cy: 0, cz: 2 }, { structure: "room", rotation: 2, variant: 9, style: "stone" });
    const data = JSON.parse(JSON.stringify(m.toJSON()));
    expect(SpatialModel.fromJSON(data).toJSON()).toEqual(m.toJSON());
  });
});

describe("architectural rules", () => {
  it("rejects floating rooms and overstacked frames", () => {
    const { m } = build([[0, 2, 0, "room"], [5, 0, 0, "frame"], [5, 1, 0, "frame"], [5, 2, 0, "frame"]]);
    const v = validateSpatial(m, rules).map((x) => x.rule).sort();
    expect(v).toEqual(["grounded", "max_stack", "support"]);
  });

  it("accepts a deck cantilevered from a room", () => {
    const { m } = build([[0, 0, 0, "room"], [0, 1, 0, "room"], [1, 1, 0, "deck"]]);
    expect(validateSpatial(m, rules)).toEqual([]);
  });
});

describe("legacy adapter", () => {
  it("maps legacy cells and drops erased faces", () => {
    const { model, unmapped, droppedErasedFaces } = spatialFromLegacyCells(
      {
        "0,0,0": { cx: 0, cy: 0, cz: 0, type: "building", variantSeed: 3, facing: "east", faces: { north: { mode: "erased" } } },
        "1,0,0": { cx: 1, cy: 0, cz: 0, type: "portal_ring", variantSeed: 1 },
      },
      { ruleSetId: "example", defaultStyle: "plain", typeMap: { building: "room" } }
    );
    expect(model.getCell({ cx: 0, cy: 0, cz: 0 })).toMatchObject({ structure: "room", rotation: 1, variant: 3 });
    expect(unmapped).toEqual(["portal_ring"]);
    expect(droppedErasedFaces).toBe(1);
    expect(model.toJSON()).not.toHaveProperty("overrides");
  });
});

describe("draft catalogue", () => {
  it("resolves every structure in every style without rule errors for a grounded scene", async () => {
    const { DRAFT_CATALOG } = await import("@/engine/spatial");
    for (const styleId of Object.keys(DRAFT_CATALOG.styles)) {
      const m = new SpatialModel({ ruleSetId: DRAFT_CATALOG.id, defaultStyle: styleId });
      m.setCell({ cx: 0, cy: 0, cz: 0 }, { structure: "building" });
      m.setCell({ cx: 0, cy: 1, cz: 0 }, { structure: "building" });
      m.setCell({ cx: 1, cy: 0, cz: 0 }, { structure: "building" });
      m.setCell({ cx: 0, cy: 0, cz: 1 }, { structure: "porch" });
      m.setCell({ cx: 0, cy: 1, cz: 1 }, { structure: "porch" });
      m.setCell({ cx: -1, cy: 0, cz: 0 }, { structure: "canopy" });
      m.setCell({ cx: 1, cy: 0, cz: 1 }, { structure: "stair" });
      m.setCell({ cx: 2, cy: 0, cz: 0 }, { structure: "canopy" });
      m.setCell({ cx: 2, cy: 0, cz: 1 }, { structure: "porch" });
      const r = new SpatialResolver(m, DRAFT_CATALOG);
      r.resolveAll();
      expect(validateSpatial(m, DRAFT_CATALOG)).toEqual([]);
      expect(r.get(faceOf({ cx: 0, cy: 0, cz: 0 }, "+x"))).toMatchObject({ form: "passage" });
      expect(r.get(faceOf({ cx: -1, cy: 0, cz: 0 }, "+y"))).toMatchObject({ form: "roof" });
    }
  });
});

describe("voxelize (white box)", () => {
  type Write = { x: number; y: number; z: number; id: string };
  class Recorder {
    voxels = new Map<string, string>();
    writes: Write[] = [];
    set(x: number, y: number, z: number, id: string) {
      this.writes.push({ x, y, z, id });
      if (id === "minecraft:air") this.voxels.delete(`${x},${y},${z}`);
      else this.voxels.set(`${x},${y},${z}`, id);
    }
    fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: string) {
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.set(x, y, z, id);
    }
    get() {
      return undefined;
    }
    has(x: number, y: number, z: number) {
      return this.voxels.has(`${x},${y},${z}`);
    }
    remove(x: number, y: number, z: number) {
      this.voxels.delete(`${x},${y},${z}`);
    }
  }

  async function render(cells: Array<[number, number, number, string]>) {
    const { DRAFT_CATALOG, voxelizeSpatial } = await import("@/engine/spatial");
    const m = new SpatialModel({ ruleSetId: DRAFT_CATALOG.id, defaultStyle: "draft-detail" });
    for (const [cx, cy, cz, structure] of cells) m.setCell({ cx, cy, cz }, { structure });
    const r = new SpatialResolver(m, DRAFT_CATALOG);
    r.resolveAll();
    const rec = new Recorder();
    voxelizeSpatial(r, DRAFT_CATALOG, rec, { defaultStyle: "draft-detail" });
    return { r, rec };
  }

  /** Every voxel on the outer shell of the cell block [c0, c1] is filled (glass and doors count). */
  function shellHoles(rec: Recorder, c0: [number, number, number], c1: [number, number, number]) {
    const lo = c0.map((c) => c * 6);
    const hi = c1.map((c) => (c + 1) * 6);
    const holes: string[] = [];
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) {
          const onShell = x === lo[0] || x === hi[0] || y === lo[1] || y === hi[1] || z === lo[2] || z === hi[2];
          if (onShell && !rec.has(x, y, z)) holes.push(`${x},${y},${z}`);
        }
    return holes;
  }

  it("closes a single room with no gaps", async () => {
    const { rec } = await render([[0, 0, 0, "building"]]);
    expect(shellHoles(rec, [0, 0, 0], [0, 0, 0])).toEqual([]);
  });

  it("closes a 2×2×2 block with no gaps along seams and storey lines", async () => {
    const cells: Array<[number, number, number, string]> = [];
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) cells.push([x, y, z, "building"]);
    const { rec } = await render(cells);
    expect(shellHoles(rec, [0, 0, 0], [1, 1, 1])).toEqual([]);
  });

  it("closes an L-shaped two-storey building with a setback", async () => {
    const { rec } = await render([[0, 0, 0, "building"], [1, 0, 0, "building"], [0, 0, 1, "building"], [0, 1, 0, "building"]]);
    // Upper storey cell sits on the corner cell: its own shell must be closed too.
    expect(shellHoles(rec, [0, 1, 0], [0, 1, 0])).toEqual([]);
    expect(shellHoles(rec, [1, 0, 0], [1, 0, 0]).length).toBeLessThan(26); // shares a wall with the core
  });

  it("each slot writes only inside its own voxel box", async () => {
    const { DRAFT_CATALOG, voxelizeSlot } = await import("@/engine/spatial");
    const { r } = await render([
      [0, 0, 0, "building"], [0, 1, 0, "building"], [1, 0, 0, "building"], [0, 0, 1, "porch"],
      [-1, 0, 0, "canopy"], [1, 0, 1, "stair"], [2, 0, 0, "canopy"], [2, 0, 1, "porch"], [0, 1, 1, "porch"],
    ]);
    for (const s of r.all()) {
      const rec = new Recorder();
      voxelizeSlot(s, { out: rec, resolver: r }, DRAFT_CATALOG, "draft-detail", { strideXZ: 6, strideY: 6 });
      for (const w of rec.writes) expect(slotOfVoxel(w.x, w.y, w.z)).toEqual(s.slot);
    }
  });

  it("the neutral style is complete", async () => {
    const { DRAFT_CATALOG, checkStyleCompleteness } = await import("@/engine/spatial");
    for (const s of Object.values(DRAFT_CATALOG.styles)) expect(checkStyleCompleteness(s)).toEqual([]);
  });
});

describe("roofs", () => {
  async function regions(cells: Array<[number, number, number, string]>, roof: "gable" | "hip" | "mansard" | "flat") {
    const { DRAFT_CATALOG, solveRoofs } = await import("@/engine/spatial");
    const RS = { ...DRAFT_CATALOG, styles: { "draft-detail": { ...DRAFT_CATALOG.styles["draft-detail"], grammar: { ...DRAFT_CATALOG.styles["draft-detail"].grammar, roof } } } };
    const m = new SpatialModel({ ruleSetId: RS.id, defaultStyle: "draft-detail" });
    for (const [cx, cy, cz, structure] of cells) m.setCell({ cx, cy, cz }, { structure });
    const r = new SpatialResolver(m, RS);
    r.resolveAll();
    return solveRoofs(r, RS, { defaultStyle: "draft-detail", isSolidAt: (c) => r.isSolidCell(c) });
  }
  const peak = (h: Map<string, number>) => Math.max(...h.values());

  it("gives a single room a gable with eaves at 0 and a ridge of 3", async () => {
    const [g] = await regions([[0, 0, 0, "building"]], "gable");
    expect(g.baseY).toBe(6);
    expect(g.heights.get("3,0")).toBe(0);
    expect(peak(g.heights)).toBe(3);
    expect(g.gableEnds.size).toBeGreaterThan(0);
  });

  it("caps tall roofs at one storey and halves mansards", async () => {
    const wide: Array<[number, number, number, string]> = [];
    for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) wide.push([x, 0, z, "building"]);
    expect(peak((await regions(wide, "hip"))[0].heights)).toBe(5);
    expect(peak((await regions(wide, "mansard"))[0].heights)).toBe(2);
    expect(await regions(wide, "flat")).toEqual([]);
  });

  it("never puts an eave against a higher wall", async () => {
    const [lean] = await regions([[0, 0, 0, "building"], [1, 0, 0, "building"], [1, 1, 0, "building"]], "gable");
    const [shed] = await regions([[0, 0, 0, "building"], [0, 0, 1, "building"], [0, 0, 2, "building"], [1, 0, 0, "building"], [1, 0, 1, "building"], [1, 0, 2, "building"], [1, 1, 0, "building"], [1, 1, 1, "building"], [1, 1, 2, "building"]], "gable");
    // A long narrow roof along a wall becomes a lean-to: lowest at the free eave, highest at the wall.
    expect(shed.heights.get("0,9")).toBe(0);
    expect(shed.heights.get("5,9")).toBe(5);
    expect(lean.cells).toHaveLength(1); // only the lower cell's top is roof
    // Lean-to: no eave on the wall side, highest next to the wall, wall plane left alone.
    expect(lean.heights.get("5,3")).toBe(5);
    expect(lean.heights.get("0,3")).toBe(0);
    expect(lean.heights.has("6,3")).toBe(false);
  });
});

describe("style-specific presentation", () => {
  it("lets each cell's style present the same form differently", async () => {
    const { DRAFT_CATALOG, NEUTRAL_RENDERER, voxelizeSpatial, checkStyleCompleteness } = await import("@/engine/spatial");
    const neutral = DRAFT_CATALOG.styles["draft-detail"];
    // A style that presents windows as a full-height glass curtain and corners as nothing.
    const curtain = {
      ...neutral,
      id: "curtain",
      label: "玻璃帷幕",
      render: {
        ...NEUTRAL_RENDERER,
        face: { ...NEUTRAL_RENDERER.face, window: (ctx: Parameters<typeof NEUTRAL_RENDERER.face.window>[0]) => ctx.fill("glass") },
      },
    };
    expect(checkStyleCompleteness(curtain)).toEqual([]);
    const RS = { ...DRAFT_CATALOG, styles: { "draft-detail": neutral, curtain } };
    const m = new SpatialModel({ ruleSetId: RS.id, defaultStyle: "draft-detail" });
    m.setCell({ cx: 0, cy: 0, cz: 0 }, { structure: "building" });
    m.setCell({ cx: 3, cy: 0, cz: 0 }, { structure: "building", style: "curtain" });
    const r = new SpatialResolver(m, RS);
    r.resolveAll();
    const vox = new Map<string, string>();
    const out = {
      set: (x: number, y: number, z: number, id: string) => void vox.set(`${x},${y},${z}`, id),
      fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: string) {
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.set(x, y, z, id);
      },
      get: () => undefined,
      has: (x: number, y: number, z: number) => vox.has(`${x},${y},${z}`),
      remove: () => {},
    };
    voxelizeSpatial(r, RS, out, { defaultStyle: "draft-detail" });
    // South wall (z = 6) of each building, ground storey, a non-window corner of the face.
    const southFace = (x0: number) => [1, 2, 3, 4, 5].map((v) => vox.get(`${x0 + 1},${v},6`));
    const neutralFace = r.get(faceOf({ cx: 0, cy: 0, cz: 0 }, "+z")) as { form: string };
    const curtainFace = r.get(faceOf({ cx: 3, cy: 0, cz: 0 }, "+z")) as { form: string };
    if (neutralFace.form === "window") expect(southFace(0)).toContain("minecraft:white_concrete");
    if (curtainFace.form === "window") expect(new Set(southFace(18))).toEqual(new Set(["minecraft:glass_pane"]));
    expect([neutralFace.form, curtainFace.form]).toContain("window");
  });

  it("flags a style that leaves a state undesigned", async () => {
    const { DRAFT_CATALOG, NEUTRAL_RENDERER, checkStyleCompleteness } = await import("@/engine/spatial");
    const face = { ...NEUTRAL_RENDERER.face } as Record<string, unknown>;
    delete face.railing;
    const broken = { ...DRAFT_CATALOG.styles["draft-detail"], id: "broken", render: { ...NEUTRAL_RENDERER, face } } as unknown as typeof DRAFT_CATALOG.styles["draft-detail"];
    expect(checkStyleCompleteness(broken)).toEqual(["broken: 沒有定義 face:railing 的呈現方式"]);
  });
});

describe("cell forms (one brush, several results)", () => {
  async function formsOf(cells: Array<[number, number, number, string]>) {
    const { DRAFT_CATALOG } = await import("@/engine/spatial");
    const m = new SpatialModel({ ruleSetId: DRAFT_CATALOG.id, defaultStyle: "neutral" });
    for (const [cx, cy, cz, structure] of cells) m.setCell({ cx, cy, cz }, { structure });
    const r = new SpatialResolver(m, DRAFT_CATALOG);
    r.resolveAll();
    const form = (cx: number, cy: number, cz: number) => (r.get(centerOf({ cx, cy, cz })) as { form?: string } | undefined)?.form;
    return { m, r, form, rules: DRAFT_CATALOG };
  }

  it("turns a porch into porch, platform, terrace, balcony, bridge or deck on posts", async () => {
    const { form } = await formsOf([
      [0, 0, 0, "building"], [0, 1, 0, "building"], [3, 0, 0, "building"], [3, 1, 0, "building"],
      [0, 0, 1, "porch"], // ground, beside a wall
      [6, 0, 0, "porch"], // ground, alone
      [0, 2, 0, "porch"], // on a roof
      [0, 1, -1, "porch"], // in the air beside a wall
      [1, 1, 0, "porch"], [2, 1, 0, "porch"], // a run between two rooms
      [0, 1, -2, "porch"], // in the air, away from walls
    ]);
    expect(form(0, 0, 1)).toBe("porch");
    expect(form(6, 0, 0)).toBe("platform");
    expect(form(0, 2, 0)).toBe("terrace");
    expect(form(0, 1, -1)).toBe("balcony");
    expect(form(1, 1, 0)).toBe("bridge");
    expect(form(2, 1, 0)).toBe("bridge");
    expect(form(0, 1, -2)).toBe("stilted_deck");
  });

  it("turns a canopy into an awning, a covered walk or a stall", async () => {
    const { form } = await formsOf([
      [0, 0, 0, "building"], [2, 0, 0, "building"],
      [1, 0, 0, "canopy"], // between two walls
      [0, 0, 1, "canopy"], // against one wall
      [5, 0, 5, "canopy"], // free standing
    ]);
    expect(form(1, 0, 0)).toBe("covered_walk");
    expect(form(0, 0, 1)).toBe("awning");
    expect(form(5, 0, 5)).toBe("stall");
  });

  it("hangs a room off its neighbour, or puts it on posts", async () => {
    const { form, m, rules } = await formsOf([
      [0, 0, 0, "building"], [0, 1, 0, "building"],
      [1, 1, 0, "building"], // over air, beside a room
      [0, 1, 2, "building"], [0, 1, 1, "porch"], // over air, beside only a deck
    ]);
    expect(form(0, 0, 0)).toBe("room");
    expect(form(1, 1, 0)).toBe("jetty");
    expect(form(0, 1, 2)).toBe("stilted_room");
    expect(validateSpatial(m, rules).filter((v) => v.severity === "error")).toEqual([]);
  });

  it("updates a bridge when the room at the far end of the run is added or removed", async () => {
    const { m, r, form } = await formsOf([[0, 0, 0, "building"], [0, 1, 0, "building"], [1, 1, 0, "porch"], [2, 1, 0, "porch"], [3, 1, 0, "porch"]]);
    expect(form(1, 1, 0)).toBe("balcony");
    m.setCell({ cx: 4, cy: 0, cz: 0 }, { structure: "building" });
    m.setCell({ cx: 4, cy: 1, cz: 0 }, { structure: "building" });
    r.update();
    expect(form(1, 1, 0)).toBe("bridge");
    expect(form(3, 1, 0)).toBe("bridge");
    m.setCell({ cx: 4, cy: 1, cz: 0 }, null);
    r.update();
    expect(form(1, 1, 0)).toBe("balcony");
  });

  it("draws the massing model: solid room, slab on posts, canopy on four posts", async () => {
    const { DRAFT_CATALOG, voxelizeSpatial } = await import("@/engine/spatial");
    const { r } = await formsOf([[0, 0, 0, "building"], [0, 1, 0, "building"], [0, 1, 1, "porch"], [0, 1, 2, "porch"], [3, 0, 0, "canopy"]]);
    const vox = new Map<string, string>();
    const out = {
      set: (x: number, y: number, z: number, id: string) => void vox.set(`${x},${y},${z}`, id),
      fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: string) {
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.set(x, y, z, id);
      },
      get: () => undefined,
      has: (x: number, y: number, z: number) => vox.has(`${x},${y},${z}`),
      remove: () => {},
    };
    voxelizeSpatial(r, DRAFT_CATALOG, out, { defaultStyle: "neutral" });
    const at = (x: number, y: number, z: number) => vox.get(`${x},${y},${z}`);
    // The room is solid all the way through.
    expect(at(3, 3, 3)).toBe("minecraft:white_terracotta");
    expect(at(3, 9, 3)).toBe("minecraft:white_terracotta");
    // The deck two cells out has nothing below: a slab at y = 6 on posts down to the ground.
    expect(at(3, 6, 15)).toBe("minecraft:light_gray_concrete");
    expect(at(0, 2, 18)).toBe("minecraft:smooth_stone");
    expect(at(3, 2, 15)).toBeUndefined();
    // Canopy: top slab and corner posts, open underneath.
    expect(at(21, 5, 3)).toBe("minecraft:lime_concrete");
    expect(at(18, 1, 0)).toBe("minecraft:lime_concrete");
    expect(at(21, 2, 3)).toBeUndefined();
    // No slot detail, no roof.
    expect([...vox.values()]).not.toContain("minecraft:glass_pane");
    expect(Math.max(...[...vox.keys()].map((k) => Number(k.split(",")[1])))).toBe(12);
  });
});

describe("medieval style", () => {
  async function build(cells: Array<[number, number, number, string]>) {
    const { DRAFT_CATALOG, voxelizeSpatial } = await import("@/engine/spatial");
    const m = new SpatialModel({ ruleSetId: DRAFT_CATALOG.id, defaultStyle: "medieval" });
    for (const [cx, cy, cz, structure] of cells) m.setCell({ cx, cy, cz }, { structure });
    const r = new SpatialResolver(m, DRAFT_CATALOG);
    r.resolveAll();
    const vox = new Map<string, string>();
    const out = {
      set: (x: number, y: number, z: number, id: string) => void (id === "minecraft:air" ? vox.delete(`${x},${y},${z}`) : vox.set(`${x},${y},${z}`, id)),
      fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: string) {
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) this.set(x, y, z, id);
      },
      get: (x: number, y: number, z: number) => (vox.has(`${x},${y},${z}`) ? ({ id: vox.get(`${x},${y},${z}`) } as never) : undefined),
      has: (x: number, y: number, z: number) => vox.has(`${x},${y},${z}`),
      remove: () => {},
    };
    voxelizeSpatial(r, DRAFT_CATALOG, out, { defaultStyle: "medieval" });
    return { vox, at: (x: number, y: number, z: number) => vox.get(`${x},${y},${z}`), r };
  }

  it("is complete and uses only registered blocks", async () => {
    const { DRAFT_CATALOG, checkStyleCompleteness } = await import("@/engine/spatial");
    const { getAllRegisteredBlockIds } = await import("@/engine/blocks/blockRegistry");
    const known = new Set(getAllRegisteredBlockIds());
    expect(checkStyleCompleteness(DRAFT_CATALOG.styles.medieval, (id) => known.has(id))).toEqual([]);
    expect(DRAFT_CATALOG.styles.medieval.palettes?.map((p) => p.id)).toEqual(["medieval.oak_plaster", "medieval.spruce_stone", "medieval.timber_brick"]);
  });

  it("builds a stone ground storey, a framed upper storey and a stair roof with a chimney", async () => {
    const { at, vox } = await build([[0, 0, 0, "building"], [1, 0, 0, "building"], [0, 1, 0, "building"], [1, 1, 0, "building"]]);
    const stone = /cobblestone|stone_bricks|andesite|bricks/;
    // South wall, ground storey (z = 6): stone; upper storey: not stone.
    expect(at(1, 3, 6) ?? "").toMatch(stone);
    expect(at(1, 8, 6) ?? "").not.toMatch(stone);
    const roof = [...vox].filter(([k]) => Number(k.split(",")[1]) > 12).map(([, id]) => id);
    expect(roof.some((id) => id.endsWith("_stairs"))).toBe(true);
    // Chimney rises above the ridge.
    const top = Math.max(...[...vox.keys()].map((k) => Number(k.split(",")[1])));
    expect(top).toBeGreaterThan(12 + 3);
  });

  it("gives neighbouring houses different sub-palettes", async () => {
    const { DRAFT_CATALOG } = await import("@/engine/spatial");
    const { buildBuildings } = await import("@/engine/spatial/buildings");
    const cells = [[0, 0, 0], [2, 0, 0], [4, 0, 0], [6, 0, 0]].map(([cx, cy, cz]) => ({ cx, cy, cz }));
    const m = new SpatialModel({ ruleSetId: DRAFT_CATALOG.id, defaultStyle: "medieval" });
    for (const c of cells) m.setCell(c, { structure: "building" });
    const r = new SpatialResolver(m, DRAFT_CATALOG);
    r.resolveAll();
    const b = buildBuildings(cells, r.formQuery);
    const p = cells.map((c) => b.palette(c, 3, "medieval"));
    for (let i = 1; i < p.length; i++) expect(p[i]).not.toBe(p[i - 1]);
  });

  it("draws a stall as posts and a wool canopy, with no roof volume above it", async () => {
    const { vox } = await build([[0, 0, 0, "canopy"]]);
    const ids = [...vox.values()];
    expect(ids.some((id) => id.endsWith("_wool"))).toBe(true);
    expect(Math.max(...[...vox.keys()].map((k) => Number(k.split(",")[1])))).toBe(4);
  });

  it("roofs a bridge and hangs a lantern over a one-cell alley", async () => {
    const { at, vox } = await build([
      [0, 0, 0, "building"], [0, 1, 0, "building"], [2, 0, 0, "building"], [2, 1, 0, "building"], [1, 1, 0, "porch"],
      [0, 0, 2, "building"], [2, 0, 2, "building"],
    ]);
    // Bridge roof stairs above the deck (y 6) in the bridge cell (x 6..12).
    const bridgeRoof = [...vox].filter(([k, id]) => {
      const [x, y, z] = k.split(",").map(Number);
      return x > 6 && x < 12 && y > 9 && z >= 0 && z <= 6 && id.endsWith("_stairs");
    });
    expect(bridgeRoof.length).toBeGreaterThan(0);
    expect(at(9, 4, 15)).toBe("minecraft:lantern"); // alley cell (1,0,2): middle, under the beam
  });
});
