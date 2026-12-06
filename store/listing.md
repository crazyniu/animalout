# 上架文案（三端）

规矩见 `docs/06` 第 7 节。只写游戏里真有的东西，不提任何别的游戏；数字跟着配置改（关卡数 `herd.json` 的 `levels` = 200）。
字数上限按各商店当时的规定，提交前在后台再核一次（`python3 tools/store/check_listing.py` 按下面写的上限数一遍；App Store 关键词的 100 **字节**另由 `./run.sh check` 查，中日韩泰印地文一个字 3 字节）。App 的每种语言一份（`game.json` 的 `languages.app`，18 种），按当地休闲游戏的说法写，不直译；道具、机关的叫法和游戏里一致（`i18n/strings.csv` 的 `HERD_*`）。

- 包名：`dabudian.top.animalout`（iOS Bundle ID、Android 包名相同）
- 名称：游戏里、桌面图标下是 **Animal Out**（`game.json` 的 `name`）；App Store 名称写商店全名 **Animal Out: Jam Puzzle**。Google Play 的名称用 `Animal Out: ` 加一截各语言的说明（见「Google Play」一节）：Play 上已经有两款叫 Animal Out 开头的应用（2026-12-06 查：「Animal Out!: Sort Toys」「Animal Out: Sand Fever」），光写 Animal Out 分不出来。App Store 名称全球唯一：被占就写 `Animal Out: Cow Jam Puzzle`，副标题照旧
- 类别：App Store「游戏 → 解谜」，副类别「休闲」；Google Play「解谜」
- 内购：有（金币、礼包、去广告，见下面「应用内购买」）；广告：有（AdMob）
- 上架图：`store/images/`（`./store/gen.sh` 出图 → `python3 tools/store/export.py` 导出），每种语言 5 张，Google Play 置顶大图各语言共用一张；需求在 `store/briefs/posters/`

`store/app-ads.txt`：把 `pub-0000000000000000` 换成自己的 AdMob 发布商 ID，放到开发者网站根目录；两个商店后台的「开发者网站」填同一个网站。

## 关键词怎么选的（2026-12-06）

按当天 Google Play 搜索框的联想词选（美国英语，加日、韩、德、法、西、葡几个市场），各语言用当地人搜的词，不直译；名称、副标题、简短说明放最要紧的词，完整说明开头和玩法几行再各带一次，不堆词。App Store 的关键词不重复名称（Animal、Out、Jam、Puzzle）和副标题里已有的词（白占字数）。

- 英语联想：animal out、cow escape、cow puzzle、sheep escape、sheep jam、animal escape game、tap away（puzzle / 3d）、jam puzzle（game / 3d）、arrow out puzzle、escape puzzle games offline、traffic escape puzzle。我们抢 **cow + escape / puzzle + farm + jam + offline**，名称里有 animal out 和 jam puzzle
- 日：脱出 パズル、脱出 脳トレ、脱出ゲーム 動物；韩：양 퍼즐 게임、농장 동물 퍼즐 게임、탈출 퍼즐 게임；德：kuh spiele、logik rätsel；法：casse tête relaxant、mouton jeux、vache jeux；西：rompecabezas sin internet、animales escape、ovejas juego；葡：quebra cabeça offline。中文的联想没有有用的词，按国内小游戏的叫法写「出圈」「挪车」「解压」
- 不写别人的游戏名（Play 上同类的几款名字里都有 Farm Out、Hop Out、Sheep Out、Animal Rush 之类，一个都不进文案和关键词）
- 上线两周后再查一次名次，对比再改

---

## App Store（只上海外，不选中国大陆）

Name 每种语言都用 `Animal Out: Jam Puzzle`（商店全名，不本地化，各语言靠副标题和关键词）。

### English (U.S.) — 主语言 · `en`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | Tap the cows out of the pen | 30 |
| Keywords | escape,farm,herd,sheep,barn,unblock,away,arrow,logic,brain,teaser,relax,offline,games,traffic,cozy | 100 |
| Promotional Text | The herd is stuck! Tap each cow to walk it out of the pen and back to the barn. 200 farm puzzles with horses, bulls, locks, ropes and bombs. | 170 |

**Description**

```
The cows have wandered into a tangle, and the barn is calling them home. Tap a cow and it walks straight ahead: if the way is clear, it trots out of the pen and back to the barn; if something is in front, it bumps and stops. Find the right order and clear the whole pasture!

HOW TO PLAY
• Tap a cow – It walks the way it is facing.
• Clear the lane – Nothing in front? Out it goes and heads for the barn.
• Mind the bumps – A blocked cow stops where it bumps, so plan your taps.
• Empty the pen – Free every animal to finish the level.

WHY YOU'LL LOVE IT
• 200 farm puzzles – Every level is checked to be solvable, from quick warm-ups to big crowded herds.
• New faces on the farm – Calves that wander off on their own, long horses, big bulls that need two clear lanes, sleepy cows and pairs tied together.
• Farm surprises – Locks, ropes and scissors, pens, bombs, time bombs, posts and a tractor that rolls one step with every tap.
• Handy helpers – Remove lifts two cows out, Shuffle turns cows toward a way out, Flip turns one cow around.
• Combo coins – Free cows one after another for bonus coins.
• Cozy 3D farm – Soft colors, chirping birds and a cheerful farm tune.
• Play offline – The levels need no Wi-Fi.

Ready to bring the herd home? Tap the first cow!

Animal Out is free to play and shows ads. Optional in-app purchases: coins, item packs and Remove Ads.
```

### 简体中文 · `zh_CN`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | 点一点，把牛赶回牛棚 | 30 |
| Keywords | 出圈,逃脱,农场,牧场,动物,小羊,解谜,益智,烧脑,解压,休闲,单机,挪车 | 100 |
| Promotional Text | 牛群挤成一团啦！点一头牛，它就朝前走出牧场、回到牛棚。200 关农场解谜，马、大公牛、锁、绳子、炸弹轮番登场。 | 170 |

**Description**

```
牛儿们挤成了一团，牛棚在等它们回家。点一头牛，它就朝着面前的方向一直走：前面没有挡着，它就走出牧场、沿着小路回到牛棚；前面有东西，它走到撞上为止就停下。想好先放哪一头，把整片牧场清空吧！

怎么玩
• 点一头牛：它朝自己面朝的方向走。
• 让出路来：前面空了，它就出圈回牛棚。
• 小心撞上：被挡住的牛会停在撞上的地方，点之前先看一眼。
• 全部放走：牧场里的动物都走光，这一关就过了。

为什么好玩
• 200 关农场解谜：每一关都验证过一定解得开，从轻松热身到满满一圈牛群。
• 新伙伴陆续登场：自己会跑的小牛、身子长的马、要两条道才出得去的大公牛、睡着的牛、拴在一起的两头牛。
• 农场机关：锁、绳子和剪刀、围栏、炸弹、计时炸弹、拴牛的木桩，还有每点一下就开一格的拖拉机。
• 好用的道具：「移除」直接带走两头牛，「洗牌」让牛转向能出去的方向，「翻转」让一头牛掉头。
• 连击奖励：一口气连着放走好几头，额外拿金币。
• 治愈的 3D 牧场：柔和的颜色、鸟叫声和轻快的农场小曲。
• 离线也能玩：闯关不用联网。

准备好把牛群赶回家了吗？点下第一头牛吧！

Animal Out 免费游玩，含广告；可选的应用内购买有金币、道具礼包和去广告。
```

### 繁體中文 · `zh_TW`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | 點一點，把牛趕回牛棚 | 30 |
| Keywords | 出圈,逃脫,農場,牧場,動物,小羊,解謎,益智,燒腦,紓壓,療癒,休閒,單機 | 100 |
| Promotional Text | 牛群擠成一團啦！點一頭牛，牠就往前走出牧場、回到牛棚。200 關農場解謎，馬、大公牛、鎖、繩子、炸彈輪番登場。 | 170 |

**Description**

```
牛兒們擠成了一團，牛棚在等牠們回家。點一頭牛，牠就朝著面前的方向一直走：前面沒有擋著，牠就走出牧場、沿著小路回到牛棚；前面有東西，牠走到撞上為止就停下。想好先放哪一頭，把整片牧場清空吧！

怎麼玩
• 點一頭牛：牠朝自己面朝的方向走。
• 讓出路來：前面空了，牠就出圈回牛棚。
• 小心撞上：被擋住的牛會停在撞上的地方，點之前先看一眼。
• 全部放走：牧場裡的動物都走光，這一關就過了。

為什麼好玩
• 200 關農場解謎：每一關都驗證過一定解得開，從輕鬆暖身到滿滿一圈牛群。
• 新夥伴陸續登場：自己會跑的小牛、身子長的馬、要兩條道才出得去的大公牛、睡著的牛、綁在一起的兩頭牛。
• 農場機關：鎖、繩子和剪刀、圍欄、炸彈、計時炸彈、拴牛的木樁，還有每點一下就開一格的拖拉機。
• 好用的道具：「移走」直接帶走兩頭牛，「集體轉向」讓牛轉向能出去的方向，「轉身」讓一頭牛掉頭。
• 連擊獎勵：一口氣連著放走好幾頭，額外拿金幣。
• 療癒的 3D 牧場：柔和的顏色、鳥叫聲和輕快的農場小曲。
• 離線也能玩：闖關不用連網。

準備好把牛群趕回家了嗎？點下第一頭牛吧！

Animal Out 免費遊玩，含廣告；可選的應用程式內購買有金幣、道具禮包和移除廣告。
```

### 日本語 · `ja`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | 牛をタップして牧場から出そう | 30 |
| Keywords | 脱出,パズル,動物,羊,ひつじ,脳トレ,暇つぶし,癒し,オフライン,渋滞 | 100 |
| Promotional Text | 牛たちが大渋滞！タップすると前へ歩いて牧場の外へ、そして牛舎へ帰ります。馬や大きな雄牛、鍵、ロープ、爆弾も登場する200ステージ。 | 170 |

**Description**

```
牛たちがぎゅうぎゅうに詰まって、牛舎へ帰れなくなっています。牛をタップすると、向いている方向へまっすぐ歩きます。前が空いていれば柵の外へ出て牛舎へ帰り、何かがあればぶつかったところで止まります。順番を考えて、牧場を空っぽにしましょう！

遊び方
• 牛をタップ：向いている方向へ歩き出します。
• 道を空ける：前に何もなければ、そのまま牛舎へ。
• ぶつからないように：ふさがれた牛はぶつかった場所で止まります。
• 全部出せばクリア：動物がいなくなったらステージクリア。

ここが楽しい
• 200ステージ：すべて解けることを確認済み。気軽な肩慣らしから大きな群れまで。
• 新しい仲間：勝手に歩き出す子牛、体の長い馬、2列空かないと出られない大きな雄牛、眠っている牛、つながれた2頭。
• 牧場のしかけ：鍵、ロープとハサミ、囲い、爆弾、時限爆弾、杭、タップごとに1マス進むトラクター。
• 便利なアイテム：「どかす」で2頭を外へ、「シャッフル」で出口の方へ向きを変え、「方向転換」で1頭を後ろ向きに。
• コンボでコイン：続けて牛を出すとボーナスコイン。
• 癒しの3D牧場：やさしい色、小鳥のさえずり、楽しい牧場の音楽。
• オフラインOK：ステージはWi-Fiなしで遊べます。

さあ、牛たちを家へ帰してあげましょう。最初の1頭をタップ！

Animal Outは基本無料で、広告が表示されます。コイン、アイテムパック、広告削除のアプリ内課金があります（任意）。
```

