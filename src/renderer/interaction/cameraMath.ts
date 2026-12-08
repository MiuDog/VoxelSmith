import * as THREE from "three";

/** Pure camera helpers for the editor viewport: orbit around a picked point and level WASD movement. */

const UP = new THREE.Vector3(0, 1, 0);

export interface OrbitLimits {
  /** Lowest allowed view pitch in radians (negative = looking down). */
  minPitch: number;
  /** Highest allowed view pitch in radians. */
  maxPitch: number;
  /** Lowest allowed camera height. */
  minY: number;
}

export const DEFAULT_ORBIT_LIMITS: OrbitLimits = {
  minPitch: THREE.MathUtils.degToRad(-88),
  maxPitch: THREE.MathUtils.degToRad(15),
  minY: 1,
};

/**
 * Rotates the camera around `pivot`: first `pitch` around the camera's right
 * axis (positive looks up), then `yaw` around world Y. The pivot keeps its
 * place in the view. Returns null when the move would leave the pitch range
 * or put the camera below `minY`, so the caller can keep the old pose.
 */
export function orbitAroundPivot(
  position: THREE.Vector3,
  quaternion: THREE.Quaternion,
  pivot: THREE.Vector3,
  yaw: number,
  pitch: number,
  limits: OrbitLimits = DEFAULT_ORBIT_LIMITS
): { position: THREE.Vector3; quaternion: THREE.Quaternion } | null {
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion);
  right.y = 0;
  if (right.lengthSq() < 1e-9) right.set(1, 0, 0);
  right.normalize();

  const qPitch = new THREE.Quaternion().setFromAxisAngle(right, pitch);
  const qYaw = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
  const q = qYaw.multiply(qPitch);

  const nextQuat = quaternion.clone().premultiply(q).normalize();
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(nextQuat);
  const viewPitch = Math.asin(THREE.MathUtils.clamp(forward.y, -1, 1));
  if (viewPitch < limits.minPitch || viewPitch > limits.maxPitch) return null;

  const nextPos = position.clone().sub(pivot).applyQuaternion(q).add(pivot);
  if (nextPos.y < limits.minY) return null;

  return { position: nextPos, quaternion: nextQuat };
}

/**
 * Movement direction for the held keys: W/S along the camera's horizontal
 * heading, A/D sideways, space up, shift down. Height never changes from
 * W/A/S/D. Returns a unit vector, or a zero vector when nothing moves.
 */
export function horizontalMove(forward: THREE.Vector3, keys: ReadonlySet<string>): THREE.Vector3 {
  const heading = new THREE.Vector3(forward.x, 0, forward.z);
  if (heading.lengthSq() < 1e-9) heading.set(0, 0, -1);
  heading.normalize();
  const right = new THREE.Vector3().crossVectors(heading, UP).normalize();

  const move = new THREE.Vector3();
  if (keys.has("w")) move.add(heading);
  if (keys.has("s")) move.sub(heading);
  if (keys.has("d")) move.add(right);
  if (keys.has("a")) move.sub(right);
  if (keys.has(" ")) move.y += 1;
  if (keys.has("shift")) move.y -= 1;
  if (move.lengthSq() > 0) move.normalize();
  return move;
}

/** Units per second: faster when the camera is high, within 0.6x to 6x of `base`. */
export function moveSpeedForHeight(height: number, base: number): number {
  return base * THREE.MathUtils.clamp(height / 16, 0.6, 6);
}
