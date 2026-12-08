import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { BakeResult, buildProceduralAtlas, CoreBrushType, GridConfig, MacroCell, MeshData, SeasonMode, StairNode, StructureDefinition } from "@/engine";
import {
  ControlsConfig,
  DEFAULT_CONTROLS_CONFIG,
} from "@/shared/settings/controlsConfig";
import { CameraProjection, CameraViewPreset, EditorOperation, StyleBrushSettings, ToolType, ViewportCursorInfo, ViewportShading } from "@/shared/types/editor";
import { GridCursorOverlay, HoverTarget, StyleHoverTarget } from "./GridCursorOverlay";
import { horizontalMove, moveSpeedForHeight, orbitAroundPivot } from "./interaction/cameraMath";
import { CellCoord, cellOnLayer, cellsInRect, rectDims } from "./interaction/rectSelection";
import { MeadowGroundSystem } from "./MeadowGroundSystem";
import { createVoxelMaterial } from "./shaders/voxelShader";

export interface ViewportCallbacks {
  onOperationClick?: (target: HoverTarget) => void;
  onEraseFace?: (target: StyleHoverTarget) => void;
  /** Paint bucket: a click anywhere restyles every building. */
  onPaintBucket?: () => void;
  onStylePaint?: (target: StyleHoverTarget) => void;
  onStrokeStart?: () => void;
  onStrokeEnd?: () => void;
  onCursorMove?: (info: ViewportCursorInfo | null) => void;
  /** Live rectangle size while dragging with Place / Erase; null when it ends. */
  onRectPreview?: (info: RectPreviewInfo | null) => void;
  /** A dragged rectangle was released: apply `op` to every cell as one undo step. */
  onRectCommit?: (op: RectOperation, cells: CellCoord[], ignoreConstraints: boolean) => void;
  /** Select tool: a box was dragged; select every cell in these columns (all heights). */
  onRectSelect?: (columns: CellCoord[], additive: boolean) => void;
  /** Select tool: the selection was dragged by (dx, dz) cells. */
  onMoveSelection?: (dx: number, dz: number) => void;
}

export type RectOperation = "place" | "erase_block";

export type DragOperation = RectOperation | "select" | "move";

export interface RectPreviewInfo {
  op: DragOperation;
  w: number;
  d: number;
  count: number;
  /** Cells the operation will skip (occupied, empty or against the rules). */
  skipped: number;
}

const MOVE_KEYS = new Set(["w", "a", "s", "d", " "]);

/** Radians of view turn per pixel of right-drag. */
const LOOK_SENSITIVITY = 0.0045;
const LOOK_LIMITS = {
  minPitch: THREE.MathUtils.degToRad(-88),
  maxPitch: THREE.MathUtils.degToRad(88),
  minY: -Infinity,
};

/**
 * Full Three.js WebGL2 viewport matching VoxelDreamer's camera, OrbitControls,
 * pastoral meadow, custom dual-lightmap voxel shader, and adaptive DPR.
 */
