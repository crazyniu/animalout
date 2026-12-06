"""上架文案字数检查：按 store/listing.md 数各字段的字数，超了商店上限就报出来。

用法：python3 tools/store/check_listing.py
上限：App Store 名称 30、副标题 30、关键词 100、推广文本 170、描述 4000；Google Play 名称 30、简短说明 80、完整说明 4000；
另外查关键词里有没有空格、有没有和名称 / 副标题重复的词，Google Play 完整说明标题行的字数和正文一致，
各字段都不带表情。各商店的规定会变，提交前在后台再核一次。
"""
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
LIMITS = {'Name': 30, 'Subtitle': 30, 'Keywords': 100, 'Promotional Text': 170}
# App 的 18 种语言（game.json 的 languages.app）
LANGS = ['en', 'zh_CN', 'zh_TW', 'ja', 'ko', 'de', 'fr', 'es', 'pt', 'it', 'ru', 'tr', 'id', 'bn', 'vi', 'th', 'hi', 'ar']
APPSTORE = LANGS
PLAY_ONLY: list = []
# 彩色表情、杂项符号、变体选择符；箭头、•、● 这类几何符号 App Store 收，不算
EMOJI = re.compile('[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\u231A-\u23FF\uFE0F\u20E3\u200D]')


def emojis(text: str) -> str:
    return ''.join(dict.fromkeys(EMOJI.findall(text)))


def main() -> int:
    text = (REPO / 'store/listing.md').read_text(encoding='utf-8')
    bad = 0
    seen = set()
    for m in re.finditer(r'^### [^\n]*· `(\w+)`\n(.*?)(?=^### |^---$)', text, re.S | re.M):
        lang, body = m.group(1), m.group(2)
        seen.add(lang)
        fields = dict(re.findall(r'^\| (Name|Subtitle|Keywords|Promotional Text) \| (.*?) \|(?: \d+ \|)?$', body, re.M))
        for k, lim in LIMITS.items():
            v = fields.get(k)
            if v is None:
                print(f'✗ {lang} 缺 {k}')
                bad += 1
            elif len(v) > lim:
                print(f'✗ {lang} {k} {len(v)} 字，上限 {lim}：{v}')
                bad += 1
        for k in LIMITS:
            if emojis(fields.get(k, '')):
                print(f'✗ {lang} {k} 里有表情：{emojis(fields[k])}')
                bad += 1
        kw = fields.get('Keywords', '')
        if ', ' in kw:
            print(f'✗ {lang} 关键词逗号后面有空格')
            bad += 1
        title = (fields.get('Name', '') + ' ' + fields.get('Subtitle', '')).lower()
        dup = [w for w in kw.split(',') if w and w.lower() in title.split()]
        if dup:
            print(f'! {lang} 关键词和名称、副标题重复（白占字数）：{",".join(dup)}')
        d = re.search(r'\*\*Description\*\*\n\n```\n(.*?)```', body, re.S)
        if not d:
            print(f'✗ {lang} 缺 Description')
            bad += 1
        else:
            n = len(d.group(1).rstrip('\n'))
            if n > 4000:
                print(f'✗ {lang} Description {n} 字，上限 4000')
                bad += 1
            if emojis(d.group(1)):
                print(f'✗ {lang} Description 里有表情（App Store 不收）：{emojis(d.group(1))}')
                bad += 1
    for lang in APPSTORE:
        if lang not in seen:
            print(f'✗ 缺 {lang} 的 App Store 文案')
            bad += 1
    play = text.split('\n## Google Play', 1)[1].split('\n---\n', 1)[0]
    gp = {m[0]: (m[1], m[2]) for m in re.findall(r'^\| ([\w-]+) \| (.*?) \| (.*) \|$', play, re.M)}
    full = {m[0]: (int(m[1]), m[2]) for m in re.findall(r'^\*\*([\w-]+)\*\*（(\d+) / 4000）\n\n```\n(.*?)\n```$', play, re.S | re.M)}
    for lang in LANGS + PLAY_ONLY:
        v = gp.get(lang)
        if v is None:
            print(f'✗ 缺 {lang} 的 Google Play 名称、简短说明')
            bad += 1
            continue
        for k, x, lim in (('名称', v[0], 30), ('简短说明', v[1], 80)):
            if len(x) > lim:
                print(f'✗ {lang} Google Play {k} {len(x)} 字，上限 {lim}')
                bad += 1
            if emojis(x):
                print(f'✗ {lang} Google Play {k} 里有表情：{emojis(x)}')
                bad += 1
        d = full.get(lang)
        if d is None:
            print(f'✗ 缺 {lang} 的 Google Play 完整说明')
            bad += 1
        elif len(d[1]) > 4000:
            print(f'✗ {lang} Google Play 完整说明 {len(d[1])} 字，上限 4000')
            bad += 1
        elif len(d[1]) != d[0]:
            print(f'✗ {lang} Google Play 完整说明标题行写 {d[0]} 字，正文是 {len(d[1])} 字')
            bad += 1
    print('✓ 上架文案字数都在上限内' if bad == 0 else f'✗ {bad} 处要改')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
