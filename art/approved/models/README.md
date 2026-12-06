# Animal Out 模型

1 Blender 单位为 1 格，表内占地和高度按实际网格外接尺寸计算。原点在地面、占格中心。GLB 使用 glTF 默认 Y 向上，局内牛在 Cocos 局部坐标中朝 −Z，吉祥物和牛棚入口朝 +Z。

| 资源 | GLB 三角面 | GLB 字节 | 占地 X × Y | 高度 Z | Blender 朝向 | 节点 |
| --- | ---: | ---: | --- | ---: | --- | --- |
| cow_holstein | 3056 | 104,592 | 1.08 × 1.92 | 1.08 | 头朝 +Y | cow → body、head、tail |
| cow_black | 3056 | 96,220 | 1.08 × 1.92 | 1.08 | 头朝 +Y | cow → body、head、tail |
| cow_brown | 3056 | 100,896 | 1.08 × 1.92 | 1.08 | 头朝 +Y | cow → body、head、tail |
| calf | 2256 | 85,696 | 1.06 × 0.91 | 0.75 | 头朝 +Y | cow → body、head、tail |
| mascot_cow | 8918 | 240,384 | 1.38 × 1.84 | 1.60 | 脸朝 −Y | mascot → body<br>body → head、leg_fl、leg_fr、leg_bl、leg_br、tail<br>head → ear_l、ear_r、eyes_happy、eyes_open、mouth |
| farmhouse | 19940 | 552,008 | 5.13 × 4.74 | 4.43 | 门朝 −Y | farmhouse → door、door_left、door_right、path_start |
| tree_round_a | 1276 | 32,272 | 2.20 × 2.10 | 2.80 | — | tree_round_a |
| tree_round_b | 1052 | 26,828 | 1.58 × 1.47 | 3.10 | — | tree_round_b |
| tree_round_c | 1276 | 32,276 | 1.65 × 1.58 | 2.10 | — | tree_round_c |
| pine_a | 1190 | 32,432 | 1.90 × 1.88 | 2.30 | — | pine_a |
| pine_b | 1540 | 41,700 | 1.57 × 1.56 | 2.90 | — | pine_b |
| bush | 480 | 13,012 | 1.03 × 0.75 | 0.69 | — | bush |
| bush_flowering | 910 | 30,736 | 1.03 × 0.75 | 0.69 | — | bush_flowering |
| milk_can | 1120 | 28,672 | 0.38 × 0.32 | 0.44 | — | milk_can |
| fence_2m | 714 | 24,744 | 2.14 × 0.15 | 0.75 | 横杆沿 X | fence_2m |
| hay_square | 300 | 19,048 | 0.80 × 0.61 | 0.51 | — | hay_square |
| hay_round | 2496 | 120,600 | 1.01 × 0.95 | 1.01 | — | hay_round |
| rock_a | 220 | 6,560 | 0.54 × 0.42 | 0.31 | — | rock_a |
| rock_b | 220 | 6,556 | 0.44 × 0.37 | 0.21 | — | rock_b |
| flowers_white | 402 | 14,376 | 0.59 × 0.49 | 0.31 | — | flowers_white |
| flowers_yellow | 402 | 14,388 | 0.59 × 0.49 | 0.31 | — | flowers_yellow |
| flowers_pink | 402 | 14,380 | 0.59 × 0.49 | 0.31 | — | flowers_pink |
| pond | 5546 | 174,244 | 3.51 × 2.61 | 0.22 | — | pond |
| ufo | 788 | 21,464 | 1.40 × 1.38 | 1.62 | 光束向下 | ufo → beam、saucer |

牛的头部原点在颈部，尾巴原点在尾根。牛棚的 `door` 在门槛中点，开口宽 1.55 格，`path_start` 在门外小路起点。飞碟的 `beam` 可独立显隐，锥底接地。

吉祥物用 `mascot` 做整体跳跃和转圈，用 `body` 做呼吸。`leg_fl/fr/bl/br` 在腿根绕局部 X 轴摆动，l/r 按牛自身左右。`ear_l/r` 在耳根扇动。默认显示 `eyes_happy`，`eyes_open` 的初始缩放为零。切换到睁眼时将其缩放设为 (1, 1, 1)，同时隐藏笑眼。单独导出此模型时，在导出命令末尾加 `-- --mascot-only`。`tools/models/mascot_previews.py` 从 GLB 渲染[动作图](previews/mascot_poses.png)和[设计对照](previews/mascot_vs_design.png)。

单件由 Blender 5.2 运行 `tools/models/export_models.py` 导出。三种整景分别用 `scene_meadow.py` 的 `--width` 和 `--height` 生成。

茅草牛棚预览：[单件](previews/barn_thatch.png) · [游戏相机](previews/barn_thatch_game.png) · [开门与关门](previews/barn_thatch_doors.png)。前一版整景的[模型打磨报告](model-polish.md)。