### 한국어 · `ko`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | 소를 탭해서 목장 밖으로! | 30 |
| Keywords | 탈출,퍼즐,농장,동물,양,젖소,두뇌,논리,힐링,캐주얼,오프라인,주차 | 100 |
| Promotional Text | 소들이 꽉 막혔어요! 소를 탭하면 앞으로 걸어 목장을 나가 외양간으로 돌아가요. 말, 황소, 자물쇠, 밧줄, 폭탄이 나오는 200개 퍼즐. | 170 |

**Description**

```
소들이 한데 엉켜 외양간으로 돌아가지 못하고 있어요. 소를 탭하면 바라보는 방향으로 곧장 걸어가요. 앞이 비어 있으면 울타리를 나가 외양간으로 돌아가고, 앞에 무언가 있으면 부딪힌 곳에서 멈춰요. 순서를 잘 생각해서 목장을 비워 보세요!

플레이 방법
• 소를 탭하기: 바라보는 방향으로 걸어가요.
• 길 비우기: 앞에 아무것도 없으면 외양간으로 출발!
• 부딪힘 조심: 막힌 소는 부딪힌 자리에 멈춰요.
• 모두 내보내기: 동물이 다 나가면 스테이지 클리어.

이런 점이 좋아요
• 200개 농장 퍼즐: 모든 스테이지가 풀 수 있는지 확인됐어요. 가벼운 몸풀기부터 꽉 찬 무리까지.
• 새로운 친구들: 혼자 걸어 나가는 송아지, 몸이 긴 말, 두 줄이 비어야 나가는 큰 황소, 잠든 소, 묶여 있는 두 마리.
• 농장 장치: 자물쇠, 밧줄과 가위, 울타리, 폭탄, 시한폭탄, 말뚝, 탭할 때마다 한 칸 움직이는 트랙터.
• 편리한 아이템: '제거'는 소 두 마리를 꺼내고, '섞기'는 나갈 수 있는 쪽으로 돌려 주고, '방향 전환'은 한 마리를 돌려 세워요.
• 콤보 코인: 연달아 내보내면 보너스 코인.
• 포근한 3D 목장: 부드러운 색감, 새소리, 경쾌한 농장 음악.
• 오프라인 플레이: 스테이지는 Wi-Fi 없이도 즐길 수 있어요.

소 떼를 집으로 데려갈 준비 됐나요? 첫 번째 소를 탭하세요!

Animal Out은 무료로 플레이할 수 있으며 광고가 있습니다. 코인, 아이템 팩, 광고 제거 인앱 구매를 선택적으로 이용할 수 있습니다.
```

### Deutsch · `de`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | Tippe die Kühe aus dem Gehege | 30 |
| Keywords | flucht,bauernhof,tiere,schaf,stall,herde,rätsel,denkspiel,logik,knobeln,entspannen,offline,kuh | 100 |
| Promotional Text | Die Herde steckt fest! Tippe eine Kuh an, und sie läuft aus dem Gehege zurück in den Stall. 200 Bauernhof-Rätsel mit Pferden, Bullen, Schlössern und Bomben. | 170 |

**Description**

```
Die Kühe haben sich ordentlich verknäult, und der Stall wartet schon. Tippe eine Kuh an, und sie läuft geradeaus: Ist der Weg frei, verlässt sie das Gehege und trottet zurück in den Stall. Steht etwas im Weg, läuft sie bis zum Zusammenstoß und bleibt stehen. Finde die richtige Reihenfolge und räume die ganze Weide leer!

SO WIRD GESPIELT
• Kuh antippen – Sie läuft in die Richtung, in die sie schaut.
• Weg freimachen – Nichts davor? Dann geht es ab in den Stall.
• Vorsicht, Zusammenstoß – Eine blockierte Kuh bleibt dort stehen, wo sie anstößt.
• Gehege leeren – Sind alle Tiere draußen, ist das Level geschafft.

DARUM MACHT ES SPASS
• 200 Bauernhof-Rätsel – Jedes Level ist garantiert lösbar, vom kurzen Aufwärmen bis zur großen Herde.
• Neue Hofbewohner – Kälber, die allein loslaufen, lange Pferde, große Bullen, die zwei freie Spuren brauchen, schlafende Kühe und Paare am Seil.
• Überraschungen auf dem Hof – Schlösser, Seile und Scheren, Gatter, Bomben, Zeitbomben, Pfähle und ein Traktor, der bei jedem Tippen ein Feld fährt.
• Praktische Helfer – Entfernen holt zwei Kühe heraus, Mischen dreht Kühe Richtung Ausgang, Wenden dreht eine Kuh um.
• Combo-Münzen – Befreie Kühe direkt hintereinander und kassiere Bonusmünzen.
• Gemütlicher 3D-Hof – Sanfte Farben, Vogelgezwitscher und eine fröhliche Hofmelodie.
• Offline spielbar – Für die Levels brauchst du kein WLAN.

Bereit, die Herde heimzubringen? Tippe die erste Kuh an!

Animal Out ist kostenlos spielbar und zeigt Werbung. Optionale In-App-Käufe: Münzen, Item-Pakete und Werbung entfernen.
```

### Français · `fr`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | Fais sortir les vaches du pré | 30 |
| Keywords | évasion,ferme,animaux,mouton,étable,troupeau,casse-tête,logique,réflexion,détente,vache | 100 |
| Promotional Text | Le troupeau est coincé ! Touche une vache : elle sort de l'enclos et rentre à l'étable. 200 casse-têtes à la ferme avec chevaux, taureaux, cadenas et bombes. | 170 |

**Description**

```
Les vaches se sont toutes emmêlées, et l'étable les attend. Touche une vache et elle avance tout droit : si la voie est libre, elle sort de l'enclos et rentre à l'étable ; si quelque chose la bloque, elle avance jusqu'au choc et s'arrête. Trouve le bon ordre et vide tout le pré !

COMMENT JOUER
• Touche une vache – Elle marche dans la direction où elle regarde.
• Libère le passage – Rien devant ? Elle file vers l'étable.
• Attention aux chocs – Une vache bloquée s'arrête là où elle cogne.
• Vide l'enclos – Fais sortir tous les animaux pour finir le niveau.

POURQUOI TU VAS ADORER
• 200 casse-têtes à la ferme – Chaque niveau est vérifié et a une solution, de l'échauffement rapide au grand troupeau.
• De nouveaux pensionnaires – Des veaux qui partent tout seuls, des chevaux tout en longueur, de grands taureaux qui ont besoin de deux voies libres, des vaches endormies et des paires attachées.
• Surprises de la ferme – Cadenas, cordes et ciseaux, enclos, bombes, bombes à retardement, piquets et un tracteur qui avance d'une case à chaque toucher.
• Des aides bien pratiques – Retirer sort deux vaches, Mélanger tourne les vaches vers une sortie, Demi-tour fait faire volte-face à une vache.
• Pièces combo – Libère des vaches à la suite pour gagner des pièces bonus.
• Une ferme 3D douillette – Couleurs douces, chants d'oiseaux et un air de ferme joyeux.
• Jouable hors ligne – Pas besoin de Wi-Fi pour les niveaux.

Prêt à ramener le troupeau à la maison ? Touche la première vache !

Animal Out est gratuit et contient des publicités. Achats intégrés facultatifs : pièces, packs d'objets et suppression des pubs.
```

### Español · `es`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | Saca las vacas del corral | 30 |
| Keywords | escape,granja,animales,oveja,establo,rebaño,rompecabezas,lógica,mente,relax,sin conexión,tocar | 100 |
| Promotional Text | ¡El rebaño está atascado! Toca una vaca y saldrá del corral rumbo al establo. 200 puzles de granja con caballos, toros, candados, cuerdas y bombas. | 170 |

**Description**

```
Las vacas se han hecho un lío y el establo las espera. Toca una vaca y caminará en línea recta: si el camino está libre, saldrá del corral y volverá al establo; si algo se lo impide, avanzará hasta chocar y se detendrá. ¡Encuentra el orden correcto y vacía todo el prado!

CÓMO SE JUEGA
• Toca una vaca – Camina hacia donde mira.
• Abre paso – ¿No hay nada delante? Sale y va al establo.
• Cuidado con los choques – Una vaca bloqueada se queda donde choca.
• Vacía el corral – Saca a todos los animales para superar el nivel.

POR QUÉ TE VA A ENCANTAR
• 200 puzles de granja – Cada nivel está comprobado y tiene solución, desde calentamientos rápidos hasta grandes rebaños.
• Nuevos vecinos – Terneros que se van solos, caballos largos, grandes toros que necesitan dos carriles libres, vacas dormidas y parejas atadas.
• Sorpresas en la granja – Candados, cuerdas y tijeras, corrales, bombas, bombas de tiempo, estacas y un tractor que avanza una casilla con cada toque.
• Ayudas útiles – Quitar saca dos vacas, Mezclar gira las vacas hacia una salida y Girar da la vuelta a una vaca.
• Monedas de combo – Libera vacas seguidas y gana monedas extra.
• Granja 3D acogedora – Colores suaves, cantos de pájaros y una melodía alegre.
• Juega sin conexión – Los niveles no necesitan Wi-Fi.

¿Listo para llevar el rebaño a casa? ¡Toca la primera vaca!

Animal Out es gratis y muestra anuncios. Compras opcionales dentro de la app: monedas, packs de objetos y quitar anuncios.
```

### Português (Brasil) · `pt`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | Toque nas vacas e solte o gado | 30 |
| Keywords | fuga,fazenda,animais,ovelha,celeiro,curral,quebra-cabeça,lógica,mente,relaxar,offline,tocar,boi | 100 |
| Promotional Text | O rebanho travou! Toque numa vaca e ela sai do curral de volta para o celeiro. 200 quebra-cabeças de fazenda com cavalos, touros, cadeados e bombas. | 170 |

**Description**

```
As vacas se embolaram todas e o celeiro está esperando. Toque numa vaca e ela anda em linha reta: se o caminho estiver livre, ela sai do curral e volta para o celeiro; se tiver algo na frente, ela anda até bater e para. Descubra a ordem certa e esvazie o pasto inteiro!

COMO JOGAR
• Toque numa vaca – Ela anda para onde está olhando.
• Abra caminho – Nada na frente? Ela sai e vai para o celeiro.
• Cuidado com as batidas – A vaca bloqueada para onde bateu.
• Esvazie o curral – Solte todos os animais para passar de fase.

POR QUE VOCÊ VAI AMAR
• 200 quebra-cabeças de fazenda – Todas as fases foram testadas e têm solução, do aquecimento rápido ao rebanho lotado.
• Novos moradores – Bezerros que saem sozinhos, cavalos compridos, touros grandes que precisam de duas faixas livres, vacas dormindo e duplas amarradas.
• Surpresas da fazenda – Cadeados, cordas e tesouras, cercados, bombas, bombas-relógio, estacas e um trator que anda uma casa a cada toque.
• Ajudas práticas – Remover tira duas vacas, Embaralhar vira as vacas para uma saída, Virar faz uma vaca dar meia-volta.
• Moedas de combo – Solte vacas em sequência e ganhe moedas bônus.
• Fazenda 3D aconchegante – Cores suaves, passarinhos cantando e uma música alegre.
• Jogue offline – As fases não precisam de Wi-Fi.

Pronto para levar o rebanho para casa? Toque na primeira vaca!

Animal Out é grátis e exibe anúncios. Compras opcionais no app: moedas, pacotes de itens e remover anúncios.
```

