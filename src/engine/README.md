整體資料流管線為：
`TownDocument`（編輯狀態） → `MacroGridAnalysis`（圖論拓撲分析） → `ArchitectureBlueprint`（語意體素藍圖） → `VoxelGrid`（密集體素陣列） → `MeshData`（3D 網格） → `BakeResult`（光追光照貼圖）

---

### 目錄分層與相依規則

```
src/
  app/          Next.js 路由頁（只放薄薄的 page.tsx）
  features/
    editor/       /build 編輯器：BuildPage、components/、hooks/、store/（Zustand slices）
    projects/     首頁專案清單、檔案匯入、.voxelsmith 開啟／儲存（projectFileStore）
    examples/     範例藝廊的 3D 檢視
  renderer/     three.js 視窗、游標覆蓋、地面、shader
  workers/      solve → mesh → bake 的 Web Worker
  platform/     瀏覽器專屬實作：IndexedDB / localStorage 存檔、本機專案檔存取（files/）、resource pack 載入、下載
  shared/       跨層共用：編輯器 UI 型別、視角操作設定、共用 UI 元件
  engine/       純 TypeScript 核心（本資料夾）
    core/         型別、亂數、格座標與朝向工具、相鄰面決策
    spatial/      空間模型 v2：格子槽位（中心／面／邊／角／交界）、解析器、規則集（見 docs/spatial-model.md）
    blocks/       方塊註冊表、程序化貼圖集
    voxel/        VoxelGridBuilder
    document/     TownDocument 建立、TownCommandBus、巨集格分析
    terrain/      地形
    primitives/   生成器與風格共用的建構元件（blueprintWriter、roofSolver、detailPrimitives）
    styles/       風格註冊表、上色器、風格適應、packs/
    structures/   結構註冊表、放置約束
    generators/   Stage 1 結構生成（cells/ 依格子類型分檔）
    pipeline/     solveTown、任意幾何合成
    meshing/      體素網格化
    lighting/     光追光照烘焙
    formats/      nbt/、exporters/、importers/、project/（.voxelsmith 專案檔格式與版本遷移）
    cluster/      聚落生成
    presets/      範例城鎮
```

- engine 內每個資料夾只依賴排在它前面的資料夾：`core` → `spatial` → `blocks` → `document` → `terrain` → `primitives` → `voxel` → `styles` → `meshing` → `lighting` → `formats` → `structures` → `generators` → `cluster` → `pipeline` → `presets`。目前沒有任何資料夾層級的循環相依。
- 頂層依賴方向：`app` → `features` → `renderer` / `workers` / `platform` / `shared` → `engine`。engine 以外只能從 `@/engine`（`src/engine/index.ts`）引用，不可深入 engine 子資料夾；以上皆由 ESLint `no-restricted-imports` 強制。
- engine 不可使用 `window`、`document`、`localStorage`、`indexedDB`；需要儲存時由 `src/platform/` 注入（例如 `setCustomPackStorage()`）。
- `src/engine/__tests__/golden.test.ts` 鎖定各範例、風格與結構類型的體素輸出雜湊；只有刻意改變生成結果時才用 `pnpm test -u` 更新快照。

---

### 一、資料結構定義位置

1. **核心資料契約總匯：[core/types/](./core/types/index.ts)**（依領域分檔：`primitives`、`document`、`structures`、`analysis`、`voxel`、`styles`、`render`、`plugins`）
   幾乎所有跨模組資料結構都集中在此：
   - **場景文件與雙軌模型**：`TownDocument`同時包含固定網格的 `cells: Record<string, MacroCell>`與任意形狀的 `elements: SceneElement[]`及其幾何聯合型別 `ShapeGeometry`（`box` / `cylinder` / `polygon` / `spline` / `voxel_stamp`）。
   - **密集體素網格**：`VoxelGrid`，採用 **調色盤壓縮（Palette-indexed）** 搭配扁平化 `Uint16Array`（索引公式為 `(y * sizeZ + z) * sizeX + x`），其中 `palette[0]` 固定為 `minecraft:air`。
   - **語意藍圖（結構與風格解耦的中繼層）**：`SemanticRole`、`SemanticVoxel`、`ArchitectureBlueprint`。
   - **拓撲分析結果**：`MacroGridAnalysis`，儲存連通元件、門廊角色與合法樓梯節點。
   - **高度圖地形**：`TerrainConfig`，以扁平陣列 `heights` 與 `surfaces`（索引 `lz * sizeX + lx`）表示。
   - **渲染網格與烘焙結果**：`MeshData`、`QuadRecord`、`BakeResult`，使用 TypedArray（`Float32Array` / `Uint32Array` / `Uint8ClampedArray`）以利 Worker 傳輸。
   - **結構與風格擴充契約**：`PlacementConstraints`、`StructureDefinition`、`StylePack` / `StylePaletteVariant`、`ArchitectureSolver`。

2. **稀疏體素建構器：[voxelGridBuilder.ts](./voxel/voxelGridBuilder.ts)**
   - `VoxelGridBuilder`：建構期間以 `Map<string, ...>` 稀疏儲存體素，在 `finalize()`時計算包圍盒並壓縮成密集 `VoxelGrid`。

