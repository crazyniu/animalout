# Animal Out 模型

1 Blender 单位为 1 格，表内占地和高度按实际网格外接尺寸计算。原点在地面、占格中心。GLB 使用 glTF 默认 Y 向上，牛在 Cocos 局部坐标中朝 −Z，农舍入口朝 +Z。

| 资源 | GLB 三角面 | 占地 X × Y | 高度 Z | Blender 朝向 | 节点 |
| --- | ---: | --- | ---: | --- | --- |
| cow_holstein | 2420 | 0.88 × 1.87 | 0.88 | 头朝 +Y | cow → body、head、tail |
| cow_black | 2324 | 0.88 × 1.87 | 0.88 | 头朝 +Y | cow → body、head、tail |
| cow_brown | 2300 | 0.88 × 1.87 | 0.88 | 头朝 +Y | cow → body、head、tail |
| calf | 1796 | 0.89 × 0.91 | 0.60 | 头朝 +Y | cow → body、head、tail |
| farmhouse | 4472 | 4.67 × 4.09 | 3.78 | 门朝 −Y | farmhouse → door |
| tree_round_a | 702 | 1.49 × 1.26 | 2.12 | — | tree_round_a |
| tree_round_b | 642 | 1.48 × 1.15 | 2.38 | — | tree_round_b |
| pine_a | 742 | 1.25 × 1.13 | 2.17 | — | pine_a |
| pine_b | 742 | 1.12 × 1.02 | 2.52 | — | pine_b |
| bush | 368 | 1.11 × 0.68 | 0.64 | — | bush |
| fence_2m | 444 | 1.98 × 0.19 | 0.83 | 横杆沿 X | fence_2m |
| hay_square | 300 | 0.80 × 0.61 | 0.50 | — | hay_square |
| hay_round | 728 | 0.85 × 0.75 | 0.75 | — | hay_round |
| rock_a | 104 | 0.90 × 0.61 | 0.38 | — | rock_a |
| rock_b | 104 | 0.92 × 0.55 | 0.27 | — | rock_b |
| flowers_white | 648 | 0.49 × 0.41 | 0.34 | — | flowers_white |
| flowers_pink | 648 | 0.49 × 0.41 | 0.34 | — | flowers_pink |
| pond | 1042 | 3.17 × 2.05 | 0.21 | — | pond |
| ufo | 788 | 1.40 × 1.38 | 1.62 | 光束向下 | ufo → beam、saucer |

牛的头部原点在颈部，尾巴原点在尾根。农舍的 `door` 在门槛中点，开口宽 1.43 格。飞碟的 `beam` 可独立显隐，锥底接地。

用 Blender 5.2 运行 `tools/models/build_all.sh` 重建 GLB、单件预览、总览和样景。可用环境变量 `BLENDER_BIN` 指定可执行文件。样景按美术需求放置 12 × 15 格和 55 头牛，使用导出的 GLB 实例。