### Italiano · `it`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | Libera le mucche dal recinto | 30 |
| Keywords | fuga,fattoria,animali,pecora,stalla,mandria,rompicapo,logica,mente,relax,offline,tocca | 100 |
| Promotional Text | La mandria è bloccata! Tocca una mucca e uscirà dal recinto tornando alla stalla. 200 rompicapi in fattoria con cavalli, tori, lucchetti e bombe. | 170 |

**Description**

```
Le mucche si sono aggrovigliate e la stalla le aspetta. Tocca una mucca e camminerà dritta: se la strada è libera, esce dal recinto e torna alla stalla; se c'è qualcosa davanti, cammina fino all'urto e si ferma. Trova l'ordine giusto e svuota tutto il pascolo!

COME SI GIOCA
• Tocca una mucca – Cammina nella direzione in cui guarda.
• Libera la strada – Niente davanti? Esce e va verso la stalla.
• Occhio agli urti – Una mucca bloccata si ferma dove urta.
• Svuota il recinto – Fai uscire tutti gli animali per finire il livello.

PERCHÉ TI PIACERÀ
• 200 rompicapi in fattoria – Ogni livello è verificato e risolvibile, dal riscaldamento veloce alle grandi mandrie.
• Nuovi abitanti – Vitellini che se ne vanno da soli, cavalli lunghi, grandi tori che hanno bisogno di due corsie libere, mucche addormentate e coppie legate.
• Sorprese in fattoria – Lucchetti, corde e forbici, recinti, bombe, bombe a tempo, paletti e un trattore che avanza di una casella a ogni tocco.
• Aiuti utili – Rimuovi toglie due mucche, Mescola gira le mucche verso un'uscita, Gira fa voltare una mucca.
• Monete combo – Libera mucche una dopo l'altra per monete bonus.
• Fattoria 3D accogliente – Colori morbidi, cinguettii e una melodia allegra.
• Gioca offline – I livelli non richiedono Wi-Fi.

Pronto a riportare la mandria a casa? Tocca la prima mucca!

Animal Out è gratuito e mostra pubblicità. Acquisti in-app facoltativi: monete, pacchetti di oggetti e rimozione pubblicità.
```

### Русский · `ru`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | Выведи коров из загона | 30 |
| Keywords | побег,ферма,стадо,головоломка,логика,офлайн,корова | 100 |
| Promotional Text | Стадо застряло! Нажми на корову, и она выйдет из загона и вернётся в хлев. 200 головоломок на ферме: лошади, быки, замки, верёвки и бомбы. | 170 |

**Description**

```
Коровы сбились в кучу, а хлев ждёт их домой. Нажми на корову, и она пойдёт прямо: если путь свободен, выйдет из загона и вернётся в хлев; если впереди что-то есть, дойдёт до столкновения и остановится. Найди правильный порядок и освободи всё пастбище!

КАК ИГРАТЬ
• Нажми на корову – Она идёт туда, куда смотрит.
• Освободи путь – Впереди пусто? Она уходит в хлев.
• Осторожно, столкновения – Заблокированная корова останавливается там, где упёрлась.
• Опустоши загон – Выведи всех животных, чтобы пройти уровень.

ПОЧЕМУ ЭТО ЗДОРОВО
• 200 головоломок на ферме – Каждый уровень проверен и имеет решение: от лёгкой разминки до огромного стада.
• Новые обитатели – Телята, которые уходят сами, длинные лошади, большие быки, которым нужны две свободные дорожки, спящие коровы и связанные пары.
• Сюрпризы фермы – Замки, верёвки и ножницы, загоны, бомбы, бомбы с таймером, колышки и трактор, который проезжает клетку после каждого нажатия.
• Полезные помощники – «Убрать» забирает двух коров, «Перемешать» поворачивает коров к выходу, «Развернуть» поворачивает одну корову.
• Монеты за комбо – Выводи коров одну за другой и получай бонусные монеты.
• Уютная 3D-ферма – Мягкие цвета, пение птиц и весёлая мелодия.
• Играй офлайн – Для уровней не нужен Wi-Fi.

Готов вернуть стадо домой? Нажми на первую корову!

Animal Out — бесплатная игра с рекламой. Необязательные покупки в приложении: монеты, наборы предметов и отключение рекламы.
```

### Türkçe · `tr`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | İneklere dokun, ağıldan çıkar | 30 |
| Keywords | kaçış,çiftlik,hayvan,koyun,ahır,sürü,bulmaca,zeka,mantık,rahatla,çevrimdışı,inek,oyun | 100 |
| Promotional Text | Sürü sıkıştı! Bir ineğe dokun, ağıldan çıkıp ahıra dönsün. Atlar, boğalar, kilitler, ipler ve bombalarla 200 çiftlik bulmacası. | 170 |

**Description**

```
İnekler birbirine karıştı ve ahır onları bekliyor. Bir ineğe dokun, dümdüz yürüsün: yol boşsa ağıldan çıkar ve ahıra döner; önünde bir şey varsa çarpana kadar yürüyüp durur. Doğru sırayı bul ve bütün otlağı boşalt!

NASIL OYNANIR
• Bir ineğe dokun – Baktığı yöne yürür.
• Yolu aç – Önü boşsa ahıra doğru yola çıkar.
• Çarpışmalara dikkat – Önü kapalı inek çarptığı yerde durur.
• Ağılı boşalt – Bütün hayvanları çıkar, bölümü geç.

NEDEN SEVECEKSİN
• 200 çiftlik bulmacası – Her bölümün çözülebildiği kontrol edildi; hızlı ısınmalardan kalabalık sürülere kadar.
• Yeni dostlar – Kendi başına giden buzağılar, uzun atlar, iki boş şerit isteyen büyük boğalar, uyuyan inekler ve birbirine bağlı ikililer.
• Çiftlik sürprizleri – Kilitler, ipler ve makaslar, çitler, bombalar, saatli bombalar, kazıklar ve her dokunuşta bir kare ilerleyen traktör.
• Kullanışlı yardımcılar – Kaldır iki ineği çıkarır, Karıştır inekleri çıkışa çevirir, Ters çevir bir ineği geri döndürür.
• Kombo altınları – İnekleri art arda çıkar, bonus altın kazan.
• Sıcacık 3D çiftlik – Yumuşak renkler, kuş cıvıltıları ve neşeli bir çiftlik müziği.
• Çevrimdışı oyna – Bölümler için Wi-Fi gerekmez.

Sürüyü eve götürmeye hazır mısın? İlk ineğe dokun!

Animal Out ücretsizdir ve reklam içerir. İsteğe bağlı uygulama içi satın alımlar: altın, eşya paketleri ve reklamları kaldırma.
```

### Bahasa Indonesia · `id`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | Keluarkan sapi dari kandang | 30 |
| Keywords | kabur,peternakan,hewan,domba,lumbung,teka-teki,logika,otak,santai,offline,ketuk,kawanan | 100 |
| Promotional Text | Kawanan sapi macet! Ketuk seekor sapi, ia keluar dari kandang dan pulang ke lumbung. 200 teka-teki peternakan dengan kuda, banteng, gembok, tali, dan bom. | 170 |

**Description**

```
Sapi-sapi saling berdesakan dan lumbung sudah menunggu. Ketuk seekor sapi dan ia berjalan lurus: kalau jalannya kosong, ia keluar dari kandang dan pulang ke lumbung; kalau ada yang menghalangi, ia berjalan sampai menabrak lalu berhenti. Temukan urutan yang tepat dan kosongkan seluruh padang rumput!

CARA BERMAIN
• Ketuk sapi – Ia berjalan ke arah yang dihadapinya.
• Buka jalan – Tidak ada apa-apa di depan? Ia keluar menuju lumbung.
• Awas tabrakan – Sapi yang terhalang berhenti di tempat ia menabrak.
• Kosongkan kandang – Keluarkan semua hewan untuk menyelesaikan level.

KENAPA KAMU AKAN SUKA
• 200 teka-teki peternakan – Setiap level sudah dicek pasti bisa diselesaikan, dari pemanasan singkat sampai kawanan besar.
• Teman baru – Anak sapi yang pergi sendiri, kuda yang panjang, banteng besar yang butuh dua jalur kosong, sapi yang tidur, dan pasangan yang terikat.
• Kejutan peternakan – Gembok, tali dan gunting, pagar, bom, bom waktu, tiang, dan traktor yang maju satu kotak setiap ketukan.
• Bantuan praktis – Singkirkan mengeluarkan dua sapi, Acak memutar sapi ke arah jalan keluar, Balik arah memutar satu sapi.
• Koin kombo – Keluarkan sapi berturut-turut untuk koin bonus.
• Peternakan 3D yang nyaman – Warna lembut, kicau burung, dan musik ceria.
• Main offline – Level tidak butuh Wi-Fi.

Siap membawa kawanan pulang? Ketuk sapi pertama!

Animal Out gratis dimainkan dan menampilkan iklan. Pembelian dalam aplikasi opsional: koin, paket item, dan hapus iklan.
```

### বাংলা · `bn`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | গরুতে ট্যাপ করে বের করো | 30 |
| Keywords | খামার,পশু,ভেড়া,ধাঁধা,পাজল,মগজ,অফলাইন | 100 |
| Promotional Text | গরুর পাল আটকে গেছে! একটা গরুতে ট্যাপ করো, সে খোঁয়াড় থেকে বেরিয়ে গোয়ালে ফিরবে। ঘোড়া, ষাঁড়, তালা, দড়ি আর বোমা নিয়ে ২০০টি খামারের পাজল। | 170 |

**Description**

