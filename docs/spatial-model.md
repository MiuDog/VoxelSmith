# 空間模型 v2：格子槽位與規則系統

程式碼：[`src/engine/spatial/`](../src/engine/spatial/)，測試：[`spatial.test.ts`](../src/engine/__tests__/spatial.test.ts)。
這一層只依賴 `engine/core`，尚未接到現有生成管線（`solveTown` 與 golden 快照不受影響）。

## 1. 每個空間單位拆成四種「槽位」

| 槽位 | 每格數量 | 共享者 | 體素範圍（stride 6） |
|---|---|---|---|
| 中心 center | 1 | 1 格 | 5×5×5 內部 |
| 面 face | 6 | 2 格 | 5×5×1 平面 |
| 邊 edge | 12 | 4 格 | 5×1×1 線 |
| 角 corner | 8 | 8 格 | 1 個體素 |

**倍數座標**：格 `(cx,cy,cz)` 的中心是 `(2cx+1, 2cy+1, 2cz+1)`。座標是奇數代表「穿過格子」，偶數代表「在邊界上」，偶數分量的個數就是槽位種類（0 中心、1 面、2 邊、3 角）。所有槽位共用同一個 key 空間（`slotKey()` 打包成一個 number）。

在預設格網（cell 7、overlap 1）下這是**體素的精確分割**：每個體素恰好屬於一個槽位（`slotVoxelBox` / `slotOfVoxel`）。邊界體素歸共享的面／邊／角所有，不再由兩邊的格子搶寫。

**交界處（junction）**：中心是空氣、但相鄰結構有面朝向它的格子。依被包圍的水平方向分類：
`facing`（1 面）、`corner`（2 面垂直，L 型內角）、`alley`（2 面相對）、`pocket`（3 面）、`enclosed`（4 面），再加上 `covered`（上方有結構）與 `grounded`。對應形態：`corner_nook`、`alley` / `arcade`、`cove`、`courtyard` / `atrium`。

## 2. 三層資料

1. **作者狀態（存檔內容）** `SpatialModel` / `SpatialDocumentData`：每格只存中心參數 `CellSpec`（結構原型 id、風格、旋轉、variant 種子）。面、邊、角、交界處一律不存，每次由相鄰格子推導（負責人 2026-12-08 決定）。
2. **規則集** `RuleSet`：結構原型＋風格，純資料。
3. **解析結果** `SlotResolution`：每個槽位最後變成什麼，由 1+2 推導，不存檔，編輯後增量重算。

## 3. 解析演算法（`SpatialResolver`）

順序固定、無循環：中心 → 面 → 門 → 邊 → 角 → 交界。

- **面**：由兩側的 *socket* 配對決定（`rules/sockets.ts`），不是由結構類型兩兩配對。socket 只有四種：`solid`（封閉量體）、`deck`（可走的開放平台）、`frame`（承重但不封閉）、`none`。
  水平：solid|solid → `passage`（同原型合併）或 `partition`；solid|deck → `door`；solid|外部 → `wall`／`window`；deck|外部 → `railing`；deck|deck → `open`。
  垂直：`floor`、`roof`、`foundation`、`soffit`。
  面的擁有者（決定風格）是 socket 較強的一側。
- **門規則**：每個封閉量體連通元件至少一個入口；若沒有自然的 solid|deck 門，就在最低樓層、外側有地面或支撐的牆面中，以種子雜湊挑一面開門。
- **邊**：四格 2×2 佔用遮罩分為 `empty / convex / flat / diagonal / concave / interior`，再依軸向得到 `corner_post`、`inner_corner`、`pilaster`、`eave`、`roof_seam`、`setback`、`floor_band`、`plinth`、`overhang`、`double_corner`。開放結構（deck/frame）的外角也會有柱。
- **角**：串接上下兩條垂直邊 → `post_base`、`post_joint`、`post_cap`、`post_hang`、`inner_joint`。
- **增量更新**：改一格只重算它 3×3×3 鄰域內的槽位（最多 343 個）＋受影響的門元件。測試以隨機 120 次編輯驗證增量結果與全量重算一致。

## 3.1 屋頂（`roofs.ts`）

同一高度、彼此相連且同風格的屋頂面合成一個屋頂區塊。屋頂體積放在區塊正上方的空氣格裡，不會碰到其他結構的槽位。每個體素柱的高度 = 到最近簷口的距離；貼著更高牆面的邊不算簷口，所以靠牆的窄屋頂會自動變成單坡。

- `gable` 雙坡：沿局部較窄的方向起坡，L／U 型的每一翼各自有屋脊，屋脊兩端補山牆
- `hip` 四坡：四個方向取最近距離
- `mansard` 孟莎：四坡但高度減半，頂部是平的
- `flat` 平頂：不產生屋頂體積

高度上限是一層樓（strideY − 1），屋頂不會頂到上一層。

## 4. 規則系統：少量元件、靠組合產生變化

- **結構原型 `Archetype`**：只宣告六個方向的 socket（可有正面／背面差異，隨旋轉轉動）與嚴格規則（`support`：ground / below / below_or_side / any、`maxStack`、`forbiddenNeighbors`）。新增一個原型不需要和其他原型逐一配對。
- **風格 `StyleSpec`**：決定「每種結構狀態怎麼呈現」，不只是換材質。包含三部分：
  1. `materials`：10 個材質角色（structure、wall、wall_upper、roof、floor、trim、opening、glass、railing、base，可加權隨機）。
  2. `grammar`：6 個離散開關，`roof`（gable / hip / flat / mansard）、`corner`、`floorBand`、`windowRhythm`、`base`、`eave`。
  3. `render`：每一種面／邊／角形態的生成配方（recipe）。型別強制每個風格都要列出全部形態，所以設計一個風格就等於設計所有狀態；新風格從 `NEUTRAL_RENDERER` 複製，再換掉呈現不同的部分（例如中式把 `window` 換成格窗、`corner_post` 換成紅柱加斗栱）。
  每個槽位由擁有它的那一格的風格來畫，所以同一棟建築的不同格子可以用不同風格。配方只能寫進自己槽位的體素範圍，`checkStyleCompleteness()` 會列出缺少的材質或沒定義的形態。
- **多樣性來源**：原型 × 旋轉 × 鄰接情境（邊、角、交界分類）× 風格文法 × 種子。
- **建築規則**（`rules/architecturalRules.ts`）：`support`、`max_stack`、`forbidden_neighbor`、`grounded`（每組結構必須接地），每條是獨立純函式，可再增加。

`rules/exampleRuleSet.ts` 只是測試用的佔位（room / deck / frame，plain / stone），**不是**最終清單。

## 5. 存檔與遷移

`TownDocument` v2 預計以 `spatial: SpatialDocumentData` 取代 `cells` 與 `gridConfig`。舊檔由 `spatialFromLegacyCells(cells, { typeMap })` 轉換：舊類型依對照表映射到新原型，`facing` 轉成旋轉，舊檔的 `erased` 面不再保留（數量回報在 `droppedErasedFaces`），無法映射的類型會列在 `unmapped`。對照表要等最終原型確定後才能定。

## 6. 下一步

1. 白模已完成體素化（`voxelize.ts`）與斜屋頂；樓梯依負責人指示暫緩。
2. 之後逐一新增風格；每個風格必須通過 `checkStyleCompleteness`。
3. 接上 `solveTown`，以新快照取代舊 golden 測試；專案檔 v1 → v2 遷移。
