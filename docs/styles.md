# 風格文件（Style Guide）

> 維護者：Claude（與 chiayu 共同決定）。最後更新：2026-12-08（加入結構規則、設計理念與細部規格；中世紀木構已實作，其餘待實作）。
> 本文件定義每個風格「如何呈現」每一種結構狀態；程式碼中的 `StyleSpec`（`src/engine/spatial/rules/`）必須照此實作。
> 任何風格一旦加入，就必須呈現**所有**結構狀態（見 §2 的形態清單），不可只做一部分。

## 0. 名稱規則

- 中文名：四個字，「地域／時代＋構法或氣質」，例如「中世紀木構」。
- 英文 id：小寫 snake_case，用在程式與檔案裡，例如 `medieval`。
- 子色盤 id：`<風格 id>.<名稱>`，例如 `medieval.oak_plaster`。
- 文件、UI、程式中只用這兩種名稱，不另取別名。

| # | 中文名 | id | 類別 | 地域／時代 |
|---|---|---|---|---|
| 0 | 純模型 | `neutral` | 驗證用 | — |
| 1 | 中世紀木構 | `medieval` | 現實 | 西北歐，13–16 世紀 |
| 2 | 沙漠泥磚 | `desert` | 現實 | 北非、中東，傳統聚落 |
| 3 | 古典石砌 | `classical` | 現實 | 希臘羅馬→文藝復興→19 世紀巴黎 |
| 4 | 中華木構 | `chinese` | 現實 | 明清 |
| 5 | 現代色塊 | `modern` | 現實 | 20–21 世紀 |
| 6 | 東方奇幻 | `eastern_fantasy` | 虛構 | 東亞神話、仙山樓閣 |
| 7 | 工業蒸汽 | `steampunk` | 虛構 | 維多利亞工業時代的幻想延伸 |
| 8 | 暗黑哥德 | `gothic` | 虛構 | 哥德建築的黑暗奇幻版 |
| 9 | 魔法巫居 | `arcane` | 虛構 | 童話、巫師 |

（另有 `draft-detail` 細節草稿：只作為新風格的程式起點，不是正式風格。）

---

## 1. 一個風格由什麼組成（變化從哪裡來）

**風格是專案層級的環境設定**（和季節一樣，在「專案設定」裡選），套用到所有建築；沒有單格上色、沒有風格筆刷或油漆桶。文件只存 `TownDocument.styleId`。所以同一個專案裡的變化，全部來自下面這幾層由種子決定的規則。

VoxelDreamer 只有少數幾種風格，但每棟房子看起來不同。做法是在一個風格內疊加幾層「有規則的變化」，每層都由種子決定，所以同一份檔案每次生成結果相同。

| 層 | 決定單位 | 內容 |
|---|---|---|
| **子色盤** | 每棟建築（相連房屋為一棟） | 每個風格 2–3 組互相協調的材質組，整棟挑一組。相鄰兩棟避免挑到同一組。 |
| **樓層分段** | 每一層 | 基座層（一樓）／中段（中間樓層）／頂層（最上層與山牆）各自有材質池。 |
| **屋頂** | 每棟建築 | 屋頂形狀由平面輪廓決定（見 §3）；風格只決定「允許哪些屋頂」與坡度、出簷、屋脊。 |
| **開口** | 每面牆 | 窗型、窗距節奏、門型。 |
| **形態呈現** | 每格 | 門廊、遮棚、天橋等每種形態在此風格下長什麼樣（§2）。 |
| **點綴** | 每格，機率 | 燈、植栽、招牌、煙囪等，少量撒點。 |

材質角色（程式中的 `MaterialRole`）：

| 角色 | 用途 |
|---|---|
| `base` | 基座、勒腳、一樓牆（基座層） |
| `wall` | 中段牆面 |
| `wall_upper` | 頂層牆面、山牆 |
| `structure` | 柱、梁、木骨架、角柱 |
| `trim` | 樓層帶、簷口、窗台、飾邊 |
| `roof` | 屋面 |
| `floor` | 樓板、平台、橋面 |
| `railing` | 欄杆、女兒牆 |
| `opening` | 門、窗框、百葉 |
| `glass` | 玻璃、窗格 |

每個子色盤都要填滿這 10 個角色。

---

## 2. 必須呈現的結構形態

結構只有三種筆刷，依鄰居變成 13 種形態（程式：`src/engine/spatial/cellForms.ts`）。每個風格都要為每種形態寫出呈現方式。

| 筆刷 | 形態 | 條件 |
|---|---|---|
| 房屋 | `room` 房間 | 在地面或其他結構上 |
| | `jetty` 出挑 | 下方是空的，旁邊有房屋 |
| | `stilted_room` 架柱房 | 下方是空的，旁邊沒有房屋 |
| 門廊 | `porch` 有頂門廊 | 在地面、貼著牆 |
| | `platform` 平台 | 在地面、不貼牆 |
| | `terrace` 屋頂露台 | 在房屋或遮棚的頂上 |
| | `balcony` 陽台 | 懸空、貼著牆 |
| | `bridge` 天橋 | 懸空，一排門廊兩端都接到房屋 |
| | `stilted_deck` 架柱平台 | 懸空、不貼牆，或疊在另一個平台上 |
| 遮棚 | `awning` 雨棚 | 貼一面牆 |
| | `covered_walk` 有頂走廊 | 夾在兩面相對的牆之間 |
| | `stall` 攤位 | 獨立 |
| （保留） | `stair` 樓梯 | 目前不開放 |

此外每個風格都要定義：**牆面**（窗、門、轉角、樓層線）、**屋頂**（屋面、簷口、山牆、屋脊）、**拱**（天橋下方、有頂走廊開口、門洞）。

### 2.1 結構規則：每個風格都要填的情況

除了上表的單格形態，每個風格都要寫出下面四類情況的呈現。它們都由引擎判斷，風格只決定長什麼樣。

| 類別 | 情況 | 引擎判斷 |
|---|---|---|
| **疊放** | 房屋疊房屋 | 樓層分段：最下層＝基座、中間＝中段、最上層＝頂層 |
| | 門廊在房屋頂上 | `terrace` |
| | 遮棚在房屋頂上 | 屋頂上的雨棚／攤位（同 `awning`／`stall` 規則） |
| | 房屋在門廊或遮棚上 | 下方結構撐住，房屋為 `room` |
| **相鄰** | 房屋貼房屋、同高 | 合併成一棟，內牆打通（passage），屋頂連成一片 |
| | 房屋貼房屋、不同高 | 低的屋頂靠到高的牆上變成單坡（lean-to），交界做退縮線（setback） |
| | 房屋貼門廊 | 門廊那側開門（每個房間至少一扇門） |
| | 房屋貼遮棚 | 遮棚變 `awning` |
| | 門廊貼門廊 | 地板連續，只在開放側加欄杆 |
| | 兩棟不同的房子相鄰 | 子色盤不同（同一風格內的顏色變化） |
| **懸空** | 房屋下方是空的 | 旁邊有房屋＝`jetty`；沒有＝`stilted_room`（柱子到地面） |
| | 門廊下方是空的 | 兩端接房屋＝`bridge`；貼牆＝`balcony`；其他＝`stilted_deck` |
| | 懸空好幾層 | 柱子一路延伸到地面或下方的結構 |
| **隔一格**（空格 = junction） | 兩面牆相對（巷道） | `alley`；上方有頂＝`arcade` |
| | L 型內角 | `corner_nook` |
| | 三面被圍 | `cove` |
| | 四面被圍（內院） | `courtyard`；上方有頂＝`atrium` |

---

## 3. 共用詞彙

### 3.1 屋頂

屋頂形狀由平面輪廓決定，風格從自己允許的清單裡挑。

| 屋頂 | id | 說明 | 用在 |
|---|---|---|---|
| 雙坡（人字） | `gable` | 兩面坡，兩端山牆 | 中世紀、北方民居 |
| 四坡 | `hip` | 四面坡，無山牆 | 古典、中華（廡殿） |
| 歇山 | `hip_gable` | 下半四坡、上半雙坡，有小山花 | 中華、東方奇幻 |
| 懸山／硬山 | `gable_overhang` / `gable_flush` | 雙坡，山牆出挑／不出挑 | 中華民居 |
| 攢尖 | `pyramid` | 四角或八角收成一點 | 亭、塔頂 |
| 孟莎（復折） | `mansard` | 下段陡、上段緩，常配老虎窗 | 古典（巴黎） |
| 荷蘭複折 | `gambrel` | 雙坡但每面折一次 | 中世紀穀倉、魔法巫居 |
| 半山牆（截角） | `jerkinhead` | 山牆頂端截一小段坡 | 中世紀、魔法巫居 |
| 平頂＋女兒牆 | `flat_parapet` | 平頂，四周矮牆 | 沙漠、現代 |
| 穹頂 | `dome` | 半球或洋蔥形 | 沙漠（清真寺、浴場） |
| 筒拱 | `barrel` | 半圓柱形 | 工業蒸汽 |
| 鋸齒 | `sawtooth` | 連續單坡＋高側窗 | 工業蒸汽（工廠） |
| 單坡 | `shed` | 一面坡 | 雨棚、加建 |