```
গরুগুলো জট পাকিয়ে গেছে, আর গোয়ালঘর ওদের অপেক্ষায়। একটা গরুতে ট্যাপ করো, সে সোজা হাঁটবে: পথ খালি থাকলে খোঁয়াড় থেকে বেরিয়ে গোয়ালে ফিরে যাবে; সামনে কিছু থাকলে ধাক্কা খেয়ে থেমে যাবে। ঠিক ক্রমটা খুঁজে বের করো আর পুরো মাঠ খালি করো!

কীভাবে খেলবে
• গরুতে ট্যাপ করো – সে যেদিকে মুখ করে আছে সেদিকে হাঁটে।
• পথ খালি করো – সামনে কিছু নেই? সে গোয়ালের দিকে চলে যায়।
• ধাক্কা সামলে – আটকে থাকা গরু যেখানে ধাক্কা খায় সেখানেই থামে।
• খোঁয়াড় খালি করো – সব পশু বের করলেই লেভেল শেষ।

কেন ভালো লাগবে
• ২০০টি খামারের পাজল – প্রতিটি লেভেল সমাধানযোগ্য কিনা যাচাই করা, ছোট্ট ওয়ার্ম-আপ থেকে বড় পাল পর্যন্ত।
• নতুন বন্ধু – নিজে থেকে হেঁটে যাওয়া বাছুর, লম্বা ঘোড়া, দুটো খালি লেন লাগে এমন বড় ষাঁড়, ঘুমন্ত গরু আর একসাথে বাঁধা জোড়া।
• খামারের চমক – তালা, দড়ি আর কাঁচি, বেড়া, বোমা, টাইম বোমা, খুঁটি আর প্রতি ট্যাপে এক ঘর এগোনো ট্রাক্টর।
• কাজের সাহায্য – সরাও দুটো গরু বের করে দেয়, শাফল গরুগুলোকে বের হওয়ার দিকে ঘোরায়, মুখ ফেরাও একটা গরুকে উল্টো দিকে ফেরায়।
• কম্বো কয়েন – পরপর গরু বের করে বোনাস কয়েন পাও।
• আরামদায়ক ৩D খামার – নরম রং, পাখির ডাক আর খুশির খামারের সুর।
• অফলাইনে খেলো – লেভেল খেলতে Wi-Fi লাগে না।

পালটাকে বাড়ি ফেরাতে তৈরি? প্রথম গরুতে ট্যাপ করো!

Animal Out বিনামূল্যে খেলা যায় এবং এতে বিজ্ঞাপন আছে। ঐচ্ছিক ইন-অ্যাপ কেনাকাটা: কয়েন, আইটেম প্যাক ও বিজ্ঞাপন সরানো।
```

### Tiếng Việt · `vi`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | Chạm để lùa bò ra khỏi chuồng | 30 |
| Keywords | thoát,nông trại,động vật,cừu,giải đố,trí tuệ,thư giãn,offline,vui | 100 |
| Promotional Text | Đàn bò bị kẹt rồi! Chạm vào một con bò, nó sẽ ra khỏi chuồng và về kho. 200 màn giải đố nông trại với ngựa, bò tót, ổ khóa, dây thừng và bom. | 170 |

**Description**

```
Đàn bò chen chúc thành một mớ và chuồng đang đợi chúng về. Chạm vào một con bò, nó sẽ đi thẳng: nếu đường trống, nó ra khỏi bãi và về chuồng; nếu phía trước có vật cản, nó đi đến khi va vào thì dừng. Tìm thứ tự đúng và dọn sạch cả bãi cỏ nhé!

CÁCH CHƠI
• Chạm vào bò – Nó đi theo hướng đang nhìn.
• Mở đường – Phía trước trống? Nó đi thẳng về chuồng.
• Coi chừng va chạm – Bò bị chặn sẽ dừng ở chỗ va vào.
• Dọn sạch bãi – Đưa hết động vật ra ngoài để qua màn.

VÌ SAO BẠN SẼ THÍCH
• 200 màn giải đố nông trại – Màn nào cũng đã được kiểm tra là giải được, từ khởi động nhẹ nhàng đến cả đàn đông đúc.
• Bạn mới – Bê con tự đi, ngựa thân dài, bò tót lớn cần hai làn trống, bò đang ngủ và những cặp bị buộc chung.
• Bất ngờ nông trại – Ổ khóa, dây thừng và kéo, hàng rào, bom, bom hẹn giờ, cọc buộc và máy cày đi một ô sau mỗi lần chạm.
• Trợ giúp tiện lợi – Loại bỏ đưa hai con bò ra ngoài, Xáo trộn xoay bò về phía lối ra, Quay đầu xoay một con bò lại.
• Xu combo – Thả bò liên tiếp để nhận xu thưởng.
• Nông trại 3D ấm áp – Màu sắc dịu nhẹ, tiếng chim hót và giai điệu vui tươi.
• Chơi offline – Các màn chơi không cần Wi-Fi.

Sẵn sàng đưa đàn bò về nhà chưa? Chạm vào con bò đầu tiên!

Animal Out miễn phí và có quảng cáo. Mua hàng trong ứng dụng tùy chọn: xu, gói vật phẩm và xóa quảng cáo.
```

### ไทย · `th`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | แตะวัวให้เดินออกจากคอก | 30 |
| Keywords | หนี,ฟาร์ม,สัตว์,แกะ,ปริศนา,ออฟไลน์ | 100 |
| Promotional Text | ฝูงวัวติดกันแน่น! แตะวัวหนึ่งตัว มันจะเดินออกจากคอกกลับโรงนา ปริศนาฟาร์ม 200 ด่าน มีม้า กระทิง แม่กุญแจ เชือก และระเบิด | 170 |

**Description**

```
วัวเบียดกันจนยุ่งเหยิง และโรงนากำลังรอพวกมันกลับบ้าน แตะวัวหนึ่งตัว มันจะเดินตรงไปข้างหน้า ถ้าทางว่างก็จะออกจากคอกแล้วกลับโรงนา ถ้ามีอะไรขวางก็จะเดินไปจนชนแล้วหยุด หาลำดับที่ถูกต้องแล้วเคลียร์ทุ่งหญ้าให้หมด!

วิธีเล่น
• แตะวัว – มันจะเดินไปทางที่หันหน้าอยู่
• เปิดทาง – ข้างหน้าว่าง? มันจะออกไปที่โรงนา
• ระวังชน – วัวที่ถูกขวางจะหยุดตรงที่ชน
• ปล่อยให้หมดคอก – ปล่อยสัตว์ทุกตัวออกไปเพื่อผ่านด่าน

ทำไมคุณจะชอบ
• ปริศนาฟาร์ม 200 ด่าน – ทุกด่านตรวจแล้วว่าแก้ได้ ตั้งแต่ด่านอุ่นเครื่องไปจนถึงฝูงใหญ่แน่นคอก
• เพื่อนใหม่ – ลูกวัวที่เดินออกไปเอง ม้าตัวยาว กระทิงตัวใหญ่ที่ต้องมีสองเลนว่าง วัวที่หลับอยู่ และคู่ที่ถูกผูกไว้ด้วยกัน
• เซอร์ไพรส์ในฟาร์ม – แม่กุญแจ เชือกกับกรรไกร คอกล้อม ระเบิด ระเบิดเวลา หลักผูกวัว และรถไถที่ขยับหนึ่งช่องทุกครั้งที่แตะ
• ตัวช่วยสะดวก – เอาออกพาวัวออกไปสองตัว สลับทิศหมุนวัวไปทางออก กลับตัวให้วัวหนึ่งตัวหันหลัง
• เหรียญคอมโบ – ปล่อยวัวต่อเนื่องเพื่อรับเหรียญโบนัส
• ฟาร์ม 3D อบอุ่น – สีสันนุ่มนวล เสียงนกร้อง และเพลงฟาร์มสดใส
• เล่นออฟไลน์ – ด่านต่างๆ ไม่ต้องใช้ Wi-Fi

พร้อมพาฝูงวัวกลับบ้านหรือยัง? แตะวัวตัวแรกเลย!

Animal Out เล่นฟรีและมีโฆษณา มีการซื้อในแอปที่ไม่บังคับ: เหรียญ แพ็กไอเทม และลบโฆษณา
```

### हिन्दी · `hi`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | गाय पर टैप करो, बाहर निकालो | 30 |
| Keywords | खेत,जानवर,भेड़,पहेली,दिमाग,ऑफलाइन | 100 |
| Promotional Text | झुंड फँस गया है! किसी गाय पर टैप करो, वह बाड़े से निकलकर गौशाला लौट जाएगी। घोड़े, बैल, ताले, रस्सियाँ और बम के साथ 200 फार्म पहेलियाँ। | 170 |

**Description**

```
गायें आपस में उलझ गई हैं और गौशाला उनका इंतज़ार कर रही है। किसी गाय पर टैप करो, वह सीधी चलेगी: रास्ता खाली हो तो बाड़े से निकलकर गौशाला लौट जाएगी; आगे कुछ हो तो टकराने तक चलकर रुक जाएगी। सही क्रम ढूँढो और पूरा मैदान खाली करो!

कैसे खेलें
• गाय पर टैप करो – वह जिधर मुँह किए है, उधर चलती है।
• रास्ता खोलो – आगे कुछ नहीं? वह गौशाला की ओर चल पड़ती है।
• टक्कर से बचो – रुकी हुई गाय वहीं रुकती है जहाँ टकराती है।
• बाड़ा खाली करो – सारे जानवर निकालो और लेवल पूरा करो।

क्यों पसंद आएगा
• 200 फार्म पहेलियाँ – हर लेवल जाँचा गया है कि हल हो सकता है, छोटे वार्म-अप से लेकर बड़े झुंड तक।
• नए साथी – अपने आप चल देने वाले बछड़े, लंबे घोड़े, दो खाली रास्ते चाहने वाले बड़े बैल, सोती गायें और साथ बँधे जोड़े।
• खेत के सरप्राइज़ – ताले, रस्सियाँ और कैंची, बाड़े, बम, टाइम बम, खूँटे और हर टैप पर एक खाना आगे बढ़ने वाला ट्रैक्टर।
• काम के मददगार – हटाएँ दो गायें बाहर निकालता है, शफ़ल गायों को बाहर के रास्ते की ओर घुमाता है, मोड़ें एक गाय को उल्टा मोड़ता है।
• कॉम्बो सिक्के – लगातार गायें निकालो और बोनस सिक्के पाओ।
• आरामदायक 3D फार्म – हल्के रंग, चिड़ियों की चहचहाहट और खुशनुमा धुन।
• ऑफलाइन खेलो – लेवल के लिए Wi-Fi की ज़रूरत नहीं।

झुंड को घर ले जाने के लिए तैयार? पहली गाय पर टैप करो!

Animal Out मुफ़्त है और इसमें विज्ञापन हैं। वैकल्पिक इन-ऐप खरीदारी: सिक्के, आइटम पैक और विज्ञापन हटाना।
```

### العربية · `ar`

| 字段 | 内容 | 上限 |
|---|---|---|
| Name | Animal Out: Jam Puzzle | 30 |
| Subtitle | انقر الأبقار لتخرج من الحظيرة | 30 |
| Keywords | هروب,مزرعة,حيوانات,خروف,ألغاز,ذكاء,منطق,بدون نت | 100 |
| Promotional Text | القطيع عالق! انقر على بقرة فتخرج من السياج وتعود إلى الحظيرة. 200 لغز في المزرعة مع خيول وثيران وأقفال وحبال وقنابل. | 170 |

**Description**

