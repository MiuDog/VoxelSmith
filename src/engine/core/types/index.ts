/**
 * Core pure-TypeScript data contracts for VoxelSmith.
 * Zero DOM / Three.js dependencies so all modules in src/engine/ run identically
 * in Web Workers, Node/Vitest, and browser main thread.
 */
export * from "./primitives";
export * from "./document";
export * from "./structures";
export * from "./analysis";
export * from "./voxel";
export * from "./styles";
export * from "./render";
export * from "./plugins";
