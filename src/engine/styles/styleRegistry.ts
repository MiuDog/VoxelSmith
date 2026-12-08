import { StylePack, StylePaletteVariant } from "@/engine/core/types";
import { arcaneSakuraStylePack } from "@/engine/styles/packs/arcaneSakura/arcaneSakuraStyle";
import { castleStylePack } from "@/engine/styles/packs/castle/castleStyle";
import { desertStylePack } from "@/engine/styles/packs/desert/desertStyle";
import { medievalStylePack } from "@/engine/styles/packs/medieval/medievalStyle";
import { overgrownRuinsStylePack } from "@/engine/styles/packs/overgrownRuins/overgrownRuinsStyle";
import { rusticStylePack } from "@/engine/styles/packs/rustic/rusticStyle";
import { steampunkStylePack } from "@/engine/styles/packs/steampunk/steampunkStyle";
import {
  baroqueMedStylePack,
  chineseImperialStylePack,
  gothicEuroStylePack,
  islamicMoorishStylePack,
  japaneseTraditionalStylePack,
  nordicVikingStylePack,
} from "@/engine/styles/packs/worldHeritage/worldHeritageStyles";

const STYLE_REGISTRY = new Map<string, StylePack>();

export function registerStylePack(pack: StylePack): void {
  STYLE_REGISTRY.set(pack.id, pack);
}

registerStylePack(medievalStylePack);
registerStylePack(desertStylePack);
registerStylePack(rusticStylePack);
registerStylePack(castleStylePack);
registerStylePack(steampunkStylePack);
registerStylePack(overgrownRuinsStylePack);
registerStylePack(arcaneSakuraStylePack);
registerStylePack(gothicEuroStylePack);
registerStylePack(baroqueMedStylePack);
registerStylePack(chineseImperialStylePack);
registerStylePack(japaneseTraditionalStylePack);
registerStylePack(nordicVikingStylePack);
registerStylePack(islamicMoorishStylePack);

export function hasStylePack(styleId: string): boolean {
  return STYLE_REGISTRY.has(styleId);
}

export function getStylePack(styleId: string): StylePack {
  return STYLE_REGISTRY.get(styleId) ?? medievalStylePack;
}

export function listStylePacks(): StylePack[] {
  return Array.from(STYLE_REGISTRY.values());
}

export function getPaletteForStyle(
  styleId: string,
  paletteId?: string
): StylePaletteVariant {
  const pack = getStylePack(styleId);
  return pack.palettes.find((p) => p.id === paletteId) ?? pack.palettes[0];
}