```
تشابكت الأبقار بعضها ببعض، والحظيرة تنتظر عودتها. انقر على بقرة فتمشي إلى الأمام مباشرة: إن كان الطريق خاليًا تخرج من السياج وتعود إلى الحظيرة، وإن كان أمامها شيء تمشي حتى تصطدم ثم تتوقف. اكتشف الترتيب الصحيح وأفرغ المرعى كله!

طريقة اللعب
• انقر على بقرة – تمشي في الاتجاه الذي تنظر إليه.
• افتح الطريق – لا شيء أمامها؟ تخرج متجهة إلى الحظيرة.
• احذر الاصطدام – البقرة المحجوزة تتوقف حيث تصطدم.
• أفرغ السياج – أخرج كل الحيوانات لتنهي المرحلة.

لماذا ستحبها
• 200 لغز في المزرعة – تم التحقق من أن كل مرحلة قابلة للحل، من الإحماء السريع إلى القطيع المزدحم.
• أصدقاء جدد – عجول تخرج وحدها، وخيول طويلة، وثيران كبيرة تحتاج إلى ممرين خاليين، وأبقار نائمة، وأزواج مربوطة معًا.
• مفاجآت المزرعة – أقفال، وحبال ومقصات، وسياجات، وقنابل، وقنابل موقوتة، وأوتاد، وجرار يتقدم خانة مع كل نقرة.
• مساعدات مفيدة – «إبعاد» يُخرج بقرتين، و«خلط» يدير الأبقار نحو المخرج، و«عكس الاتجاه» يدير بقرة واحدة للخلف.
• عملات الكومبو – أخرج الأبقار متتالية لتربح عملات إضافية.
• مزرعة ثلاثية الأبعاد دافئة – ألوان هادئة، وتغريد طيور، ولحن مزرعة مبهج.
• العب دون اتصال – المراحل لا تحتاج إلى Wi-Fi.

مستعد لإعادة القطيع إلى البيت؟ انقر على أول بقرة!

Animal Out مجانية وتعرض إعلانات. مشتريات اختيارية داخل التطبيق: عملات، وحزم عناصر، وإزالة الإعلانات.
```

---

### 应用内购买（每件商品在两个商店各建一次，编号和 `config/economy.json` 的 `iap.products` 一样）

> **还不能上（2026-12-06 查）**：① 主页上没有进充值页、去广告的入口（左右四个入口键现在都只提示「敬请期待」，金币条点了也没反应），审核员找不到内购，会被拒；② 两个礼包（`pack_starter`、`pack_tools`）给的还是底座的 undo / hint / shuffle，这款游戏的道具是存档里的 `herd_remove` / `herd_shuffle` / `herd_flip`，买了用不上。两件都要先改（经济的改动先讲给用户），改完再按下表建商品；下表的「内容」写的是改完以后的样子。

| 编号 | 类型 | 价钱（美元） | 内容 | 名称（en） | 说明（en） | 审核截图 |
|---|---|---|---|---|---|---|
| `pack_starter` | 消耗型（每人限买一次） | 0.99 | 500 金币 + 移除、洗牌、翻转各 1 | Starter Pack | 500 coins plus one Remove, Shuffle and Flip. | 充值页 |
| `remove_ads` | 非消耗型 | 2.99 | 去掉插屏和横幅，看广告领奖照旧 | Remove Ads | No more pop-up or banner ads. | 去广告弹窗 |
| `coins_s` | 消耗型 | 1.99 | 1,200 金币 | 1,200 Coins | A small bag of coins. | 充值页 |
| `pack_tools` | 消耗型 | 2.99 | 移除、洗牌、翻转各 5 | Booster Pack | Five each of Remove, Shuffle and Flip. | 充值页 |
| `coins_m` | 消耗型 | 4.99 | 3,500 金币 | 3,500 Coins | A pile of coins. | 充值页 |
| `coins_l` | 消耗型 | 9.99 | 8,000 金币 | 8,000 Coins | A chest of coins. | 充值页 |
| `coins_xl` | 消耗型 | 19.99 | 18,000 金币 | 18,000 Coins | A barn full of coins. | 充值页 |

各语言的名称（顺序：新手礼包 / 去广告 / 道具礼包 / 金币；金币包的名称写「数字 + 金币」，数字按当地写法）：

| 语言 | 新手礼包 | 去广告 | 道具礼包 | 金币 |
|---|---|---|---|---|
| en | Starter Pack | Remove Ads | Booster Pack | Coins |
| zh_CN | 新手礼包 | 去广告 | 道具礼包 | 金币 |
| zh_TW | 新手禮包 | 移除廣告 | 道具禮包 | 金幣 |
| ja | スターターパック | 広告を非表示 | アイテムパック | コイン |
| ko | 스타터 팩 | 광고 제거 | 아이템 선물 | 코인 |
| de | Startpaket | Werbefrei | Booster-Paket | Münzen |
| fr | Pack de départ | Sans pub | Pack de bonus | Pièces |
| es | Pack de inicio | Quitar anuncios | Paquete de potenciadores | Monedas |
| pt | Pacote inicial | Remover anúncios | Pacote de bônus | Moedas |
| it | Pacchetto iniziale | Rimuovi pubblicità | Pacchetto bonus | Monete |
| ru | Стартовый набор | Без рекламы | Набор бустеров | Монеты |
| tr | Başlangıç Paketi | Reklamsız | Güçlendirici Paketi | Altın |
| id | Paket Pemula | Hapus Iklan | Paket Booster | Koin |
| bn | স্টার্টার প্যাক | বিজ্ঞাপন সরাও | বুস্টার প্যাক | কয়েন |
| vi | Gói khởi đầu | Gỡ quảng cáo | Gói vật phẩm | Xu |
| th | แพ็กเริ่มต้น | ลบโฆษณา | แพ็กไอเทม | เหรียญ |
| hi | स्टार्टर पैक | विज्ञापन हटाएँ | बूस्टर पैक | कॉइन |
| ar | حزمة البداية | إزالة الإعلانات | حزمة معززات | عملات |

### 审核备注（App Review → Notes）

```
No account or login is needed. Tap PLAY on the home screen to start a level: tap a cow to walk it out of the pen.

In-app purchases: [充值页入口做好后写清楚：从主页哪个键进去]. Products: Starter Pack, Remove Ads, Booster Pack and four coin packs. Restore Purchases is on the Store page and in Settings (gear icon, top right of the home screen).

Ads: a banner on the level-complete screen, sometimes an interstitial when leaving it, and optional rewarded videos (for example double coins). Remove Ads turns off banners and interstitials; rewarded videos stay optional.

There are no random paid rewards (no loot boxes) in this version.

Privacy policy and Privacy choices are in Settings. Progress syncs with iCloud key-value storage.
```

（「随机奖励」那句按送审时的版本改：转盘、收藏开卡这类入口要是做进去了，换成「入口在哪、概率按钮在哪」并附截图。）

---

## Google Play

名称（30）、简短说明（80）在下表，完整说明（4000）在本节最后、每种语言一份（和 App Store 的 Description 同一份，不带表情）。第一列是游戏里的语言代码；zh-HK 用 `zh_TW` 的，es-419 用 `es` 的。

| 语言 | 名称 | 简短说明 |
|---|---|---|
| en | Animal Out: Jam Puzzle | Tap cows out of the farm pen! A cozy animal escape puzzle with 200 levels |
| zh_CN | Animal Out：赶牛出圈 | 点一头牛，它就朝前走出牧场！200 关解压的动物出圈益智游戏，单机离线也能玩 |
| zh_TW | Animal Out：趕牛出圈 | 點一頭牛，牠就往前走出牧場！200 關療癒的動物出圈益智遊戲，單機離線也能玩 |
| ja | Animal Out：牛の脱出パズル | 牛をタップして牧場から出そう！200ステージの癒し系どうぶつ脱出パズル |
| ko | Animal Out: 소 탈출 퍼즐 | 소를 탭해서 목장 밖으로! 200 스테이지 힐링 동물 탈출 퍼즐, 오프라인 가능 |
| de | Animal Out: Kuh-Rätsel | Tippe die Kühe aus dem Gehege! Entspanntes Tier-Rätsel mit 200 Levels, offline |
| fr | Animal Out : Casse-tête ferme | Touche les vaches pour les faire sortir de l'enclos ! 200 niveaux relaxants |
| es | Animal Out: Puzle de granja | ¡Toca las vacas para sacarlas del corral! Puzle relajante con 200 niveles |
| pt | Animal Out: Fuga da Fazenda | Toque nas vacas para tirá-las do curral! Quebra-cabeça relaxante de 200 fases |
| it | Animal Out: Rompicapo fattoria | Tocca le mucche e falle uscire dal recinto! Rompicapo rilassante, 200 livelli |
| ru | Animal Out: Головоломка | Нажимай на коров и выводи их из загона! Спокойная головоломка, 200 уровней |
| tr | Animal Out: Çiftlik Bulmacası | İneklere dokun, ağıldan çıkar! 200 bölümlük rahatlatıcı hayvan kaçış bulmacası |
| id | Animal Out: Puzzle Sapi | Ketuk sapi dan keluarkan dari kandang! Puzzle hewan santai dengan 200 level |
| bn | Animal Out: গরু পাজল | গরুতে ট্যাপ করে খোঁয়াড় থেকে বের করো! ২০০ লেভেলের আরামদায়ক পশু পাজল |
| vi | Animal Out: Giải đố lùa bò | Chạm để lùa bò ra khỏi chuồng! Game giải đố động vật thư giãn với 200 màn |
| th | Animal Out: ปริศนาต้อนวัว | แตะวัวให้เดินออกจากคอก! เกมปริศนาสัตว์แสนผ่อนคลาย 200 ด่าน เล่นออฟไลน์ได้ |
| hi | Animal Out: गाय पहेली | गायों पर टैप करो, बाड़े से बाहर निकालो! 200 लेवल वाला आरामदायक जानवर पज़ल |
| ar | Animal Out: لغز الأبقار | انقر على الأبقار لتخرجها من السياج! لعبة ألغاز حيوانات مريحة فيها 200 مرحلة |

Play 后台的语言码：`en` → `en-US`，`zh_CN` → `zh-CN`，`zh_TW` → `zh-TW`，`ja` → `ja-JP`，`ko` → `ko-KR`，`de` → `de-DE`，`fr` → `fr-FR`，`es` → `es-ES`，`pt` → `pt-BR`，`it` → `it-IT`，`ru` → `ru-RU`，`tr` → `tr-TR`，`id` → `id`，`bn` → `bn-BD`，`vi` → `vi`，`th` → `th`，`hi` → `hi-IN`，`ar` → `ar`。

### 完整说明

**en**（1373 / 4000）

```
The cows have wandered into a tangle, and the barn is calling them home. Tap a cow and it walks straight ahead: if the way is clear, it trots out of the pen and back to the barn; if something is in front, it bumps and stops. Find the right order and clear the whole pasture!

HOW TO PLAY
• Tap a cow – It walks the way it is facing.
• Clear the lane – Nothing in front? Out it goes and heads for the barn.
• Mind the bumps – A blocked cow stops where it bumps, so plan your taps.
• Empty the pen – Free every animal to finish the level.

WHY YOU'LL LOVE IT
• 200 farm puzzles – Every level is checked to be solvable, from quick warm-ups to big crowded herds.
• New faces on the farm – Calves that wander off on their own, long horses, big bulls that need two clear lanes, sleepy cows and pairs tied together.
• Farm surprises – Locks, ropes and scissors, pens, bombs, time bombs, posts and a tractor that rolls one step with every tap.
• Handy helpers – Remove lifts two cows out, Shuffle turns cows toward a way out, Flip turns one cow around.
• Combo coins – Free cows one after another for bonus coins.
• Cozy 3D farm – Soft colors, chirping birds and a cheerful farm tune.
• Play offline – The levels need no Wi-Fi.

Ready to bring the herd home? Tap the first cow!

Animal Out is free to play and shows ads. Optional in-app purchases: coins, item packs and Remove Ads.
```

**zh_CN**（523 / 4000）