export class VoxelViewportEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private perspCamera: THREE.PerspectiveCamera;
  private orthoCamera: THREE.OrthographicCamera;
  private camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  private projection: CameraProjection = "perspective";
  private controls: OrbitControls;

  private meadow: MeadowGroundSystem;
  private cursor: GridCursorOverlay;
  private gridHelper: THREE.GridHelper;

  private albedoTex: THREE.DataTexture;
  private lightmapTex: THREE.DataTexture;
  private voxelMaterial: THREE.ShaderMaterial;
  private buildingMesh: THREE.Mesh | null = null;

  private rafId = 0;
  private startTime = performance.now();
  private lastFrameTime = performance.now();
  private transitionStart = 0;
  private isTransitioning = false;
  private pressedKeys = new Set<string>();
  private buttonsDown = 0;
  /** Pointer whose rectangle was cancelled: its release must not act as a click. */
  private suppressClickPointerId: number | null = null;
  private altHeld = false;
  private orbit: {
    pointerId: number;
    button: number;
    pivot: THREE.Vector3;
    lastX: number;
    lastY: number;
    /** Distance kept between the camera and the OrbitControls target, so zoom keeps working. */
    targetDist: number;
  } | null = null;
  private rectDrag: {
    op: DragOperation;
    anchor: HoverTarget;
    planeY: number;
    cells: CellCoord[];
    active: boolean;
    pointerId: number;
    ignoreConstraints: boolean;
    additive: boolean;
    /** Move drag: current offset of the selection in cells. */
    offset?: { dx: number; dz: number };
  } | null = null;

  private currentDpr = 1.5;
  private frameCounter = 0;
  private fpsCheckStart = performance.now();

  private activeOperation: EditorOperation = "place";
  private selectedStructure: CoreBrushType | string = "building";
  private moveSourceKey: string | null = null;
  private selectedCellKeys: string[] = [];
  private boxSelectAnchor: { cx: number; cy: number; cz: number } | null = null;
  private ignoreConstraints = false;
  private customStructures?: Record<string, StructureDefinition>;
  private gridConfig: GridConfig = { cellSizeXZ: 7, storyHeight: 7, overlap: 1 };
  private activeCells: Record<string, MacroCell> = {};
  private styleBrush: StyleBrushSettings = {
    styleId: "medieval",
    paletteId: "woodland",
    scope: "volume",
  };
  private isToolDragging = false;
  private lastPaintedTargetKey: string | null = null;
  private lastHover: HoverTarget | null = null;
  private controlsConfig: ControlsConfig = DEFAULT_CONTROLS_CONFIG;
  private burstParticles: Array<{
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
  }> = [];
  private burstGroup = new THREE.Group();
  private burstGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
  private pointerDownPos = new THREE.Vector2();
  private pointerNdc = new THREE.Vector2();
  private pointerInside = false;
  private callbacks: ViewportCallbacks;
  private interactive = true;

  // Reframe tween state
  private reframeAnim: {
    startTime: number;
    fromPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toPos: THREE.Vector3;
    toTarget: THREE.Vector3;
  } | null = null;

  constructor(
    container: HTMLElement,
    options: { interactive?: boolean; callbacks?: ViewportCallbacks } = {}
  ) {
    this.container = container;
    this.interactive = options.interactive ?? true;
    this.callbacks = options.callbacks ?? {};

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#d8dde0");

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;

    this.perspCamera = new THREE.PerspectiveCamera(35, aspect, 0.1, 4000);
    this.perspCamera.position.set(24, 18, 26);

    const orthoHalfH = 22;
    this.orthoCamera = new THREE.OrthographicCamera(
      -orthoHalfH * aspect,
      orthoHalfH * aspect,
      orthoHalfH,
      -orthoHalfH,
      -2000,
      4000
    );
    this.orthoCamera.position.copy(this.perspCamera.position);
    this.camera = this.perspCamera;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    this.currentDpr = Math.min(2, window.devicePixelRatio || 1.5);
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.zoomToCursor = true;
    this.controls.screenSpacePanning = false;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 1200;
    // In the editor the view is turned by moveOrbit; keep OrbitControls from clamping it.
    this.controls.minPolarAngle = this.interactive ? 0.01 : 0;
    this.controls.maxPolarAngle = this.interactive ? Math.PI - 0.01 : 0.485 * Math.PI;
    this.controls.mouseButtons = {
      LEFT: null as unknown as THREE.MOUSE,
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.controls.target.set(3.5, 3, 3.5);
    this.controls.update();

    // Warm pastoral ambient & sun lighting for meadow instanced grass
    const hemi = new THREE.HemisphereLight(0xcfe0f5, 0x4d6b30, 1.15);
    const dir = new THREE.DirectionalLight(0xffe3bb, 1.15);
    dir.position.set(30, 28, 24);
    this.scene.add(hemi, dir);

    this.meadow = new MeadowGroundSystem();
    this.scene.add(this.meadow.group);

    this.cursor = new GridCursorOverlay();
    this.cursor.group.visible = this.interactive;
    this.scene.add(this.cursor.group);

    this.gridHelper = new THREE.GridHelper(240, 40, 0x64748b, 0x475569);
    this.gridHelper.position.y = 0.02;
    (this.gridHelper.material as THREE.Material).transparent = true;
    (this.gridHelper.material as THREE.Material).opacity = 0.28;
    this.scene.add(this.gridHelper);
    this.scene.add(this.burstGroup);

    // Build crisp nearest-filtered procedural albedo texture
    const atlas = buildProceduralAtlas();
    this.albedoTex = new THREE.DataTexture(
      atlas.rgba,
      atlas.width,
      atlas.height,
      THREE.RGBAFormat
    );
    this.albedoTex.magFilter = THREE.NearestFilter;
    this.albedoTex.minFilter = THREE.NearestFilter;
    this.albedoTex.flipY = true;
    this.albedoTex.needsUpdate = true;

    this.lightmapTex = new THREE.DataTexture(
      new Uint8Array([255, 255, 255, 255]),
      1,
      1,
      THREE.RGBAFormat
    );
    this.lightmapTex.needsUpdate = true;

    this.voxelMaterial = createVoxelMaterial(this.albedoTex, this.lightmapTex);

    this.bindEvents();
    this.animate();
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener("pointermove", this.handlePointerMove);
    dom.addEventListener("pointerdown", this.handlePointerDown);
    dom.addEventListener("pointerup", this.handlePointerUp);
    dom.addEventListener("pointercancel", this.handlePointerCancel);
    dom.addEventListener("pointerleave", this.handlePointerLeave);
    dom.addEventListener("contextmenu", this.handleContextMenu);
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleWindowBlur);
  }

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private static isEditableTarget(target: EventTarget | null): boolean {
    return (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    );
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.interactive || VoxelViewportEngine.isEditableTarget(e.target)) return;
    const key = e.key.toLowerCase();
    const mod = e.ctrlKey || e.metaKey || e.altKey;
    if (!mod && MOVE_KEYS.has(key)) {
      // Keep space from scrolling the page or pressing a focused toolbar button.
      e.preventDefault();
    }
    if (key === "escape" && this.rectDrag) {
      this.cancelRectDrag();
    }
    this.pressedKeys.add(key);
    if (key === "shift") this.updateShiftPan(true);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const key = e.key.toLowerCase();
    if (key === " " && !VoxelViewportEngine.isEditableTarget(e.target)) e.preventDefault();
    this.pressedKeys.delete(key);
    if (key === "shift") this.updateShiftPan(false);
  };

  private handleWindowBlur = (): void => {
    this.pressedKeys.clear();
    this.buttonsDown = 0;
    this.updateShiftPan(false);
  };

  /** Shift + right-drag pans when the right button rotates (VoxelSmith preset). */
  private updateShiftPan(shift: boolean): void {
    if (!this.interactive) return;
    if (
      this.controlsConfig.rotateButton === "right" &&
      this.controlsConfig.panBinding === "middle_or_shift_right" &&
      !this.orbit
    ) {
      this.controls.mouseButtons.RIGHT = shift
        ? THREE.MOUSE.PAN
        : (null as unknown as THREE.MOUSE);
    }
  }

  private rotateButtonIndex(): number {
    const b = this.controlsConfig.rotateButton;
    return b === "left" ? 0 : b === "middle" ? 1 : 2;
  }

  private updateNdc(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private styleTargetKey(t: StyleHoverTarget): string {
    return this.styleBrush.scope === "surface"
      ? `${t.cellKey}:${t.face}`
      : t.cellKey;
  }

  private strides(): { xz: number; y: number } {
    const overlap = this.gridConfig.overlap ?? 1;
    return {
      xz: this.gridConfig.cellSizeXZ - overlap,
      y: this.gridConfig.storyHeight - overlap,
    };
  }

  private resolveHover(ignoreConstraints = this.ignoreConstraints || this.altHeld): HoverTarget | null {
    return this.cursor.resolveOperationHover(
      this.pointerNdc,
      this.camera,
      this.activeOperation,
      this.selectedStructure,
      this.activeCells,
      this.moveSourceKey,
      {
        boxAnchor: this.boxSelectAnchor,
        ignoreConstraints,
        customStructures: this.customStructures,
        gridConfig: this.gridConfig,
      }
    );
  }

  // ---------------------------------------------------------------- orbit

  /**
   * Right-drag turns the view in place around the camera itself (like looking
   * around in Minecraft): the same sensitivity at any distance, independent of
   * what is under the mouse.
   */
  private startOrbit(e: PointerEvent): void {
    this.orbit = {
      pointerId: e.pointerId,
      button: e.button,
      pivot: this.camera.position.clone(),
      lastX: e.clientX,
      lastY: e.clientY,
      targetDist: this.camera.position.distanceTo(this.controls.target),
    };
    this.reframeAnim = null;
    this.renderer.domElement.setPointerCapture?.(e.pointerId);
  }

  private moveOrbit(e: PointerEvent): void {
    const o = this.orbit;
    if (!o) return;
    const dx = e.clientX - o.lastX;
    const dy = e.clientY - o.lastY;
    o.lastX = e.clientX;
    o.lastY = e.clientY;
    const k = LOOK_SENSITIVITY * (this.controlsConfig.lookSensitivity || 1);
    const yaw = -dx * k;
    const pitch = -dy * k;
    const pos = this.camera.position;
    const quat = this.camera.quaternion;
    const res =
      orbitAroundPivot(pos, quat, pos, yaw, pitch, LOOK_LIMITS) ??
      orbitAroundPivot(pos, quat, pos, yaw, 0, LOOK_LIMITS);
    if (!res) return;
    this.camera.quaternion.copy(res.quaternion);
    this.syncTargetToView(o.targetDist);
  }

  /** Puts the OrbitControls target straight ahead so zoom and pan keep working without a jump. */
  private syncTargetToView(distance: number): void {
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const dist = Math.max(this.controls.minDistance, distance);
    this.controls.target.copy(this.camera.position).addScaledVector(forward, dist);
  }

  private endOrbit(): void {
    if (!this.orbit) return;
    this.renderer.domElement.releasePointerCapture?.(this.orbit.pointerId);
    this.orbit = null;
    this.updateShiftPan(this.pressedKeys.has("shift"));
  }

  // ------------------------------------------------------------ rect drag

  private canRectDrag(): boolean {
    return (
      this.controlsConfig.rotateButton !== "left" &&
      (this.activeOperation === "erase_block" ||
        this.activeOperation === "select" ||
        (this.activeOperation === "place" && this.selectedStructure !== "stair"))
    );
  }

  /** The ground cell under the cursor, for drags that start on empty ground. */
  private groundCellUnderCursor(): CellCoord | null {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(this.pointerNdc, this.camera);
    const col = cellOnLayer(raycaster.ray, 0, this.strides().xz);
    return col ? { cx: col.cx, cy: 0, cz: col.cz } : null;
  }

  private selectedCoords(): CellCoord[] {
    return this.selectedCellKeys.map((k) => {
      const [cx, cy, cz] = k.split(",").map(Number);
      return { cx, cy, cz };
    });
  }

  private updateRectDrag(): void {
    const r = this.rectDrag;
    if (!r) return;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(this.pointerNdc, this.camera);
    const col = cellOnLayer(raycaster.ray, r.planeY, this.strides().xz);
    if (!col) return;
    if (r.op === "move") {
      const dx = col.cx - r.anchor.cx;
      const dz = col.cz - r.anchor.cz;
      r.offset = { dx, dz };
      const moved = this.selectedCoords().map((c) => ({ cx: c.cx + dx, cy: c.cy, cz: c.cz + dz }));
      this.cursor.showRectPreview(moved, "select", this.selectedStructure, this.activeCells, {});
      this.callbacks.onRectPreview?.({ op: "move", w: dx, d: dz, count: moved.length, skipped: 0 });
      return;
    }
    r.cells = cellsInRect(r.anchor, col.cx, col.cz);
    const dims = rectDims(r.anchor, col.cx, col.cz);
    const skipped = this.cursor.showRectPreview(r.cells, r.op, this.selectedStructure, this.activeCells, {
      ignoreConstraints: r.ignoreConstraints,
      customStructures: this.customStructures,
      gridConfig: this.gridConfig,
    });
    this.callbacks.onRectPreview?.({ op: r.op, w: dims.w, d: dims.d, count: r.cells.length, skipped });
  }

  private cancelRectDrag(): void {
    if (!this.rectDrag) return;
    this.suppressClickPointerId = this.rectDrag.pointerId;
    this.renderer.domElement.releasePointerCapture?.(this.rectDrag.pointerId);
    this.rectDrag = null;
    this.cursor.hideRectPreview();
    this.callbacks.onRectPreview?.(null);
  }

  // -------------------------------------------------------------- pointer

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.interactive) return;
    this.buttonsDown = e.buttons;
    this.altHeld = e.altKey;
    this.pointerInside = true;
    this.updateNdc(e);

    if (this.orbit && e.pointerId === this.orbit.pointerId) {
      this.moveOrbit(e);
      return;
    }

    if (this.rectDrag) {
      if (e.pointerId !== this.rectDrag.pointerId) return;
      // A chorded press (e.g. right button while dragging) cancels the rectangle.
      if ((e.buttons & ~1) !== 0) {
        this.cancelRectDrag();
        return;
      }
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (!this.rectDrag.active && moved > 5) {
        this.rectDrag.active = true;
        this.cursor.hideCursor();
      }
      if (this.rectDrag.active) this.updateRectDrag();
      return;
    }

    if (this.activeOperation === "paint_bucket") {
      this.cursor.hideCursor();
      this.callbacks.onCursorMove?.(null);
      return;
    }

    if (this.activeOperation === "paint_style" || this.activeOperation === "erase_face") {
      this.cursor.hideTerrainCursor();
      const scope = this.activeOperation === "erase_face" ? "surface" : this.styleBrush.scope;
      const highlight = this.activeOperation === "erase_face" ? 0xd86b56 : 0xe3b84f;
      const target = this.cursor.resolveStyleHover(
        this.pointerNdc,
        this.camera,
        this.activeCells,
        this.buildingMesh,
        scope,
        highlight
      );
      if (target) {
        const s = this.strides();
        this.callbacks.onCursorMove?.({
          wx: target.cx * s.xz,
          wy: target.cy * s.y,
          wz: target.cz * s.xz,
          cx: target.cx,
          cy: target.cy,
          cz: target.cz,
          face: target.face,
        });
      } else {
        this.callbacks.onCursorMove?.(null);
      }
      if (this.isToolDragging && this.activeOperation === "paint_style" && target) {
        const key = this.styleTargetKey(target);
        if (key !== this.lastPaintedTargetKey) {
          this.lastPaintedTargetKey = key;
          this.callbacks.onStylePaint?.(target);
        }
      }
      return;
    }

    this.cursor.hideTerrainCursor();
    this.cursor.hideStyleCursor();
    this.lastHover = this.resolveHover();
    if (this.lastHover) {
      const s = this.strides();
      this.callbacks.onCursorMove?.({
        wx: this.lastHover.cx * s.xz,
        wy: this.lastHover.cy * s.y,
        wz: this.lastHover.cz * s.xz,
        cx: this.lastHover.cx,
        cy: this.lastHover.cy,
        cz: this.lastHover.cz,
        constraintError: this.lastHover.constraintError,
      });
    } else {
      this.callbacks.onCursorMove?.(null);
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.set(e.clientX, e.clientY);
    this.buttonsDown = e.buttons;
    if (!this.interactive) return;

    if (this.suppressClickPointerId !== null && e.buttons === 1) this.suppressClickPointerId = null;

    // Any second button or second pointer cancels a rectangle in progress.
    if (this.rectDrag && (e.button !== 0 || e.pointerId !== this.rectDrag.pointerId)) {
      this.cancelRectDrag();
      return;
    }

    const shiftPan =
      e.button === 2 &&
      e.shiftKey &&
      this.controlsConfig.panBinding === "middle_or_shift_right";
    if (e.button === this.rotateButtonIndex() && !shiftPan) {
      this.startOrbit(e);
    }

    if (e.button !== 0) return;
    this.updateNdc(e);
    this.altHeld = e.altKey;

    if (this.canRectDrag()) {
      const hover = this.resolveHover(this.ignoreConstraints || e.altKey);
      const isSelect = this.activeOperation === "select";
      const onSelected =
        isSelect && hover !== null && this.selectedCellKeys.includes(`${hover.cx},${hover.cy},${hover.cz}`);
      const anchor: HoverTarget | null =
        hover ?? (isSelect ? (() => {
          const g = this.groundCellUnderCursor();
          return g ? { ...g, baseY: 0 } : null;
        })() : null);
      if (anchor) {
        const s = this.strides();
        const op: DragOperation = onSelected ? "move" : (this.activeOperation as DragOperation);
        this.rectDrag = {
          op,
          anchor,
          planeY:
            anchor.cy * s.y +
            (op === "erase_block" || op === "select" ? this.gridConfig.storyHeight / 2 : 0),
          cells: [{ cx: anchor.cx, cy: anchor.cy, cz: anchor.cz }],
          active: false,
          pointerId: e.pointerId,
          ignoreConstraints: this.ignoreConstraints || e.altKey,
          additive: e.ctrlKey || e.metaKey,
        };
        this.renderer.domElement.setPointerCapture?.(e.pointerId);
      }
      return;
    }

    if (
      this.activeOperation === "paint_style" &&
      this.controlsConfig.continuousDragPaint &&
      this.controlsConfig.rotateButton !== "left"
    ) {
      this.isToolDragging = true;
      this.lastPaintedTargetKey = null;
      this.callbacks.onStrokeStart?.();
      const target = this.cursor.resolveStyleHover(
        this.pointerNdc,
        this.camera,
        this.activeCells,
        this.buildingMesh,
        this.styleBrush.scope,
        0xe3b84f
      );
      if (target) {
        this.lastPaintedTargetKey = this.styleTargetKey(target);
        this.callbacks.onStylePaint?.(target);
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    this.buttonsDown = e.buttons;
    if (this.orbit && e.button === this.orbit.button) {
      this.endOrbit();
    }

    if (this.suppressClickPointerId === e.pointerId && e.button === 0) {
      this.suppressClickPointerId = null;
      return;
    }

    if (this.rectDrag && e.button === 0 && e.pointerId === this.rectDrag.pointerId) {
      const r = this.rectDrag;
      this.renderer.domElement.releasePointerCapture?.(r.pointerId);
      this.rectDrag = null;
      this.cursor.hideRectPreview();
      this.callbacks.onRectPreview?.(null);
      if (r.active) {
        if (r.op === "select") {
          this.callbacks.onRectSelect?.(r.cells, r.additive);
        } else if (r.op === "move") {
          if (r.offset && (r.offset.dx !== 0 || r.offset.dz !== 0)) {
            this.callbacks.onMoveSelection?.(r.offset.dx, r.offset.dz);
          }
        } else {
          this.callbacks.onRectCommit?.(r.op, r.cells, r.ignoreConstraints);
        }
      } else if (r.op === "select" && !this.activeCells[`${r.anchor.cx},${r.anchor.cy},${r.anchor.cz}`]) {
        // Click on empty ground: clear the selection (Ctrl keeps it).
        if (!r.additive) this.callbacks.onRectSelect?.([], false);
      } else {
        this.callbacks.onOperationClick?.({
          ...r.anchor,
          shiftKey: e.shiftKey,
          ctrlKey: e.ctrlKey || e.metaKey,
          altKey: e.altKey,
        });
      }
      return;
    }

    if (this.isToolDragging && e.button === 0) {
      this.isToolDragging = false;
      this.lastPaintedTargetKey = null;
      this.callbacks.onStrokeEnd?.();
      return;
    }

    if (!this.interactive || e.button !== 0) return;

    const moved = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (moved > 5) return;

    this.updateNdc(e);

    if (this.activeOperation === "paint_bucket") {
      this.callbacks.onPaintBucket?.();
      return;
    }

    if (this.activeOperation === "erase_face") {
      const target = this.cursor.resolveStyleHover(
        this.pointerNdc,
        this.camera,
        this.activeCells,
        this.buildingMesh,
        "surface",
        0xd86b56
      );
      if (target) {
        this.callbacks.onEraseFace?.(target);
      }
      return;
    }

    if (this.activeOperation === "paint_style") {
      const target = this.cursor.resolveStyleHover(
        this.pointerNdc,
        this.camera,
        this.activeCells,
        this.buildingMesh,
        this.styleBrush.scope,
        0xe3b84f
      );
      if (target) {
        this.callbacks.onStylePaint?.(target);
      }
      return;
    }

    const target = this.resolveHover(this.ignoreConstraints || e.altKey);
    if (target) {
      this.callbacks.onOperationClick?.({
        ...target,
        shiftKey: e.shiftKey,
        ctrlKey: e.ctrlKey || e.metaKey,
        altKey: e.altKey,
      });
    }
  };

  private handlePointerCancel = (): void => {
    this.buttonsDown = 0;
    this.endOrbit();
    this.cancelRectDrag();
    if (this.isToolDragging) {
      this.isToolDragging = false;
      this.lastPaintedTargetKey = null;
      this.callbacks.onStrokeEnd?.();
    }
  };

  private handlePointerLeave = (): void => {
    this.pointerInside = false;
    // Captured drags (orbit, rectangle) keep receiving events outside the canvas.
    if (this.orbit || this.rectDrag) return;
    // A release outside the canvas never reaches us; don't let it block WASD.
    this.buttonsDown = 0;
    this.cursor.hideCursor();
    this.callbacks.onCursorMove?.(null);
  };

  public handleResize = (): void => {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;

    this.perspCamera.aspect = aspect;
    this.perspCamera.updateProjectionMatrix();

    const dist = this.camera.position.distanceTo(this.controls.target);
    const halfH = Math.max(6, dist * Math.tan((35 * Math.PI) / 360));
    this.orthoCamera.left = -halfH * aspect;
    this.orthoCamera.right = halfH * aspect;
    this.orthoCamera.top = halfH;
    this.orthoCamera.bottom = -halfH;
    this.orthoCamera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
  };

  setProjection(proj: CameraProjection): void {
    if (this.projection === proj) return;
    const prev = this.camera;
    this.projection = proj;
    if (proj === "orthographic") {
      this.orthoCamera.position.copy(prev.position);
      this.orthoCamera.quaternion.copy(prev.quaternion);
      this.camera = this.orthoCamera;
    } else {
      this.perspCamera.position.copy(prev.position);
      this.perspCamera.quaternion.copy(prev.quaternion);
      this.camera = this.perspCamera;
    }
    this.controls.object = this.camera;
    this.handleResize();
    this.controls.update();
  }

  setShowGrid(visible: boolean): void {
    this.gridHelper.visible = visible;
  }

  setShading(shading: ViewportShading): void {
    this.voxelMaterial.wireframe = shading === "wireframe";
  }

  setCameraView(preset: CameraViewPreset): void {
    const target = this.controls.target.clone();
    const dist = Math.max(12, this.camera.position.distanceTo(target));
    let dir: THREE.Vector3;
    switch (preset) {
      case "top":
        dir = new THREE.Vector3(0.001, 1, 0.001).normalize();
        break;
      case "front":
        dir = new THREE.Vector3(0, 0.15, 1).normalize();
        break;
      case "back":
        dir = new THREE.Vector3(0, 0.15, -1).normalize();
        break;
      case "right":
        dir = new THREE.Vector3(1, 0.15, 0).normalize();
        break;
      case "left":
        dir = new THREE.Vector3(-1, 0.15, 0).normalize();
        break;
      case "iso":
      default:
        dir = new THREE.Vector3(0.82, 0.56, 0.88).normalize();
        break;
    }
    const toPos = target.clone().addScaledVector(dir, dist);
    this.reframeAnim = {
      startTime: performance.now(),
      fromPos: this.camera.position.clone(),
      fromTarget: target.clone(),
      toPos,
      toTarget: target,
    };
  }

  updateAlbedoAtlas(rgba: Uint8ClampedArray, width: number, height: number): void {
    const tex = new THREE.DataTexture(rgba, width, height, THREE.RGBAFormat);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.flipY = true;
    tex.needsUpdate = true;

    this.albedoTex.dispose();
    this.albedoTex = tex;
    this.voxelMaterial.uniforms.uAlbedo.value = tex;
  }

  applyControlsConfig(cfg: ControlsConfig): void {
    this.controlsConfig = cfg;
    const toMouse = (btn: "left" | "middle" | "right"): THREE.MOUSE =>
      btn === "left"
        ? THREE.MOUSE.ROTATE
        : btn === "middle"
        ? THREE.MOUSE.ROTATE
        : THREE.MOUSE.ROTATE;
    void toMouse;

    const leftAction: THREE.MOUSE =
      cfg.rotateButton === "left"
        ? THREE.MOUSE.ROTATE
        : (null as unknown as THREE.MOUSE);
    const middleAction: THREE.MOUSE =
      cfg.rotateButton === "middle"
        ? THREE.MOUSE.ROTATE
        : cfg.panBinding === "middle" || cfg.panBinding === "middle_or_shift_right"
        ? THREE.MOUSE.PAN
        : (null as unknown as THREE.MOUSE);
    const rightAction: THREE.MOUSE =
      cfg.rotateButton === "right"
        ? THREE.MOUSE.ROTATE
        : cfg.panBinding === "right"
        ? THREE.MOUSE.PAN
        : (null as unknown as THREE.MOUSE);

    // In the editor the rotate button orbits around the point under the cursor
    // (handled in startOrbit), so OrbitControls only keeps pan and zoom.
    const noRotate = (a: THREE.MOUSE): THREE.MOUSE =>
      this.interactive && a === THREE.MOUSE.ROTATE ? (null as unknown as THREE.MOUSE) : a;
    this.controls.mouseButtons = {
      LEFT: noRotate(leftAction),
      MIDDLE: noRotate(middleAction),
      RIGHT: noRotate(rightAction),
    };
    this.updateShiftPan(this.pressedKeys.has("shift"));
    this.controls.zoomSpeed = (cfg.invertZoom ? -1.0 : 1.0) * (cfg.zoomSensitivity || 1);
  }

  spawnVoxelBurst(wx: number, wy: number, wz: number, colorHex = 0x689838, count = 12): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshLambertMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.burstGeo, mat);
      mesh.position.set(
        wx + (Math.random() - 0.5) * 3.5,
        wy + Math.random() * 2.5,
        wz + (Math.random() - 0.5) * 3.5
      );
      this.burstGroup.add(mesh);
      this.burstParticles.push({
        mesh,
        vx: (Math.random() - 0.5) * 10,
        vy: 5 + Math.random() * 8,
        vz: (Math.random() - 0.5) * 10,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
      });
    }
  }

  private updateBurstParticles(dt: number): void {
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const p = this.burstParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.burstGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.burstParticles.splice(i, 1);
        continue;
      }
      p.vy -= 24 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += 6 * dt;
      p.mesh.rotation.y += 5 * dt;
      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.05, t));
      (p.mesh.material as THREE.MeshLambertMaterial).opacity = t;
    }
  }

  setEditorState(state: {
    operation: EditorOperation;
    selectedStructure: CoreBrushType | string;
    moveSourceKey: string | null;
    selectedCellKeys?: string[];
    boxSelectAnchor?: { cx: number; cy: number; cz: number } | null;
    ignoreConstraints?: boolean;
    customStructures?: Record<string, StructureDefinition>;
    gridConfig: GridConfig;
    cells: Record<string, MacroCell>;
    stairNodes: StairNode[];
    styleBrush?: StyleBrushSettings;
  }): void {
    this.activeOperation = state.operation;
    // Switching structure mid-drag would commit a different one than previewed.
    if (this.rectDrag && state.selectedStructure !== this.selectedStructure) this.cancelRectDrag();
    this.selectedStructure = state.selectedStructure;
    this.moveSourceKey = state.moveSourceKey;
    this.selectedCellKeys = state.selectedCellKeys ?? [];
    this.boxSelectAnchor = state.boxSelectAnchor ?? null;
    this.ignoreConstraints = Boolean(state.ignoreConstraints);
    this.customStructures = state.customStructures;
    this.gridConfig = state.gridConfig;
    this.activeCells = state.cells;
    if (state.styleBrush) {
      this.styleBrush = state.styleBrush;
    }
    this.cursor.setGridConfig(state.gridConfig);
    this.cursor.updateSelectionVisuals(
      this.selectedCellKeys,
      this.activeCells,
      this.boxSelectAnchor
    );
    this.cursor.updateStairNodes(
      state.stairNodes,
      this.interactive &&
        state.operation === "place" &&
        state.selectedStructure === "stair"
    );

    if (!this.pointerInside || !this.interactive) return;
    if (state.operation === "paint_bucket") {
      this.cursor.hideCursor();
    } else if (state.operation === "paint_style" || state.operation === "erase_face") {
      this.cursor.hideTerrainCursor();
      const scope = state.operation === "erase_face" ? "surface" : this.styleBrush.scope;
      const highlight = state.operation === "erase_face" ? 0xd86b56 : 0xe3b84f;
      this.cursor.resolveStyleHover(
        this.pointerNdc,
        this.camera,
        this.activeCells,
        this.buildingMesh,
        scope,
        highlight
      );
    } else {
      this.cursor.hideTerrainCursor();
      this.cursor.hideStyleCursor();
      this.lastHover = this.cursor.resolveOperationHover(
        this.pointerNdc,
        this.camera,
        this.activeOperation,
        this.selectedStructure,
        this.activeCells,
        this.moveSourceKey,
        {
          boxAnchor: this.boxSelectAnchor,
          ignoreConstraints: this.ignoreConstraints,
          customStructures: this.customStructures,
          gridConfig: this.gridConfig,
        }
      );
    }
  }

  reframeCurrent(): void {
    if (this.buildingMesh?.geometry.boundingBox) {
      this.reframe(this.buildingMesh.geometry.boundingBox);
    } else {
      this.reframe(
        new THREE.Box3(new THREE.Vector3(-4, 0, -4), new THREE.Vector3(10, 8, 10))
      );
    }
  }

  setToolState(
    tool: ToolType,
    cells: Record<string, MacroCell>,
    stairNodes: StairNode[]
  ): void {
    this.setEditorState({
      operation: tool === "erase" ? "erase_block" : "place",
      selectedStructure: tool === "erase" ? "building" : tool,
      moveSourceKey: null,
      gridConfig: this.gridConfig,
      cells,
      stairNodes,
      styleBrush: this.styleBrush,
    });
  }

  spawnPlaceholder(cx: number, cy: number, cz: number, styleId: string, baseY = 0): void {
    this.cursor.spawnPlaceholder(cx, cy, cz, styleId, baseY);
  }

  setSeason(season: SeasonMode): void {
    this.meadow.setSeason(season);
    this.voxelMaterial.uniforms.uWinterSnow.value = season === "winter" ? 1.0 : 0.0;
    const tint = this.voxelMaterial.uniforms.uSeasonTint.value as THREE.Vector3;
    if (season === "autumn") {
      tint.set(1.06, 0.94, 0.84);
      this.scene.background = new THREE.Color("#e6ded0");
    } else if (season === "spring") {
      tint.set(1.02, 1.04, 0.98);
      this.scene.background = new THREE.Color("#dce5e2");
    } else if (season === "winter") {
      tint.set(0.96, 0.99, 1.04);
      this.scene.background = new THREE.Color("#dbe4ec");
    } else {
      tint.set(1.0, 1.0, 1.0);
      this.scene.background = new THREE.Color("#d8dde0");
    }
  }

  clearBuilding(): void {
    this.cursor.clearPlaceholders();
    this.meadow.applyFoundationMask([]);
    this.meadow.clearGroundLightmap();
    if (this.buildingMesh) {
      this.buildingMesh.geometry.dispose();
      this.scene.remove(this.buildingMesh);
      this.buildingMesh = null;
    }
  }

  updateBuildingMesh(
    mesh: MeshData,
    foundationCells: Array<[number, number]>,
    options: { autoReframe?: boolean } = {}
  ): void {
    this.cursor.clearPlaceholders();
    this.meadow.applyFoundationMask(foundationCells);

    if (this.buildingMesh) {
      this.buildingMesh.geometry.dispose();
      this.scene.remove(this.buildingMesh);
      this.buildingMesh = null;
    }

    if (mesh.quadCount === 0) {
      this.meadow.clearGroundLightmap();
      return;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(mesh.positions, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(mesh.normals, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(mesh.uvs, 2));
    geo.setAttribute("aBakeUv", new THREE.BufferAttribute(mesh.bakeUvs, 2));
    geo.setAttribute("aMcAo", new THREE.BufferAttribute(mesh.mcAo, 1));
    geo.setAttribute("aFaceShade", new THREE.BufferAttribute(mesh.faceShade, 1));
    geo.setAttribute("aEmission", new THREE.BufferAttribute(mesh.emission, 1));
    geo.setAttribute("aVoxelCenter", new THREE.BufferAttribute(mesh.voxelCenters, 3));
    geo.setAttribute("aPopWeight", new THREE.BufferAttribute(mesh.popWeights, 1));
    geo.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    geo.computeBoundingBox();

    this.buildingMesh = new THREE.Mesh(geo, this.voxelMaterial);
    this.scene.add(this.buildingMesh);

    // Reset bake mix until progressive baker supplies draft/quick/refined
    this.voxelMaterial.uniforms.uBakeMix.value = 0.0;
    this.transitionStart = performance.now();
    this.isTransitioning = true;

    if (options.autoReframe && geo.boundingBox) {
      this.reframe(geo.boundingBox);
    }
  }

  applyBakeResult(result: BakeResult): void {
    const tex = new THREE.DataTexture(
      result.presentationLight,
      result.lightmapWidth,
      result.lightmapHeight,
      THREE.RGBAFormat
    );
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.flipY = false;
    tex.needsUpdate = true;

    this.lightmapTex.dispose();
    this.lightmapTex = tex;
    this.voxelMaterial.uniforms.uPresentationLight.value = tex;
    this.voxelMaterial.uniforms.uBakeMix.value = 1.0;

    this.meadow.setGroundLightmap(
      result.groundLight,
      result.groundWidth,
      result.groundHeight,
      result.groundBounds
    );
  }

  /** Smooth 350ms cubic-eased camera framing around building bounds. */
  reframe(box: THREE.Box3): void {
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    const radius = Math.max(8, size.length() * 0.72);
    const toTarget = center.clone();
    const offset = new THREE.Vector3(0.82, 0.56, 0.88).normalize().multiplyScalar(radius * 1.65);
    const toPos = toTarget.clone().add(offset);

    this.reframeAnim = {
      startTime: performance.now(),
      fromPos: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      toPos,
      toTarget,
    };
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    const elapsedSec = (now - this.startTime) / 1000;

    // WASD moves level at the current height; space / shift go up / down.
    // Works while turning the view (move + look together); ignored while a
    // modifier (shortcut) or another mouse button (tool drag) is held.
    if (
      this.interactive &&
      this.pressedKeys.size > 0 &&
      (this.buttonsDown === 0 || this.orbit !== null) &&
      !this.pressedKeys.has("control") &&
      !this.pressedKeys.has("meta") &&
      !this.pressedKeys.has("alt")
    ) {
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      const move = horizontalMove(forward, this.pressedKeys);
      if (move.lengthSq() > 0) {
        const speed = moveSpeedForHeight(this.camera.position.y, this.controlsConfig.flySpeed || 18);
        move.multiplyScalar(speed * dt);
        if (this.camera.position.y + move.y < 1) move.y = 1 - this.camera.position.y;
        this.camera.position.add(move);
        this.controls.target.add(move);
        this.reframeAnim = null;
      }
    }

    if (this.isTransitioning) {
      const t = Math.min(1, (now - this.transitionStart) / 240);
      this.voxelMaterial.uniforms.uTransition.value = t;
      if (t >= 1) this.isTransitioning = false;
    }

    if (this.reframeAnim) {
      const t = Math.min(1, (now - this.reframeAnim.startTime) / 350);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(
        this.reframeAnim.fromPos,
        this.reframeAnim.toPos,
        ease
      );
      this.controls.target.lerpVectors(
        this.reframeAnim.fromTarget,
        this.reframeAnim.toTarget,
        ease
      );
      if (t >= 1) this.reframeAnim = null;
    }

    const stride = this.gridConfig.cellSizeXZ - (this.gridConfig.overlap ?? 1);
    this.gridHelper.position.x = Math.round(this.controls.target.x / stride) * stride;
    this.gridHelper.position.z = Math.round(this.controls.target.z / stride) * stride;
    this.cursor.updateAnimations(now);
    this.updateBurstParticles(dt);
    this.meadow.setCenter(this.controls.target.x, this.controls.target.z);
    this.meadow.updateGrassMatrices(elapsedSec);
    this.controls.update();
    if (this.interactive && this.camera.position.y < 1) {
      // Zooming or panning never takes the camera under the ground.
      const lift = 1 - this.camera.position.y;
      this.camera.position.y += lift;
      this.controls.target.y += lift;
    }
    this.renderer.render(this.scene, this.camera);

    // Adaptive DPR downscaling if steady FPS dips low
    this.frameCounter++;
    if (now - this.fpsCheckStart > 2500) {
      const fps = (this.frameCounter * 1000) / (now - this.fpsCheckStart);
      if (fps < 36 && this.currentDpr > 1.0) {
        this.currentDpr = Math.max(1.0, this.currentDpr - 0.25);
        this.renderer.setPixelRatio(this.currentDpr);
      }
      this.frameCounter = 0;
      this.fpsCheckStart = now;
    }
  };

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    const dom = this.renderer.domElement;
    dom.removeEventListener("pointermove", this.handlePointerMove);
    dom.removeEventListener("pointerdown", this.handlePointerDown);
    dom.removeEventListener("pointerup", this.handlePointerUp);
    dom.removeEventListener("pointerleave", this.handlePointerLeave);
    dom.removeEventListener("pointercancel", this.handlePointerCancel);
    window.removeEventListener("blur", this.handleWindowBlur);
    dom.removeEventListener("contextmenu", this.handleContextMenu);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);

    if (this.buildingMesh) {
      this.buildingMesh.geometry.dispose();
    }
    this.gridHelper.geometry.dispose();
    (this.gridHelper.material as THREE.Material).dispose();
    for (const p of this.burstParticles) {
      this.burstGroup.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.burstParticles = [];
    this.burstGeo.dispose();
    this.voxelMaterial.dispose();
    this.albedoTex.dispose();
    this.lightmapTex.dispose();
    this.meadow.dispose();
    this.cursor.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
