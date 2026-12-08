import { describe, expect, it } from "vitest";
import { CONTROL_PRESETS, DEFAULT_CONTROLS_CONFIG } from "@/shared/settings/controlsConfig";

describe("viewport controls presets", () => {
  it("maps rotate buttons per preset", () => {
    expect(DEFAULT_CONTROLS_CONFIG.rotateButton).toBe("right");
    expect(CONTROL_PRESETS.blender.patch.rotateButton).toBe("middle");
    expect(CONTROL_PRESETS.classic_orbit.patch.rotateButton).toBe("left");
  });
});
