# Animal Out 模型

1 Blender 单位为 1 格，表内占地和高度按实际网格外接尺寸计算。落地模型的原点在地面、占格中心，随牛道具的原点见表。GLB 使用 glTF 默认 Y 向上，局内牛在 Cocos 局部坐标中朝 −Z，吉祥物和牛棚入口朝 +Z。

| 资源 | GLB 三角面 | GLB 字节 | 占地 X × Y | 高度 Z | Blender 朝向、道具原点 | 节点 |
| --- | ---: | ---: | --- | ---: | --- | --- |
| cow_holstein | 3056 | 104,592 | 1.08 × 1.92 | 1.08 | 头朝 +Y | cow → body、head、tail |
| cow_black | 3056 | 96,220 | 1.08 × 1.92 | 1.08 | 头朝 +Y | cow → body、head、tail |
| cow_brown | 3056 | 100,896 | 1.08 × 1.92 | 1.08 | 头朝 +Y | cow → body、head、tail |
| calf | 2256 | 85,696 | 1.06 × 0.91 | 0.75 | 头朝 +Y | cow → body、head、tail |
| horse | 3496 | 88,952 | 0.95 × 2.91 | 1.50 | 头朝 +Y | horse → body、head、tail |
| bull | 4408 | 107,516 | 1.97 × 2.96 | 1.62 | 头朝 +Y | bull → body、head、tail |
| mascot_cow | 8918 | 240,384 | 1.38 × 1.84 | 1.60 | 脸朝 −Y | mascot → body<br>body → head、leg_fl、leg_fr、leg_bl、leg_br、tail<br>head → ear_l、ear_r、eyes_happy、eyes_open、mouth |
| farmhouse | 19940 | 552,008 | 5.13 × 4.74 | 4.43 | 门朝 −Y | farmhouse → door、door_left、door_right、path_start |
| tree_round_a | 1815 | 51,828 | 2.11 × 2.06 | 2.79 | — | tree_round_a |
| tree_round_b | 2236 | 67,492 | 1.54 × 1.44 | 3.07 | — | tree_round_b |
| tree_round_c | 2391 | 65,220 | 1.69 × 1.65 | 2.10 | — | tree_round_c |
| pine_a | 1646 | 44,892 | 1.65 × 1.65 | 2.33 | — | pine_a |
| pine_b | 2220 | 60,040 | 1.46 × 1.46 | 2.92 | — | pine_b |
| bush | 491 | 15,780 | 0.96 × 0.71 | 0.69 | — | bush |
| bush_flowering | 1701 | 57,236 | 1.00 × 0.71 | 0.72 | — | bush_flowering |
| bush_berries | 799 | 24,416 | 0.96 × 0.71 | 0.73 | — | bush_berries |
| milk_can | 1120 | 28,672 | 0.38 × 0.32 | 0.44 | — | milk_can |
| fence_2m | 1134 | 30,880 | 2.20 × 0.21 | 0.76 | 横杆沿 X | fence_2m |
| hay_square | 1708 | 46,892 | 0.81 × 0.62 | 0.50 | — | hay_square |
| hay_round | 2340 | 96,912 | 1.01 × 0.95 | 1.01 | — | hay_round |
| rock_a | 220 | 6,560 | 0.54 × 0.42 | 0.31 | — | rock_a |
| rock_b | 220 | 6,556 | 0.44 × 0.37 | 0.21 | — | rock_b |
| flowers_white | 402 | 14,376 | 0.59 × 0.49 | 0.31 | — | flowers_white |
| flowers_yellow | 402 | 14,388 | 0.59 × 0.49 | 0.31 | — | flowers_yellow |
| flowers_pink | 402 | 14,380 | 0.59 × 0.49 | 0.31 | — | flowers_pink |
| mushrooms | 774 | 26,092 | 0.85 × 0.62 | 0.46 | — | mushrooms |
| grass_tuft | 564 | 16,916 | 0.50 × 0.40 | 0.49 | — | grass_tuft |
| sunflowers | 716 | 25,820 | 0.62 × 0.42 | 0.91 | — | sunflowers |
| trough | 684 | 31,092 | 1.34 × 0.60 | 0.46 | — | trough |
| stump | 764 | 32,288 | 0.71 × 0.71 | 0.44 | — | stump |
| pond | 6370 | 197,332 | 3.55 × 2.61 | 0.76 | — | pond |
| ufo | 788 | 21,464 | 1.40 × 1.38 | 1.62 | 光束向下 | ufo → beam、saucer |
| padlock | 796 | 24,204 | 0.67 × 0.83 | 0.60 | 面朝 +Z，锁底中心 | padlock |
| padlock_open | 796 | 24,216 | 0.69 × 0.98 | 0.68 | 面朝 +Z，锁底中心 | padlock_open |
| scissors | 988 | 28,164 | 0.53 × 0.81 | 0.14 | 刃朝 +Y，铰轴底面 | scissors |
| rope_loop | 1162 | 46,840 | 1.20 × 0.17 | 0.94 | XZ 面，圈下地面 | rope_loop |
| bomb | 900 | 32,904 | 0.68 × 0.75 | 0.64 | 面朝 +Z，底面中心 | bomb → spark |
| timebomb | 1176 | 33,832 | 0.72 × 0.73 | 0.67 | 面朝 +Z，底面中心 | timebomb |
| nightcap | 1040 | 37,500 | 0.93 × 0.49 | 0.54 | 头朝 +Y，双角间头顶 | nightcap |
| pen_wood | 4648 | 126,692 | 5.27 × 5.68 | 0.60 | 牌朝 −Y 斜上，5 × 5 中心地面 | pen_wood → side_n、side_e、side_s、side_w<br>side_s → sign |
| pen_hedge | 4564 | 122,028 | 5.60 × 5.84 | 0.60 | 牌朝 −Y 斜上，5 × 5 中心地面 | pen_hedge → side_n、side_e、side_s、side_w<br>side_s → sign |
| stake | 570 | 17,728 | 0.31 × 0.31 | 0.45 | 桩顶朝 +Z，桩底中心 | stake → tie |
| tractor | 2838 | 96,632 | 0.79 × 0.94 | 0.78 | 车头朝 +Y，占地中心地面 | tractor → exhaust、wheel_front_l、wheel_front_r、wheel_rear_l、wheel_rear_r |
| wear_bell | 784 | 29,484 | 0.91 × 0.77 | 0.75 | 正面朝 +Y，颈圈中心 | wear_bell |
| wear_bandana | 762 | 32,344 | 0.93 × 0.75 | 0.79 | 正面朝 +Y，颈圈中心 | wear_bandana |
| wear_straw_hat | 716 | 29,996 | 0.75 × 0.61 | 0.28 | 正面朝 +Y，头饰底部中心 | wear_straw_hat |
| wear_flower_crown | 766 | 24,964 | 0.70 × 0.57 | 0.15 | 正面朝 +Y，头饰底部中心 | wear_flower_crown |
| wear_cowboy_hat | 774 | 32,892 | 0.79 × 0.60 | 0.32 | 正面朝 +Y，头饰底部中心 | wear_cowboy_hat |
| wear_sunglasses | 784 | 28,488 | 0.84 × 0.40 | 0.27 | 正面朝 +Y，镜片之间 | wear_sunglasses |
| wear_party_hat | 532 | 19,988 | 0.44 × 0.36 | 0.58 | 正面朝 +Y，头饰底部中心 | wear_party_hat |
| wear_crown | 676 | 29,488 | 0.49 × 0.45 | 0.30 | 正面朝 +Y，头饰底部中心 | wear_crown |

