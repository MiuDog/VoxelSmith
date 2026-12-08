import { StylePack, StylePaletteVariant } from "@/engine/core/types";
import { arcaneSakuraStylePack } from "./arcaneSakura/arcaneSakuraStyle";
import { castleStylePack } from "./castle/castleStyle";
import { desertStylePack } from "./desert/desertStyle";
import { medievalStylePack } from "./medieval/medievalStyle";
import { overgrownRuinsStylePack } from "./overgrownRuins/overgrownRuinsStyle";
import { rusticStylePack } from "./rustic/rusticStyle";
import { steampunkStylePack } from "./steampunk/steampunkStyle";
import {
  baroqueMedStylePack,
  chineseImperialStylePack,
  gothicEuroStylePack,
  islamicMoorishStylePack,
  japaneseTraditionalStylePack,
  nordicVikingStylePack,
} from "./worldHeritage/worldHeritageStyles";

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