坡度以「每格高度升幾格」表示：陡（1:1）、中（1:2）、緩（1:3）。

### 3.2 拱

| 拱 | id | 說明 | 用在 |
|---|---|---|---|
| 平過梁 | `lintel` | 直梁，無拱 | 中世紀木構、現代、中華 |
| 半圓拱 | `round` | 羅馬式 | 古典、中世紀石砌 |
| 弓形拱 | `segmental` | 比半圓扁 | 古典、工業蒸汽 |
| 尖拱 | `pointed` | 兩段弧交於頂點 | 暗黑哥德 |
| 馬蹄拱 | `horseshoe` | 圓拱下緣內收 | 沙漠 |
| 多葉拱 | `polylobed` | 多瓣 | 沙漠（裝飾門） |
| 月洞門 | `moon` | 圓形門洞 | 中華、東方奇幻 |
| 鐵桁架 | `truss` | 三角桁架，不是拱 | 工業蒸汽 |

### 3.3 天橋

| 橋型 | 說明 |
|---|---|
| 木棧橋 | 木板橋面＋木欄杆，可加頂蓋 |
| 石拱橋 | 下方一個或多個拱，實心欄板 |
| 有頂廊橋 | 兩側半牆＋屋頂，像一段走廊 |
| 鐵桁橋 | 兩側三角桁架 |
| 拱背橋 | 橋面中間拱起（中華、東方奇幻） |

### 3.4 立面格子與細部元件

一格房屋的每面牆是 **5×5 的立面格子**（stride 6，扣掉和鄰格共用的邊線）。`u` 是沿著牆的水平位置（0–4），`v` 是從樓板往上的高度（0–4）。轉角柱、樓層線是格子外圍的「邊」，由邊的規則畫，不在這 5×5 裡。下面的圖由上往下是 v=4 → v=0，`G` 玻璃、`T` 飾邊、`S` 結構（木／柱）、`W` 牆、`D` 門、`·` 牆面本身。

**窗型**

| id | 圖（v4→v0） | 用在 |
|---|---|---|
| `slit` 窄窗 | `·····` `··T··` `··G··` `··G··` `·····` | 中世紀基座層、哥德基座層 |
| `wide` 寬窗 | `SSSSS` `·GGG·` `·GGG·` `·TTT·` `·····` | 中世紀上層 |
| `grille` 格柵小窗 | `·····` `·····` `··L··` `··L··` `·····`（L＝木活板門豎立當格柵） | 沙漠 |
| `arched` 圓拱窗 | `··T··` `·GGG·` `·GGG·` `·GGG·` `·TTT·`（頂端拱心石） | 古典 |
| `pointed` 尖拱窗 | `··T··` `·TGT·` `·GGG·` `·GGG·` `·GGG·`（瘦高、尖頂） | 哥德 |
| `lattice` 格扇 | `·SSS·` `·LLL·` `·LLL·` `·LLL·` `·SSS·`（L＝活板門豎立） | 中華、東方奇幻 |
| `porthole` 舷窗 | `·····` `·TGT·` `·GGG·` `·TGT·` `·····`（十字形） | 工業蒸汽、魔法巫居 |
| `strip` 水平帶窗 | `·····` `GGGGG` `GGGGG` `·····` `·····` | 現代（中段） |
| `curtain` 落地窗 | `GGGGG` `GGGGG` `GGGGG` `GGGGG` `·····` | 現代（基座、頂層） |
| `paper` 紙窗 | 同 `lattice`，活板門後一格放發光方塊 | 東方奇幻 |

**門型**：門一律在 `u=2`、`v=0–1`。門楣有四種：`beam`（v=2 的 u1–3 放橫木）、`arch`（v=2 的 u1、u3 放飾邊，u2 留空當拱頂）、`moon`（u1–3、v0–3 挖成圓形門洞，不放門）、`none`。

**柱型**（門廊、架空、天橋用的柱子）

| id | 做法 |
|---|---|
| `log` | 結構原木 1×1，頂端加倒置階梯斜撐 |
| `column` | 1×1 柱身（structure），柱腳和柱頭各一塊飾邊 |
| `pier` | 1×1 基座材質的墩，墩與墩之間在頂部做拱（見拱型） |
| `red_post` | 1×1 紅柱，柱腳石墩，柱頭兩層倒置階梯（斗拱） |
| `pilotis` | 1×1 細柱，沒有斜撐、沒有柱頭 |
| `iron` | 1×1 金屬柱，頂端兩側鐵柵斜撐 |
| `buttress` | 1×1 石墩，頂端一段倒置階梯往牆面撐（飛扶壁） |
| `root` | 原木柱，每往下 2 格水平偏移 1 格（扭曲） |

**托架**（出挑、陽台的下緣）：`stairs`（倒置階梯斜撐）、`corbel`（每隔一格一塊飾邊方塊）、`dougong`（兩層倒置階梯，往外一層比一層長）、`clean`（不加，懸挑下緣保持乾淨）。

**橋型配方**（天橋格）

| id | 做法 |
|---|---|
| `covered_timber` | 四角柱、兩側簷梁、小雙坡頂（中世紀） |
| `gallery` | 紅柱、兩側欄杆（美人靠）、捲棚頂，屋簷兩端起翹（中華） |
| `humpback` | 一整條天橋的中段比兩端高一格，橋面用階梯接（東方奇幻、中華長橋） |
| `stone_arch` | 兩側實心矮牆，橋面下 1 格整片基座，兩端各 2 格往下延伸成拱腳（古典半圓、沙漠馬蹄、哥德尖拱的差別在拱腳的形狀） |
| `glass_tube` | 兩側整面玻璃到 4 格高，頂部薄板（現代） |
| `truss` | 兩側鐵柵欄 3 格高，頂弦一條結構，兩端斜撐（工業蒸汽） |
| `crystal_vine` | 原木欄杆，四角柱頂放發光晶體，欄杆間垂藤（魔法巫居） |

**空隙擺設**（隔一格的情況）

| 情況 | 可選配方 |
|---|---|
| 巷道 `alley` | `beam_lantern` 橫梁吊燈、`fabric` 橫拉布篷、`lantern_string` 一串燈籠、`pipes` 管線鐵梁、`vines` 藤蔓、`slab_canopy` 薄板雨遮、`flying_arch` 尖拱飛橋 |
| 轉角 `corner_nook` | 一個擺件方塊：木桶、陶罐、雕像、石燈籠、太湖石、貨箱、魂燈、藥草盆栽 |
| 三面圍 `cove` | 乾草堆、水缸、長椅、晶簇 |
| 內院 `courtyard` | `well` 井、`fountain` 噴泉、`tree` 一棵樹、`lawn` 草坪與盆栽、`magic_circle` 魔法陣、`boiler` 鍋爐 |
| 有頂巷道 `arcade`／有頂內院 `atrium` | 頂下吊一盞該風格的燈 |

---

## 4. 各風格

每個風格都照同一個格式寫：識別、子色盤、樓層分段、屋頂、牆與開口、拱、各形態的呈現、點綴、禁忌。

### 0. 純模型 `neutral`

驗證相鄰演算法用。每格一個純色量體，不畫屋頂、窗與細節（已實作：`src/engine/spatial/massing.ts`）。

| 形態 | 呈現 |
|---|---|
| room / jetty | 實心方塊（`white_terracotta` 桃橘色） |
| stilted_room | 實心方塊＋四角柱到地面 |
| porch | 地板＋頂板＋外側柱 |
| platform | 地板 |
| terrace / balcony / bridge | 地板＋開放側的白色邊條 |
| stilted_deck | 地板＋四角柱到地面 |
| awning | 從牆往外下斜的綠色斜板 |
| covered_walk | 綠色平頂 |
| stall | 綠色頂板＋四根綠柱 |

---

### 1. 中世紀木構 `medieval`

**識別**：白灰泥配深色木骨架，一樓是石砌，上層往外出挑，陡斜屋頂配老虎窗與煙囪。看板裡最多的類型。

**子色盤**

