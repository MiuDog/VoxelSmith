import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  horizontalMove,
  moveSpeedForHeight,
  orbitAroundPivot,
} from "@/renderer/interaction/cameraMath";
import { cellOnLayer, cellsInRect, rectDims } from "@/renderer/interaction/rectSelection";

const lookingAt = (pos: THREE.Vector3, target: THREE.Vector3) => {
  const cam = new THREE.PerspectiveCamera();
  cam.position.copy(pos);
  cam.lookAt(target);
  return cam.quaternion.clone();
};

describe("orbitAroundPivot", () => {
  it("keeps the distance to the pivot and turns the view with the orbit", () => {
    const pos = new THREE.Vector3(0, 10, 20);
    const pivot = new THREE.Vector3(5, 0, 0);
    const quat = lookingAt(pos, new THREE.Vector3(0, 0, 0));
    const res = orbitAroundPivot(pos, quat, pivot, Math.PI / 2, 0);
    expect(res).not.toBeNull();
    expect(res!.position.distanceTo(pivot)).toBeCloseTo(pos.distanceTo(pivot), 5);
    // The pivot stays at the same spot relative to the camera.
    const before = pivot.clone().sub(pos).applyQuaternion(quat.clone().invert());
    const after = pivot
      .clone()
      .sub(res!.position)
      .applyQuaternion(res!.quaternion.clone().invert());
    expect(after.distanceTo(before)).toBeLessThan(1e-6);
  });

  it("turns the view in place when the pivot is the camera itself", () => {
    const pos = new THREE.Vector3(3, 10, 20);
    const quat = lookingAt(pos, new THREE.Vector3(0, 0, 0));
    const limits = { minPitch: -1.5, maxPitch: 1.5, minY: -Infinity };
    const res = orbitAroundPivot(pos, quat, pos, 0.3, 0.1, limits);
    expect(res).not.toBeNull();
    expect(res!.position.distanceTo(pos)).toBeLessThan(1e-9);
    expect(res!.quaternion.angleTo(quat)).toBeGreaterThan(0.2);
  });

  it("refuses a pitch past the limit", () => {
    const pos = new THREE.Vector3(0, 10, 20);
    const quat = lookingAt(pos, new THREE.Vector3(0, 0, 0));
    expect(orbitAroundPivot(pos, quat, new THREE.Vector3(), 0, -Math.PI)).toBeNull();
  });

  it("refuses to put the camera under the ground", () => {
    const pos = new THREE.Vector3(0, 2, 20);
    const quat = lookingAt(pos, new THREE.Vector3(0, 2, 0));
    // Pitch up around a pivot in front: the camera swings down below y=1.
    expect(orbitAroundPivot(pos, quat, new THREE.Vector3(0, 2, 0), 0, 0.25)).toBeNull();
  });
});

describe("horizontalMove", () => {
  it("stays level even when the camera looks steeply down", () => {
    const forward = new THREE.Vector3(0, -Math.sin(1.4), -Math.cos(1.4));
    const v = horizontalMove(forward, new Set(["w"]));
    expect(v.y).toBe(0);
    expect(v.length()).toBeCloseTo(1, 6);
    expect(v.z).toBeLessThan(0);
  });

  it("moves up with space and down with shift", () => {
    const forward = new THREE.Vector3(0, 0, -1);
    expect(horizontalMove(forward, new Set([" "])).y).toBeCloseTo(1);
    expect(horizontalMove(forward, new Set(["shift"])).y).toBeCloseTo(-1);
    expect(horizontalMove(forward, new Set()).lengthSq()).toBe(0);
  });

  it("scales speed with height inside fixed bounds", () => {
    expect(moveSpeedForHeight(16, 18)).toBeCloseTo(18);
    expect(moveSpeedForHeight(0, 18)).toBeCloseTo(18 * 0.6);
    expect(moveSpeedForHeight(10000, 18)).toBeCloseTo(18 * 6);
  });
});

describe("rect selection", () => {
  it("lists every cell of the rectangle on the anchor layer", () => {
    const cells = cellsInRect({ cx: 2, cy: 1, cz: 0 }, 0, 2);
    expect(cells).toHaveLength(9);
    expect(cells.every((c) => c.cy === 1)).toBe(true);
    expect(rectDims({ cx: 2, cy: 1, cz: 0 }, 0, 1)).toEqual({ w: 3, d: 2 });
  });

  it("caps the rectangle at 32 per side", () => {
    const cells = cellsInRect({ cx: 0, cy: 0, cz: 0 }, 100, 0);
    expect(cells).toHaveLength(32);
    expect(rectDims({ cx: 0, cy: 0, cz: 0 }, 100, 0)).toEqual({ w: 32, d: 1 });
  });

  it("projects the pointer ray onto the layer plane", () => {
    const ray = new THREE.Ray(new THREE.Vector3(13, 20, 1), new THREE.Vector3(0, -1, 0));
    expect(cellOnLayer(ray, 6, 6)).toEqual({ cx: 2, cz: 0 });
    const flat = new THREE.Ray(new THREE.Vector3(0, 20, 0), new THREE.Vector3(1, 0, 0));
    expect(cellOnLayer(flat, 6, 6)).toBeNull();
  });
});
