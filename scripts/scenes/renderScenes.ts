/**
 * Screenshots of the fixed adjacency test map, one set per style.
 *
 *   pnpm scenes [--styles neutral,medieval] [--out scene-shots] [--scale 6] [--no-doc]
 *
 * Writes <out>/<style>/overview.png and <out>/<style>/<group>.png (two views per
 * scenario, red frame = differs from the scenario table, yellow tag = open question),
 * <out>/report.md, and regenerates docs/adjacency-scenarios.md.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { encodeRgbaToPng } from "@/engine/blocks/pngEncoder";
import { solveTown } from "@/engine/pipeline/solveTown";
import { DEFAULT_METRICS } from "@/engine/spatial/lattice";
import { SPATIAL_RULESET } from "@/engine/spatial/townAdapter";
import { SCENARIO_GROUPS, scenarioBounds, type ScenarioGroupId } from "@/engine/spatial/scenarios/adjacencyScenarios";
import { buildScenarioDocument, evaluateScenarioMap, layoutScenarios, type ScenarioCheck } from "@/engine/spatial/scenarios/scenarioMap";
import { blit, drawText, fillRect, frame, makeCanvas, renderIso, textWidth, type Canvas, type RGB } from "./isoRender";
import { reportMarkdown, scenarioTableMarkdown } from "./scenarioDoc";

const RED: RGB = [214, 48, 49];
const AMBER: RGB = [236, 168, 32];
const INK: RGB = [40, 40, 44];

function arg(args: string[], name: string, fallback: string): string {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

function savePng(file: string, c: Canvas) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, encodeRgbaToPng(c.rgba, c.w, c.h));
}

function scenarioTile(grid: ReturnType<typeof solveTown>["grid"], check: ScenarioCheck, scale: number, styleLabel: string): Canvas {
  const { scenario, origin } = check.placed;
  const sxz = DEFAULT_METRICS.strideXZ;
  const sy = DEFAULT_METRICS.strideY;
  const b = scenarioBounds(scenario);
  const region = {
    min: [(origin.cx + b.min[0] - 1) * sxz, 0, (origin.cz + b.min[2] - 1) * sxz] as [number, number, number],
    max: [(origin.cx + b.max[0] + 2) * sxz, (b.max[1] + 2) * sy, (origin.cz + b.max[2] + 2) * sxz] as [number, number, number],
  };
  const views = [0, 1].map((view) => renderIso(grid, { region, scale, view: view as 0 | 1, ground: { cellStride: sxz } }));
  const header = 30;
  const gap = 8;
  const w = views[0].w + views[1].w + gap + 16;
  const h = Math.max(views[0].h, views[1].h) + header + 12;
  const tile = makeCanvas(w, h, [252, 251, 248]);
  blit(tile, views[0], 8, header);
  blit(tile, views[1], 8 + views[0].w + gap, header);
  drawText(tile, 10, 8, scenario.id, 3, INK);
  let x = 10 + textWidth(scenario.id, 3) + 12;
  if (!check.ok) {
    const t = `${check.cells.filter((c) => !c.ok).length} DIFF`;
    fillRect(tile, x - 4, 4, textWidth(t, 2) + 8, 22, RED);
    drawText(tile, x, 8, t, 2, [255, 255, 255]);
    x += textWidth(t, 2) + 16;
  }
  if (scenario.question) {
    fillRect(tile, x - 4, 4, textWidth("?", 2) + 8, 22, AMBER);
    drawText(tile, x, 8, "?", 2, INK);
  }
  const sl = styleLabel.toUpperCase();
  drawText(tile, w - 10 - textWidth(sl, 1), 10, sl, 1, [140, 140, 140]);
  frame(tile, 0, 0, w, h, check.ok ? 1 : 4, check.ok ? [200, 200, 200] : RED);
  return tile;
}

function sheet(tiles: Canvas[], perRow: number, title: string): Canvas {
  const gap = 12;
  const rows: Canvas[][] = [];
  for (let i = 0; i < tiles.length; i += perRow) rows.push(tiles.slice(i, i + perRow));
  const titleH = 44;
  const w = Math.max(...rows.map((r) => r.reduce((n, t) => n + t.w + gap, gap)));
  const h = titleH + rows.reduce((n, r) => n + Math.max(...r.map((t) => t.h)) + gap, gap);
  const c = makeCanvas(w, h, [238, 236, 230]);
  drawText(c, gap, 12, title, 3, INK);
  let y = titleH + gap;
  for (const r of rows) {
    let x = gap;
    for (const t of r) {
      blit(c, t, x, y);
      x += t.w + gap;
    }
    y += Math.max(...r.map((t) => t.h)) + gap;
  }
  return c;
}

export async function main(args: string[]): Promise<number> {
  const styles = arg(args, "styles", "neutral,medieval").split(",").filter(Boolean);
  const out = path.resolve(arg(args, "out", "scene-shots"));
  const scale = Number(arg(args, "scale", "6"));
  for (const s of styles) if (!SPATIAL_RULESET.styles[s]) throw new Error(`unknown style "${s}" (have: ${Object.keys(SPATIAL_RULESET.styles).join(", ")})`);

  const placed = layoutScenarios();
  const checks = evaluateScenarioMap(placed);
  writeFileSync(path.join(mkdirp(out), "report.md"), reportMarkdown(checks));
  if (!args.includes("--no-doc")) writeFileSync(path.resolve("docs/adjacency-scenarios.md"), scenarioTableMarkdown(checks));

  for (const style of styles) {
    const t0 = Date.now();
    const { grid } = solveTown(buildScenarioDocument(style, placed));
    savePng(path.join(out, style, "overview.png"), renderIso(grid, { region: { min: [grid.min[0], Math.min(0, grid.min[1]), grid.min[2]], max: [...grid.max] as [number, number, number] }, scale: 2, ground: { cellStride: DEFAULT_METRICS.strideXZ } }));
    for (const g of Object.keys(SCENARIO_GROUPS) as ScenarioGroupId[]) {
      const tiles = checks.filter((c) => c.placed.scenario.group === g).map((c) => scenarioTile(grid, c, scale, style));
      if (tiles.length) savePng(path.join(out, style, `${g}.png`), sheet(tiles, 3, `${g}  ${style}`));
    }
    console.log(`${style}: ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }
  const bad = checks.filter((c) => !c.ok).map((c) => c.placed.scenario.id);
  console.log(`${checks.length} scenarios, ${checks.length - bad.length} match the table${bad.length ? `; differ: ${bad.join(" ")}` : ""}`);
  console.log(`screenshots: ${out}`);
  return 0;
}

function mkdirp(p: string): string {
  mkdirSync(p, { recursive: true });
  return p;
}