| 角色 | `medieval.oak_plaster` 深木白泥 | `medieval.spruce_stone` 雲杉石屋 | `medieval.timber_brick` 紅磚木構 |
|---|---|---|---|
| base | cobblestone、stone_bricks、mossy_cobblestone | stone_bricks、andesite | bricks、stone_bricks |
| wall | calcite、white_terracotta | spruce_planks | white_terracotta |
| wall_upper | calcite | spruce_planks、stripped_spruce_log | white_terracotta、mud_bricks |
| structure | dark_oak_log、stripped_dark_oak_log | spruce_log | dark_oak_log |
| trim | dark_oak_planks | stripped_spruce_log | spruce_planks |
| roof | dark_oak 階梯／半磚 | deepslate_tiles 系 | spruce 階梯／半磚 |
| floor | spruce_planks | oak_planks | spruce_planks |
| railing | dark_oak_fence | spruce_fence | dark_oak_fence |
| opening | spruce_door、spruce_trapdoor（百葉） | dark_oak_door | spruce_door |
| glass | glass_pane | glass_pane | glass_pane |

**樓層分段**：一樓石砌（base）；二樓以上灰泥加木骨架，骨架有直柱、斜撐、X 撐三種圖樣，由種子挑；山牆用 wall_upper，最上方可放小窗。

**屋頂**：允許 `gable`、`jerkinhead`、`gambrel`；坡度陡（1:1）；出簷 1 格；L 型和 T 型平面接成連續屋脊；長屋頂每 2–3 格加一個老虎窗；每棟一根石砌煙囪，放在山牆端。

**牆與開口**：窗 1×2 或 2×2，每格最多一扇；窗框用 trim，下面加花箱（機率）；門在一樓，門框用 structure。

**拱**：木構部分用 `lintel`；石砌一樓的大門和通道用 `round`。

| 形態 | 呈現 |
|---|---|
| room | 如上：石砌一樓、木骨架上層 |
| jetty | 上層外推 1 格，下緣用斜撐木托架（stairs 倒置）|
| stilted_room | 木柱架高，柱間加 X 撐；下方可以當倉庫 |
| porch | 木柱＋單坡小屋頂，與主屋頂同材質 |
| platform | 木板平台，石砌邊緣 |
| terrace | 木板地＋木欄杆 |
| balcony | 木托架撐住的木陽台，欄杆用 fence |
| bridge | 有頂木廊橋（兩側半牆＋小雙坡頂）；跨 3 格以上時下方加一個石拱 |
| stilted_deck | 木棧台，柱子用 log，柱間斜撐 |
| awning | 單坡木雨棚，用 trapdoor 或 stairs，下方木托架 |
| covered_walk | 木梁加單坡頂，兩端木柱 |
| stall | 木攤架＋條紋布頂（紅白、藍白羊毛），依種子挑顏色 |

**點綴**：吊燈籠（lantern）、木桶、花箱、招牌（掛旗）、水車（貼近水邊時）。
**禁忌**：不用平頂；不用大面玻璃；石砌不超過兩層。

**設計理念**：溫暖、擁擠、手作感的小鎮。房子「頭重腳輕」：石砌的一樓穩穩落地，越往上越輕、越往外推，最後收在一個陡而深色的屋頂。輪廓的重點是 **陡屋頂＋煙囪＋出挑**，三者之一缺了就不像中世紀。木骨架是立面的節奏：每層一種圖樣，同一棟不同層可以不同，讓整棟像是不同年代加蓋的。

**細部規格**（實作者照此做）

- 立面：基座層 `slit`；上層 `wide`；骨架圖樣 直柱／X 撐／人字撐 每棟每層挑一種。
- 門：`beam`。柱：`log`。托架：`stairs`。橋：`covered_timber`。
- 門廊：柱＋單坡屋頂（頂端在牆邊、往外降 2 格）。雨棚：單坡階梯（降 1 格）。有頂走廊：上緣一層半磚頂。攤位：柵欄柱＋條紋羊毛頂（紅白、藍白、黃綠）＋木桶櫃台。
- 空隙：巷道 `beam_lantern`；轉角木桶；三面圍乾草堆；內院 `well`。
- **獨有**：骨架圖樣、出挑下的斜撐、每塊屋頂一根石砌煙囪。

**結構規則**（已實作：`src/engine/spatial/styles/medieval.ts`）

| 類別 | 情況 | 呈現 |
|---|---|---|
| 疊放 | 房屋疊房屋 | 基座層石砌（窗是石牆裡的窄窗＋木過梁）；中段與頂層是灰泥加木骨架，骨架圖樣（直柱／X 撐／人字撐）每棟每層由種子挑一種；樓層之間有一道橫木 |
| | 門廊在房屋頂上 | 屋頂露台：木地板＋開放側木欄杆 |
| | 遮棚在房屋頂上 | 同地面上的雨棚或攤位 |
| 相鄰 | 同高房屋 | 合併、內牆打通、屋頂連成 L／T 型 |
| | 不同高房屋 | 低屋頂靠牆變單坡；交界用木梁收邊 |
| | 房屋貼門廊 | 門開向門廊，門楣是木梁 |
| | 兩棟相鄰 | 三組子色盤中挑不同的一組（深木白泥／雲杉石屋／紅磚木構） |
| 懸空 | 出挑 `jetty` | 出挑那層的外緣下方加木斜撐（倒置階梯） |
| | 架柱房 `stilted_room` | 四角原木柱到地面，柱頂加斜撐 |
| | 陽台 `balcony` | 外緣下方木斜撐，欄杆用柵欄 |
| | 天橋 `bridge` | 有頂木廊橋：四角柱、兩側簷梁、小雙坡頂 |
| | 架柱平台 `stilted_deck` | 原木柱到地面，柱頂斜撐 |
| 隔一格 | 巷道 `alley` | 簷高處橫一根木梁，中間吊一盞燈籠 |
| | 有頂巷道 `arcade` | 頂下吊燈籠 |
| | L 型內角 `corner_nook` | 地面放木桶 |
| | 三面圍 `cove` | 地面放乾草堆 |
| | 內院 `courtyard` | 中央一口井（石圈、水、兩根柱、小屋頂） |
| 屋頂 | 每塊屋頂 | 階梯方塊做斜面、屋脊用半磚、簷口外挑一格；每塊屋頂一根石砌煙囪，放在山牆端 |
| 遮棚 | 攤位 `stall` | 柵欄柱＋條紋羊毛頂（紅白／藍白／黃綠，依種子）＋木桶櫃台；遮棚上方不再加屋頂 |

---

### 2. 沙漠泥磚 `desert`

**識別**：厚實的泥磚牆、小窗、平頂露台與女兒牆、馬蹄拱、彩色條紋布棚、內院。牆面以暖色系為主，偶爾點綴藍色或綠色的釉面飾邊。

**子色盤**

| 角色 | `desert.sandstone` 砂岩 | `desert.mud` 泥磚 | `desert.red` 紅砂 |
|---|---|---|---|
| base | cut_sandstone、smooth_sandstone | packed_mud | red_sandstone、cut_red_sandstone |
| wall | smooth_sandstone、sandstone | mud_bricks | smooth_red_sandstone、orange_terracotta |
| wall_upper | smooth_sandstone | mud_bricks、packed_mud | smooth_red_sandstone |
| structure | stripped_acacia_log | stripped_jungle_log | stripped_acacia_log |
| trim | chiseled_sandstone、cyan_terracotta（釉飾） | smooth_sandstone | cut_red_sandstone、light_blue_terracotta |
| roof | smooth_sandstone 半磚（平頂） | packed_mud 半磚 | smooth_red_sandstone 半磚 |
| floor | smooth_sandstone | packed_mud | cut_red_sandstone |
| railing | sandstone_wall | mud_brick_wall | red_sandstone_wall |
| opening | acacia_door、acacia_trapdoor | jungle_door | acacia_door |
| glass | 無玻璃（用 trapdoor 格柵當窗） | 同左 | 同左 |

**樓層分段**：上下差異小；越往上牆越薄、越往內退（setback）；頂層四周是女兒牆，頂端可做城垛（城堡式）或圓弧收頂（民居）。

**屋頂**：只允許 `flat_parapet`，大型建築加 `dome`（每個聚落最多 1–2 個）；頂上可放木梁或露台。

**牆與開口**：窗小而深，可以用木格柵（類似 mashrabiya），一面牆最多兩扇；門洞是馬蹄拱，門楣上有釉面飾帶；牆頭有一排出挑的木梁頭（stripped_acacia 外露 1 格）。

**拱**：`horseshoe` 為主，裝飾大門用 `polylobed`；有頂走廊開口用連續拱廊。

| 形態 | 呈現 |
|---|---|
| room | 厚牆量體，四角可略加厚 |
| jetty | 木梁支撐的出挑木屋（mashrabiya 凸窗） |
| stilted_room | 下方改成拱廊（不用柱，用拱），讓房屋看起來坐在拱上 |
| porch | 拱廊，拱上方平頂 |
| platform | 砂岩平台，邊緣一圈矮牆 |
| terrace | 屋頂露台＋女兒牆，鋪地毯（彩色 carpet），角落放盆栽 |
| balcony | 木格柵封閉陽台（mashrabiya） |
| bridge | 泥磚拱橋：實心欄板，下方一個馬蹄拱；也可做成橫跨巷道的房間（有頂） |
| stilted_deck | 拱支撐的平台 |
| awning | 彩色條紋布棚，從牆往外斜拉，用 acacia 細桿撐住 |
| covered_walk | 巷道上方搭木梁＋布篷（souk 市集式） |
| stall | 布棚攤位；顏色從 橙／白、藍／白、紅／黃 三組裡依種子挑 |

