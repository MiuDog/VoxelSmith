import { RoofStyle, TownDocument } from "@/engine/core/types";

export type TowerCrownKind = "spire" | "pagoda_eaves" | "cupola_dome" | "crenellated_flat";
export type SupportColumnStyle =
  | "timber_stilts"
  | "east_asian_stilts"
  | "stone_arch_piers"
  | "colonnade_arches"
  | "truss_struts";

export interface StyleArchitectureProfile {
  defaultRoof: Exclude<RoofStyle, "auto">;
  towerCrown: TowerCrownKind;
  supportStyle: SupportColumnStyle;
  labelZh: string;
}

const STYLE_PROFILES: Record<string, StyleArchitectureProfile> = {
  chinese_imperial: {
    defaultRoof: "east_asian_upturned",
    towerCrown: "pagoda_eaves",
    supportStyle: "east_asian_stilts",
    labelZh: "飛簷翹角屋頂",
  },
  japanese_traditional: {
    defaultRoof: "east_asian_upturned",
    towerCrown: "pagoda_eaves",
    supportStyle: "east_asian_stilts",
    labelZh: "飛簷翹角屋頂",
  },
  arcane_sakura: {
    defaultRoof: "east_asian_upturned",
    towerCrown: "pagoda_eaves",
    supportStyle: "east_asian_stilts",
    labelZh: "飛簷翹角屋頂",
  },
  islamic_moorish: {
    defaultRoof: "dome",
    towerCrown: "cupola_dome",
    supportStyle: "colonnade_arches",
    labelZh: "穹頂圓弧屋頂",
  },
  baroque_med: {
    defaultRoof: "dome",
    towerCrown: "cupola_dome",
    supportStyle: "colonnade_arches",
    labelZh: "穹頂圓弧屋頂",
  },
  desert: {
    defaultRoof: "flat_parapet",
    towerCrown: "crenellated_flat",
    supportStyle: "colonnade_arches",
    labelZh: "平頂垛口屋頂",
  },
  overgrown_ruins: {
    defaultRoof: "flat_parapet",
    towerCrown: "crenellated_flat",
    supportStyle: "stone_arch_piers",
    labelZh: "平頂垛口屋頂",
  },
  gothic_euro: {
    defaultRoof: "stepped_gable",
    towerCrown: "spire",
    supportStyle: "stone_arch_piers",
    labelZh: "階梯山牆尖頂",
  },
  castle: {
    defaultRoof: "stepped_gable",
    towerCrown: "spire",
    supportStyle: "stone_arch_piers",
    labelZh: "階梯山牆尖頂",
  },
  nordic_viking: {
    defaultRoof: "spire",
    towerCrown: "spire",
    supportStyle: "truss_struts",
    labelZh: "北歐陡斜尖頂",
  },
  medieval: {
    defaultRoof: "gable",
    towerCrown: "spire",
    supportStyle: "timber_stilts",
    labelZh: "雙坡斜頂",
  },
  rustic: {
    defaultRoof: "gable",
    towerCrown: "spire",
    supportStyle: "timber_stilts",
    labelZh: "雙坡斜頂",
  },
  steampunk: {
    defaultRoof: "gable",
    towerCrown: "spire",
    supportStyle: "truss_struts",
    labelZh: "雙坡斜頂",
  },
  none: {
    defaultRoof: "gable",
    towerCrown: "spire",
    supportStyle: "timber_stilts",
    labelZh: "標準白模斜頂",
  },
};

export function getEffectiveStyleId(doc: TownDocument, cellKey?: string): string {
  if (cellKey) {
    const cellOverride = doc.styleOverrides?.[`cell:${cellKey}`]?.styleId;
    if (cellOverride) return cellOverride;
    const cellObj = doc.cells[cellKey];
    if (cellObj?.styleOverride?.styleId) return cellObj.styleOverride.styleId;
  }
  return doc.styleId;
}

export function getStyleArchitectureProfile(styleId: string): StyleArchitectureProfile {
  return STYLE_PROFILES[styleId] ?? STYLE_PROFILES.medieval;
}