牛的头部原点在颈部，尾巴原点在尾根。牛棚的 `door` 在门槛中点，开口宽 1.55 格，`path_start` 在门外小路起点。飞碟的 `beam` 可独立显隐，锥底接地。

吉祥物用 `mascot` 做整体跳跃和转圈，用 `body` 做呼吸。`leg_fl/fr/bl/br` 在腿根绕局部 X 轴摆动，l/r 按牛自身左右。`ear_l/r` 在耳根扇动。默认显示 `eyes_happy`，`eyes_open` 的初始缩放为零。切换到睁眼时将其缩放设为 (1, 1, 1)，同时隐藏笑眼。单独导出此模型时，在导出命令末尾加 `-- --mascot-only`。`tools/models/mascot_previews.py` 从 GLB 渲染[动作图](previews/mascot_poses.png)和[设计对照](previews/mascot_vs_design.png)。

单件由 Blender 5.2 运行 `tools/models/export_models.py` 导出。三种整景分别用 `scene_meadow.py` 的 `--width` 和 `--height` 生成。

茅草牛棚预览：[单件](previews/barn_thatch.png) · [游戏相机](previews/barn_thatch_game.png) · [开门与关门](previews/barn_thatch_doors.png)。

圆树 A 保留素冠，B 开白花，C 结红苹果。浆果灌木、蘑菇丛、草簇、向日葵、木水槽和树桩为独立模型。见[植被与道具改前改后](previews/foliage_before_after.png)和[12 × 19 整景预览](previews/foliage_meadow_12x19.png)。

早期牛群、农舍与牧场的设计对照见[模型打磨报告](model-polish.md)。

## 随牛道具

下面是成品 `cow_holstein.glb` 的 Blender 局部坐标，牛头朝 +Y。牛和挂件随同一父节点等比缩放 0.84。Blender 的 `(x, y, z)` 对应 Cocos 局部 `(x, z, −y)`。

| 道具 | 相对牛原点的挂点 (x, y, z) | 接入 |
| --- | --- | --- |
| padlock、padlock_open | (0, −0.280, 0.861) | 原位换模。浅色平面 0.505 × 0.465，面心相对锁底 (0, 0.021, 0.230)。 |
| scissors | (0, −0.260, 0.868) | 平放，手柄在牛尾一侧。 |
| rope_loop | (0, y, 0) | 三圈的 y 为 −0.550、−0.200、+0.150。五圈在中间插入 −0.375、−0.025。 |
| bomb | (0, −0.280, 0.860) | 浅色圆面直径 0.386，面心相对弹底 (0, 0, 0.469)。单独闪烁子节点 `spark`，它的支点在火花中心。 |
| timebomb | (0, −0.280, 0.860) | 白色表盘直径 0.468，面心相对钟底 (0, 0, 0.455)。 |
| nightcap | (0, +0.413, 1.010) | 原点在两角之间的头皮最高点。`head` 的支点在 (0, 0.296, 0.550)，挂到 `head` 下用 (0, +0.117, +0.460)，Cocos 局部坐标为 (0, +0.460, −0.117)。 |