**點綴**：陶罐（decorated_pot）、棕櫚、地毯、吊燈（lantern）、水井。
**禁忌**：不用斜屋頂（穹頂除外）；不用冷灰色石材；不做大窗。

**設計理念**：厚、沉、遮陽。牆是主角，開口是例外：大面的暖色泥牆上只開幾個小而深的洞，陰影比裝飾重要。輪廓是 **平頂＋階梯式內退＋女兒牆**，像一堆疊起來的方盒，偶爾一個穹頂打破天際線。生活在屋頂上發生，所以露台、布棚、地毯是立面的一部分。木梁頭從牆頂露出來（vigas），是唯一的「線」。

**細部規格**（實作者照此做）

- 立面：全部 `grille`（一面牆最多 1 扇，基座層可 0 扇）；轉角不加柱，和牆面同材質（`flush`）。
- 牆頂：頂層外牆上緣每隔 2 格伸出一根原木梁頭（往外 1 格）。
- 女兒牆：頂層房屋上方一圈 1 格高矮牆；城堡式子色盤做成城垛（每隔一格）。
- 門：`arch`（馬蹄拱）。柱：`pier`（墩與墩之間做馬蹄拱）。托架：`corbel`。橋：`stone_arch`（馬蹄拱腳）。
- 門廊：墩＋頂部一圈厚帶，做成拱廊。雨棚：條紋羊毛斜拉（橙白、藍白、紅黃），細木桿撐住。有頂走廊：頂部整片條紋布（市集）。攤位：布棚＋陶罐。
- 空隙：巷道 `fabric`；轉角陶罐；三面圍水缸；內院 `fountain`＋棕櫚。
- 屋頂：平頂，面材用屋頂材質的整塊方塊；聚落最大的那棟加穹頂（待引擎支援）。
- **獨有**：梁頭、女兒牆與城垛、用拱代替柱、布篷巷道。

**結構規則**（待實作）

| 類別 | 呈現 |
|---|---|
| 疊放 | 越往上越內退；頂層四周女兒牆；房屋頂上的門廊＝鋪地毯的屋頂露台 |
| 相鄰 | 同高房屋合併成一塊平頂；不同高時低的屋頂變成高房屋的露台；兩棟相鄰時子色盤不同（砂岩／泥磚／紅砂） |
| 懸空 | 房屋或平台下方是空的時候，用拱撐起，不用柱；陽台做成木格柵封閉凸窗；天橋是泥磚拱橋，或做成橫跨巷道的房間 |
| 隔一格 | 巷道上方拉布篷（souk 市集）；L 型內角放陶罐；三面圍放水缸；內院中央是噴水池並種一棵棕櫚 |
| 屋頂 | 平頂＋女兒牆；聚落最大的那棟可以加一個穹頂 |

---

### 3. 古典石砌 `classical`

**識別**：對稱立面、柱廊、山花（三角楣）、半圓拱窗、清楚的三段式（基座／柱身／簷部）。涵蓋希臘羅馬神廟、文藝復興宮殿，以及 19 世紀巴黎的磚牆加孟莎屋頂（看板中的例子）。

**子色盤**

| 角色 | `classical.marble` 大理石 | `classical.travertine` 暖石 | `classical.paris` 巴黎 |
|---|---|---|---|
| base | polished_andesite、stone_bricks | polished_granite | stone_bricks |
| wall | quartz_block、smooth_quartz | smooth_sandstone、diorite | bricks |
| wall_upper | smooth_quartz | smooth_sandstone | white_concrete、calcite |
| structure | quartz_pillar | quartz_pillar、sandstone_wall | stone_brick_wall |
| trim | chiseled_quartz_block、quartz 階梯 | cut_sandstone | smooth_stone、stone 階梯 |
| roof | terracotta、granite 階梯 | bricks 階梯 | oxidized_cut_copper、weathered_cut_copper（青銅色）、deepslate_tiles |
| floor | smooth_quartz | polished_granite | spruce_planks |
| railing | quartz 半磚加 end_rod（欄杆柱） | sandstone_wall | iron_bars（鑄鐵欄杆） |
| opening | birch_door | dark_oak_door | dark_oak_door |
| glass | glass_pane | glass_pane | glass_pane |

**樓層分段**：一樓是粗面石基座（base，可加水平溝縫）；中段每格一根壁柱（structure）、窗對齊；頂層加一道厚簷口（trim 出挑 1 格），上方是屋頂或女兒牆欄杆。

**屋頂**：允許 `hip`（緩坡 1:3）、`mansard`（巴黎色盤）、`dome`（大型建築的中央）；正立面中央是 `gable`，形成山花。孟莎屋頂每格放一個老虎窗。

**牆與開口**：窗直立長方（1×2、1×3），一樓用半圓拱窗；立面必須對稱，門在正中；窗上方有小簷或小山花，依種子挑。

**拱**：`round` 為主，`segmental` 為輔；有頂走廊做成連續拱廊（arcade）。

| 形態 | 呈現 |
|---|---|
| room | 三段式立面，壁柱分格 |
| jetty | 石托架撐住的凸窗或陽台式出挑 |
| stilted_room | 下方改成柱廊（列柱），房屋像架在柱廊上 |
| porch | 列柱門廊（portico）＋山花頂，柱數依寬度 |
| platform | 石階基座（stylobate），邊緣一階 |
| terrace | 石欄杆（balustrade）露台 |
| balcony | 石托架陽台＋石欄杆；巴黎色盤用鑄鐵欄杆 |
| bridge | 石拱橋，一格一個半圓拱，實心欄杆 |
| stilted_deck | 拱廊支撐的平台（高架引水道式） |
| awning | 細鐵架玻璃雨棚，或帆布遮陽棚（巴黎咖啡館） |
| covered_walk | 連續拱廊（arcade） |
| stall | 帆布攤位，配石柱基 |

**點綴**：雕像（armor_stand 也可以）、噴泉、盆栽、街燈。
**禁忌**：不用木骨架；不做不對稱立面；不用鮮豔色。

**設計理念**：秩序與比例。每一格立面都是同一個模組重複：壁柱—窗—壁柱，上下三段（基座、柱身、簷部）清楚分開。輪廓是 **緩坡屋頂＋厚簷口**，正面中央用山花或圓頂強調中軸。材質淺而均勻，靠光影（凸出的簷口、壁柱）而不是顏色變化來表現。巴黎子色盤把同一套秩序換成磚牆加青銅色孟莎頂。

**細部規格**（實作者照此做）

- 立面：基座層 `arched`（粗面石牆）；中段與頂層 `arched` 或長方窗，每格都開窗（`every`），強調重複。
- 轉角與牆面分格處用 `column`（石英柱）當壁柱；樓層線是一道凸出的飾邊；頂層上緣是 2 格厚的簷口（往外 1 格）。
- 門：`arch`（半圓拱＋拱心石）。柱：`column`。托架：`corbel`。橋：`stone_arch`（半圓拱腳）。
- 門廊：列柱門廊，柱撐一片飾邊平頂，前緣做小山花（三角形，最高 2 格）。雨棚：條紋布（綠白、深藍白）咖啡館式。有頂走廊：連續拱廊（墩＋半圓拱）。攤位：布棚＋石柱腳。
- 架空房屋：下方改成列柱（`column` 每格四角），房子像坐在柱廊上。
- 空隙：巷道兩側柱廊；轉角雕像；三面圍長椅；內院 `fountain`（中央柱＋水池）。
- 屋頂：四角頂（緩坡，需要引擎支援 1:2 坡度）；巴黎子色盤用孟莎頂＋每格一個老虎窗。
- **獨有**：壁柱分格、厚簷口、列柱架空、山花門廊。

**結構規則**（待實作）

| 類別 | 呈現 |
|---|---|
| 疊放 | 一樓粗面石基座；中段壁柱分格；頂層加厚簷口與欄杆；房屋頂上的門廊＝石欄杆露台 |
| 相鄰 | 同高合併成對稱的長立面；不同高時低處做成廊或露台；子色盤：大理石／暖石／巴黎 |
| 懸空 | 房屋下方是空的時候用列柱撐起（柱廊）；天橋是半圓石拱橋；架柱平台做成高架引水道式拱廊 |
| 隔一格 | 巷道兩側做連續拱廊；L 型內角放雕像；內院是有噴泉的迴廊中庭（cloister） |
| 屋頂 | 緩坡四坡頂；巴黎色盤用孟莎頂加老虎窗；正立面中央加山花 |

