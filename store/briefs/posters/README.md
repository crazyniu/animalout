# 上架图出图需求

一个画面 × 一种语言一份：`<画面>_<语言>.txt`（如 `hero_en.txt`、`hero_zh_CN.txt`），`./store/gen.sh` 让 Codex 整张画（字也画在图里），出到 `art/raw/store/posters/`，再 `python3 tools/store/export.py` 等比缩放、裁成各商店尺寸放进 `store/images/`。每种尺寸 5 张；画完逐张看字有没有写错（`docs/10` 第 6 节）。

需求模板：

```
竖版手游宣传图，1320×2868。画面：<一句话场景，主角在做什么>。
顶部一行大标题：「<短标题，6 个字以内>」，字要大到手机商店缩略图上也看得清，粗圆体、白字深色描边。
风格：明亮、圆润、高饱和的卡通休闲风，参照附图（我们自己的图）的质感。
禁止：出现任何现有游戏的角色、界面、logo；不要真实游戏截图；不要小字。
```

## 各语言标题（2026-12-06）

英文版是定稿，别的语言照英文那张重画、只换标题（`shot_<n>_<语言>.txt`）；置顶大图只有英文一张（logo 是英文名），各语言共用。

| 语言 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| en | Tap the cows out! | Plan your moves! | 200 farm puzzles! | Meet new animals! | Bring the herd home! |
| zh_CN | 点一点，牛出圈！ | 想好再出手！ | 200 关农场解谜！ | 新伙伴来啦！ | 赶牛回家！ |
| zh_TW | 點一點，牛出圈！ | 想好再出手！ | 200 關農場解謎！ | 新夥伴來啦！ | 趕牛回家！ |
| ja | タップで牛を脱出！ | 順番を考えよう！ | 200の牧場パズル！ | 新しい仲間が登場！ | 牛たちをおうちへ！ |
| ko | 탭해서 소를 탈출! | 순서를 잘 생각해! | 농장 퍼즐 200개! | 새 친구 등장! | 소들을 집으로! |
| de | Tippe die Kühe raus! | Plane deine Züge! | 200 Hof-Rätsel! | Neue Tiere! | Bring die Herde heim! |
| fr | Fais sortir les vaches ! | Réfléchis bien ! | 200 casse-têtes ! | De nouveaux animaux ! | Ramène le troupeau ! |
| es | ¡Saca las vacas! | ¡Piensa tu jugada! | ¡200 puzles de granja! | ¡Nuevos animales! | ¡Lleva el rebaño a casa! |
| pt | Tire as vacas do curral! | Pense antes de tocar! | 200 quebra-cabeças! | Novos animais! | Leve o gado pra casa! |
| it | Fai uscire le mucche! | Pensa alla mossa! | 200 rompicapi! | Nuovi animali! | Riporta a casa la mandria! |
| ru | Выведи коров! | Продумай ход! | 200 головоломок! | Новые животные! | Веди стадо домой! |
| tr | İnekleri çıkar! | Hamleni planla! | 200 çiftlik bulmacası! | Yeni hayvanlar! | Sürüyü eve götür! |
| id | Keluarkan sapinya! | Atur langkahmu! | 200 teka-teki! | Hewan baru! | Bawa sapi pulang! |
| bn | গরু বের করো! | ভেবে চাল দাও! | ২০০টি খামার পাজল! | নতুন পশু! | পাল ঘরে ফেরাও! |
| vi | Chạm để lùa bò! | Tính trước nước đi! | 200 màn giải đố! | Bạn mới đến rồi! | Đưa đàn bò về nhà! |
| th | แตะให้วัวออก! | คิดก่อนแตะ! | ปริศนาฟาร์ม 200 ด่าน! | เพื่อนใหม่มาแล้ว! | พาวัวกลับบ้าน! |
| hi | गायें बाहर निकालो! | सोचकर चाल चलो! | 200 फार्म पहेलियाँ! | नए जानवर! | झुंड को घर ले चलो! |
| ar | أخرج الأبقار! | خطّط لحركتك! | 200 لغز مزرعة! | حيوانات جديدة! | أعد القطيع إلى البيت! |
