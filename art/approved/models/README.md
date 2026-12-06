# Animal Out 模型

1 Blender 单位为 1 格，表内占地和高度按实际网格外接尺寸计算。原点在地面、占格中心。GLB 使用 glTF 默认 Y 向上，牛在 Cocos 局部坐标中朝 −Z，农舍入口朝 +Z。

| 资源 | GLB 三角面 | 占地 X × Y | 高度 Z | Blender 朝向 | 节点 |
| --- | ---: | --- | ---: | --- | --- |
| cow_holstein | 2540 | 1.10 × 1.92 | 1.07 | 头朝 +Y | cow → body、head、tail |
| cow_black | 2324 | 1.10 × 1.92 | 1.07 | 头朝 +Y | cow → body、head、tail |
| cow_brown | 2420 | 1.10 × 1.92 | 1.07 | 头朝 +Y | cow → body、head、tail |
| calf | 1876 | 1.06 × 0.91 | 0.71 | 头朝 +Y | cow → body、head、tail |
| farmhouse | 8892 | 5.17 × 4.81 | 4.54 | 门朝 −Y | farmhouse → chimney_top、door、door_left、door_right |
| tree_round_a | 1092 | 2.20 × 2.11 | 2.80 | — | tree_round_a |
| tree_round_b | 1092 | 1.70 × 1.60 | 3.10 | — | tree_round_b |
| tree_round_c | 1092 | 1.65 × 1.59 | 2.10 | — | tree_round_c |
| pine_a | 1412 | 1.90 × 1.90 | 2.30 | — | pine_a |
| pine_b | 1730 | 1.62 × 1.62 | 2.90 | — | pine_b |
| bush | 436 | 1.03 × 0.72 | 0.69 | — | bush |
| bush_flowering | 724 | 1.03 × 0.72 | 0.69 | — | bush_flowering |
| milk_can | 940 | 0.32 × 0.32 | 0.42 | — | milk_can |
| fence_2m | 522 | 2.14 × 0.15 | 0.75 | 横杆沿 X | fence_2m |
| hay_square | 300 | 0.80 × 0.61 | 0.50 | — | hay_square |
| hay_round | 2496 | 1.01 × 0.95 | 1.01 | — | hay_round |
| rock_a | 220 | 0.54 × 0.42 | 0.30 | — | rock_a |
| rock_b | 220 | 0.44 × 0.37 | 0.21 | — | rock_b |
| flowers_white | 336 | 0.55 × 0.45 | 0.28 | — | flowers_white |
| flowers_yellow | 336 | 0.55 × 0.45 | 0.28 | — | flowers_yellow |
| flowers_pink | 336 | 0.55 × 0.45 | 0.28 | — | flowers_pink |
| pond | 4298 | 3.49 × 2.59 | 0.20 | — | pond |
| ufo | 788 | 1.40 × 1.38 | 1.62 | 光束向下 | ufo → beam、saucer |

牛的头部原点在颈部，尾巴原点在尾根。农舍的 `door` 在门槛中点，开口宽 1.55 格。飞碟的 `beam` 可独立显隐，锥底接地。

用 Blender 5.2 运行 `tools/models/build_all.sh` 重建 GLB、单件预览、总览和样景。可用环境变量 `BLENDER_BIN` 指定可执行文件。样景按美术需求放置 12 × 15 格和 55 头牛，使用导出的 GLB 实例。