---

### 4. 中華木構 `chinese`

**識別**：台基、紅柱、灰磚牆、深色瓦屋頂、起翹的簷角、斗拱、月洞門、格扇窗與燈籠。屋頂有清楚的等級：廡殿 > 歇山 > 懸山 > 硬山 > 攢尖（亭）。

**子色盤**

| 角色 | `chinese.palace` 宮殿紅牆 | `chinese.courtyard` 民居灰磚 | `chinese.jiangnan` 江南白牆 |
|---|---|---|---|
| base | polished_andesite、smooth_stone（台基） | stone_bricks | stone_bricks |
| wall | red_terracotta、red_concrete | stone_bricks、polished_andesite | white_concrete、calcite |
| wall_upper | red_terracotta | stone_bricks | white_concrete |
| structure | red_terracotta、stripped_mangrove_log（紅柱） | dark_oak_log | dark_oak_log |
| trim | warped_planks、cyan_terracotta（青綠彩畫）、gold_block（少量） | dark_oak_planks | dark_oak_planks |
| roof | yellow_terracotta 階梯（皇家）、deepslate_tiles | deepslate_tiles、blackstone | deepslate_tiles |
| floor | smooth_stone | stone_bricks | dark_oak_planks |
| railing | quartz 半磚加 white 牆（漢白玉欄杆） | dark_oak_fence | dark_oak_fence |
| opening | dark_oak_door、mangrove_trapdoor（格扇） | dark_oak_door | dark_oak_trapdoor |
| glass | 不用玻璃，用 trapdoor／fence 做格扇 | 同左 | 同左 |

**樓層分段**：一定有台基（基座層下方加高 1 格石台）；柱網外露，柱間填牆或格扇；簷下一圈斗拱（trim，用階梯倒置堆疊）；樓層之間有平座（外圍迴廊）。

**屋頂**：
- 依建築大小與等級選擇：大型主殿用 `hip`（廡殿）或 `hip_gable`（歇山），一般民居用 `gable_overhang`（懸山）或 `gable_flush`（硬山），亭子用 `pyramid`（攢尖）。
- 坡度做成凹曲線：上陡下緩。
- 四角起翹 1–2 格，兩端加鴟吻。
- 出簷深，2 格。
- 多層建築每層都有腰簷，做成重簷。

**牆與開口**：開間是奇數，正中開門；格扇窗用 trapdoor 圖樣，從看板的格窗圖樣挑；月洞門與花窗用在院牆。

**拱**：主要用 `lintel`（木構不用拱）；院牆用 `moon`；石橋用 `round`。

| 形態 | 呈現 |
|---|---|
| room | 台基＋紅柱＋格扇＋深簷 |
| jetty | 平座迴廊：斗拱挑出一圈木廊 |
| stilted_room | 吊腳樓：木柱架空，常見於山地或水邊 |
| porch | 前廊：柱子外露的廊子，連接主屋頂 |
| platform | 石台基＋石欄杆 |
| terrace | 屋頂露台很少見，改成「平座＋欄杆」 |
| balcony | 美人靠（向外彎的座椅欄杆） |
| bridge | 廊橋（有頂、兩側欄杆）；寬度在 3 格以上時改成拱背石橋 |
| stilted_deck | 水榭：木柱撐起的臨水平台 |
| awning | 短簷雨棚：瓦片單坡，簷角微翹 |
| covered_walk | 遊廊：柱＋捲棚頂（圓弧頂） |
| stall | 攤位：木架＋布棚，掛紅燈籠 |

**點綴**：紅燈籠（看板中的中式燈籠）、石獅、香爐、竹子、太湖石。
**禁忌**：不用尖拱；不用大面玻璃；屋頂不能是平頂；柱子不能藏在牆裡。

**設計理念**：屋頂是建築，牆只是屏風。結構是柱網：柱子立在台基上撐起巨大的屋頂，柱間才填牆或格扇，所以 **柱子一定要露在外面**。輪廓是 **台基＋深出簷＋起翹的屋角**，屋頂佔整棟高度的一半視覺重量。等級感來自屋頂形式（廡殿 > 歇山 > 懸山 > 硬山）與色彩（宮殿紅牆黃瓦，民居灰磚黑瓦，江南白牆黛瓦）。

**細部規格**（實作者照此做）

- 台基：一樓房屋在地面時，外圍多一圈 1 格寬、1 格高的石台（基座材質），門前放 1 格石階。
- 立面：柱間用 `lattice` 格扇（每格都是）；基座層正中那格是門；轉角與分格處用 `red_post`（紅柱外露，比牆面凸出 1 格）。
- 簷下：每層上緣一圈 `dougong`（兩層倒置階梯斗拱）。
- 門：`beam`（院牆用 `moon` 月洞門）。柱：`red_post`。托架：`dougong`。橋：`gallery`，跨距 3 格以上改 `humpback`。
- 門廊：前廊，紅柱＋與主屋同材質的單坡瓦頂，兩端起翹。雨棚：短瓦簷，端部起翹 1 格。有頂走廊：遊廊，紅柱＋捲棚頂。攤位：木架＋布棚＋紅燈籠。
- 陽台：美人靠（往外彎的欄杆：欄杆外側多一排倒置階梯）。架空房屋：吊腳樓（紅柱或原木柱到地面）。
- 空隙：巷道兩側是院牆，牆上開花窗；轉角太湖石；三面圍水缸；內院 `tree`＋香爐（四合院）。
- 屋頂：大型主殿（3 格以上）用歇山或廡殿，民居用懸山或硬山，亭用攢尖；出簷 2 格；四角起翹（待引擎支援）；屋脊兩端鴟吻（屋脊端點加一個高一格的方塊）。
- **獨有**：台基、外露紅柱、斗拱、起翹、月洞門。

**結構規則**（待實作）

| 類別 | 呈現 |
|---|---|
| 疊放 | 一定有石台基；每層都有腰簷（重簷）；樓層之間有平座迴廊 |
| 相鄰 | 同高合併成多開間的大殿；不同高時低的做成廂房，屋頂靠主殿；子色盤：宮殿紅牆／民居灰磚／江南白牆 |
| 懸空 | 房屋下方是空的時候做吊腳樓；天橋是廊橋，跨距大時改成拱背石橋；平台做成水榭 |
| 隔一格 | 巷道兩側是院牆，牆上開月洞門或花窗；L 型內角放太湖石；內院做成四合院中庭（石板地、樹、香爐） |
| 屋頂 | 大型主殿用廡殿或歇山，民居用懸山或硬山，亭子用攢尖；四角起翹、兩端加鴟吻 |

---

### 5. 現代色塊 `modern`

**識別**：方正量體、平頂、大面玻璃、懸挑、清楚的水平線。每一棟房子各有一個主色，用各色混凝土與陶土組成（使用者指定）。

**子色盤**：每一組是一個「主色＋輔色」的顏色家族，每棟各挑一組，相鄰兩棟不重複。

| 子色盤 | 主牆（wall） | 輔牆（wall_upper／base） |
|---|---|---|
| `modern.white` | white_concrete | light_gray_concrete |
| `modern.terracotta` | orange_terracotta | white_concrete |
| `modern.sky` | light_blue_concrete | white_terracotta |
| `modern.mint` | lime_terracotta | white_concrete |
| `modern.sun` | yellow_concrete | white_terracotta |
| `modern.coral` | pink_terracotta | light_gray_concrete |
| `modern.ink` | gray_concrete | cyan_terracotta |
| `modern.cyan` | cyan_concrete | white_concrete |

所有子色盤共用：structure 用 white_concrete 或 light_gray_concrete；trim 用 white_concrete；roof 用 light_gray_concrete；floor 用 smooth_stone 或 polished_andesite；railing 用 glass_pane 或 iron_bars；opening 用 iron_door 或 白色 trapdoor；glass 用 glass、light_gray_stained_glass（低樓層）、tinted_glass（少量點綴）。

**樓層分段**：一樓可以內退或整面玻璃；中段做成色塊，或在一層色塊上間隔一條水平窗帶；頂層內退，做成屋頂露台。

**屋頂**：允許 `flat_parapet` 和 `shed`（單坡，少量）；可放太陽能板（daylight_detector）或屋頂花園。

**牆與開口**：窗是水平長窗或整面落地窗；轉角可以做成玻璃轉角；牆面很少，不加飾邊。

**拱**：不用拱，只用平過梁（`lintel`）。

| 形態 | 呈現 |
|---|---|
| room | 色塊量體＋水平窗帶 |
| jetty | 懸挑量體，下緣乾淨、不用托架（現代建築的招牌動作） |
| stilted_room | 細圓柱（pilotis）架空，下方留空當停車或通道 |
| porch | 薄板雨遮＋細柱 |
| platform | 混凝土平台 |
| terrace | 屋頂露台＋玻璃欄杆 |
| balcony | 薄板陽台＋玻璃欄杆，每層錯開 |
| bridge | 玻璃廊橋（兩側玻璃、頂部薄板） |
| stilted_deck | 細柱平台 |
| awning | 薄平板雨遮，不帶斜度 |
| covered_walk | 薄板頂＋細柱 |
| stall | 白色貨櫃攤位，用主色點綴 |

