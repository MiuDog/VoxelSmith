# 編輯器互動改版 第一期：視角與放置 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 視角改成「游標中心旋轉＋WASD 固定高度平移」，放置／擦除改成「點一下一格、拖曳一個矩形」，並重排工具快捷鍵為 1–6。

**Architecture:** 純數學放在 `src/renderer/interaction/`（可單元測試、無 DOM）；`VoxelViewportEngine` 只負責把指標／鍵盤事件接到這些函式；矩形結果經 `onRectCommit` 回呼交給 store 的 `applyRectOperation`，以 `commandBus.beginBatch/endBatch` 合併成一步復原。

**Tech Stack:** TypeScript、three.js（OrbitControls 只保留縮放與平移）、zustand、vitest。

**Spec:** [VoxelSmith 編輯器互動設計提案](https://claude.ai/artifact/N5kZ1p2fzEL3qXLCXCjyqU)（「視角操作」「放置與擦除」「快捷鍵」三節）

## Global Constraints

- 以 `refactor/architecture-2`（PR #3）為基底；不改 `src/engine/`。
- 旋轉中心＝按下旋轉鍵時游標下的點：建築 → 地面 y=0 → 沿用目前中心。
- WASD 水平移動、空白鍵上升、Shift 下降；按住 Ctrl/Meta/Alt 或任一滑鼠鍵時不移動；鏡頭 y ≥ 1。
- 移除 Orbit／Fly 模式與 Q/E 升降。
- 快捷鍵：1 選取、2 放置、3 擦除、4 擦除面、5 粉刷、6 建築群生成；移動／旋轉工具不綁鍵；舊的已存設定要被遷移，不能留下 Q/E 衝突。
- 放置與擦除不再連續塗刷；粉刷維持拖曳塗刷。
- 拖曳矩形限定在起點那一層，上限 32×32；放開才建立，整批一步復原；Esc 或另一個滑鼠鍵取消；不合法的格子略過並提示略過幾格。
- Alt＋點擊＝忽略規則放置。

## Review Focus

- 指標在拖曳中離開畫布：矩形要取消、不可殘留預覽或卡在拖曳狀態。
- 視窗失焦（Alt+Tab）時按著 W：放開後鏡頭不可持續移動（blur 時清空按鍵）。
- 焦點在工具列按鈕上按空白鍵：不可觸發按鈕或捲動頁面。
- 從天空開始旋轉（游標下沒有東西）：沿用上一個中心，不可跳動。
- 矩形起點在既有建築頂面（第 1 層以上）：只在該層建立，下方沒支撐的格子被略過。

---

### Task 1: 互動數學 `src/renderer/interaction/`

**Files:** Create `cameraMath.ts`, `rectSelection.ts`; Test `src/renderer/__tests__/interaction.test.ts`

**Produces:**
- `horizontalMove(forward: Vector3, keys: ReadonlySet<string>): Vector3` — 未正規化前的方向（w/s/a/d 水平，`" "` +y，`"shift"` −y），長度 0 或 1。
- `moveSpeedForHeight(height: number, base: number): number` — `base * clamp(height / 16, 0.6, 6)`。
- `orbitAroundPivot(pos, quat, pivot, yaw, pitch, opts?: { minPitch, maxPitch, minY }): { position, quaternion } | null` — 先繞相機右軸 pitch 再繞世界 Y yaw；超出俯仰範圍（預設 −88°～+15°）或 y < minY（預設 1）回傳 null。
- `cellsInRect(anchor: CellCoord, cx: number, cz: number, max = 32): CellCoord[]` 與 `rectDims(anchor, cx, cz): { w, d }`。
- `cellOnLayer(ray: Ray, planeY: number, strideXZ: number): { cx, cz } | null`。

- [ ] 寫測試：yaw 90° 後 pivot 到相機距離不變、相機仍看向原本相對 pivot 的方向；pitch 超界回 null；`horizontalMove` 在相機朝下 80° 時 y 分量為 0；`cellsInRect` 2×3 回傳 6 格、超過 32 被截；`cellOnLayer` 平行射線回 null。
- [ ] 實作、`pnpm test` 通過、commit。

### Task 2: 視角（engine）

**Files:** Modify `src/renderer/VoxelViewportEngine.ts`, `src/shared/types/editor.ts`, `src/features/editor/**`（移除 cameraNavMode 與 Orbit/Fly 按鈕）

- [ ] 旋轉鍵的 OrbitControls ROTATE 關閉，改由 pointerdown 取 pivot、pointermove 呼叫 `orbitAroundPivot`，結束後把 `controls.target` 設回相機前方 |pivot| 距離處；拖曳時顯示 pivot 小球。
- [ ] `animate()` 每幀用 `horizontalMove` × `moveSpeedForHeight`；keydown/keyup 對空白鍵與 WASD `preventDefault`（非輸入框）；`window.blur` 清空按鍵。
- [ ] 移除 `CameraNavMode`、`setCameraNavMode`、Tab 綁定與 UI 切換鈕；`pnpm typecheck` 通過、commit。

### Task 3: 點擊與矩形放置／擦除

**Files:** Modify `VoxelViewportEngine.ts`, `GridCursorOverlay.ts`, `useViewportEngine.ts`, `store/toolsSlice.ts`, `store/types.ts`, `BuildPage.tsx`; Test `src/features/editor/store/__tests__/editorStore.test.ts`

**Produces:** callbacks `onRectPreview(info: { w: number; d: number; skipped: number } | null)`、`onRectCommit(op: "place" | "erase_block", cells: CellCoord[], ignoreConstraints: boolean)`；store `applyRectOperation(...) → { applied: number; skipped: number }`、`rectPreview` 狀態。

- [ ] 測試：3×1 地面矩形放置後 cells +3 且 `undo()` 一次全部移除；第 1 層矩形下方只有 1 格支撐 → applied 1、skipped 2；擦除矩形同理。
- [ ] store 實作；engine：place/erase 左鍵按下記錄錨點，移動超過 5px 進入矩形模式（overlay 以 InstancedMesh 顯示每格，白／紅），放開送 commit，未移動則維持單格點擊；Esc、另一個鍵、離開畫布取消。
- [ ] `continuousDragPaint` 只影響粉刷；設定視窗文字改為「粉刷時連續塗刷」。
- [ ] BuildPage 顯示矩形尺寸提示與略過提示；Alt+點擊忽略規則；commit。

### Task 4: 快捷鍵

**Files:** Modify `src/shared/settings/controlsConfig.ts`, `useEditorShortcuts.ts`, `LeftToolRail.tsx`, `ViewControlsModal.tsx`; Test `src/shared/__tests__/controlsConfig.test.ts`

- [ ] 測試：預設綁定 1–6；載入舊版（無 `bindingsVersion`、op_select:"q"）設定時 keyBindings 重設為預設但保留 `rotateButton` 等其他欄位。
- [ ] 實作（`bindingsVersion: 2`）、工具列標示新鍵；`pnpm lint && pnpm typecheck && pnpm test` 全過；實機截圖檢查；commit、push、開 PR（base: `refactor/architecture-2`）。
