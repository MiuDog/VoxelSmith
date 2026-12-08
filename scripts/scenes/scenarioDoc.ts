/** Markdown for the adjacency scenario table and the per-run check report. */
import { ADJACENCY_SCENARIOS, PROPOSED_FORMS, SCENARIO_GROUPS, type ScenarioGroupId } from "@/engine/spatial/scenarios/adjacencyScenarios";
import type { ScenarioCheck } from "@/engine/spatial/scenarios/scenarioMap";

export const FORM_LABEL: Record<string, string> = {
  room: "房間 room",
  jetty: "出挑 jetty",
  stilted_room: "架空房間 stilted_room",
  porch: "門廊 porch",
  platform: "平台 platform",
  terrace: "露台 terrace",
  balcony: "陽台 balcony",
  bridge: "橋 bridge",
  stilted_deck: "立柱平台 stilted_deck",
  awning: "遮簷 awning",
  covered_walk: "有頂通道 covered_walk",
  stall: "攤位 stall",
  stair: "樓梯 stair",
  corner_awning: "轉角遮簷 corner_awning（新）",
  gallery: "二樓迴廊 gallery（新）",
  invalid: "拒絕放置 invalid",
  missing: "（沒有解析結果）",
};

const BRUSH_LABEL = { building: "房屋", porch: "門廊", canopy: "遮棚" } as const;

function cellList(check: ScenarioCheck | undefined, id: string): string {
  const s = ADJACENCY_SCENARIOS.find((x) => x.id === id)!;
  // Group identical (brush, expected form) cells to keep the column short.
  const groups = new Map<string, string[]>();
  for (const c of s.cells) {
    const k = `${BRUSH_LABEL[c.brush]} → ${FORM_LABEL[c.expect] ?? c.expect}`;
    groups.set(k, [...(groups.get(k) ?? []), `(${c.x},${c.y},${c.z})`]);
  }
  const lines = [...groups].map(([k, at]) => `${k}：${at.join(" ")}`);
  const bad = check?.cells.filter((c) => !c.ok) ?? [];
  if (bad.length) lines.push(...bad.map((c) => `⚠️ 目前 (${c.cell.x},${c.cell.y},${c.cell.z}) 是 ${FORM_LABEL[c.actual] ?? c.actual}`));
  return lines.join("<br>");
}

export function scenarioTableMarkdown(checks: ScenarioCheck[]): string {
  const byId = new Map(checks.map((c) => [c.placed.scenario.id, c]));
  const ok = checks.filter((c) => c.ok).length;
  const out: string[] = [];
  out.push("# 相鄰情境表（房屋／門廊／遮棚）");
  out.push("");
  out.push("> 本文件由 `pnpm scenes` 依 [`adjacencyScenarios.ts`](../src/engine/spatial/scenarios/adjacencyScenarios.ts) 產生，請改資料檔，不要直接改這份文件。");
  out.push("");
  out.push("每一列是一種相鄰情境：放了哪些格子、每格應該解析成哪種形態，以及應該長什麼樣子。");
  out.push("演算法只需要照這張表查找；固定測試地圖（[`scenarioMap.ts`](../src/engine/spatial/scenarios/scenarioMap.ts)）把所有情境放在同一張地圖上，`pnpm scenes` 會為每種風格各輸出一組截圖。");
  out.push("");
  out.push("- 座標是格子座標 `(x, y, z)`，`y = 0` 是地面層。");
  out.push(`- 形態後面標「（新）」的是本表提議、程式還沒有的形態：${PROPOSED_FORMS.join("、")}。`);
  out.push("- ⚠️ 表示目前演算法的結果和本表不同；❓ 表示這一列的預期還需要負責人決定。");
  out.push("");
  out.push(`**目前結果：${checks.length} 種情境中，${ok} 種和本表一致，${checks.length - ok} 種不一致。**`);
  out.push("");
  for (const g of Object.keys(SCENARIO_GROUPS) as ScenarioGroupId[]) {
    const rows = ADJACENCY_SCENARIOS.filter((s) => s.group === g);
    if (!rows.length) continue;
    out.push(`## ${g}. ${SCENARIO_GROUPS[g]}`);
    out.push("");
    out.push("| 編號 | 情境 | 格子 → 預期形態 | 應該長怎樣 |");
    out.push("|---|---|---|---|");
    for (const s of rows) {
      const c = byId.get(s.id);
      const mark = `${c && !c.ok ? " ⚠️" : ""}${s.question ? " ❓" : ""}`;
      const looks = s.question ? `${s.looks}<br>❓ ${s.question}` : s.looks;
      out.push(`| ${s.id}${mark} | ${s.title} | ${cellList(c, s.id)} | ${looks} |`);
    }
    out.push("");
  }
  out.push("## 截圖");
  out.push("");
  out.push("```");
  out.push("pnpm scenes                      # 純模型 + 中世紀，輸出到 scene-shots/");
  out.push("pnpm scenes --styles medieval    # 只輸出一種風格");
  out.push("pnpm scenes --out /tmp/shots     # 指定輸出資料夾");
  out.push("```");
  out.push("");
  out.push("每種風格輸出：`overview.png`（整張測試地圖）與每組一張 `A.png`…`H.png`。每個情境有兩個視角（東南、西北）；紅框是和本表不一致的情境，黃色標籤是待決定的情境。");
  out.push("");
  return out.join("\n");
}

export function reportMarkdown(checks: ScenarioCheck[]): string {
  const out = ["# 相鄰情境檢查結果", ""];
  for (const c of checks) {
    const s = c.placed.scenario;
    const status = c.ok ? "✅" : "⚠️";
    out.push(`- ${status} **${s.id} ${s.title}**${s.question ? " ❓" : ""}`);
    for (const x of c.cells.filter((x) => !x.ok))
      out.push(`  - (${x.cell.x},${x.cell.y},${x.cell.z}) 預期 ${FORM_LABEL[x.expect] ?? x.expect}，目前 ${FORM_LABEL[x.actual] ?? x.actual}`);
    for (const v of c.violations) out.push(`  - 規則：${v}`);
  }
  out.push("");
  return out.join("\n");
}
