整體資料流管線為：
`TownDocument`（編輯狀態） → `MacroGridAnalysis`（圖論拓撲分析） → `ArchitectureBlueprint`（語意體素藍圖） → `VoxelGrid`（密集體素陣列） → `MeshData`（3D 網格） → `BakeResult`（光追光照貼圖）

---

### 一、資料結構定義位置

1. **核心資料契約總匯：[types.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/types.ts)**
   幾乎所有跨模組資料結構都集中在此：
   - **場景文件與雙軌模型**：`TownDocument`（[L278-L296](file:///d:/Projects/minecraft/VoxelSmith/src/engine/types.ts#L278-L296)）同時包含固定網格的 `cells: Record<string, MacroCell>`（[L213-L224](file:///d:/Projects/minecraft/VoxelSmith/src/engine/types.ts#L213-L224)）與任意形狀的 `elements: SceneElement[]`（[L263-L270](file:///d:/Projects/minecraft/VoxelSmith/src/engine/types.ts#L263-L270)）及其幾何聯合型別 `ShapeGeometry`（`box` / `cylinder` / `polygon` / `spline` / `voxel_stamp`，[L230-L261](file:///d:/Projects/minecraft/VoxelSmith/src/engine/types.ts#L230-L261)）。
   - **密集體素網格**：`VoxelGrid`（[L303-L311](file:///d:/Projects/minecraft/VoxelSmith/src/engine/types.ts#L303-L311)），採用 **調色盤壓縮（Palette-indexed）** 搭配扁平化 `Uint16Array`（索引公式為 `(y * sizeZ + z) * sizeX + x`），其中 `palette[0]` 固定為 `minecraft:air`。
   - **語意藍圖（結構與風格解耦的中繼層）**：`SemanticRole`、`SemanticVoxel`、`ArchitectureBlueprint`（[L402-L447](file:///d:/Projects/minecraft/VoxelSmith/src/engine/types.ts#L402-L447)）。
   - **拓撲分析結果**：`MacroGridAnalysis`（[L323-L338](file:///d:/Projects/minecraft/VoxelSmith/src/engine/types.ts#L323-L338)），儲存連通元件、門廊角色與合法樓梯節點。
   - **高度圖地形**：`TerrainConfig`（[L188-L203](file:///d:/Projects/minecraft/VoxelSmith/src/engine/types.ts#L188-L203)），以扁平陣列 `heights` 與 `surfaces`（索引 `lz * sizeX + lx`）表示。
   - **渲染網格與烘焙結果**：`MeshData`、`QuadRecord`、`BakeResult`（[L515-L553](file:///d:/Projects/minecraft/VoxelSmith/src/engine/types.ts#L515-L553)），使用 TypedArray（`Float32Array` / `Uint32Array` / `Uint8ClampedArray`）以利 Worker 傳輸。
   - **結構與風格擴充契約**：`PlacementConstraints`、`StructureDefinition`（[L109-L136](file:///d:/Projects/minecraft/VoxelSmith/src/engine/types.ts#L109-L136)）、`StylePack` / `StylePaletteVariant`（[L340-L383](file:///d:/Projects/minecraft/VoxelSmith/src/engine/types.ts#L340-L383)）、`ArchitectureSolver`（[L474-L477](file:///d:/Projects/minecraft/VoxelSmith/src/engine/types.ts#L474-L477)）。

2. **稀疏體素建構器：[voxelGridBuilder.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/voxelGridBuilder.ts)**
   - `VoxelGridBuilder`（[L65-L284](file:///d:/Projects/minecraft/VoxelSmith/src/engine/voxelGridBuilder.ts#L65-L284)）：建構期間以 `Map<string, ...>` 稀疏儲存體素，在 `finalize()`（[L204-L283](file:///d:/Projects/minecraft/VoxelSmith/src/engine/voxelGridBuilder.ts#L204-L283)）時計算包圍盒並壓縮成密集 `VoxelGrid`。

3. **歷史狀態與指令匯流排：[macroGrid.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/macro/macroGrid.ts)**
   - `TownCommandBus`（[L236-L811](file:///d:/Projects/minecraft/VoxelSmith/src/engine/macro/macroGrid.ts#L236-L811)）：以不可變快照雙堆疊（`past` / `future`）實作 Undo / Redo 與批次交易（`beginBatch` / `endBatch`）。

4. **前端編輯器狀態：[editorStore.ts](file:///d:/Projects/minecraft/VoxelSmith/src/store/editorStore.ts)**
   - `EditorState`（[L62](file:///d:/Projects/minecraft/VoxelSmith/src/store/editorStore.ts#L62) 起）：Zustand store，管理當前文件、筆刷工具、選取集合、剪貼簿與視口設定。

---

### 二、演算法定義位置

| 領域 | 檔案路徑 | 核心演算法說明 |
|---|---|---|
| **巨集格拓撲分析** | [macroGrid.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/macro/macroGrid.ts#L39-L196) | `analyzeMacroGrid()`：以 **3D 6-鄰域 BFS** 找出建築連通元件（`buildingComponents`），並分類門廊／陽台／天橋，計算合法樓梯外掛節點（`validStairNodes`）。 |
| **兩階段建築求解管線** | [solveTown.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/solver/solveTown.ts#L14-L115) | `solveWithLayers()` / `solveTown()`：串接 **Stage 1 結構生成**（[structureGenerator.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/solver/structureGenerator.ts)）與 **Stage 2 風格上色**（[stylePainter.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/solver/stylePainter.ts)），並支援替換自訂 `ArchitectureSolver`。 |
| **相鄰面決策** | [faceResolver.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/solver/faceResolver.ts#L64-L134) | `resolvePairwiseFace()`：依據兩相鄰巨集格的結構類型，決定共享邊界生成外牆、門洞、開放通道、護欄、地板或屋頂。 |
| **屋頂融合與切分** | [roofSolver.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/solver/roofSolver.ts#L18-L200) | `buildMedievalRoofs()`：對同樓層頂部建築做 **2D 連通元件搜尋 + 貪婪最長條狀矩形覆蓋（Greedy Strip Covering）** 拆分成建築翼（`WingRect`），再以高度場融合 L/T 型斜屋頂與廡殿頂。 |
| **任意幾何體素化** | [elementSynthesizers.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/solver/elementSynthesizers.ts) | 支援 `box`、橢圓柱 `cylinder`（隱函數邊界判斷）、`polygon`（Ray-casting `pointInPolygon`）、`spline` 與 `voxel_stamp` 的體素化合成。 |
| **方塊自動連接** | [voxelGridBuilder.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/voxelGridBuilder.ts#L145-L198) | `autoConnectBlockStates()`：自動計算柵欄／石牆／玻璃片的四向連接屬性，以及階梯的 `inner_left` / `outer_right` 等轉角形狀。 |
| **放置約束驗證** | [constraintValidator.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/structures/constraintValidator.ts#L26-L146) | `validatePlacement()`：規則引擎，檢查貼地、懸空、承重、最大堆疊高度、側面支撐與禁止／必要鄰接類別。 |
| **聚落程序化生成** | [clusterGenerator.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/generator/clusterGenerator.ts#L123-L375) | `generateBuildingCluster()`：結合種子亂數與 `validatePlacement()` 約束檢查，依 8 種預設主題（空島、山城、宮殿、哥德舊城等）生成多棟建築聚落。 |
| **程序化地形與雕刻** | [terrainEngine.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/terrain/terrainEngine.ts#L62-L200) | 實作 **2D 平滑值雜訊（`smoothNoise2D`）** 與 **多倍頻分形布朗運動（`fbm2D`）** 生成地形高度圖與生態地表，並包含筆刷雕刻演算法。 |
| **體素網格化（Mesher）** | [voxelMesher.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/mesher/voxelMesher.ts#L287-L536) | `meshVoxelGrid()`：實作**相鄰不透明面剔除（Face Culling）**、子體素幾何（階梯/柵欄/門窗等）、**Minecraft 平滑頂點 AO（`computeVertexAo`）**、增量差異動畫權重（`popWeight`）與 Lightmap UV 打包。 |
| **體素光追光照烘焙** | [voxelRaytraceBaker.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/baker/voxelRaytraceBaker.ts#L51-L303) | `traceVoxelRay()` 實作 **Amanatides-Woo 3D DDA 體素光線步進**；`bakeVoxelLighting()` 以餘弦加權半球採樣（`hemisphereSample`）分階段（`draft` / `quick` / `refined`）漸進烘焙太陽光影、環境光與地面陰影。 |
| **偽隨機與空間雜湊** | [rng.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/rng.ts) | `SeededRng`（**Mulberry32 PRNG**）與 `hashCoords()`（3D 整數座標雜湊），確保相同 Seed 在任何裝置產生完全一致的建築。 |
| **二進位編解碼與匯出** | `src/engine/exporters/` 與 `src/engine/importers/` | 包含 NBT 讀寫器（[nbtReader.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/exporters/nbtReader.ts)、[nbtWriter.ts](file:///d:/Projects/minecraft/VoxelSmith/src/engine/exporters/nbtWriter.ts)）以及 GLB / Litematic / Schem / NBT / MCStructure 轉換演算法。 |

如果你想深入看其中某一個演算法（例如 `roofSolver` 的屋頂融合、`voxelRaytraceBaker` 的 3D DDA，或 `structureGenerator` 的建築合成細節），可以跟我說，我再逐段展開講解。