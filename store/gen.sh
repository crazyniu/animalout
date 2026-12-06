#!/bin/bash
# 上架图：每张都由 Codex 整张画出来，文字也画在图里（全部用 AI 直接生成，不要自己拼）。
# 需求在 store/briefs/posters/*.txt（每个画面 × 语言一份），风格参照是我们自己的图（art/raw/store/ref_style.png：真机截的局内、主页 + 标题 logo）。
# 上架图用最高档 gpt-6.2-astra（ultra）出（用户 2026-12-06 定：Luna 出的不够好）：它自己定构图、画完自己看图、不合格重画，最后回一张最好的。
# 英文版先出、定稿；别的语言把英文定稿（store/posters/<画面>_en.jpg）当参照重画，只换标题，一套图画面一致。
# 出到 art/raw/store/posters/（原图，不进仓库），定稿另存 JPEG 到 store/posters/（进仓库）；再用 tools/store/export.py 等比缩放、裁成各商店的尺寸放进 store/images/（不进仓库）。
# 已出过的跳过；要重画某张就删掉 art/raw/store/posters/<名字>.png 再跑。用法：./store/gen.sh [名字…]；一张几分钟，并行 6 个
cd "$(dirname "$0")/.."
RAW=art/raw/store
OUT=$RAW/posters
mkdir -p "$OUT" store/posters
PRE='You are the lead artist for the app-store art of our own casual mobile game. Use your image generation tool. The brief below lists the facts that must stay true (game look, headline text, picture shape, safe area); within those, make it as eye-catching and polished as the best top-grossing casual game store screenshots. After each generation, look at the image yourself and check: exact headline spelling (every character), picture shape (tall portrait at least 2:1 height to width, or 2:1 landscape for the banner), the game look matches the attached reference (green checkered pen bordered by the sandy road, no fence around the pen, cows on grid squares facing up/down/left/right, straight movement), no extra text, nothing ugly or malformed. If anything fails or it is merely average, regenerate with an improved prompt (up to 4 attempts). Finish by replying with only the saved file path of the best image.

BRIEF:
'
run() {
  k="$1"
  [ -s "$OUT/$k.png" ] && { echo "skip $k"; return; }
  base=$(echo "$k" | sed -E 's/_(en|zh_CN|zh_TW|ja|ko|de|fr|es|pt|it|ru|tr|id|bn|vi|th|hi|ar)$//')
  refs="--image=$RAW/ref_style.png"
  # 英文：这个画面要照的我们自己的图（shot_4 是马、公牛和机关的模型，feature 是 logo）；别的语言：英文定稿
  if [ "$k" = "${base}_en" ]; then
    [ -f "$RAW/$base.png" ] && refs="$refs --image=$RAW/$base.png"
  else
    refs="$refs --image=store/posters/${base}_en.jpg"
  fi
  codex exec --skip-git-repo-check --sandbox workspace-write -m gpt-6.2-astra -c 'model_reasoning_effort="ultra"' $refs -- "$PRE$(cat store/briefs/posters/$k.txt)" < /dev/null > "$OUT/$k.log" 2>&1
  # 路径里不会有空格、括号、反引号、方括号（Codex 有时把路径写成 Markdown 链接）
  p=$(grep -o "/[^][ ()\`]*/generated_images/[^][ ()\`]*\.png" "$OUT/$k.log" | tail -1)
  [ -n "$p" ] && [ ! -f "$p" ] && p=""
  # 日志里没写图的路径：按会话号找这次会话出的图，取最后一张
  if [ -z "$p" ]; then
    sid=$(grep -o "session id: [0-9a-f-]*" "$OUT/$k.log" | head -1 | cut -d' ' -f3)
    [ -n "$sid" ] && p=$(ls -t "$HOME/.codex/generated_images/$sid/"*.png 2>/dev/null | head -1)
  fi
  [ -n "$p" ] && cp "$p" "$OUT/$k.png"
  # 比例不对（竖图该是 9:19.5 左右，画成了 2:3 这种宽的，导出时会裁掉两边的字）：删掉重画，最多再试两次
  if [ -s "$OUT/$k.png" ] && ! python3 -c "
import sys; from PIL import Image
w, h = Image.open('$OUT/$k.png').size
sys.exit(0 if ('$k'.startswith('feature') and w / h > 1.8) or (not '$k'.startswith('feature') and w / h < 0.5) else 1)"; then
    rm -f "$OUT/$k.png"
    tries=$((${tries:-0} + 1))
    [ $tries -le 2 ] && { tries=$tries run "$k"; return; }
  fi
  # 定稿另存一份 JPEG 进仓库（store/posters/，导出各商店尺寸从这里读；原图 PNG 太大不进仓库）
  [ -s "$OUT/$k.png" ] && python3 -c "from PIL import Image; Image.open('$OUT/$k.png').convert('RGB').save('store/posters/$k.jpg', quality=90, optimize=True)"
  echo "done $k $([ -s $OUT/$k.png ] && echo ok || echo FAIL)"
}
export -f run
export RAW OUT PRE
if [ $# -gt 0 ]; then names="$*"; else names=$(ls store/briefs/posters/*.txt | xargs -n1 basename | sed 's/\.txt$//'); fi
echo $names | tr ' ' '\n' | xargs -P 6 -I{} bash -c 'run {}'