```
牛儿们挤成了一团，牛棚在等它们回家。点一头牛，它就朝着面前的方向一直走：前面没有挡着，它就走出牧场、沿着小路回到牛棚；前面有东西，它走到撞上为止就停下。想好先放哪一头，把整片牧场清空吧！

怎么玩
• 点一头牛：它朝自己面朝的方向走。
• 让出路来：前面空了，它就出圈回牛棚。
• 小心撞上：被挡住的牛会停在撞上的地方，点之前先看一眼。
• 全部放走：牧场里的动物都走光，这一关就过了。

为什么好玩
• 200 关农场解谜：每一关都验证过一定解得开，从轻松热身到满满一圈牛群。
• 新伙伴陆续登场：自己会跑的小牛、身子长的马、要两条道才出得去的大公牛、睡着的牛、拴在一起的两头牛。
• 农场机关：锁、绳子和剪刀、围栏、炸弹、计时炸弹、拴牛的木桩，还有每点一下就开一格的拖拉机。
• 好用的道具：「移除」直接带走两头牛，「洗牌」让牛转向能出去的方向，「翻转」让一头牛掉头。
• 连击奖励：一口气连着放走好几头，额外拿金币。
• 治愈的 3D 牧场：柔和的颜色、鸟叫声和轻快的农场小曲。
• 离线也能玩：闯关不用联网。

准备好把牛群赶回家了吗？点下第一头牛吧！

Animal Out 免费游玩，含广告；可选的应用内购买有金币、道具礼包和去广告。
```

**zh_TW**（528 / 4000）

```
牛兒們擠成了一團，牛棚在等牠們回家。點一頭牛，牠就朝著面前的方向一直走：前面沒有擋著，牠就走出牧場、沿著小路回到牛棚；前面有東西，牠走到撞上為止就停下。想好先放哪一頭，把整片牧場清空吧！

怎麼玩
• 點一頭牛：牠朝自己面朝的方向走。
• 讓出路來：前面空了，牠就出圈回牛棚。
• 小心撞上：被擋住的牛會停在撞上的地方，點之前先看一眼。
• 全部放走：牧場裡的動物都走光，這一關就過了。

為什麼好玩
• 200 關農場解謎：每一關都驗證過一定解得開，從輕鬆暖身到滿滿一圈牛群。
• 新夥伴陸續登場：自己會跑的小牛、身子長的馬、要兩條道才出得去的大公牛、睡著的牛、綁在一起的兩頭牛。
• 農場機關：鎖、繩子和剪刀、圍欄、炸彈、計時炸彈、拴牛的木樁，還有每點一下就開一格的拖拉機。
• 好用的道具：「移走」直接帶走兩頭牛，「集體轉向」讓牛轉向能出去的方向，「轉身」讓一頭牛掉頭。
• 連擊獎勵：一口氣連著放走好幾頭，額外拿金幣。
• 療癒的 3D 牧場：柔和的顏色、鳥叫聲和輕快的農場小曲。
• 離線也能玩：闖關不用連網。

準備好把牛群趕回家了嗎？點下第一頭牛吧！

Animal Out 免費遊玩，含廣告；可選的應用程式內購買有金幣、道具禮包和移除廣告。
```

**ja**（635 / 4000）

```
牛たちがぎゅうぎゅうに詰まって、牛舎へ帰れなくなっています。牛をタップすると、向いている方向へまっすぐ歩きます。前が空いていれば柵の外へ出て牛舎へ帰り、何かがあればぶつかったところで止まります。順番を考えて、牧場を空っぽにしましょう！

遊び方
• 牛をタップ：向いている方向へ歩き出します。
• 道を空ける：前に何もなければ、そのまま牛舎へ。
• ぶつからないように：ふさがれた牛はぶつかった場所で止まります。
• 全部出せばクリア：動物がいなくなったらステージクリア。

ここが楽しい
• 200ステージ：すべて解けることを確認済み。気軽な肩慣らしから大きな群れまで。
• 新しい仲間：勝手に歩き出す子牛、体の長い馬、2列空かないと出られない大きな雄牛、眠っている牛、つながれた2頭。
• 牧場のしかけ：鍵、ロープとハサミ、囲い、爆弾、時限爆弾、杭、タップごとに1マス進むトラクター。
• 便利なアイテム：「どかす」で2頭を外へ、「シャッフル」で出口の方へ向きを変え、「方向転換」で1頭を後ろ向きに。
• コンボでコイン：続けて牛を出すとボーナスコイン。
• 癒しの3D牧場：やさしい色、小鳥のさえずり、楽しい牧場の音楽。
• オフラインOK：ステージはWi-Fiなしで遊べます。

さあ、牛たちを家へ帰してあげましょう。最初の1頭をタップ！

Animal Outは基本無料で、広告が表示されます。コイン、アイテムパック、広告削除のアプリ内課金があります（任意）。
```

**ko**（755 / 4000）

```
소들이 한데 엉켜 외양간으로 돌아가지 못하고 있어요. 소를 탭하면 바라보는 방향으로 곧장 걸어가요. 앞이 비어 있으면 울타리를 나가 외양간으로 돌아가고, 앞에 무언가 있으면 부딪힌 곳에서 멈춰요. 순서를 잘 생각해서 목장을 비워 보세요!

플레이 방법
• 소를 탭하기: 바라보는 방향으로 걸어가요.
• 길 비우기: 앞에 아무것도 없으면 외양간으로 출발!
• 부딪힘 조심: 막힌 소는 부딪힌 자리에 멈춰요.
• 모두 내보내기: 동물이 다 나가면 스테이지 클리어.

이런 점이 좋아요
• 200개 농장 퍼즐: 모든 스테이지가 풀 수 있는지 확인됐어요. 가벼운 몸풀기부터 꽉 찬 무리까지.
• 새로운 친구들: 혼자 걸어 나가는 송아지, 몸이 긴 말, 두 줄이 비어야 나가는 큰 황소, 잠든 소, 묶여 있는 두 마리.
• 농장 장치: 자물쇠, 밧줄과 가위, 울타리, 폭탄, 시한폭탄, 말뚝, 탭할 때마다 한 칸 움직이는 트랙터.
• 편리한 아이템: '제거'는 소 두 마리를 꺼내고, '섞기'는 나갈 수 있는 쪽으로 돌려 주고, '방향 전환'은 한 마리를 돌려 세워요.
• 콤보 코인: 연달아 내보내면 보너스 코인.
• 포근한 3D 목장: 부드러운 색감, 새소리, 경쾌한 농장 음악.
• 오프라인 플레이: 스테이지는 Wi-Fi 없이도 즐길 수 있어요.

소 떼를 집으로 데려갈 준비 됐나요? 첫 번째 소를 탭하세요!

Animal Out은 무료로 플레이할 수 있으며 광고가 있습니다. 코인, 아이템 팩, 광고 제거 인앱 구매를 선택적으로 이용할 수 있습니다.
```

**de**（1557 / 4000）

```
Die Kühe haben sich ordentlich verknäult, und der Stall wartet schon. Tippe eine Kuh an, und sie läuft geradeaus: Ist der Weg frei, verlässt sie das Gehege und trottet zurück in den Stall. Steht etwas im Weg, läuft sie bis zum Zusammenstoß und bleibt stehen. Finde die richtige Reihenfolge und räume die ganze Weide leer!

SO WIRD GESPIELT
• Kuh antippen – Sie läuft in die Richtung, in die sie schaut.
• Weg freimachen – Nichts davor? Dann geht es ab in den Stall.
• Vorsicht, Zusammenstoß – Eine blockierte Kuh bleibt dort stehen, wo sie anstößt.
• Gehege leeren – Sind alle Tiere draußen, ist das Level geschafft.

DARUM MACHT ES SPASS
• 200 Bauernhof-Rätsel – Jedes Level ist garantiert lösbar, vom kurzen Aufwärmen bis zur großen Herde.
• Neue Hofbewohner – Kälber, die allein loslaufen, lange Pferde, große Bullen, die zwei freie Spuren brauchen, schlafende Kühe und Paare am Seil.
• Überraschungen auf dem Hof – Schlösser, Seile und Scheren, Gatter, Bomben, Zeitbomben, Pfähle und ein Traktor, der bei jedem Tippen ein Feld fährt.
• Praktische Helfer – Entfernen holt zwei Kühe heraus, Mischen dreht Kühe Richtung Ausgang, Wenden dreht eine Kuh um.
• Combo-Münzen – Befreie Kühe direkt hintereinander und kassiere Bonusmünzen.
• Gemütlicher 3D-Hof – Sanfte Farben, Vogelgezwitscher und eine fröhliche Hofmelodie.
• Offline spielbar – Für die Levels brauchst du kein WLAN.

Bereit, die Herde heimzubringen? Tippe die erste Kuh an!

Animal Out ist kostenlos spielbar und zeigt Werbung. Optionale In-App-Käufe: Münzen, Item-Pakete und Werbung entfernen.
```

**fr**（1626 / 4000）

```
Les vaches se sont toutes emmêlées, et l'étable les attend. Touche une vache et elle avance tout droit : si la voie est libre, elle sort de l'enclos et rentre à l'étable ; si quelque chose la bloque, elle avance jusqu'au choc et s'arrête. Trouve le bon ordre et vide tout le pré !

COMMENT JOUER
• Touche une vache – Elle marche dans la direction où elle regarde.
• Libère le passage – Rien devant ? Elle file vers l'étable.
• Attention aux chocs – Une vache bloquée s'arrête là où elle cogne.
• Vide l'enclos – Fais sortir tous les animaux pour finir le niveau.

POURQUOI TU VAS ADORER
• 200 casse-têtes à la ferme – Chaque niveau est vérifié et a une solution, de l'échauffement rapide au grand troupeau.
• De nouveaux pensionnaires – Des veaux qui partent tout seuls, des chevaux tout en longueur, de grands taureaux qui ont besoin de deux voies libres, des vaches endormies et des paires attachées.
• Surprises de la ferme – Cadenas, cordes et ciseaux, enclos, bombes, bombes à retardement, piquets et un tracteur qui avance d'une case à chaque toucher.
• Des aides bien pratiques – Retirer sort deux vaches, Mélanger tourne les vaches vers une sortie, Demi-tour fait faire volte-face à une vache.
• Pièces combo – Libère des vaches à la suite pour gagner des pièces bonus.
• Une ferme 3D douillette – Couleurs douces, chants d'oiseaux et un air de ferme joyeux.
• Jouable hors ligne – Pas besoin de Wi-Fi pour les niveaux.

Prêt à ramener le troupeau à la maison ? Touche la première vache !

Animal Out est gratuit et contient des publicités. Achats intégrés facultatifs : pièces, packs d'objets et suppression des pubs.
```

**es**（1469 / 4000）

