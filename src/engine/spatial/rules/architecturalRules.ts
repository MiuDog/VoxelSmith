/**
 * Strict architectural rules checked over authored cells. Each rule is a small pure
 * function, so the rule list can grow without touching the resolver.
 */
import { CellCoord, DIRS, HORIZONTAL_DIRS, OPPOSITE, SlotKey, cellKeyOf, cellNeighbor, centerOf } from "@/engine/spatial/lattice";
import type { SpatialModel } from "@/engine/spatial/spatialModel";
import type { RuleSet, RuleViolation, Socket } from "@/engine/spatial/types";
import { worldSockets } from "./sockets";

export interface RuleContext {
  model: SpatialModel;
  rules: RuleSet;
  sockets(c: CellCoord): Record<string, Socket> | null;
}

export interface ArchitecturalRule {
  id: string;
  check(ctx: RuleContext): RuleViolation[];
}

const bears = (s: Socket | undefined) => s === "solid" || s === "frame" || s === "deck";

/** Each archetype's load must reach the ground, a cell below, or (if allowed) a side. */
export const supportRule: ArchitecturalRule = {
  id: "support",
  check({ model, rules, sockets }) {
    const out: RuleViolation[] = [];
    for (const [c, spec] of model.eachCell()) {
      const a = rules.archetypes[spec.structure];
      if (!a) continue;
      const onGround = c.cy === 0;
      const below = sockets(cellNeighbor(c, "-y"));
      const fromBelow = onGround || bears(below?.["+y"]);
      const fromSide = HORIZONTAL_DIRS.some((d) => bears(sockets(cellNeighbor(c, d))?.[OPPOSITE[d]]));
      const ok =
        a.rules.support === "any" ||
        (a.rules.support === "ground" && onGround) ||
        (a.rules.support === "below" && fromBelow) ||
        (a.rules.support === "below_or_side" && (fromBelow || fromSide));
      if (!ok) {
        const need = { ground: "必須放在地面層", below: "下方必須有承重結構", below_or_side: "下方或側面必須有承重結構", any: "" }[a.rules.support];
        out.push({ rule: "support", severity: "error", slot: centerOf(c), message: `${a.label}${need}。` });
      }
    }
    return out;
  },
};

/**
 * Overhangs reach at most one cell: a room with nothing below that leans on other rooms
 * must touch a room that stands on something (owner, 2026-12-08). A room with nothing
 * below and no room beside it stands on posts instead (stilted room), which is allowed.
 */
export const overhangRule: ArchitecturalRule = {
  id: "overhang",
  check({ model, sockets }) {
    const out: RuleViolation[] = [];
    const isRoom = (c: CellCoord) => {
      const s = sockets(c);
      return !!s && HORIZONTAL_DIRS.some((d) => s[d] === "solid");
    };
    const standing = (c: CellCoord) => c.cy === 0 || !!model.getCell(cellNeighbor(c, "-y"));
    for (const [c] of model.eachCell()) {
      if (!isRoom(c) || standing(c)) continue;
      const rooms = HORIZONTAL_DIRS.map((d) => cellNeighbor(c, d)).filter(isRoom);
      if (rooms.length && !rooms.some(standing))
        out.push({ rule: "overhang", severity: "error", slot: centerOf(c), message: "房屋最多只能出挑一格，旁邊必須有下方有支撐的房屋。" });
    }
    return out;
  },
};

export const maxStackRule: ArchitecturalRule = {
  id: "max_stack",
  check({ model, rules }) {
    const out: RuleViolation[] = [];
    for (const [c, spec] of model.eachCell()) {
      const max = rules.archetypes[spec.structure]?.rules.maxStack;
      if (!max) continue;
      let n = 1;
      let p = cellNeighbor(c, "-y");
      while (model.getCell(p)?.structure === spec.structure) {
        n++;
        p = cellNeighbor(p, "-y");
      }
      if (n > max) out.push({ rule: "max_stack", severity: "error", slot: centerOf(c), message: `${rules.archetypes[spec.structure].label}最多堆疊 ${max} 層。` });
    }
    return out;
  },
};

export const forbiddenNeighborRule: ArchitecturalRule = {
  id: "forbidden_neighbor",
  check({ model, rules }) {
    const out: RuleViolation[] = [];
    for (const [c, spec] of model.eachCell()) {
      const banned = rules.archetypes[spec.structure]?.rules.forbiddenNeighbors;
      if (!banned?.length) continue;
      for (const d of DIRS) {
        const n = model.getCell(cellNeighbor(c, d));
        if (n && banned.includes(n.structure)) {
          out.push({ rule: "forbidden_neighbor", severity: "error", slot: centerOf(c), message: `${rules.archetypes[spec.structure].label}不可緊鄰 ${rules.archetypes[n.structure]?.label ?? n.structure}。` });
        }
      }
    }
    return out;
  },
};

/** Every connected group of structures must touch the ground somewhere. */
export const groundedComponentRule: ArchitecturalRule = {
  id: "grounded",
  check({ model, sockets }) {
    const out: RuleViolation[] = [];
    const seen = new Set<SlotKey>();
    for (const [start] of model.eachCell()) {
      if (seen.has(cellKeyOf(start))) continue;
      const stack = [start];
      seen.add(cellKeyOf(start));
      let grounded = false;
      while (stack.length) {
        const c = stack.pop()!;
        if (c.cy === 0) grounded = true;
        const s = sockets(c);
        for (const d of DIRS) {
          const n = cellNeighbor(c, d);
          const k = cellKeyOf(n);
          if (seen.has(k) || !model.getCell(n)) continue;
          const ns = sockets(n);
          if (s?.[d] === "none" && ns?.[OPPOSITE[d]] === "none") continue; // not connected on this side
          seen.add(k);
          stack.push(n);
        }
      }
      if (!grounded) out.push({ rule: "grounded", severity: "error", slot: centerOf(start), message: "這組結構懸空，沒有任何一格接觸地面。" });
    }
    return out;
  },
};

export const DEFAULT_ARCHITECTURAL_RULES: ArchitecturalRule[] = [supportRule, overhangRule, maxStackRule, forbiddenNeighborRule, groundedComponentRule];

export function validateSpatial(model: SpatialModel, rules: RuleSet, ruleList = DEFAULT_ARCHITECTURAL_RULES): RuleViolation[] {
  const ctx: RuleContext = {
    model,
    rules,
    sockets(c) {
      const spec = model.getCell(c);
      const a = spec && rules.archetypes[spec.structure];
      return a ? worldSockets(a, spec.rotation ?? 0) : null;
    },
  };
  return ruleList.flatMap((r) => r.check(ctx));
}
