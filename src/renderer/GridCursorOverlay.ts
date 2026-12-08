import * as THREE from "three";
import { cellKey, CoreBrushType, Facing, getGridStrides, GridConfig, MacroCell, SemanticFace, StairNode, StructureDefinition, StylePaintScope, TownDocument, validatePlacement } from "@/engine";
import { EditorOperation, ToolType } from "@/shared/types/editor";

export interface HoverTarget {
  cx: number;
  cy: number;
  cz: number;
  baseY: number;
  facing?: Facing;
  constraintError?: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  /** Alt held on click: place even when the structure rules say no. */
}

const RECT_PREVIEW_CAPACITY = 32 * 32;
const RECT_OK_PLACE = new THREE.Color(0xffffff);
const RECT_OK_ERASE = new THREE.Color(0xd86b56);
const RECT_SKIP = new THREE.Color(0xef4444);
const RECT_SELECT = new THREE.Color(0x38bdf8);

export interface StyleHoverTarget {
  cx: number;
  cy: number;
  cz: number;
  baseY: number;
  face: SemanticFace;
  cellKey: string;
}

/**
 * Renders VoxelDreamer's crisp 4-corner white L-bracket grid cursor, translucent ghost cell,
 * circular light-blue Stair directional nodes, and instant stone/sandstone placeholder cubes.
 */
export class GridCursorOverlay {
  public readonly group = new THREE.Group();
  private cursorGroup = new THREE.Group();
  private ghostMesh: THREE.Mesh;
  private ghostMat: THREE.MeshBasicMaterial;
  private bracketMat: THREE.LineBasicMaterial;
  private stairNodesGroup = new THREE.Group();
  private placeholderGroup = new THREE.Group();

  private stairNodes: StairNode[] = [];
  private stairDiscs: Array<{ mesh: THREE.Mesh; node: StairNode }> = [];
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private cellSizeXZ = 7;
  private storyHeight = 7;
  private strideXZ = 6;
  private strideY = 6;

  private terrainCursorGroup = new THREE.Group();
  private terrainRingMesh: THREE.Mesh;
  private terrainDiscMesh: THREE.Mesh;
  private terrainDiscMat: THREE.MeshBasicMaterial;
  private terrainRingMat: THREE.MeshBasicMaterial;

  private styleHighlightMesh: THREE.Mesh;
  private styleHighlightMat: THREE.MeshBasicMaterial;
  private selectionGroup = new THREE.Group();
  private boxPreviewMesh: THREE.Mesh;
  private rectPreviewMesh: THREE.InstancedMesh;
  private rectDummy = new THREE.Object3D();

  constructor() {
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    this.ghostMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.ghostMat);
    this.cursorGroup.add(this.ghostMesh);