```
Las vacas se han hecho un lío y el establo las espera. Toca una vaca y caminará en línea recta: si el camino está libre, saldrá del corral y volverá al establo; si algo se lo impide, avanzará hasta chocar y se detendrá. ¡Encuentra el orden correcto y vacía todo el prado!

CÓMO SE JUEGA
• Toca una vaca – Camina hacia donde mira.
• Abre paso – ¿No hay nada delante? Sale y va al establo.
• Cuidado con los choques – Una vaca bloqueada se queda donde choca.
• Vacía el corral – Saca a todos los animales para superar el nivel.

POR QUÉ TE VA A ENCANTAR
• 200 puzles de granja – Cada nivel está comprobado y tiene solución, desde calentamientos rápidos hasta grandes rebaños.
• Nuevos vecinos – Terneros que se van solos, caballos largos, grandes toros que necesitan dos carriles libres, vacas dormidas y parejas atadas.
• Sorpresas en la granja – Candados, cuerdas y tijeras, corrales, bombas, bombas de tiempo, estacas y un tractor que avanza una casilla con cada toque.
• Ayudas útiles – Quitar saca dos vacas, Mezclar gira las vacas hacia una salida y Girar da la vuelta a una vaca.
• Monedas de combo – Libera vacas seguidas y gana monedas extra.
• Granja 3D acogedora – Colores suaves, cantos de pájaros y una melodía alegre.
• Juega sin conexión – Los niveles no necesitan Wi-Fi.

¿Listo para llevar el rebaño a casa? ¡Toca la primera vaca!

Animal Out es gratis y muestra anuncios. Compras opcionales dentro de la app: monedas, packs de objetos y quitar anuncios.
```

**pt**（1455 / 4000）

```
As vacas se embolaram todas e o celeiro está esperando. Toque numa vaca e ela anda em linha reta: se o caminho estiver livre, ela sai do curral e volta para o celeiro; se tiver algo na frente, ela anda até bater e para. Descubra a ordem certa e esvazie o pasto inteiro!

COMO JOGAR
• Toque numa vaca – Ela anda para onde está olhando.
• Abra caminho – Nada na frente? Ela sai e vai para o celeiro.
• Cuidado com as batidas – A vaca bloqueada para onde bateu.
• Esvazie o curral – Solte todos os animais para passar de fase.

POR QUE VOCÊ VAI AMAR
• 200 quebra-cabeças de fazenda – Todas as fases foram testadas e têm solução, do aquecimento rápido ao rebanho lotado.
• Novos moradores – Bezerros que saem sozinhos, cavalos compridos, touros grandes que precisam de duas faixas livres, vacas dormindo e duplas amarradas.
• Surpresas da fazenda – Cadeados, cordas e tesouras, cercados, bombas, bombas-relógio, estacas e um trator que anda uma casa a cada toque.
• Ajudas práticas – Remover tira duas vacas, Embaralhar vira as vacas para uma saída, Virar faz uma vaca dar meia-volta.
• Moedas de combo – Solte vacas em sequência e ganhe moedas bônus.
• Fazenda 3D aconchegante – Cores suaves, passarinhos cantando e uma música alegre.
• Jogue offline – As fases não precisam de Wi-Fi.

Pronto para levar o rebanho para casa? Toque na primeira vaca!

Animal Out é grátis e exibe anúncios. Compras opcionais no app: moedas, pacotes de itens e remover anúncios.
```

**it**（1464 / 4000）

```
Le mucche si sono aggrovigliate e la stalla le aspetta. Tocca una mucca e camminerà dritta: se la strada è libera, esce dal recinto e torna alla stalla; se c'è qualcosa davanti, cammina fino all'urto e si ferma. Trova l'ordine giusto e svuota tutto il pascolo!

COME SI GIOCA
• Tocca una mucca – Cammina nella direzione in cui guarda.
• Libera la strada – Niente davanti? Esce e va verso la stalla.
• Occhio agli urti – Una mucca bloccata si ferma dove urta.
• Svuota il recinto – Fai uscire tutti gli animali per finire il livello.

PERCHÉ TI PIACERÀ
• 200 rompicapi in fattoria – Ogni livello è verificato e risolvibile, dal riscaldamento veloce alle grandi mandrie.
• Nuovi abitanti – Vitellini che se ne vanno da soli, cavalli lunghi, grandi tori che hanno bisogno di due corsie libere, mucche addormentate e coppie legate.
• Sorprese in fattoria – Lucchetti, corde e forbici, recinti, bombe, bombe a tempo, paletti e un trattore che avanza di una casella a ogni tocco.
• Aiuti utili – Rimuovi toglie due mucche, Mescola gira le mucche verso un'uscita, Gira fa voltare una mucca.
• Monete combo – Libera mucche una dopo l'altra per monete bonus.
• Fattoria 3D accogliente – Colori morbidi, cinguettii e una melodia allegra.
• Gioca offline – I livelli non richiedono Wi-Fi.

Pronto a riportare la mandria a casa? Tocca la prima mucca!

Animal Out è gratuito e mostra pubblicità. Acquisti in-app facoltativi: monete, pacchetti di oggetti e rimozione pubblicità.
```

**ru**（1431 / 4000）

```
Коровы сбились в кучу, а хлев ждёт их домой. Нажми на корову, и она пойдёт прямо: если путь свободен, выйдет из загона и вернётся в хлев; если впереди что-то есть, дойдёт до столкновения и остановится. Найди правильный порядок и освободи всё пастбище!

КАК ИГРАТЬ
• Нажми на корову – Она идёт туда, куда смотрит.
• Освободи путь – Впереди пусто? Она уходит в хлев.
• Осторожно, столкновения – Заблокированная корова останавливается там, где упёрлась.
• Опустоши загон – Выведи всех животных, чтобы пройти уровень.

ПОЧЕМУ ЭТО ЗДОРОВО
• 200 головоломок на ферме – Каждый уровень проверен и имеет решение: от лёгкой разминки до огромного стада.
• Новые обитатели – Телята, которые уходят сами, длинные лошади, большие быки, которым нужны две свободные дорожки, спящие коровы и связанные пары.
• Сюрпризы фермы – Замки, верёвки и ножницы, загоны, бомбы, бомбы с таймером, колышки и трактор, который проезжает клетку после каждого нажатия.
• Полезные помощники – «Убрать» забирает двух коров, «Перемешать» поворачивает коров к выходу, «Развернуть» поворачивает одну корову.
• Монеты за комбо – Выводи коров одну за другой и получай бонусные монеты.
• Уютная 3D-ферма – Мягкие цвета, пение птиц и весёлая мелодия.
• Играй офлайн – Для уровней не нужен Wi-Fi.

Готов вернуть стадо домой? Нажми на первую корову!

Animal Out — бесплатная игра с рекламой. Необязательные покупки в приложении: монеты, наборы предметов и отключение рекламы.
```

**tr**（1347 / 4000）

```
İnekler birbirine karıştı ve ahır onları bekliyor. Bir ineğe dokun, dümdüz yürüsün: yol boşsa ağıldan çıkar ve ahıra döner; önünde bir şey varsa çarpana kadar yürüyüp durur. Doğru sırayı bul ve bütün otlağı boşalt!

NASIL OYNANIR
• Bir ineğe dokun – Baktığı yöne yürür.
• Yolu aç – Önü boşsa ahıra doğru yola çıkar.
• Çarpışmalara dikkat – Önü kapalı inek çarptığı yerde durur.
• Ağılı boşalt – Bütün hayvanları çıkar, bölümü geç.

NEDEN SEVECEKSİN
• 200 çiftlik bulmacası – Her bölümün çözülebildiği kontrol edildi; hızlı ısınmalardan kalabalık sürülere kadar.
• Yeni dostlar – Kendi başına giden buzağılar, uzun atlar, iki boş şerit isteyen büyük boğalar, uyuyan inekler ve birbirine bağlı ikililer.
• Çiftlik sürprizleri – Kilitler, ipler ve makaslar, çitler, bombalar, saatli bombalar, kazıklar ve her dokunuşta bir kare ilerleyen traktör.
• Kullanışlı yardımcılar – Kaldır iki ineği çıkarır, Karıştır inekleri çıkışa çevirir, Ters çevir bir ineği geri döndürür.
• Kombo altınları – İnekleri art arda çıkar, bonus altın kazan.
• Sıcacık 3D çiftlik – Yumuşak renkler, kuş cıvıltıları ve neşeli bir çiftlik müziği.
• Çevrimdışı oyna – Bölümler için Wi-Fi gerekmez.

Sürüyü eve götürmeye hazır mısın? İlk ineğe dokun!

Animal Out ücretsizdir ve reklam içerir. İsteğe bağlı uygulama içi satın alımlar: altın, eşya paketleri ve reklamları kaldırma.
```

**id**（1478 / 4000）

```
Sapi-sapi saling berdesakan dan lumbung sudah menunggu. Ketuk seekor sapi dan ia berjalan lurus: kalau jalannya kosong, ia keluar dari kandang dan pulang ke lumbung; kalau ada yang menghalangi, ia berjalan sampai menabrak lalu berhenti. Temukan urutan yang tepat dan kosongkan seluruh padang rumput!

CARA BERMAIN
• Ketuk sapi – Ia berjalan ke arah yang dihadapinya.
• Buka jalan – Tidak ada apa-apa di depan? Ia keluar menuju lumbung.
• Awas tabrakan – Sapi yang terhalang berhenti di tempat ia menabrak.
• Kosongkan kandang – Keluarkan semua hewan untuk menyelesaikan level.

KENAPA KAMU AKAN SUKA
• 200 teka-teki peternakan – Setiap level sudah dicek pasti bisa diselesaikan, dari pemanasan singkat sampai kawanan besar.
• Teman baru – Anak sapi yang pergi sendiri, kuda yang panjang, banteng besar yang butuh dua jalur kosong, sapi yang tidur, dan pasangan yang terikat.
• Kejutan peternakan – Gembok, tali dan gunting, pagar, bom, bom waktu, tiang, dan traktor yang maju satu kotak setiap ketukan.
• Bantuan praktis – Singkirkan mengeluarkan dua sapi, Acak memutar sapi ke arah jalan keluar, Balik arah memutar satu sapi.
• Koin kombo – Keluarkan sapi berturut-turut untuk koin bonus.
• Peternakan 3D yang nyaman – Warna lembut, kicau burung, dan musik ceria.
• Main offline – Level tidak butuh Wi-Fi.

Siap membawa kawanan pulang? Ketuk sapi pertama!

Animal Out gratis dimainkan dan menampilkan iklan. Pembelian dalam aplikasi opsional: koin, paket item, dan hapus iklan.
```

**bn**（1278 / 4000）

