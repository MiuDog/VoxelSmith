import { cellKey } from "@/engine/macro/macroGrid";
import { SeededRng } from "@/engine/rng";
import { validatePlacement } from "@/engine/structures/constraintValidator";
import { MacroCell, RoofStyle, SeasonMode, TownDocument } from "@/engine/core/types";

export type ClusterPresetId =
  | "fantasy_hilltown"
  | "floating_sanctuary"
  | "steampunk_citadel"
  | "overgrown_ruin_complex"
  | "scaffold_shipyard"
  | "chinese_palace_complex"
  | "japanese_castle_town"
  | "euro_gothic_quarter";

export interface ClusterPresetMeta {
  id: ClusterPresetId;
  label: string;
  description: string;
  recommendedStyleId: string;
  recommendedRoofStyle: RoofStyle;
  recommendedSeason: SeasonMode;
}

export const CLUSTER_PRESETS: ClusterPresetMeta[] = [
  {
    id: "fantasy_hilltown",
    label: "奇幻層疊山城",
    description: "主體建築、懸崖挑樓、櫻庭涼亭、橋樑與室外階梯交錯的山城聚落。",
    recommendedStyleId: "arcane_sakura",
    recommendedRoofStyle: "hipped",
    recommendedSeason: "spring",
  },
  {
    id: "floating_sanctuary",
    label: "空島浮城聖殿",
    description: "懸浮岩島承載傳送門與尖塔，四周環繞水母浮燈與星象儀。",
    recommendedStyleId: "arcane_sakura",
    recommendedRoofStyle: "spire",
    recommendedSeason: "summer",
  },
  {
    id: "steampunk_citadel",
    label: "蒸氣龐克工坊區",
    description: "蒸氣桁架、風車塔、吊臂骨架與高架橋構成的機械工業建築群。",
    recommendedStyleId: "steampunk",
    recommendedRoofStyle: "gable",
    recommendedSeason: "autumn",
  },
  {
    id: "overgrown_ruin_complex",
    label: "苔蘚古蹟群",
    description: "高架石拱橋、古代巨門、殘破列柱與馬賽克噴泉組成的森林遺跡。",
    recommendedStyleId: "overgrown_ruins",
    recommendedRoofStyle: "flat_parapet",
    recommendedSeason: "summer",
  },
  {
    id: "scaffold_shipyard",
    label: "純骨架營造廠",
    description: "純木骨架、施工鷹架、吊臂與肋拱骨架組成的建造中建築群。",
    recommendedStyleId: "rustic",
    recommendedRoofStyle: "gable",
    recommendedSeason: "summer",
  },
  {
    id: "chinese_palace_complex",
    label: "中式宮殿建築群",
    description: "中式牌坊、石磚庭院、飛簷殿堂與多層八角寶塔組成的中軸聚落。",
    recommendedStyleId: "chinese_imperial",
    recommendedRoofStyle: "hipped",
    recommendedSeason: "autumn",
  },
  {
    id: "japanese_castle_town",
    label: "日式城下町",
    description: "鳥居參道、枯山水庭園、櫻庭涼亭與天守閣飛簷層構成的和風聚落。",
    recommendedStyleId: "japanese_traditional",
    recommendedRoofStyle: "hipped",
    recommendedSeason: "spring",
  },
  {
    id: "euro_gothic_quarter",
    label: "西歐哥德舊城",
    description: "哥德玫瑰花窗教堂、飛扶壁、巴洛克穹頂與都鐸半木構街區。",
    recommendedStyleId: "gothic_euro",
    recommendedRoofStyle: "stepped_gable",
    recommendedSeason: "summer",
  },
];

export interface ClusterGeneratorOptions {
  preset: ClusterPresetId;
  centerCx: number;
  centerCy: number;
  centerCz: number;
  radius: number; // 1..4
  maxHeight: number; // 2..6
  density: number; // 0.3..1.0
  seed: number;
  clearExisting: boolean;
}

export const DEFAULT_CLUSTER_OPTIONS: ClusterGeneratorOptions = {
  preset: "fantasy_hilltown",
  centerCx: 0,
  centerCy: 0,
  centerCz: 0,
  radius: 2,
  maxHeight: 3,
  density: 0.72,
  seed: 4242,
  clearExisting: false,
};

export interface ClusterGenerationResult {
  cells: MacroCell[];
  placedCount: number;
  skippedCount: number;
  recommendedStyleId: string;
}

