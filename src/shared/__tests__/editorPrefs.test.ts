import { describe, expect, it } from "vitest";
import { parseEditorPrefs } from "@/shared/settings/editorPrefs";

describe("parseEditorPrefs", () => {
  it("keeps valid fields", () => {
    const prefs = parseEditorPrefs(
      JSON.stringify({
        showGrid: false,
        viewportShading: "wireframe",
        cameraProjection: "orthographic",
        styleBrush: { styleId: "desert", paletteId: "dunes", scope: "surface" },
        clusterOptions: { radius: 3 },
      })
    );
    expect(prefs).toEqual({
      showGrid: false,
      viewportShading: "wireframe",
      cameraProjection: "orthographic",
      styleBrush: { styleId: "desert", paletteId: "dunes", scope: "surface" },
      clusterOptions: { radius: 3 },
    });
  });

  it("drops malformed fields and survives bad JSON", () => {
    expect(parseEditorPrefs("{not json")).toEqual({});
    expect(
      parseEditorPrefs(JSON.stringify({ showGrid: "yes", viewportShading: "neon", styleBrush: { styleId: 3 } }))
    ).toEqual({});
  });
});