**點綴**：盆栽、長椅、路燈、腳踏車架。
**禁忌**：不用木骨架；不用斜屋頂；不用拱。

**設計理念**：誠實的量體。沒有裝飾，靠 **體塊的錯位、懸挑和顏色** 說話：一整面混凝土色塊，切出一條水平帶窗，或整面玻璃。每一棟房子各有一個主色（使用者指定），所以街景像一排彩色積木。輪廓是 **平頂、直角、懸挑**，結構越輕越好（細柱架空、玻璃天橋）。

**細部規格**（實作者照此做）

- 立面：基座層 `curtain`（整面玻璃，像店面）；中段 `strip`；頂層 `curtain` 或內退成露台。轉角用 `flush`，不加柱。樓層線不畫（或只用 1 格細縫）。
- 每棟一個子色盤 = 一個顏色家族（主牆色＋輔色），相鄰兩棟不同色。
- 女兒牆：頂層上方一圈 1 格高的主牆色矮牆，或玻璃欄杆（屋頂露台）。
- 門：`none`（整面玻璃中開一扇鐵門）。柱：`pilotis`。托架：`clean`。橋：`glass_tube`。
- 門廊：細柱＋一片薄板雨遮。雨棚：薄平板（不斜）。有頂走廊：薄板頂＋細柱。攤位：白色小貨櫃，主色點綴。
- 出挑：懸挑量體下緣乾淨，不加托架，這是現代建築的招牌。
- 空隙：巷道 `slab_canopy`；轉角盆栽；三面圍長椅；內院 `lawn`。
- **獨有**：每棟不同主色、水平帶窗、乾淨的懸挑、細柱架空、玻璃廊橋。

**結構規則**（待實作）

| 類別 | 呈現 |
|---|---|
| 疊放 | 頂層內退成屋頂露台；樓層之間用一條水平窗帶分開 |
| 相鄰 | 同高合併但保留色塊分界；每一棟各有自己的主色（使用者指定），相鄰兩棟不同色 |
| 懸空 | 房屋下方是空的時候做懸挑或細圓柱架空（pilotis）；天橋是玻璃廊橋 |
| 隔一格 | 巷道上方架一片薄板雨遮；L 型內角放盆栽；內院做成草坪中庭 |
| 屋頂 | 平頂加女兒牆，可以做屋頂花園或太陽能板 |

---

### 6. 東方奇幻 `eastern_fantasy`

**識別**：以中華與日式建築為基底的幻想加強版，包括層層疊高的樓閣、高飽和的紅色與青綠色屋頂、大量燈籠，以及懸崖上的建築與櫻花樹（看板中 Snarple 的樓閣、Cherry Hill）。

**子色盤**

| 角色 | `eastern_fantasy.vermilion` 朱紅樓閣 | `eastern_fantasy.jade` 青玉屋頂 | `eastern_fantasy.sakura` 櫻花 |
|---|---|---|---|
| base | stone_bricks、mossy_stone_bricks | polished_blackstone_bricks | stone_bricks |
| wall | red_terracotta | dark_oak_planks | white_concrete |
| wall_upper | red_concrete | dark_oak_planks | cherry_planks |
| structure | dark_oak_log | crimson_stem | stripped_cherry_log |
| trim | gold_block（少量）、yellow_terracotta | gold_block、prismarine_bricks | pink_terracotta |
| roof | red_nether_bricks 階梯、crimson 階梯 | warped 階梯、prismarine 階梯、dark_prismarine 階梯 | cherry 階梯、pink_terracotta |
| floor | dark_oak_planks | dark_oak_planks | cherry_planks |
| railing | red_nether_brick_fence | crimson_fence | cherry_fence |
| opening | crimson_door、crimson_trapdoor | warped_door | cherry_door |
| glass | 用 shroomlight 或 glowstone 做發光紙窗 | 同左 | 同左 |

**樓層分段**：每層都有完整的腰簷，往上逐層內縮；底層是石砌基座，常常直接從岩壁長出來。

**屋頂**：允許 `hip_gable`、`pyramid`、多重簷；起翹誇張（3 格以上）；屋脊加金色飾件。

**牆與開口**：發光的紙窗（shroomlight 或 glowstone 嵌在 trapdoor 後面）；圓窗與月洞門。

**拱**：`moon` 加 `lintel`；橋用拱背。

| 形態 | 呈現 |
|---|---|
| room | 重簷樓閣 |
| jetty | 斗拱挑出、外圍迴廊 |
| stilted_room | 懸崖上的吊腳樓，柱子很長 |
| porch | 鳥居或牌樓式的入口廊 |
| platform | 石台＋石燈籠 |
| terrace | 迴廊欄杆＋燈籠 |
| balcony | 迴廊陽台 |
| bridge | 紅色拱背橋（看板中的紅橋） |
| stilted_deck | 懸空平台，下方垂掛燈籠 |
| awning | 短翹簷 |
| covered_walk | 紅柱長廊 |
| stall | 小吃攤，掛滿燈籠 |

**點綴**：燈籠串、櫻花樹、鳥居、石燈籠、旗幟。
**禁忌**：不用平頂；不用灰色大石牆面。

**設計理念**：仙山樓閣：比中華木構更高、更艷、更會發光。每一層都有自己的屋簷，層層往上收成塔，**屋簷的層數就是建築的身分**。色彩高飽和（朱紅、青玉、櫻粉），夜裡靠紙窗和燈籠發光。建築常從岩壁或高台長出來，下面是長長的吊腳柱。

**細部規格**（實作者照此做）

- 立面：`paper` 紙窗（格扇後面放發光方塊）；紅柱外露；每層上緣一圈腰簷（短瓦簷，往外 1 格，端部起翹）。
- 門：`moon`（月洞門）。柱：`red_post`，比中華木構更長。托架：`dougong`。橋：`humpback`（紅色拱背橋）。
- 門廊：鳥居或牌樓式入口（兩根紅柱＋頂部兩道橫梁，上面那道兩端外伸）。雨棚：短翹簷。有頂走廊：紅柱長廊。攤位：小吃攤，掛滿燈籠。
- 屋角：每層屋簷的四個角下面各吊一盞燈籠。
- 架空房屋與平台：長柱吊腳樓，柱間掛燈籠。
- 空隙：巷道 `lantern_string`；轉角石燈籠；三面圍晶簇或石燈籠；內院 `tree`（櫻花子色盤用櫻花樹）。
- 屋頂：歇山或攢尖；起翹誇張（3 格以上）；屋脊加金色飾件；多層建築每層都重簷。
- **獨有**：每層腰簷、發光紙窗、屋角吊燈籠、拱背紅橋、鳥居入口。

**結構規則**（待實作）

| 類別 | 呈現 |
|---|---|
| 疊放 | 每層都有完整的腰簷，往上逐層內縮成塔 |
| 相鄰 | 同高合併成樓閣群；不同高時用迴廊連接；子色盤：朱紅／青玉／櫻花 |
| 懸空 | 房屋下方是空的時候做長柱吊腳樓，柱間掛燈籠；天橋是紅色拱背橋 |
| 隔一格 | 巷道上方拉燈籠串；L 型內角放石燈籠；內院種一棵櫻花樹 |
| 屋頂 | 歇山或攢尖、重簷，起翹誇張，屋脊加金色飾件 |

---

### 7. 工業蒸汽 `steampunk`

**識別**：紅磚、銅（不同氧化程度）、鐵件、煙囪、管線、齒輪，以及高低錯落的堆疊建築（看板中的浮島工廠、大型工業城）。

**子色盤**

| 角色 | `steampunk.brick_copper` 紅磚銅頂 | `steampunk.iron_works` 鐵工廠 | `steampunk.patina` 綠銅 |
|---|---|---|---|
| base | stone_bricks、polished_blackstone | deepslate_bricks | stone_bricks |
| wall | bricks | gray_concrete、iron_block（少量） | bricks、terracotta |
| wall_upper | spruce_planks | dark_oak_planks | oxidized_copper |
| structure | cut_copper、exposed_cut_copper | iron_block、chain | weathered_cut_copper |
| trim | copper_grate、cut_copper 半磚 | iron_bars | oxidized_cut_copper |
| roof | cut_copper 階梯（依種子挑氧化程度） | deepslate_tiles、iron 活板門 | oxidized_cut_copper 階梯 |
| floor | spruce_planks | polished_deepslate | dark_oak_planks |
| railing | iron_bars | iron_bars | iron_bars |
| opening | iron_door、copper_door | iron_door | copper_door |
| glass | glass_pane、copper_grate | tinted_glass | glass_pane |

