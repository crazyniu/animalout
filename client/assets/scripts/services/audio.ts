// 音效、背景音乐、局内环境声与震动。音效短，启动时一起读；背景音乐、环境声用到时再读。开关在存档 settings 里（docs/01）。
// 「音乐」那一路：局外放背景音乐；局内照参考游戏不放音乐，放农场环境声（setAmbience），一样跟「音乐」开关走。
import { AudioClip, AudioSource, Input, Node, input, resources } from 'cc';
import { Ambience, AmbienceClock } from '../core/herd/ambience';
import { Rng } from '../core/rng/rng';
import { App } from './app';

const clips = new Map<string, AudioClip>();
let fx: AudioSource | null = null;
let music: AudioSource | null = null;
/** 环境声里隔一阵响一声的（鸟叫、鸡叫）走这一路，不占音效那一路 */
let amb: AudioSource | null = null;
/** 背景音乐、环境声的底和零星的叫声：用到时再读，读过就留着 */
const longClips = new Map<string, AudioClip>();
const MUSIC_VOLUME = 0.45;
/** 现在是局内的环境声（非空）还是局外的背景音乐（空） */
let ambience: Ambience | null = null;
let clock: AmbienceClock | null = null;

/** 名字 → 文件（assets/resources/audio） */
const MAP: Record<string, string> = {
  tap: 'tap',
  tab: 'tab',
  toggleOn: 'toggle_on',
  toggleOff: 'toggle_off',
  blocked: 'error',
  error: 'error',
  buffer: 'buffer',
  bowlDone: 'bowl_done',
  blow: 'blow',
  shuffle: 'shuffle',
  net: 'net',
  tier: 'tier_1',
  charge: 'wheel_charge',
  win: 'win',
  lose: 'lose',
  star: 'star',
  coin: 'coin',
  coins: 'coins',
  chest: 'chest',
  card: 'card',
  unlock: 'unlock',
  warn: 'warn',
  firework: 'firework',
  land: 'land',
  tick: 'tick',
  swell: 'swell',
  undo: 'undo',
  hint: 'hint',
  hoof: 'hoof',
  door_open: 'door_open',
  door_shut: 'door_shut',
};

/**
 * 有几个音高略不同的版本、播放时随机挑一个的音效（文件名 名字_0 … 名字_N-1；client/tools/audio/prepare.py）：
 * 点中、落位、消除这类高频音。连着响的时候不单调
 */
const VARIANTS: Record<string, number> = { bo: 3, bowl: 3, splash: 3, pop: 3, moo: 3, bump: 2 };
/** 连击命中音的个数：hit_0 … hit_10，沿五声音阶逐级升调，到顶后停在最高的一个 */
const HITS = 11;

export async function initAudio(root: Node): Promise<void> {
  fx = root.addComponent(AudioSource);
  const musicNode = new Node('music');
  root.addChild(musicNode);
  music = musicNode.addComponent(AudioSource);
  music.loop = true;
  music.volume = MUSIC_VOLUME;
  const ambNode = new Node('ambience');
  root.addChild(ambNode);
  amb = ambNode.addComponent(AudioSource);
  const names = Array.from(new Set(Object.values(MAP))).concat(
    Array.from({ length: HITS }, (_, i) => `hit_${i}`),
    Array.from({ length: 4 }, (_, i) => `tier_${i + 1}`),
    Object.entries(VARIANTS).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => `${k}_${i}`)),
  );
  await Promise.all(
    names.map(
      (n) =>
        new Promise<void>((resolve) =>
          resources.load(`audio/${n}`, AudioClip, (err: Error | null, c: AudioClip) => {
            if (!err) clips.set(n, c);
            resolve();
          }),
        ),
    ),
  );
}

/**
 * 播一个音效。
 * - hit 带「连击起算后的第几击」（0 起）：沿五声音阶逐级上行
 * - tier 带档位（1–4）：档位越高越长、越亮
 * - bo / bowl / splash / pop：随机挑一个音高版本
 */
export function sfx(name: string, n = 0, volume = 1): void {
  if (!fx || !App.save?.data.settings.sound) return;
  let file = MAP[name] ?? name;
  if (name === 'hit') file = `hit_${Math.min(HITS - 1, Math.max(0, n))}`;
  else if (name === 'tier' && n > 0) file = `tier_${Math.min(4, n)}`;
  else if (VARIANTS[name]) file = `${name}_${Math.floor(Math.random() * VARIANTS[name])}`;
  const c = clips.get(file);
  if (c) fx.playOneShot(c, volume);
}

/** 震动（设置里能关）。轻：点一下、连击命中；中：升档、满缸；重：高档升档、过关、开箱 */
export function buzz(kind: 'light' | 'medium' | 'heavy'): void {
  if (!App.save?.data.settings.vibrate) return;
  App.platform.vibrate(kind);
}

function loadLong(name: string, done: (c: AudioClip) => void): void {
  const c = longClips.get(name);
  if (c) {
    done(c);
    return;
  }
  resources.load(`audio/${name}`, AudioClip, (err: Error | null, clip: AudioClip) => {
    if (err) return;
    longClips.set(name, clip);
    done(clip);
  });
}

/** 「音乐」那一路现在该放的：局内是环境声的底，局外是背景音乐 */
export function playMusic(): void {
  if (!music || !App.save.data.settings.music) return;
  const want = ambience ? ambience.bed : 'bgm';
  const volume = ambience ? ambience.bedVolume : MUSIC_VOLUME;
  if (music.clip && music.clip === longClips.get(want)) {
    music.volume = volume;
    if (!music.playing) music.play();
    return;
  }
  loadLong(want, (c) => {
    if (!music || (ambience ? ambience.bed : 'bgm') !== want) return;
    music.stop();
    music.clip = c;
    music.volume = volume;
    if (App.save.data.settings.music) music.play();
  });
}

/**
 * 进局：换成农场环境声（a 来自 config/herd.json 的 ambience）；出局：传 null 换回背景音乐。
 * 零星的叫声要调用方每秒调一次 ambienceTick
 */
export function setAmbience(a: Ambience | null): void {
  if (a === ambience) return;
  ambience = a;
  clock = a ? new AmbienceClock(a, new Rng(Date.now() >>> 0)) : null;
  if (a) for (const s of a.shots) for (let i = 0; i < s.count; i++) loadLong(`${s.name}_${i}`, () => undefined);
  if (App.save.data.settings.music) playMusic();
  else stopMusic();
}

/** 局内每秒调一次：到点的鸟叫、鸡叫响一声（「音乐」关着就不响） */
export function ambienceTick(dt: number): void {
  if (!clock || !amb) return;
  const due = clock.tick(dt);
  if (!App.save.data.settings.music) return;
  for (const d of due) {
    const c = longClips.get(d.file);
    if (c) amb.playOneShot(c, d.volume);
  }
}

/**
 * 启动就放背景音乐（设置里开着的话）。浏览器和小游戏都要等玩家第一次碰屏幕才让出声，
 * 所以启动时先放一次，第一次触摸时没在响就再放一次
 */
export function startMusic(): void {
  playMusic();
  const kick = (): void => {
    if (!music || !App.save.data.settings.music) return;
    if (!music.clip || !music.playing) playMusic();
  };
  input.once(Input.EventType.TOUCH_START, kick);
  input.once(Input.EventType.TOUCH_END, kick);
}

export function stopMusic(): void {
  music?.stop();
}

export function applySettings(): void {
  if (App.save.data.settings.music) playMusic();
  else stopMusic();
}
