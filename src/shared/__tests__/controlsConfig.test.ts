import { describe, expect, it } from "vitest";
import {
  CONTROL_PRESETS,
  CONTROLS_BINDINGS_VERSION,
  DEFAULT_CONTROLS_CONFIG,
  isReservedCameraKey,
  parseControlsConfig,
} from "@/shared/settings/controlsConfig";

describe("viewport controls presets", () => {
  it("maps rotate buttons per preset", () => {
    expect(DEFAULT_CONTROLS_CONFIG.rotateButton).toBe("right");
    expect(CONTROL_PRESETS.blender.patch.rotateButton).toBe("middle");
    expect(CONTROL_PRESETS.classic_orbit.patch.rotateButton).toBe("left");
  });
});

describe("tool key bindings", () => {
  it("binds the six tools to 1-6 and leaves the camera keys free", () => {
    const kb = DEFAULT_CONTROLS_CONFIG.keyBindings;
    expect([kb.op_select, kb.op_place, kb.op_erase_block, kb.op_erase_face, kb.op_paint_style, kb.op_cluster]).toEqual(
      ["1", "2", "3", "4", "5", "6"]
    );
    const bound = Object.values(kb).map((k) => k.toLowerCase());
    for (const reserved of ["w", "a", "s", "d", "q", "e", " ", "shift"]) {
      expect(bound).not.toContain(reserved);
    }
    expect(isReservedCameraKey("W")).toBe(true);
    expect(isReservedCameraKey(" ")).toBe(true);
    expect(isReservedCameraKey("Shift")).toBe(true);
    expect(isReservedCameraKey("g")).toBe(false);
  });

  it("resets key bindings saved before version 2 but keeps the mouse settings", () => {
    const old = {
      rotateButton: "middle",
      invertZoom: true,
      keyBindings: { op_select: "q", op_rotate: "e", op_place: "1" },
    };
    const cfg = parseControlsConfig(JSON.stringify(old));
    expect(cfg.rotateButton).toBe("middle");
    expect(cfg.invertZoom).toBe(true);
    expect(cfg.keyBindings).toEqual(DEFAULT_CONTROLS_CONFIG.keyBindings);
    expect(cfg.bindingsVersion).toBe(CONTROLS_BINDINGS_VERSION);
  });

  it("keeps custom bindings saved at the current version, minus camera keys", () => {
    const saved = {
      bindingsVersion: CONTROLS_BINDINGS_VERSION,
      keyBindings: { toggle_grid: "h", op_select: "w" },
    };
    const cfg = parseControlsConfig(JSON.stringify(saved));
    expect(cfg.keyBindings.toggle_grid).toBe("h");
    expect(cfg.keyBindings.op_select).toBe(DEFAULT_CONTROLS_CONFIG.keyBindings.op_select);
  });
});
