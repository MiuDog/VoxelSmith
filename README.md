# VoxelSmith

**VoxelSmith** 是面向 Minecraft 創作者的**程序化建築筆刷設計工具**（全前端本地運算、免登入、無付費牆），並專為後續擴充自訂生成演算法、任意尺寸／形狀物件、Prompt 快速生成城鎮以及 Axiom 藍圖匯出而設計。

- **線上體驗（GitHub Pages）**：[https://miudog.github.io/VoxelSmith/](https://miudog.github.io/VoxelSmith/)

---

## 快速啟動指南（Quick Start）

### 1. 環境需求
- **Node.js** `20.0+`（建議使用 `22+` / `24+`）
- **pnpm** `10+`（或 `npm`）

### 2. 安裝依賴
```bash
pnpm install
```

### 3. 啟動本地開發伺服器
```bash
pnpm dev
```
啟動後開啟瀏覽器前往：
- **[http://localhost:3000](http://localhost:3000)** — **專案工作台（Project Workspace）**：可直接建立 Medieval / Desert 新專案、開啟或管理本地 IndexedDB 存檔、編輯範例範本，或拖放／上傳檔案立即進入編輯。
- **[http://localhost:3000/build](http://localhost:3000/build)** — **3D 筆刷編輯器**（亦支援 `/build?new=medieval`、`/build?new=desert`、`/build?example=woodland-house`、`/build?town=<id>`）。
- **[http://localhost:3000/examples](http://localhost:3000/examples)** — **3D 範例藝廊**（含 `woodland-house`、`tall-townhouse`、`desert-courtyard` 全螢幕 3D 檢視）。

### 4. 正式建置與運行
```bash
pnpm build
pnpm start
```

### 5. 型別檢查、Lint 與自動化測試
```bash
pnpm typecheck   # TypeScript 嚴格型別檢查 (tsc --noEmit)
pnpm lint        # ESLint 程式碼品質檢查
pnpm test        # Vitest 單元與五大匯出格式往返二進位驗證 (9 個測試檔，含引擎輸出快照測試)
```

---

## 核心功能與操作說明

### 專案管理與檔案匯入（`/`）
- **直接開局**：點擊 **Medieval** 或 **Desert** 卡片即刻進入對應風格的空白草地畫布。
- **上傳檔案編輯**：支援拖放或點擊上傳以下格式，匯入後自動儲存至瀏覽器本地 IndexedDB 並開啟編輯器：
  - **`.voxelsmith`** 專案檔（完整保留巨集格、自訂物件、種子與風格；舊版 `.voxelsmith.json` 仍可開啟並自動升級）
  - **`.schem`**（Sponge Schematic v2 / WorldEdit）
  - **`.litematic`**（Litematica Blueprint）
  - **`.nbt`**（Vanilla Java Structure Block）

### 五大程序化筆刷與快捷鍵（`/build`）
| 快捷鍵 | 筆刷 | 功能說明 |
|---|---|---|
| `1` | **Building** | 在草地放置 `7×7` 主體量體；相鄰自動融合為 L/T 型連續屋頂；點擊頂部向上堆疊多層樓與老虎窗 |
| `2` | **Porch** | 一樓牆側生成有頂門廊；堆疊於高樓上方自動轉為木護欄陽台；橫跨兩棟之間自動生成高架天橋（Skybridge） |
| `3` | **Canopy** | 緊貼牆面生成斜坡木雨棚（Medieval）或雙色羊毛條紋布棚（Desert） |
| `4` | **Stair** | 選取後顯示發光方向節點，點擊即外掛帶扶手與頂部平台的戶外樓梯並自動開門對接 |
| `5` | **Erase** | 拆除指定巨集格並即時重新求解周圍屋頂與護欄 |

### 視角控制與編輯器選單
- **滑鼠操作**：左鍵拖曳旋轉、右鍵拖曳平移、滾輪向游標縮放；觸控支援單指旋轉、雙指縮放平移。
- **上方選單列**：提供 **Undo / Redo**、**Reroll Seed**、**風格色盤變體切換**、**Summer / Winter 季節切換**、重新命名，以及 **File 選單：開啟（Ctrl+O）／儲存（Ctrl+S）／另存新檔（Ctrl+Shift+S）本機 `.voxelsmith` 專案檔**。

### 五種匯出格式（右上角 `Export` 按鈕）
- **GLB (`.glb`)**：標準 glTF 2.0 二進位 3D 模型（內嵌最近鄰銳利像素貼圖）。
- **NBT (`.nbt`)**：Minecraft Java 版 Structure Block 格式。
- **Litematic (`.litematic`)**：Litematica 藍圖格式（相容 MC `1.21.4`）。
- **Schem (`.schem`)**：WorldEdit Sponge v2 格式（支援 `//schem load` + `//paste`）。
- **Bedrock (`.mcstructure`)**：Minecraft 基岩版結構格式。

---

## 未來擴充與改版架構入口（Extension Seams）

## 純前端與本機專案檔

VoxelSmith 是純前端應用（Next.js static export，可部署到 GitHub Pages 等任何靜態主機），沒有後端或帳號。資料保存在兩個地方：

- **瀏覽器資料庫（IndexedDB）**：每次編輯自動保存，首頁的 Saved Projects 列出這些專案。清除瀏覽器資料就會消失。
- **本機 `.voxelsmith` 專案檔**：在編輯器 File 選單儲存，或在首頁開啟／拖放。Chrome、Edge 等支援 File System Access API 的瀏覽器會直接寫回原檔案；Firefox、Safari 則改為下載新檔。檔案與瀏覽器版本不同步時，選單列的檔名旁會出現黃點，離開頁面前也會提醒。

`.voxelsmith` 是 gzip 壓縮的 JSON：`{ format: "voxelsmith-project", formatVersion, app, savedAt, document }`。格式定義與版本遷移在 [`src/engine/formats/project/projectFile.ts`](src/engine/formats/project/projectFile.ts)；資料模型改版時遞增 `CURRENT_PROJECT_FORMAT_VERSION` 並新增一個遷移函式，舊檔案永遠可以開啟。唯一的外部連線是選用的原版材質下載（raw.githubusercontent.com），失敗時自動退回內建程序化材質。

本專案核心引擎位於 `src/engine/`（純 TypeScript、零 DOM 依賴，由 `tsconfig.engine.json` 與 ESLint 規則強制），目錄分層與相依規則見 [`src/engine/README.md`](src/engine/README.md)。已針對未來擴充預留以下乾淨介面：

1. **自訂建築生成演算法（WFC / AI / 規則替換）**
   - 契約與切換點：`src/engine/core/types/plugins.ts`（`ArchitectureSolver`）與 `src/engine/pipeline/solveTown.ts`（`setArchitectureSolver()`）。
2. **任意尺寸與非固定網格特殊形狀物件**
   - 原生雙軌模型：`TownDocument.elements: SceneElement[]`，於 `src/engine/core/types/document.ts` 定義 `ShapeGeometry`（`box`、`cylinder`、`polygon`、`spline`、`voxel_stamp`）。
   - 註冊器：`src/engine/pipeline/elementSynthesizers.ts`（`registerElementSynthesizer()`），與巨集格共用網格化、光追烘焙與匯出管線。
3. **新增建築風格包**
   - `src/engine/styles/styleRegistry.ts`（`registerStylePack()`），參考 `medievalStyle.ts` 與 `desertStyle.ts` 實作 `StylePack` 介面即可自動整合。
4. **Prompt 快速生成城鎮 / 批次編輯指令**
   - 指令匯流排與生成介面：`src/engine/document/macroGrid.ts`（`TownCommandBus.applyPlan()`）與 `src/engine/core/types/plugins.ts`（`MacroLayoutGenerator`）。
5. **新匯出格式（如 Axiom `.bp` 藍圖 / 藍圖包）**
   - `src/engine/formats/exporters/exporterRegistry.ts`（`registerExporter()`），`ExporterContext` 已預留 `thumbnailPng` 與標準 `VoxelGrid` 存取介面。
6. **自訂 Minecraft Resource Pack 貼圖**
   - `src/engine/blocks/proceduralAtlas.ts`（`AtlasProvider` 介面）。