    this.bracketMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
    });
    this.rebuildBrackets(7);

    this.cursorGroup.visible = false;
    this.group.add(this.cursorGroup);
    this.group.add(this.stairNodesGroup);
    this.group.add(this.placeholderGroup);

    // Terrain brush ring + disc
    this.terrainDiscMat = new THREE.MeshBasicMaterial({
      color: 0x689838,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
    });
    this.terrainDiscMesh = new THREE.Mesh(new THREE.CircleGeometry(1, 40), this.terrainDiscMat);
    this.terrainDiscMesh.rotation.x = -Math.PI / 2;

    this.terrainRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
    });
    this.terrainRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.0, 48), this.terrainRingMat);
    this.terrainRingMesh.rotation.x = -Math.PI / 2;

    this.terrainCursorGroup.add(this.terrainDiscMesh, this.terrainRingMesh);
    this.terrainCursorGroup.visible = false;
    this.group.add(this.terrainCursorGroup);

    this.styleHighlightMat = new THREE.MeshBasicMaterial({
      color: 0xe3b84f,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      depthTest: false,
    });
    this.styleHighlightMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      this.styleHighlightMat
    );
    this.styleHighlightMesh.visible = false;
    this.group.add(this.styleHighlightMesh);

    this.group.add(this.selectionGroup);
    this.boxPreviewMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    );
    this.boxPreviewMesh.visible = false;
    this.group.add(this.boxPreviewMesh);

    this.rectPreviewMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.34, depthWrite: false }),
      RECT_PREVIEW_CAPACITY
    );
    this.rectPreviewMesh.count = 0;
    this.rectPreviewMesh.visible = false;
    this.rectPreviewMesh.frustumCulled = false;
    this.group.add(this.rectPreviewMesh);
  }

  /**
   * Shows one tile per cell of a dragged rectangle: white (place) or red-orange
   * (erase) where the operation applies, bright red where it will be skipped.
   * Returns how many cells will be skipped.
   */
  showRectPreview(
    coords: Array<{ cx: number; cy: number; cz: number }>,
    op: "place" | "erase_block" | "select",
    structure: CoreBrushType | string,
    cells: Record<string, MacroCell>,
    options: {
      ignoreConstraints?: boolean;
      customStructures?: Record<string, StructureDefinition>;
      gridConfig?: GridConfig;
    }
  ): number {
    const doc: TownDocument = {
      id: "rect",
      name: "rect",
      styleId: "none",
      seed: 1,
      gridConfig: options.gridConfig ?? {
        cellSizeXZ: this.cellSizeXZ,
        storyHeight: this.storyHeight,
        overlap: 1,
      },
      cells,
      elements: [],
      customStructures: options.customStructures,
      season: "summer",
      createdAt: 0,
      updatedAt: 0,
    };
    let skipped = 0;
    const n = Math.min(coords.length, RECT_PREVIEW_CAPACITY);
    for (let i = 0; i < n; i++) {
      const c = coords[i];
      const exists = Boolean(cells[cellKey(c.cx, c.cy, c.cz)]);
      const ok =
        op === "select"
          ? true
          : op === "erase_block"
          ? exists
          : !exists &&
            validatePlacement(doc, c.cx, c.cy, c.cz, structure, {
              ignoreConstraints: options.ignoreConstraints,
            }).valid;
      if (!ok) skipped++;
      const tall = (op === "erase_block" || op === "select") && exists;
      const h = tall ? this.storyHeight : 0.5;
      this.rectDummy.position.set(
        c.cx * this.strideXZ + this.cellSizeXZ / 2,
        c.cy * this.strideY + h / 2,
        c.cz * this.strideXZ + this.cellSizeXZ / 2
      );
      this.rectDummy.scale.set(this.cellSizeXZ - 0.3, h, this.cellSizeXZ - 0.3);
      this.rectDummy.updateMatrix();
      this.rectPreviewMesh.setMatrixAt(i, this.rectDummy.matrix);
      this.rectPreviewMesh.setColorAt(
        i,
        ok ? (op === "erase_block" ? RECT_OK_ERASE : op === "select" ? RECT_SELECT : RECT_OK_PLACE) : RECT_SKIP
      );
    }
    this.rectPreviewMesh.count = n;
    this.rectPreviewMesh.instanceMatrix.needsUpdate = true;
    if (this.rectPreviewMesh.instanceColor) this.rectPreviewMesh.instanceColor.needsUpdate = true;
    this.rectPreviewMesh.visible = n > 0;
    return skipped;
  }

  hideRectPreview(): void {
    this.rectPreviewMesh.visible = false;
    this.rectPreviewMesh.count = 0;
  }

  updateSelectionVisuals(
    selectedKeys: string[],
    cells: Record<string, MacroCell>,
    boxAnchor: { cx: number; cy: number; cz: number } | null
  ): void {
    for (let i = this.selectionGroup.children.length - 1; i >= 0; i--) {
      const ch = this.selectionGroup.children[i];
      if (ch instanceof THREE.LineSegments || ch instanceof THREE.Mesh) {
        ch.geometry.dispose();
        (ch.material as THREE.Material).dispose();
      }
      this.selectionGroup.remove(ch);
    }

    for (const k of selectedKeys) {
      const cell = cells[k];
      if (!cell) continue;
      const pos = new THREE.Vector3(
        cell.cx * this.strideXZ + this.cellSizeXZ / 2,
        cell.cy * this.strideY + this.storyHeight / 2,
        cell.cz * this.strideXZ + this.cellSizeXZ / 2
      );
      const boxGeo = new THREE.BoxGeometry(
        this.cellSizeXZ + 0.18,
        this.storyHeight + 0.18,
        this.cellSizeXZ + 0.18
      );
      // Tinted fill drawn on top of the building so the selection reads at a glance.
      const fill = new THREE.Mesh(
        boxGeo,
        new THREE.MeshBasicMaterial({
          color: 0x0ea5e9,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          depthTest: false,
        })
      );
      fill.position.copy(pos);
      fill.renderOrder = 998;
      this.selectionGroup.add(fill);
      // Bright outline, always visible (also through walls).
      const edges = new THREE.EdgesGeometry(boxGeo);
      const wire = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 1, depthTest: false })
      );
      wire.position.copy(pos);
      wire.renderOrder = 999;
      this.selectionGroup.add(wire);
    }

    if (!boxAnchor) {
      this.boxPreviewMesh.visible = false;
    }
  }

  setGridConfig(cfg: GridConfig): void {
    const strides = getGridStrides(cfg);
    if (
      this.cellSizeXZ !== strides.cellSizeXZ ||
      this.storyHeight !== strides.storyHeight ||
      this.strideXZ !== strides.strideXZ ||
      this.strideY !== strides.strideY
    ) {
      this.cellSizeXZ = strides.cellSizeXZ;
      this.storyHeight = strides.storyHeight;
      this.strideXZ = strides.strideXZ;
      this.strideY = strides.strideY;
      this.rebuildBrackets(strides.cellSizeXZ);
    }
  }

  private rebuildBrackets(size: number): void {
    // Remove old line segments
    for (let i = this.cursorGroup.children.length - 1; i >= 0; i--) {
      const ch = this.cursorGroup.children[i];
      if (ch instanceof THREE.Line) {
        ch.geometry.dispose();
        this.cursorGroup.remove(ch);
      }
    }

    const s = size;
    const arm = Math.min(1.6, s * 0.24);
    const y = 0.06;
    const corners: Array<[number, number, number, number]> = [
      [0, 0, 1, 1],
      [s, 0, -1, 1],
      [0, s, 1, -1],
      [s, s, -1, -1],
    ];
    for (const [cx, cz, dx, dz] of corners) {
      const pts = [
        new THREE.Vector3(cx + dx * arm, y, cz),
        new THREE.Vector3(cx, y, cz),
        new THREE.Vector3(cx, y, cz + dz * arm),
      ];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      this.cursorGroup.add(new THREE.Line(geo, this.bracketMat));
    }

    this.ghostMesh.scale.set(s, 0.28, s);
    this.ghostMesh.position.set(s / 2, 0.14, s / 2);
  }

  updateStairNodes(nodes: StairNode[], visible: boolean): void {
    this.stairNodes = nodes;
    for (const { mesh } of this.stairDiscs) {
      for (const ch of mesh.children) {
        if (ch instanceof THREE.Mesh) {
          ch.geometry.dispose();
          (ch.material as THREE.Material).dispose();
        }
      }
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      this.stairNodesGroup.remove(mesh);
    }
    this.stairDiscs = [];
    this.stairNodesGroup.visible = visible;
    if (!visible) return;

    for (const node of nodes) {
      const geo = new THREE.CircleGeometry(1.45, 28);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd8eefc,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthTest: false,
      });
      const disc = new THREE.Mesh(geo, mat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(
        node.cx * this.strideXZ + this.cellSizeXZ / 2,
        node.cy * this.strideY + 0.14,
        node.cz * this.strideXZ + this.cellSizeXZ / 2
      );
      const ringGeo = new THREE.RingGeometry(1.32, 1.54, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthTest: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      disc.add(ring);
      this.stairNodesGroup.add(disc);
      this.stairDiscs.push({ mesh: disc, node });
    }
  }

  /**
   * Resolves hovered grid cell for the active operation / tool.
   */
  resolveOperationHover(
    ndc: THREE.Vector2,
    camera: THREE.Camera,
    operation: EditorOperation,
    selectedStructure: CoreBrushType | string,
    cells: Record<string, MacroCell>,
    moveSourceKey: string | null,
    options?: {
      boxAnchor?: { cx: number; cy: number; cz: number } | null;
      ignoreConstraints?: boolean;
      customStructures?: Record<string, StructureDefinition>;
      gridConfig?: GridConfig;
    }
  ): HoverTarget | null {
    this.raycaster.setFromCamera(ndc, camera);

    if (operation === "place" && selectedStructure === "stair") {
      if (this.stairDiscs.length === 0) {
        this.cursorGroup.visible = false;
        return null;
      }
      const hits = this.raycaster.intersectObjects(
        this.stairDiscs.map((d) => d.mesh),
        false
      );
      for (const d of this.stairDiscs) {
        (d.mesh.material as THREE.MeshBasicMaterial).opacity = 0.65;
        d.mesh.scale.setScalar(1);
      }
      if (hits.length > 0) {
        const hitMesh = hits[0].object as THREE.Mesh;
        const found = this.stairDiscs.find((d) => d.mesh === hitMesh);
        if (found) {
          (hitMesh.material as THREE.MeshBasicMaterial).opacity = 0.96;
          hitMesh.scale.setScalar(1.14);
          this.setCursorVisual(
            found.node.cx,
            found.node.cy,
            found.node.cz,
            0,
            0xc8ecff,
            0.3
          );
          return {
            cx: found.node.cx,
            cy: found.node.cy,
            cz: found.node.cz,
            baseY: 0,
            facing: found.node.facing,
          };
        }
      }
      this.cursorGroup.visible = false;
      return null;
    }

    // Raycast against existing macro-cell bounding boxes first
    const ray = this.raycaster.ray;
    let bestT = Infinity;
    let bestCell: MacroCell | null = null;
    const bestNormal = new THREE.Vector3(0, 1, 0);
    const hitPoint = new THREE.Vector3();

    for (const cell of Object.values(cells)) {
      const minX = cell.cx * this.strideXZ;
      const minY = cell.cy * this.strideY;
      const minZ = cell.cz * this.strideXZ;
      const box = new THREE.Box3(
        new THREE.Vector3(minX, minY, minZ),
        new THREE.Vector3(
          minX + this.cellSizeXZ,
          minY + this.storyHeight,
          minZ + this.cellSizeXZ
        )
      );
      if (ray.intersectBox(box, hitPoint)) {
        const dist = ray.origin.distanceTo(hitPoint);
        if (dist < bestT) {
          bestT = dist;
          bestCell = cell;
          const eps = 0.05;
          if (Math.abs(hitPoint.y - box.max.y) < eps) bestNormal.set(0, 1, 0);
          else if (Math.abs(hitPoint.y - box.min.y) < eps) bestNormal.set(0, -1, 0);
          else if (Math.abs(hitPoint.x - box.max.x) < eps) bestNormal.set(1, 0, 0);
          else if (Math.abs(hitPoint.x - box.min.x) < eps) bestNormal.set(-1, 0, 0);
          else if (Math.abs(hitPoint.z - box.max.z) < eps) bestNormal.set(0, 0, 1);
          else bestNormal.set(0, 0, -1);
        }
      }
    }

    if (operation === "erase_block" || operation === "select" || operation === "rotate") {
      if (!bestCell) {
        this.cursorGroup.visible = false;
        this.boxPreviewMesh.visible = false;
        return null;
      }
      const color = operation === "erase_block" ? 0xd86b56 : 0x38bdf8;
      this.setCursorVisual(bestCell.cx, bestCell.cy, bestCell.cz, 0, color, 0.34, true);
      return { cx: bestCell.cx, cy: bestCell.cy, cz: bestCell.cz, baseY: 0 };
    }

    if (operation === "move" && !moveSourceKey) {
      if (!bestCell) {
        this.cursorGroup.visible = false;
        return null;
      }
      this.setCursorVisual(bestCell.cx, bestCell.cy, bestCell.cz, 0, 0x38bdf8, 0.32, true);
      return { cx: bestCell.cx, cy: bestCell.cy, cz: bestCell.cz, baseY: 0 };
    }

    const resolveTarget = (tx: number, ty: number, tz: number): HoverTarget => {
      if (operation === "box_select" && options?.boxAnchor) {
        const a = options.boxAnchor;
        const minX = Math.min(a.cx, tx) * this.strideXZ;
        const minY = Math.min(a.cy, ty) * this.strideY;
        const minZ = Math.min(a.cz, tz) * this.strideXZ;
        const maxX = Math.max(a.cx, tx) * this.strideXZ + this.cellSizeXZ;
        const maxY = Math.max(a.cy, ty) * this.strideY + this.storyHeight;
        const maxZ = Math.max(a.cz, tz) * this.strideXZ + this.cellSizeXZ;
        this.boxPreviewMesh.scale.set(maxX - minX, maxY - minY, maxZ - minZ);
        this.boxPreviewMesh.position.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
        this.boxPreviewMesh.visible = true;
      } else {
        this.boxPreviewMesh.visible = false;
      }

      if (operation === "place" && !options?.ignoreConstraints) {
        const fakeDoc: TownDocument = {
          id: "hover",
          name: "hover",
          styleId: "none",
          seed: 1,
          gridConfig: options?.gridConfig ?? {
            cellSizeXZ: this.cellSizeXZ,
            storyHeight: this.storyHeight,
            overlap: 1,
          },
          cells,
          elements: [],
          customStructures: options?.customStructures,
          season: "summer",
          createdAt: 0,
          updatedAt: 0,
        };
        const check = validatePlacement(fakeDoc, tx, ty, tz, selectedStructure);
        if (!check.valid) {
          this.setCursorVisual(tx, ty, tz, 0, 0xef4444, 0.34, true);
          return { cx: tx, cy: ty, cz: tz, baseY: 0, constraintError: check.reasons[0] };
        }
      }

      const color =
        operation === "move" || operation === "box_select"
          ? 0x38bdf8
          : operation === "generate_cluster"
            ? 0xa855f7
            : 0xffffff;
      this.setCursorVisual(tx, ty, tz, 0, color, 0.22);
      return { cx: tx, cy: ty, cz: tz, baseY: 0 };
    };

    if (bestCell) {
      if (operation === "box_select") {
        return resolveTarget(bestCell.cx, bestCell.cy, bestCell.cz);
      }
      const nx = bestCell.cx + Math.round(bestNormal.x);
      const ny = Math.max(0, bestCell.cy + Math.round(bestNormal.y));
      const nz = bestCell.cz + Math.round(bestNormal.z);
      return resolveTarget(nx, ny, nz);
    }

    const groundHit = new THREE.Vector3();
    if (!ray.intersectPlane(this.groundPlane, groundHit)) {
      this.cursorGroup.visible = false;
      this.boxPreviewMesh.visible = false;
      return null;
    }

    const cx = Math.floor(groundHit.x / this.strideXZ);
    const cz = Math.floor(groundHit.z / this.strideXZ);
    return resolveTarget(cx, 0, cz);
  }

  resolveHover(
    ndc: THREE.Vector2,
    camera: THREE.Camera,
    tool: ToolType,
    cells: Record<string, MacroCell>
  ): HoverTarget | null {
    return this.resolveOperationHover(
      ndc,
      camera,
      tool === "erase" ? "erase_block" : "place",
      tool === "erase" ? "building" : tool,
      cells,
      null
    );
  }

  private setCursorVisual(
    cx: number,
    cy: number,
    cz: number,
    baseY: number,
    colorHex: number,
    opacity: number,
    tallBox = false
  ): void {
    this.cursorGroup.visible = true;
    this.cursorGroup.position.set(
      cx * this.strideXZ,
      baseY + cy * this.strideY,
      cz * this.strideXZ
    );
    this.ghostMat.color.setHex(colorHex);
    this.ghostMat.opacity = opacity;
    this.bracketMat.color.setHex(colorHex);
    if (tallBox) {
      this.ghostMesh.scale.set(this.cellSizeXZ, this.storyHeight, this.cellSizeXZ);
      this.ghostMesh.position.set(
        this.cellSizeXZ / 2,
        this.storyHeight / 2,
        this.cellSizeXZ / 2
      );
    } else {
      this.ghostMesh.scale.set(this.cellSizeXZ, 0.28, this.cellSizeXZ);
      this.ghostMesh.position.set(this.cellSizeXZ / 2, 0.14, this.cellSizeXZ / 2);
    }
  }

  hideCursor(): void {
    this.cursorGroup.visible = false;
    this.hideTerrainCursor();
    this.hideStyleCursor();
  }

  hideStyleCursor(): void {
    this.styleHighlightMesh.visible = false;
  }

  resolveStyleHover(
    ndc: THREE.Vector2,
    camera: THREE.Camera,
    cells: Record<string, MacroCell>,
    buildingMesh: THREE.Mesh | null,
    scope: StylePaintScope,
    highlightHex = 0xe3b84f
  ): StyleHoverTarget | null {
    if (!buildingMesh || Object.keys(cells).length === 0) {
      this.hideStyleCursor();
      return null;
    }

    this.raycaster.setFromCamera(ndc, camera);
    const hits = this.raycaster.intersectObject(buildingMesh, false);
    const hit = hits[0];
    const hitFace = hit?.face;
    if (!hit || !hitFace) {
      this.hideStyleCursor();
      return null;
    }

    const normal = hitFace.normal.clone();
    const inward = hit.point.clone().addScaledVector(normal, -0.25);

    const vx = Math.floor(inward.x);
    const vy = Math.floor(inward.y);
    const vz = Math.floor(inward.z);

    let cx = Math.floor(vx / this.strideXZ);
    let cz = Math.floor(vz / this.strideXZ);
    let cy = Math.max(0, Math.floor(vy / this.strideY));

    const findOwningCell = (): MacroCell | undefined => {
      const direct = cells[cellKey(cx, cy, cz)];
      if (direct) return direct;
      const below = cells[cellKey(cx, Math.max(0, cy - 1), cz)];
      if (below) return below;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const n0 = cells[cellKey(cx + dx, cy, cz + dz)];
        if (n0) return n0;
        const n1 = cells[cellKey(cx + dx, Math.max(0, cy - 1), cz + dz)];
        if (n1) return n1;
      }
      return undefined;
    };

    const owner = findOwningCell();
    if (!owner) {
      this.hideStyleCursor();
      return null;
    }

    cx = owner.cx;
    cy = owner.cy;
    cz = owner.cz;
    const ownerKey = cellKey(cx, cy, cz);

    let face: SemanticFace = "top";
    if (Math.abs(normal.y) >= 0.6) {
      face = normal.y > 0 ? "top" : "bottom";
    } else if (Math.abs(normal.x) >= Math.abs(normal.z)) {
      face = normal.x > 0 ? "east" : "west";
    } else {
      face = normal.z > 0 ? "south" : "north";
    }

    if (vy >= (cy + 1) * this.strideY + 1) {
      face = "top";
    }

    const minX = cx * this.strideXZ;
    const minY = cy * this.strideY;
    const minZ = cz * this.strideXZ;

    this.styleHighlightMat.color.setHex(highlightHex);
    this.styleHighlightMesh.visible = true;
    if (scope === "volume") {
      this.styleHighlightMesh.scale.set(
        this.cellSizeXZ + 0.16,
        this.storyHeight + 0.16,
        this.cellSizeXZ + 0.16
      );
      this.styleHighlightMesh.position.set(
        minX + this.cellSizeXZ / 2,
        minY + this.storyHeight / 2,
        minZ + this.cellSizeXZ / 2
      );
    } else {
      const t = 0.25;
      switch (face) {
        case "top":
          this.styleHighlightMesh.scale.set(this.cellSizeXZ + 0.2, t, this.cellSizeXZ + 0.2);
          this.styleHighlightMesh.position.set(
            minX + this.cellSizeXZ / 2,
            minY + this.storyHeight + 0.1,
            minZ + this.cellSizeXZ / 2
          );
          break;
        case "bottom":
          this.styleHighlightMesh.scale.set(this.cellSizeXZ + 0.2, t, this.cellSizeXZ + 0.2);
          this.styleHighlightMesh.position.set(
            minX + this.cellSizeXZ / 2,
            minY + 0.1,
            minZ + this.cellSizeXZ / 2
          );
          break;
        case "north":
          this.styleHighlightMesh.scale.set(this.cellSizeXZ + 0.16, this.storyHeight, t);
          this.styleHighlightMesh.position.set(
            minX + this.cellSizeXZ / 2,
            minY + this.storyHeight / 2,
            minZ - 0.05
          );
          break;
        case "south":
          this.styleHighlightMesh.scale.set(this.cellSizeXZ + 0.16, this.storyHeight, t);
          this.styleHighlightMesh.position.set(
            minX + this.cellSizeXZ / 2,
            minY + this.storyHeight / 2,
            minZ + this.cellSizeXZ + 0.05
          );
          break;
        case "west":
          this.styleHighlightMesh.scale.set(t, this.storyHeight, this.cellSizeXZ + 0.16);
          this.styleHighlightMesh.position.set(
            minX - 0.05,
            minY + this.storyHeight / 2,
            minZ + this.cellSizeXZ / 2
          );
          break;
        case "east":
          this.styleHighlightMesh.scale.set(t, this.storyHeight, this.cellSizeXZ + 0.16);
          this.styleHighlightMesh.position.set(
            minX + this.cellSizeXZ + 0.05,
            minY + this.storyHeight / 2,
            minZ + this.cellSizeXZ / 2
          );
          break;
      }
    }

    return { cx, cy, cz, baseY: 0, face, cellKey: ownerKey };
  }

  showTerrainCursor(wx: number, wy: number, wz: number, radius: number, colorHex: number): void {
    this.terrainCursorGroup.visible = true;
    this.terrainCursorGroup.position.set(wx, wy + 0.08, wz);
    this.terrainCursorGroup.scale.set(radius, 1, radius);
    this.terrainDiscMat.color.setHex(colorHex);
    this.terrainRingMat.color.setHex(colorHex);
  }

  hideTerrainCursor(): void {
    this.terrainCursorGroup.visible = false;
  }

  /**
   * Immediately spawns an animated scale-pop placeholder cube on click.
   */
  spawnPlaceholder(cx: number, cy: number, cz: number, styleId: string, baseY = 0): void {
    const color =
      styleId === "desert"
        ? 0xd8c492
        : styleId === "rustic"
        ? 0xa87c52
        : styleId === "castle"
        ? 0x6a7068
        : styleId === "none"
        ? 0xd9d9d6
        : 0x8a8985;
    const geo = new THREE.BoxGeometry(
      this.cellSizeXZ,
      this.storyHeight,
      this.cellSizeXZ
    );
    const mat = new THREE.MeshLambertMaterial({
      color,
      transparent: true,
      opacity: 0.92,
    });
    const cube = new THREE.Mesh(geo, mat);
    cube.position.set(
      cx * this.strideXZ + this.cellSizeXZ / 2,
      baseY + cy * this.strideY + this.storyHeight / 2,
      cz * this.strideXZ + this.cellSizeXZ / 2
    );
    cube.scale.setScalar(0.68);
    cube.userData.spawnTime = performance.now();
    this.placeholderGroup.add(cube);
  }

  updateAnimations(nowMs: number): void {
    for (const ch of this.placeholderGroup.children) {
      const t0 = ch.userData.spawnTime as number | undefined;
      if (t0 === undefined) continue;
      const t = Math.min(1, (nowMs - t0) / 180);
      const ease = 1 - Math.pow(1 - t, 3);
      const s = 0.68 + 0.32 * ease + Math.sin(t * Math.PI) * 0.05 * (1 - t);
      ch.scale.setScalar(s);
    }
  }

  clearPlaceholders(): void {
    while (this.placeholderGroup.children.length > 0) {
      const ch = this.placeholderGroup.children[0] as THREE.Mesh;
      ch.geometry.dispose();
      (ch.material as THREE.Material).dispose();
      this.placeholderGroup.remove(ch);
    }
  }

  dispose(): void {
    this.clearPlaceholders();
    this.updateStairNodes([], false);
    this.ghostMesh.geometry.dispose();
    this.ghostMat.dispose();
    this.bracketMat.dispose();
    this.terrainDiscMesh.geometry.dispose();
    this.terrainDiscMat.dispose();
    this.terrainRingMesh.geometry.dispose();
    this.terrainRingMat.dispose();
    this.styleHighlightMesh.geometry.dispose();
    this.styleHighlightMat.dispose();
    this.rectPreviewMesh.geometry.dispose();
    (this.rectPreviewMesh.material as THREE.Material).dispose();
  }
}