**樓層分段**：一樓用磚或石基；上層混用木構加建與金屬外殼，越往上越「拼裝」，可以用不同材質。

**屋頂**：允許 `barrel`、`sawtooth`、`gable`，也允許 `dome`（觀測台）。每棟 1–3 根煙囪，高度不一，頂端可冒煙（campfire）。

**牆與開口**：圓窗（舷窗）與大型拱窗並用；牆外有管線（copper 或 chain）；到處是鉚釘（button）。

**拱**：`segmental`、`truss`。

| 形態 | 呈現 |
|---|---|
| room | 磚牆量體，加煙囪與管線 |
| jetty | 金屬托架撐住的加建小屋 |
| stilted_room | 鐵柱加斜撐的高架屋，旁邊加鐵梯 |
| porch | 鐵柱加玻璃頂雨棚 |
| platform | 鐵板平台 |
| terrace | 屋頂機房、水塔 |
| balcony | 鐵格柵陽台 |
| bridge | 鐵桁架橋，兩側三角桁架 |
| stilted_deck | 鷹架式平台 |
| awning | 波浪鐵皮雨棚（iron 活板門） |
| covered_walk | 鐵構玻璃廊 |
| stall | 機械攤位（管線、齒輪、燈泡 copper_bulb） |

**點綴**：吊臂（看板中的木吊車）、齒輪、貨箱、copper_bulb 燈、飛艇錨點。
**禁忌**：不用大面潔白牆面；不用翹簷。

**設計理念**：機器長出來的城市。紅磚是底，金屬是外掛：管線、煙囪、鉚釘、桁架都露在外面，而且 **越往上越拼裝**，像是不斷加蓋的工廠。輪廓是 **高低不一的煙囪群＋筒拱或鋸齒屋頂**。銅會依種子挑不同的氧化程度，同一條街會出現新銅（橘）到綠銅（青綠）的漸層。

**細部規格**（實作者照此做）

- 立面：基座層磚牆＋大型弓形拱窗；上層 `porthole` 舷窗；外牆每棟挑一面，在中間一格外側掛一條垂直銅管（結構材質，往外 1 格，從基座到屋簷）。
- 樓層線：鉚釘帶（飾邊）；轉角用金屬條（結構）。
- 門：`arch`（弓形拱）。柱：`iron`。托架：`iron`。橋：`truss`。
- 門廊：鐵柱＋玻璃頂雨棚。雨棚：波浪鐵皮（鐵活板門）。有頂走廊：鐵構玻璃廊。攤位：機械攤（銅燈泡、齒輪）。
- 架空房屋：鐵柱加斜撐，旁邊加一條鐵梯。
- 空隙：巷道 `pipes`；轉角貨箱；三面圍木桶；內院 `boiler`。
- 屋頂：筒拱、鋸齒或雙坡；每塊屋頂 1–3 根煙囪，高度不一（由種子決定），頂端冒煙（營火）。
- **獨有**：外掛銅管、舷窗、煙囪群、銅的氧化漸層、鐵桁架橋。

**結構規則**（待實作）

| 類別 | 呈現 |
|---|---|
| 疊放 | 一樓磚石；上層混用木構加建與金屬外殼，越往上越拼裝 |
| 相鄰 | 同高合併成廠房；不同高時用管線與鐵梯連接；子色盤：紅磚銅頂／鐵工廠／綠銅 |
| 懸空 | 房屋下方是空的時候用鐵柱加斜撐；天橋是鐵桁架橋；平台做成鷹架 |
| 隔一格 | 巷道上方架管線和鐵梁；L 型內角放貨箱；內院放大型齒輪或鍋爐 |
| 屋頂 | 筒拱、鋸齒或雙坡頂，每棟 1 到 3 根高度不一的煙囪 |

---

### 8. 暗黑哥德 `gothic`

**識別**：深板岩與黑石、尖塔、尖拱高窗、飛扶壁、陡屋頂，看起來陰沉而垂直（看板中的「Deepslate Home」與石造教堂）。

**子色盤**

| 角色 | `gothic.deepslate` 深板岩 | `gothic.blackstone` 黑石 | `gothic.ruin` 苔石廢墟 |
|---|---|---|---|
| base | cobbled_deepslate | blackstone | mossy_stone_bricks、cobblestone |
| wall | deepslate_bricks、deepslate_tiles | polished_blackstone_bricks | stone_bricks、cracked_stone_bricks |
| wall_upper | polished_deepslate、dark_oak_planks | polished_blackstone | stone_bricks |
| structure | dark_oak_log | polished_basalt | dark_oak_log |
| trim | deepslate 階梯 | gilded_blackstone（少量） | mossy_stone_brick 階梯 |
| roof | deepslate_tiles 階梯 | blackstone 階梯 | dark_oak 階梯 |
| floor | polished_deepslate | polished_blackstone | stone_bricks |
| railing | deepslate_brick_wall、iron_bars | blackstone_wall | cobblestone_wall |
| opening | dark_oak_door | iron_door | dark_oak_door |
| glass | 有色玻璃（purple、red、blue 的 stained_glass_pane） | tinted_glass | glass_pane（可以缺破） |

**樓層分段**：基座厚重；中段有扶壁（每格一根，從牆面凸出）；頂層做尖頂、小尖塔與城垛。

**屋頂**：只允許 `gable`，坡度非常陡（2:1），轉角加小尖塔（pinnacle）；塔樓用尖錐頂。

**牆與開口**：高而窄的尖拱窗，必要時用玫瑰窗（大型）；窗戶用彩色玻璃。

**拱**：只用 `pointed`。

| 形態 | 呈現 |
|---|---|
| room | 扶壁分格的石牆＋陡頂 |
| jetty | 石托架撐住的木構出挑（陰暗版本的中世紀） |
| stilted_room | 用飛扶壁撐起的懸空房間 |
| porch | 尖拱門廊，門楣有雕飾 |
| platform | 石台階 |
| terrace | 城垛露台 |
| balcony | 石欄杆陽台＋怪獸滴水嘴 |
| bridge | 尖拱石橋，兩側有小尖塔 |
| stilted_deck | 石拱撐起的平台 |
| awning | 窄鐵架小棚 |
| covered_walk | 尖拱迴廊（cloister） |
| stall | 暗色布棚＋蠟燭 |

**點綴**：蠟燭、灵魂燈籠（soul_lantern）、骷髏頭、蜘蛛網、鐵柵門。
**禁忌**：不用圓拱；不用鮮豔暖色。

**設計理念**：垂直、尖銳、陰沉。所有線條往上指：尖拱窗、扶壁、尖塔、極陡的屋頂。牆面被扶壁切成一條一條的直線，窗戶又高又窄，透出彩色玻璃的光。輪廓是 **極陡雙坡＋轉角小尖塔**。廢墟子色盤加入裂紋與苔蘚，像被遺棄的修道院。

**細部規格**（實作者照此做）

- 立面：基座層 `slit`；上層 `pointed`；大型建築（3 格以上寬）的山牆正中放玫瑰窗（3×3 彩色玻璃）。
- 扶壁：外牆每兩格之間的分格線外側，加一根往外 1 格的石墩，頂端一段倒置階梯往牆面撐。
- 門：`arch`（尖拱，門楣上方加一塊雕飾）。柱：`buttress`。托架：`corbel`（加滴水嘴：托架位置偶爾換成一個朝外的頭顱方塊）。橋：`stone_arch`（尖拱腳），兩側每格立一根小尖塔。
- 門廊：尖拱門廊。雨棚：窄鐵架小棚。有頂走廊：尖拱迴廊。攤位：暗色布棚＋蠟燭。
- 尖塔：頂層房屋的外側轉角，屋面上方立一根 2–3 格高的小尖塔（基座材質＋頂端牆方塊）。
- 空隙：巷道 `flying_arch`（兩棟之間在簷高處搭一道尖拱石橋）；轉角魂燈；三面圍晶簇或鐵柵；內院做成墓園迴廊（墓碑、魂燈）。
- 屋頂：極陡雙坡（需要引擎支援 2:1 坡度，否則用 1:1 並把屋頂上限放寬到 1.5 層）。
- **獨有**：扶壁、尖拱與玫瑰窗、轉角尖塔、彩色玻璃、尖拱飛橋。

**結構規則**（待實作）

| 類別 | 呈現 |
|---|---|
| 疊放 | 基座厚重；中段每格一根扶壁；頂層加小尖塔與城垛 |
| 相鄰 | 同高合併成長殿；不同高時用飛扶壁連接；子色盤：深板岩／黑石／苔石廢墟 |
| 懸空 | 房屋下方是空的時候用飛扶壁撐住；天橋是尖拱石橋，兩側加小尖塔 |
| 隔一格 | 巷道上方架尖拱飛橋；L 型內角放魂燈；內院做成墓園迴廊 |
| 屋頂 | 極陡雙坡，轉角加小尖塔 |