```
গরুগুলো জট পাকিয়ে গেছে, আর গোয়ালঘর ওদের অপেক্ষায়। একটা গরুতে ট্যাপ করো, সে সোজা হাঁটবে: পথ খালি থাকলে খোঁয়াড় থেকে বেরিয়ে গোয়ালে ফিরে যাবে; সামনে কিছু থাকলে ধাক্কা খেয়ে থেমে যাবে। ঠিক ক্রমটা খুঁজে বের করো আর পুরো মাঠ খালি করো!

কীভাবে খেলবে
• গরুতে ট্যাপ করো – সে যেদিকে মুখ করে আছে সেদিকে হাঁটে।
• পথ খালি করো – সামনে কিছু নেই? সে গোয়ালের দিকে চলে যায়।
• ধাক্কা সামলে – আটকে থাকা গরু যেখানে ধাক্কা খায় সেখানেই থামে।
• খোঁয়াড় খালি করো – সব পশু বের করলেই লেভেল শেষ।

কেন ভালো লাগবে
• ২০০টি খামারের পাজল – প্রতিটি লেভেল সমাধানযোগ্য কিনা যাচাই করা, ছোট্ট ওয়ার্ম-আপ থেকে বড় পাল পর্যন্ত।
• নতুন বন্ধু – নিজে থেকে হেঁটে যাওয়া বাছুর, লম্বা ঘোড়া, দুটো খালি লেন লাগে এমন বড় ষাঁড়, ঘুমন্ত গরু আর একসাথে বাঁধা জোড়া।
• খামারের চমক – তালা, দড়ি আর কাঁচি, বেড়া, বোমা, টাইম বোমা, খুঁটি আর প্রতি ট্যাপে এক ঘর এগোনো ট্রাক্টর।
• কাজের সাহায্য – সরাও দুটো গরু বের করে দেয়, শাফল গরুগুলোকে বের হওয়ার দিকে ঘোরায়, মুখ ফেরাও একটা গরুকে উল্টো দিকে ফেরায়।
• কম্বো কয়েন – পরপর গরু বের করে বোনাস কয়েন পাও।
• আরামদায়ক ৩D খামার – নরম রং, পাখির ডাক আর খুশির খামারের সুর।
• অফলাইনে খেলো – লেভেল খেলতে Wi-Fi লাগে না।

পালটাকে বাড়ি ফেরাতে তৈরি? প্রথম গরুতে ট্যাপ করো!

Animal Out বিনামূল্যে খেলা যায় এবং এতে বিজ্ঞাপন আছে। ঐচ্ছিক ইন-অ্যাপ কেনাকাটা: কয়েন, আইটেম প্যাক ও বিজ্ঞাপন সরানো।
```

**vi**（1293 / 4000）

```
Đàn bò chen chúc thành một mớ và chuồng đang đợi chúng về. Chạm vào một con bò, nó sẽ đi thẳng: nếu đường trống, nó ra khỏi bãi và về chuồng; nếu phía trước có vật cản, nó đi đến khi va vào thì dừng. Tìm thứ tự đúng và dọn sạch cả bãi cỏ nhé!

CÁCH CHƠI
• Chạm vào bò – Nó đi theo hướng đang nhìn.
• Mở đường – Phía trước trống? Nó đi thẳng về chuồng.
• Coi chừng va chạm – Bò bị chặn sẽ dừng ở chỗ va vào.
• Dọn sạch bãi – Đưa hết động vật ra ngoài để qua màn.

VÌ SAO BẠN SẼ THÍCH
• 200 màn giải đố nông trại – Màn nào cũng đã được kiểm tra là giải được, từ khởi động nhẹ nhàng đến cả đàn đông đúc.
• Bạn mới – Bê con tự đi, ngựa thân dài, bò tót lớn cần hai làn trống, bò đang ngủ và những cặp bị buộc chung.
• Bất ngờ nông trại – Ổ khóa, dây thừng và kéo, hàng rào, bom, bom hẹn giờ, cọc buộc và máy cày đi một ô sau mỗi lần chạm.
• Trợ giúp tiện lợi – Loại bỏ đưa hai con bò ra ngoài, Xáo trộn xoay bò về phía lối ra, Quay đầu xoay một con bò lại.
• Xu combo – Thả bò liên tiếp để nhận xu thưởng.
• Nông trại 3D ấm áp – Màu sắc dịu nhẹ, tiếng chim hót và giai điệu vui tươi.
• Chơi offline – Các màn chơi không cần Wi-Fi.

Sẵn sàng đưa đàn bò về nhà chưa? Chạm vào con bò đầu tiên!

Animal Out miễn phí và có quảng cáo. Mua hàng trong ứng dụng tùy chọn: xu, gói vật phẩm và xóa quảng cáo.
```

**th**（1130 / 4000）

```
วัวเบียดกันจนยุ่งเหยิง และโรงนากำลังรอพวกมันกลับบ้าน แตะวัวหนึ่งตัว มันจะเดินตรงไปข้างหน้า ถ้าทางว่างก็จะออกจากคอกแล้วกลับโรงนา ถ้ามีอะไรขวางก็จะเดินไปจนชนแล้วหยุด หาลำดับที่ถูกต้องแล้วเคลียร์ทุ่งหญ้าให้หมด!

วิธีเล่น
• แตะวัว – มันจะเดินไปทางที่หันหน้าอยู่
• เปิดทาง – ข้างหน้าว่าง? มันจะออกไปที่โรงนา
• ระวังชน – วัวที่ถูกขวางจะหยุดตรงที่ชน
• ปล่อยให้หมดคอก – ปล่อยสัตว์ทุกตัวออกไปเพื่อผ่านด่าน

ทำไมคุณจะชอบ
• ปริศนาฟาร์ม 200 ด่าน – ทุกด่านตรวจแล้วว่าแก้ได้ ตั้งแต่ด่านอุ่นเครื่องไปจนถึงฝูงใหญ่แน่นคอก
• เพื่อนใหม่ – ลูกวัวที่เดินออกไปเอง ม้าตัวยาว กระทิงตัวใหญ่ที่ต้องมีสองเลนว่าง วัวที่หลับอยู่ และคู่ที่ถูกผูกไว้ด้วยกัน
• เซอร์ไพรส์ในฟาร์ม – แม่กุญแจ เชือกกับกรรไกร คอกล้อม ระเบิด ระเบิดเวลา หลักผูกวัว และรถไถที่ขยับหนึ่งช่องทุกครั้งที่แตะ
• ตัวช่วยสะดวก – เอาออกพาวัวออกไปสองตัว สลับทิศหมุนวัวไปทางออก กลับตัวให้วัวหนึ่งตัวหันหลัง
• เหรียญคอมโบ – ปล่อยวัวต่อเนื่องเพื่อรับเหรียญโบนัส
• ฟาร์ม 3D อบอุ่น – สีสันนุ่มนวล เสียงนกร้อง และเพลงฟาร์มสดใส
• เล่นออฟไลน์ – ด่านต่างๆ ไม่ต้องใช้ Wi-Fi

พร้อมพาฝูงวัวกลับบ้านหรือยัง? แตะวัวตัวแรกเลย!

Animal Out เล่นฟรีและมีโฆษณา มีการซื้อในแอปที่ไม่บังคับ: เหรียญ แพ็กไอเทม และลบโฆษณา
```

**hi**（1282 / 4000）

```
गायें आपस में उलझ गई हैं और गौशाला उनका इंतज़ार कर रही है। किसी गाय पर टैप करो, वह सीधी चलेगी: रास्ता खाली हो तो बाड़े से निकलकर गौशाला लौट जाएगी; आगे कुछ हो तो टकराने तक चलकर रुक जाएगी। सही क्रम ढूँढो और पूरा मैदान खाली करो!

कैसे खेलें
• गाय पर टैप करो – वह जिधर मुँह किए है, उधर चलती है।
• रास्ता खोलो – आगे कुछ नहीं? वह गौशाला की ओर चल पड़ती है।
• टक्कर से बचो – रुकी हुई गाय वहीं रुकती है जहाँ टकराती है।
• बाड़ा खाली करो – सारे जानवर निकालो और लेवल पूरा करो।

क्यों पसंद आएगा
• 200 फार्म पहेलियाँ – हर लेवल जाँचा गया है कि हल हो सकता है, छोटे वार्म-अप से लेकर बड़े झुंड तक।
• नए साथी – अपने आप चल देने वाले बछड़े, लंबे घोड़े, दो खाली रास्ते चाहने वाले बड़े बैल, सोती गायें और साथ बँधे जोड़े।
• खेत के सरप्राइज़ – ताले, रस्सियाँ और कैंची, बाड़े, बम, टाइम बम, खूँटे और हर टैप पर एक खाना आगे बढ़ने वाला ट्रैक्टर।
• काम के मददगार – हटाएँ दो गायें बाहर निकालता है, शफ़ल गायों को बाहर के रास्ते की ओर घुमाता है, मोड़ें एक गाय को उल्टा मोड़ता है।
• कॉम्बो सिक्के – लगातार गायें निकालो और बोनस सिक्के पाओ।
• आरामदायक 3D फार्म – हल्के रंग, चिड़ियों की चहचहाहट और खुशनुमा धुन।
• ऑफलाइन खेलो – लेवल के लिए Wi-Fi की ज़रूरत नहीं।

झुंड को घर ले जाने के लिए तैयार? पहली गाय पर टैप करो!

Animal Out मुफ़्त है और इसमें विज्ञापन हैं। वैकल्पिक इन-ऐप खरीदारी: सिक्के, आइटम पैक और विज्ञापन हटाना।
```

**ar**（1224 / 4000）

```
تشابكت الأبقار بعضها ببعض، والحظيرة تنتظر عودتها. انقر على بقرة فتمشي إلى الأمام مباشرة: إن كان الطريق خاليًا تخرج من السياج وتعود إلى الحظيرة، وإن كان أمامها شيء تمشي حتى تصطدم ثم تتوقف. اكتشف الترتيب الصحيح وأفرغ المرعى كله!

طريقة اللعب
• انقر على بقرة – تمشي في الاتجاه الذي تنظر إليه.
• افتح الطريق – لا شيء أمامها؟ تخرج متجهة إلى الحظيرة.
• احذر الاصطدام – البقرة المحجوزة تتوقف حيث تصطدم.
• أفرغ السياج – أخرج كل الحيوانات لتنهي المرحلة.

لماذا ستحبها
• 200 لغز في المزرعة – تم التحقق من أن كل مرحلة قابلة للحل، من الإحماء السريع إلى القطيع المزدحم.
• أصدقاء جدد – عجول تخرج وحدها، وخيول طويلة، وثيران كبيرة تحتاج إلى ممرين خاليين، وأبقار نائمة، وأزواج مربوطة معًا.
• مفاجآت المزرعة – أقفال، وحبال ومقصات، وسياجات، وقنابل، وقنابل موقوتة، وأوتاد، وجرار يتقدم خانة مع كل نقرة.
• مساعدات مفيدة – «إبعاد» يُخرج بقرتين، و«خلط» يدير الأبقار نحو المخرج، و«عكس الاتجاه» يدير بقرة واحدة للخلف.
• عملات الكومبو – أخرج الأبقار متتالية لتربح عملات إضافية.
• مزرعة ثلاثية الأبعاد دافئة – ألوان هادئة، وتغريد طيور، ولحن مزرعة مبهج.
• العب دون اتصال – المراحل لا تحتاج إلى Wi-Fi.

مستعد لإعادة القطيع إلى البيت؟ انقر على أول بقرة!

Animal Out مجانية وتعرض إعلانات. مشتريات اختيارية داخل التطبيق: عملات، وحزم عناصر، وإزالة الإعلانات.
```

---

## 微信小游戏

| 字段 | 内容 |
|---|---|
| 名称 | Animal Out（先在后台查重名；重名就用「Animal Out 赶牛出圈」） |
| 简介 | 牛群挤成一团啦！点一头牛，它就朝前走出牧场、回到牛棚，被挡住就停在撞上的地方。想好先放哪一头，200 关农场解谜，马、大公牛、锁、绳子、炸弹轮番登场，连着放走还有额外金币。轻松解压，随时来一局。 |
| 类目 | 休闲游戏 |
| 详情页图 | `store/images/wechat/zh_CN/1–5.jpg`（1080×1920） |
