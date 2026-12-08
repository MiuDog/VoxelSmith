/** Project styles offered in Project settings, in display order. */
import { getStyleArchitectureProfile, listStylePacks, SPATIAL_STYLES } from "@/engine";

const STYLE_ORDER = [
  "none",
  "medieval",
  "castle",
  "rustic",
  "gothic_euro",
  "baroque_med",
  "nordic_viking",
  "chinese_imperial",
  "japanese_traditional",
  "arcane_sakura",
  "desert",
  "islamic_moorish",
  "steampunk",
  "overgrown_ruins",
];

export interface ProjectStyleOption {
  id: string;
  label: string;
  title: string;
}

/** Styles for a document: spatial documents use the spatial style list. */
export function listProjectStyles(spatial = false): ProjectStyleOption[] {
  if (spatial) return SPATIAL_STYLES.map((st) => ({ id: st.id, label: st.label, title: st.label }));
  const packs = listStylePacks();
  const ordered = [...STYLE_ORDER, ...packs.map((p) => p.id).filter((id) => !STYLE_ORDER.includes(id))];
  return ordered
    .map((id) => {
      if (id === "none") return { id, label: "白模", title: "白模（純幾何、無材質）" };
      const pack = packs.find((p) => p.id === id);
      return pack
        ? { id, label: pack.displayName, title: `${pack.displayName} · ${getStyleArchitectureProfile(id).labelZh}` }
        : null;
    })
    .filter((x): x is ProjectStyleOption => x !== null);
}