3. **歷史狀態與指令匯流排：[macroGrid.ts](./document/macroGrid.ts)**
   - `TownCommandBus`：以不可變快照雙堆疊（`past` / `future`）實作 Undo / Redo 與批次交易（`beginBatch` / `endBatch`）。

4. **前端編輯器狀態：[editorStore.ts](../store/editorStore.ts)**
   - `EditorState`（[L62](../store/editorStore.ts) 起）：Zustand store，管理當前文件、筆刷工具、選取集合、剪貼簿與視口設定。

---

### 二、演算法定義位置

| 領域 | 檔案路徑 | 核心演算法說明 |
|---|---|---|
| **巨集格拓撲分析** | [macroGrid.ts](./document/macroGrid.ts) | `analyzeMacroGrid()`：以 **3D 6-鄰域 BFS** 找出建築連通元件（`buildingComponents`），並分類門廊／陽台／天橋，計算合法樓梯外掛節點（`validStairNodes`）。 |
| **兩階段建築求解管線** | [solveTown.ts](./pipeline/solveTown.ts) | `solveWithLayers()` / `solveTown()`：串接 **Stage 1 結構生成**（[structureGenerator.ts](./generators/structureGenerator.ts)）與 **Stage 2 風格上色**（[stylePainter.ts](./styles/stylePainter.ts)），並支援替換自訂 `ArchitectureSolver`。 |
| **相鄰面決策** | [faceResolver.ts](./core/faceResolver.ts) | `resolvePairwiseFace()`：依據兩相鄰巨集格的結構類型，決定共享邊界生成外牆、門洞、開放通道、護欄、地板或屋頂。 |
| **屋頂融合與切分** | [roofSolver.ts](./primitives/roofSolver.ts) | `buildMedievalRoofs()`：對同樓層頂部建築做 **2D 連通元件搜尋 + 貪婪最長條狀矩形覆蓋（Greedy Strip Covering）** 拆分成建築翼（`WingRect`），再以高度場融合 L/T 型斜屋頂與廡殿頂。 |
| **任意幾何體素化** | [elementSynthesizers.ts](./pipeline/elementSynthesizers.ts) | 支援 `box`、橢圓柱 `cylinder`（隱函數邊界判斷）、`polygon`（Ray-casting `pointInPolygon`）、`spline` 與 `voxel_stamp` 的體素化合成。 |
| **方塊自動連接** | [voxelGridBuilder.ts](./voxel/voxelGridBuilder.ts) | `autoConnectBlockStates()`：自動計算柵欄／石牆／玻璃片的四向連接屬性，以及階梯的 `inner_left` / `outer_right` 等轉角形狀。 |
| **放置約束驗證** | [constraintValidator.ts](./structures/constraintValidator.ts) | `validatePlacement()`：規則引擎，檢查貼地、懸空、承重、最大堆疊高度、側面支撐與禁止／必要鄰接類別。 |
| **聚落程序化生成** | [clusterGenerator.ts](./cluster/clusterGenerator.ts) | `generateBuildingCluster()`：結合種子亂數與 `validatePlacement()` 約束檢查，依 8 種預設主題（空島、山城、宮殿、哥德舊城等）生成多棟建築聚落。 |
| **程序化地形與雕刻** | [terrainEngine.ts](./terrain/terrainEngine.ts) | 實作 **2D 平滑值雜訊（`smoothNoise2D`）** 與 **多倍頻分形布朗運動（`fbm2D`）** 生成地形高度圖與生態地表，並包含筆刷雕刻演算法。 |
| **體素網格化（Mesher）** | [voxelMesher.ts](./meshing/voxelMesher.ts) | `meshVoxelGrid()`：實作**相鄰不透明面剔除（Face Culling）**、子體素幾何（階梯/柵欄/門窗等）、**Minecraft 平滑頂點 AO（`computeVertexAo`）**、增量差異動畫權重（`popWeight`）與 Lightmap UV 打包。 |
| **體素光追光照烘焙** | [voxelRaytraceBaker.ts](./lighting/voxelRaytraceBaker.ts) | `traceVoxelRay()` 實作 **Amanatides-Woo 3D DDA 體素光線步進**；`bakeVoxelLighting()` 以餘弦加權半球採樣（`hemisphereSample`）分階段（`draft` / `quick` / `refined`）漸進烘焙太陽光影、環境光與地面陰影。 |
| **偽隨機與空間雜湊** | [rng.ts](./core/rng.ts) | `SeededRng`（**Mulberry32 PRNG**）與 `hashCoords()`（3D 整數座標雜湊），確保相同 Seed 在任何裝置產生完全一致的建築。 |
| **二進位編解碼與匯出** | `src/engine/exporters/` 與 `src/engine/importers/` | 包含 NBT 讀寫器（[nbtReader.ts](./formats/nbt/nbtReader.ts)、[nbtWriter.ts](./formats/nbt/nbtWriter.ts)）以及 GLB / Litematic / Schem / NBT / MCStructure 轉換演算法。 |

如果你想深入看其中某一個演算法（例如 `roofSolver` 的屋頂融合、`voxelRaytraceBaker` 的 3D DDA，或 `structureGenerator` 的建築合成細節），可以跟我說，我再逐段展開講解。