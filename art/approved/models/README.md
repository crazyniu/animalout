# Animal Out 模型

1 Blender 单位为 1 格，表内占地和高度按实际网格外接尺寸计算。原点在地面、占格中心。GLB 使用 glTF 默认 Y 向上，局内牛在 Cocos 局部坐标中朝 −Z，吉祥物和牛棚入口朝 +Z。

| 资源 | GLB 三角面 | GLB 字节 | 占地 X × Y | 高度 Z | Blender 朝向 / 原点 | 节点 |
| --- | ---: | ---: | --- | ---: | --- | --- |
| cow_holstein | 3056 | 104,592 | 1.08 × 1.92 | 1.08 | 头朝 +Y | cow → body、head、tail |
| cow_black | 3056 | 96,220 | 1.08 × 1.92 | 1.08 | 头朝 +Y | cow → body、head、tail |
| cow_brown | 3056 | 100,896 | 1.08 × 1.92 | 1.08 | 头朝 +Y | cow → body、head、tail |
| calf | 2256 | 85,696 | 1.06 × 0.91 | 0.75 | 头朝 +Y | cow → body、head、tail |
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
| pen_wood | 4648 | 126,692 | 5.27 × 5.68 | 0.60 | 牌朝 −Y 斜上，5 × 5 中心地面 | pen_wood → side_n、side_e、side_s、side_w<br>side_s → sign |
| pen_hedge | 4564 | 122,028 | 5.60 × 5.84 | 0.60 | 牌朝 −Y 斜上，5 × 5 中心地面 | pen_hedge → side_n、side_e、side_s、side_w<br>side_s → sign |
| stake | 570 | 17,728 | 0.31 × 0.31 | 0.45 | 桩顶朝 +Z，桩底中心 | stake → tie |
| tractor | 2838 | 96,632 | 0.79 × 0.94 | 0.78 | 车头朝 +Y，占地中心地面 | tractor → exhaust、wheel_front_l、wheel_front_r、wheel_rear_l、wheel_rear_r |

牛的头部原点在颈部，尾巴原点在尾根。牛棚的 `door` 在门槛中点，开口宽 1.55 格，`path_start` 在门外小路起点。飞碟的 `beam` 可独立显隐，锥底接地。

吉祥物用 `mascot` 做整体跳跃和转圈，用 `body` 做呼吸。`leg_fl/fr/bl/br` 在腿根绕局部 X 轴摆动，l/r 按牛自身左右。`ear_l/r` 在耳根扇动。默认显示 `eyes_happy`，`eyes_open` 的初始缩放为零。切换到睁眼时将其缩放设为 (1, 1, 1)，同时隐藏笑眼。单独导出此模型时，在导出命令末尾加 `-- --mascot-only`。`tools/models/mascot_previews.py` 从 GLB 渲染[动作图](previews/mascot_poses.png)和[设计对照](previews/mascot_vs_design.png)。

单件由 Blender 5.2 运行 `tools/models/export_models.py` 导出。三种整景分别用 `scene_meadow.py` 的 `--width` 和 `--height` 生成。

茅草牛棚预览：[单件](previews/barn_thatch.png) · [游戏相机](previews/barn_thatch_game.png) · [开门与关门](previews/barn_thatch_doors.png)。

圆树 A 保留素冠，B 开白花，C 结红苹果。浆果灌木、蘑菇丛、草簇、向日葵、木水槽和树桩为独立模型。见[植被与道具改前改后](previews/foliage_before_after.png)和[12 × 19 整景预览](previews/foliage_meadow_12x19.png)。

早期牛群、农舍与牧场的设计对照见[模型打磨报告](model-polish.md)。

## 场上物件

两种围栏的碰撞边线都在中心左右、前后各 2.50 格处，围出 5 × 5 格。表中外接尺寸另含圆柱、树叶和木牌的厚度。木栏角柱高 0.55 格，灌木最高约 0.60 格。四个 `side_*` 节点的原点都在对应边线的地面中点，局部 X 轴沿着边线。从各自的初始姿态绕局部 +X 旋转 90° 即可向外放倒，`sign` 会随南边一起倒下。

以下坐标相对各自的模型根节点。Blender 以 Z 为上，Cocos / glTF 坐标按 `(x, z, −y)` 换算。

| 挂点 | Blender 位置 | Cocos / glTF 位置 | 用法 |
| --- | --- | --- | --- |
| 两种围栏的 `side_s/sign` | (0, −2.770, 0.490) | (0, 0.490, 2.770) | 原点在空白牌面中心，中央留白 0.76 × 0.50 格。牌面法线向南仰起 66°，Blender 为 (0, −0.407, 0.914)，Cocos 为 (0, 0.914, 0.407)。数字可投影此节点定位，做成面片时沿法线略微抬起。 |
| 木桩的 `tie` | (0.112, −0.064, 0.388) | (0.112, 0.388, 0.064) | 桩头绳结的中心，弹力绳从这里连到牛脖子。 |
| 拖拉机的 `exhaust` | (−0.136, 0.2306, 0.7825) | (−0.136, 0.7825, −0.2306) | 排气管口中心。四个 `wheel_*` 的原点各在轮轴中心，绕局部 X 轴滚动。车头在 Cocos 中朝 −Z。 |

用 `tools/models/export_models.py -- --field-only` 单独导出这四件。预览由 `tools/models/field_previews.py` 从 GLB 渲染。单件图分别取景，格子图按每格约 60 像素、奶牛缩放 0.84 显示。[四件单品](previews/field_objects.png) · [12 × 12 游戏视角](previews/field_objects_game.png)