---

### 9. 魔法巫居 `arcane`

**識別**：紫色系、深色木框、歪斜屋頂（看起來不規則）、發光晶體，配上藥草與書本（看板中的紫色魔法小屋）。

**子色盤**

| 角色 | `arcane.amethyst` 紫晶 | `arcane.purpur` 紫珀 | `arcane.night` 夜色 |
|---|---|---|---|
| base | cobbled_deepslate、mossy_cobblestone | end_stone_bricks | blackstone |
| wall | purple_terracotta | purpur_block | dark_oak_planks |
| wall_upper | purple_wool、magenta_terracotta | purpur_pillar | purple_concrete |
| structure | dark_oak_log | crimson_stem | stripped_dark_oak_log |
| trim | amethyst_block | end_rod、purpur 階梯 | crying_obsidian（少量） |
| roof | purple_concrete、dark_oak 階梯 | purpur 階梯 | deepslate_tiles 階梯 |
| floor | dark_oak_planks | end_stone_bricks | dark_oak_planks |
| railing | dark_oak_fence | end_stone_brick_wall | crimson_fence |
| opening | dark_oak_door | crimson_door | dark_oak_door |
| glass | purple_stained_glass_pane、magenta 的 stained_glass_pane | purple_stained_glass_pane | glass_pane＋sea_lantern 透光 |

**樓層分段**：一樓用石基；上層往外歪斜、不對稱（出挑方向依種子決定）；頂層是尖頂或扭曲的錐頂。

**屋頂**：允許 `gambrel`、`jerkinhead`、`pyramid`（尖錐，可歪斜）。屋脊可以下垂或扭轉，由種子決定，最多偏 1 格。

**牆與開口**：圓窗、不規則窗，紫色玻璃透光；門框做成拱形木框。

**拱**：`round`，可略微不對稱。

| 形態 | 呈現 |
|---|---|
| room | 歪斜的紫色小屋 |
| jetty | 往外傾斜的上層 |
| stilted_room | 扭曲的樹幹或樹根撐起房間 |
| porch | 木框門廊，掛藥草 |
| platform | 魔法陣地板（用各色方塊鋪成圖案） |
| terrace | 觀星台（望遠鏡、晶體） |
| balcony | 圓弧木陽台 |
| bridge | 扭曲木橋（看板「organic」橋型），兩側有晶簇燈 |
| stilted_deck | 漂浮平台，下方有晶簇 |
| awning | 紫色布棚 |
| covered_walk | 藤蔓拱廊 |
| stall | 魔藥攤，擺著瓶子和晶體 |

**點綴**：紫晶簇、蠟燭、書櫃、釀造台、藥草（盆栽）、南瓜燈。
**禁忌**：不用方正對稱；不用灰色混凝土。

**設計理念**：故事書裡的房子：歪的、彎的、會發光的。**沒有一條線是直的**：上層往外歪、屋脊下垂、柱子像樹根一樣扭。紫色是主色，深色木框收邊，晶體和蠟燭提供光。每一棟的歪斜方向由種子決定，所以一整條街像在搖晃。

**細部規格**（實作者照此做）

- 立面：`porthole` 圓窗為主，偶爾換成不規則窗（`wide` 少一角）；紫色玻璃透光。
- 歪斜：頂層房屋整層往種子決定的方向偏 1 格（出挑方向）；屋脊中段下垂 1 格。
- 門：`arch`（拱形木框）。柱：`root`。托架：`stairs`。橋：`crystal_vine`。
- 門廊：木框門廊，掛藥草（盆栽）。雨棚：紫色布棚。有頂走廊：藤蔓拱廊。攤位：魔藥攤，擺瓶子和晶體。
- 平台：漂浮平台，下方長晶簇。架空房屋：扭曲的樹根撐起。
- 空隙：巷道 `vines`；轉角藥草盆栽；三面圍晶簇；內院 `magic_circle`（用紫晶、紫珀、蠟燭排成圓）。
- 屋頂：荷蘭複折、半山牆或尖錐；煙囪歪斜。
- **獨有**：整層歪斜、下垂屋脊、樹根柱、發光晶體、魔法陣內院。

**結構規則**（待實作）

| 類別 | 呈現 |
|---|---|
| 疊放 | 一樓石基；上層往外歪斜（方向依種子）；頂層尖錐頂 |
| 相鄰 | 同高合併但屋脊高低起伏；子色盤：紫晶／紫珀／夜色 |
| 懸空 | 房屋下方是空的時候用扭曲的樹根或樹幹撐起；天橋是扭曲木橋，兩側掛晶簇燈；平台漂浮，下方長晶簇 |
| 隔一格 | 巷道上方拉藤蔓；L 型內角放藥草盆栽；內院畫一個魔法陣 |
| 屋頂 | 荷蘭複折、半山牆或歪斜尖錐頂，屋脊可以下垂 |

---

## 5. 實作順序與待辦

1. ✅ 子色盤：`StyleSpec.palettes`，每棟建築依種子挑一組，相鄰（含隔一格）的兩棟避免同組（`buildings.ts`）。
2. ✅ 樓層分段：`RecipeContext.storey()` 回傳 base／body／top。
3. ✅ 屋頂：階梯斜面、半磚屋脊、出簷（`roofOverhang`）、煙囪（`chimney`）。待辦：歇山、攢尖、孟莎老虎窗、起翹、穹頂等更多屋頂形狀。
4. ✅ 依形態與空隙加畫：`StyleRenderer.cell`、`StyleRenderer.junction`。待辦：拱的形狀表。
5. 依序實作風格：✅ 中世紀木構 → 沙漠泥磚 → 中華木構 → 古典石砌 → 現代色塊 → 其他四種虛構風格。
6. 每種風格實作時補上需要的方塊（`blockRegistry.ts`、`proceduralAtlas.ts`），目前登錄表裡缺很多。

## 6. 實作者須知

本文件只定義設計；實作由另外的工作負責。下面是引擎目前缺、而設計需要的能力：

| 能力 | 需要的風格 |
|---|---|
| 屋頂坡度參數（1:2 緩坡、2:1 陡坡）與屋頂高度上限可調 | 古典、哥德 |
| 歇山、攢尖、孟莎老虎窗、穹頂、筒拱、鋸齒屋頂 | 中華、東方奇幻、古典、沙漠、工業蒸汽 |
| 屋角起翹（出簷端點往上一格） | 中華、東方奇幻 |
| 屋頂外的附加物：女兒牆、城垛、梁頭、尖塔、外掛管線、屋角燈籠 | 沙漠、現代、哥德、工業蒸汽、東方奇幻 |
| 台基（地面房屋外圍一圈） | 中華 |
| 拱的形狀表（半圓、馬蹄、尖拱、弓形）用在門、拱廊、橋下 | 沙漠、古典、哥德、工業蒸汽 |
| 歪斜與下垂（整層偏移、屋脊下垂） | 魔法巫居 |
| 同一條天橋整段一起判斷（拱背橋的中段抬高） | 中華、東方奇幻 |

已經有的能力（中世紀木構用到）：每棟子色盤、樓層分段、依形態加畫（`StyleRenderer.cell`）、空隙加畫（`StyleRenderer.junction`）、階梯屋面、出簷、煙囪。

各風格用到、但方塊登錄表還沒有的方塊（石英、各色陶土與混凝土、銅、黑石、紫珀、紫晶、海燈籠、各色玻璃片、鐵柵等），已整理成一個可直接套用的補丁：專案檔案中的 `patches/style-blocks.patch`（新增 105 種方塊的登錄、材質貼圖與原版材質對照）。

## 參考

- 使用者 Pinterest 看板：「工藝」（風格參考）、「房屋設計」（屋頂類型表、拱型表、橋型、柱式、燈籠、攤位升級）。
- [Traditional Chinese roofing（Wikipedia）](https://en.wikipedia.org/wiki/Traditional_Chinese_roofing)
- [East Asian hip-and-gable roof（Wikipedia）](https://en.wikipedia.org/wiki/East_Asian_hip-and-gable_roof)
- [Moorish architecture（Wikipedia）](https://www.wikipedia.org/wiki/Moorish_architecture)
- [Moroccan architecture（Wikipedia）](https://en.wikipedia.org/wiki/Moroccan_style)
- [Timber framing（Wikipedia）](https://en.wikipedia.com/wiki/Fachwerk)
- [Half-timbered buildings（Britain Express）](https://britainexpress.com/History/half-timber.htm)
- [Classical architecture（Britannica）](https://www.britannica.com/art/classical-architecture)
- [A Visual Glossary of Classical Architecture（World History）](https://www.worldhistory.org/article/486/a-visual-glossary-of-classical-architecture/?page=2)