绳圈围绕躯干最宽处制作。约在 Y = −0.226，实测躯干宽 1.048、背顶 Z = 0.885、腹底 Z = 0.105。绳圈中心线半轴为 X = 0.558、Z = 0.423，绳径约 0.08。佩戴图使用统一的 0.84 比例，前胸两侧各约有 0.07 格余量。要让两端也收紧贴身，可在牛的 0.84 缩放之内，将后圈（Y = −0.550）局部缩放设为 (0.93, 1, 0.92)、挂点 Z 设为 0.052，将前圈（Y = +0.150）局部缩放设为 (0.85, 1, 0.88)、挂点 Z 设为 0.045。

单独导出这七件时给 `tools/models/export_models.py` 加 `-- --mechanic-only`。`tools/models/mechanic_previews.py` 从成品 GLB 渲染[七件单品](previews/mechanic_props.png)和[六头牛佩戴图](previews/mechanic_on_cow.png)。佩戴图取游戏相机中央一排，原图每格约 60 像素。

## 换装配饰

八件配饰各用一个顶点色网格、一种哑光材质。运行时按 ID 加载 `resources/models/wear_<id>`，对应的透明图标位于 `resources/ui/herd2/wear_<id>`。两个颈饰随身体呼吸，铃铛垂在喉下，三角巾的结在颈后。其余六件随头一起点动。

完整的 40 个[挂点](../../../client/assets/resources/config/wear_mounts.json)按体型和配饰 ID 查询。`cow` 对应三种成年牛花色，`calf`、`bull`、`horse` 分别对应小牛、公牛和马，`mascot` 对应 `mascot_cow`。在 GLB 层级中找到 `node`（局内为根节点下的 `body` 或 `head`，吉祥物的 `head` 在 `body` 下），将配饰设为其子节点，再直接应用 `pos`、`rot` 和等比 `scale`。位置和欧拉角已换算为 Cocos 节点局部坐标，角度单位为度，棋盘的 0.84 从父级继承。吉祥物朝 +Z，表内已包含所需的 180° 转向。

`tools/models/build_all.sh` 会重新导出这些 GLB。单独更新这一组时，用 Blender 运行 `tools/models/export_models.py -- --wear-only`。`wear_previews.py` 从成品 GLB 渲染八张 256 × 256 图标及[棋盘牛与吉祥物佩戴图](previews/wear_sheet.png)。`render_level2.py -- --wear-board` 用同一份挂点在 12 × 15 的第二关样景中摆放 48 头成年牛和 7 头小牛，生成[全员草帽棋盘](previews/wear_board.png)。图标进包前运行 `./run.sh art-compress` 和 `./run.sh meta`。

## 场上物件

两种围栏的碰撞边线都在中心左右、前后各 2.50 格处，围出 5 × 5 格。表中外接尺寸另含圆柱、树叶和木牌的厚度。木栏角柱高 0.55 格，灌木最高约 0.60 格。四个 `side_*` 节点的原点都在对应边线的地面中点，局部 X 轴沿着边线。从各自的初始姿态绕局部 +X 旋转 90° 即可向外放倒，`sign` 会随南边一起倒下。

以下坐标相对各自的模型根节点。Blender 以 Z 为上，Cocos / glTF 坐标按 `(x, z, −y)` 换算。

| 挂点 | Blender 位置 | Cocos / glTF 位置 | 用法 |
| --- | --- | --- | --- |
| 两种围栏的 `side_s/sign` | (0, −2.770, 0.490) | (0, 0.490, 2.770) | 原点在空白牌面中心，中央留白 0.76 × 0.50 格。牌面法线向南仰起 66°，Blender 为 (0, −0.407, 0.914)，Cocos 为 (0, 0.914, 0.407)。数字可投影此节点定位，做成面片时沿法线略微抬起。 |
| 木桩的 `tie` | (0.112, −0.064, 0.388) | (0.112, 0.388, 0.064) | 桩头绳结的中心，弹力绳从这里连到牛脖子。 |
| 拖拉机的 `exhaust` | (−0.136, 0.2306, 0.7825) | (−0.136, 0.7825, −0.2306) | 排气管口中心。四个 `wheel_*` 的原点各在轮轴中心，绕局部 X 轴滚动。车头在 Cocos 中朝 −Z。 |

用 `tools/models/export_models.py -- --field-only` 单独导出这四件。预览由 `tools/models/field_previews.py` 从 GLB 渲染。单件图分别取景，格子图按每格约 60 像素、奶牛缩放 0.84 显示。[四件单品](previews/field_objects.png) · [12 × 12 游戏视角](previews/field_objects_game.png)