export function generateBuildingCluster(
  baseDoc: TownDocument,
  options: ClusterGeneratorOptions
): ClusterGenerationResult {
  const rng = new SeededRng(options.seed);
  const presetMeta =
    CLUSTER_PRESETS.find((p) => p.id === options.preset) ?? CLUSTER_PRESETS[0];

  const workingDoc: TownDocument = {
    ...baseDoc,
    cells: options.clearExisting ? {} : { ...baseDoc.cells },
  };

  const generated: MacroCell[] = [];
  let skippedCount = 0;

  const tryPlace = (cx: number, cy: number, cz: number, type: string): boolean => {
    const k = cellKey(cx, cy, cz);
    if (workingDoc.cells[k]) {
      skippedCount++;
      return false;
    }
    const check = validatePlacement(workingDoc, cx, cy, cz, type);
    if (!check.valid) {
      skippedCount++;
      return false;
    }
    const rotations = [0, 90, 180, 270] as const;
    const cell: MacroCell = {
      cx,
      cy,
      cz,
      type,
      rotation: rotations[rng.int(0, 3)],
      variantSeed: rng.int(1, 99999),
    };
    workingDoc.cells[k] = cell;
    generated.push(cell);
    return true;
  };

  const r = Math.max(1, Math.min(4, Math.round(options.radius)));
  const maxH = Math.max(2, Math.min(6, Math.round(options.maxHeight)));
  const cx0 = options.centerCx;
  const cy0 = Math.max(0, options.centerCy);
  const cz0 = options.centerCz;

  if (options.preset === "floating_sanctuary") {
    const floatBaseY = Math.max(2, cy0 + 2);
    // Core floating island + portal on top
    tryPlace(cx0, floatBaseY, cz0, "floating_island");
    tryPlace(cx0, floatBaseY + 1, cz0, "portal_ring");

    // Satellite floating islands, sky lanterns & astrolabes
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0) continue;
        const dist = Math.abs(dx) + Math.abs(dz);
        if (dist > r + 1 || rng.next() > options.density) continue;

        const yOff = rng.int(-1, Math.max(0, maxH - 2));
        const y = Math.max(1, floatBaseY + yOff);
        if (dist === 1) {
          tryPlace(cx0 + dx, floatBaseY, cz0 + dz, "bridge");
        } else if (rng.next() < 0.45) {
          if (tryPlace(cx0 + dx, y, cz0 + dz, "floating_island")) {
            if (rng.next() < 0.65) {
              tryPlace(cx0 + dx, y + 1, cz0 + dz, rng.pick(["courtyard_pavilion", "tower", "cantilever_spire"]));
            }
          }
        } else {
          tryPlace(
            cx0 + dx,
            Math.max(2, y + 1),
            cz0 + dz,
            rng.pick(["sky_lantern_balloon", "celestial_astrolabe"])
          );
        }
      }
    }
  } else if (options.preset === "steampunk_citadel") {
    // Central tall tower + windmill
    tryPlace(cx0, 0, cz0, "steel_truss");
    tryPlace(cx0, 1, cz0, "tower");
    tryPlace(cx0, 2, cz0, "steampunk_windmill");

    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0) continue;
        if (Math.abs(dx) + Math.abs(dz) > r + 1 || rng.next() > options.density) continue;
        const roll = rng.next();
        if (roll < 0.32) {
          if (tryPlace(cx0 + dx, 0, cz0 + dz, "steel_truss")) {
            if (maxH >= 2 && rng.next() < 0.7) {
              tryPlace(cx0 + dx, 1, cz0 + dz, rng.pick(["atelier_loft", "steel_truss", "crane_frame"]));
            }
            if (maxH >= 3 && rng.next() < 0.45) {
              tryPlace(cx0 + dx, 2, cz0 + dz, rng.pick(["watch_beacon", "crane_frame"]));
            }
          }
        } else if (roll < 0.65) {
          tryPlace(cx0 + dx, 0, cz0 + dz, rng.pick(["building", "rampart_wall", "scaffolding_rig"]));
          if (rng.next() < 0.5) {
            tryPlace(cx0 + dx, 1, cz0 + dz, rng.pick(["atelier_loft", "cantilever_spire"]));
          }
        } else {
          tryPlace(cx0 + dx, 1, cz0 + dz, rng.pick(["bridge", "wooden_walkway"]));
        }
      }
    }
  } else if (options.preset === "overgrown_ruin_complex") {
    tryPlace(cx0, 0, cz0, "mosaic_fountain");
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0) continue;
        const dist = Math.abs(dx) + Math.abs(dz);
        if (dist > r + 1 || rng.next() > options.density) continue;
        if (dx === 0 && dz === r) {
          tryPlace(cx0 + dx, 0, cz0 + dz, "ancient_gate");
          continue;
        }
        const roll = rng.next();
        if (roll < 0.3) {
          tryPlace(cx0 + dx, 0, cz0 + dz, "ruined_colonnade");
        } else if (roll < 0.55) {
          if (tryPlace(cx0 + dx, 0, cz0 + dz, "viaduct_arch")) {
            if (rng.next() < 0.5) tryPlace(cx0 + dx, 1, cz0 + dz, "viaduct_arch");
          }
        } else if (roll < 0.78) {
          tryPlace(cx0 + dx, 0, cz0 + dz, rng.pick(["overgrown_shrine", "courtyard", "courtyard_pavilion"]));
        } else {
          tryPlace(cx0 + dx, 0, cz0 + dz, "rib_vault_frame");
        }
      }
    }
  } else if (options.preset === "scaffold_shipyard") {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) + Math.abs(dz) > r + 1 || rng.next() > options.density) continue;
        const baseType = rng.pick(["timber_frame", "scaffolding_rig", "rib_vault_frame", "steel_truss"]);
        if (tryPlace(cx0 + dx, 0, cz0 + dz, baseType)) {
          const stack = rng.int(1, Math.min(3, maxH - 1));
          for (let y = 1; y <= stack; y++) {
            const topType =
              y === stack && rng.next() < 0.35
                ? "crane_frame"
                : rng.pick(["timber_frame", "scaffolding_rig", "steel_truss"]);
            tryPlace(cx0 + dx, y, cz0 + dz, topType);
          }
        }
      }
    }
  } else if (options.preset === "chinese_palace_complex") {
    tryPlace(cx0, 0, cz0, "chinese_dougong_hall");
    tryPlace(cx0, 0, cz0 + r, "chinese_paifang_gate");
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if ((dx === 0 && dz === 0) || (dx === 0 && dz === r)) continue;
        if (Math.abs(dx) + Math.abs(dz) > r + 1 || rng.next() > options.density) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r) {
          if (tryPlace(cx0 + dx, 0, cz0 + dz, "chinese_pagoda_tier")) {
            const levels = rng.int(1, Math.min(3, maxH - 1));
            for (let y = 1; y <= levels; y++) {
              tryPlace(cx0 + dx, y, cz0 + dz, "chinese_pagoda_tier");
            }
          }
        } else if (rng.next() < 0.5) {
          tryPlace(cx0 + dx, 0, cz0 + dz, rng.pick(["courtyard", "courtyard_pavilion", "chinese_dougong_hall"]));
        } else {
          tryPlace(cx0 + dx, 0, cz0 + dz, "rampart_wall");
        }
      }
    }
  } else if (options.preset === "japanese_castle_town") {
    if (tryPlace(cx0, 0, cz0, "japanese_tenshu_roof")) {
      const levels = rng.int(1, Math.min(3, maxH - 1));
      for (let y = 1; y <= levels; y++) {
        tryPlace(cx0, y, cz0, "japanese_tenshu_roof");
      }
    }
    tryPlace(cx0, 0, cz0 + r, "japanese_torii_gate");
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if ((dx === 0 && dz === 0) || (dx === 0 && dz === r)) continue;
        if (Math.abs(dx) + Math.abs(dz) > r + 1 || rng.next() > options.density) continue;
        const pick = rng.pick([
          "japanese_zen_garden",
          "courtyard_pavilion",
          "building",
          "porch",
        ]);
        tryPlace(cx0 + dx, 0, cz0 + dz, pick);
      }
    }
  } else if (options.preset === "euro_gothic_quarter") {
    tryPlace(cx0, 0, cz0, "gothic_rose_facade");
    tryPlace(cx0, 1, cz0, "baroque_cupola");
    tryPlace(cx0 - 1, 0, cz0, "gothic_flying_buttress");
    tryPlace(cx0 + 1, 0, cz0, "gothic_flying_buttress");
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) <= 1 && dz === 0) continue;
        if (Math.abs(dx) + Math.abs(dz) > r + 1 || rng.next() > options.density) continue;
        const base = rng.pick(["tudor_gabled_house", "rib_vault_frame", "courtyard", "tower"]);
        if (tryPlace(cx0 + dx, 0, cz0 + dz, base) && base === "tudor_gabled_house" && rng.next() < 0.6) {
          tryPlace(cx0 + dx, 1, cz0 + dz, "tudor_gabled_house");
        }
      }
    }
  } else {
    // fantasy_hilltown (default)
    tryPlace(cx0, 0, cz0, "courtyard");
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx === 0 && dz === 0) continue;
        const dist = Math.abs(dx) + Math.abs(dz);
        if (dist > r + 1 || rng.next() > options.density) continue;
        if (dist === 1 && rng.next() < 0.45) {
          tryPlace(cx0 + dx, 0, cz0 + dz, rng.pick(["market_stall", "courtyard_pavilion", "porch"]));
          continue;
        }
        const groundType = rng.pick(["building", "tower", "atelier_loft", "timber_frame"]);
        if (tryPlace(cx0 + dx, 0, cz0 + dz, groundType)) {
          const stories = rng.int(1, Math.max(1, maxH - 1));
          for (let y = 1; y <= stories; y++) {
            const upperType =
              groundType === "tower"
                ? y === stories
                  ? "watch_beacon"
                  : "tower"
                : rng.pick(["building", "cliff_house", "courtyard_pavilion"]);
            tryPlace(cx0 + dx, y, cz0 + dz, upperType);
          }
        }
      }
    }
    // Add cantilevered houses & walkways on the perimeter
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (rng.next() < 0.35) {
          tryPlace(cx0 + dx, 1, cz0 + dz, rng.pick(["cliff_house", "wooden_walkway", "cantilever_spire"]));
        }
      }
    }
  }

  return {
    cells: generated,
    placedCount: generated.length,
    skippedCount,
    recommendedStyleId: presetMeta.recommendedStyleId,
  };
}
