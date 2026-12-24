// 画面共通の部品（ボタン・背景・パネル）。論理サイズは 960×540。
import { busAudio } from './audio.js';

export const W = 960;
export const H = 540;
export const FONT = '"Hiragino Maru Gothic ProN","Hiragino Sans","Noto Sans JP",sans-serif';

export const SKY = {
  morning: { top: 0xffc98a, mid: 0xffe3b3, low: 0xfff3d6, sun: 0xffdf6b, sunY: 0.34, hill: 0x7fb069, ground: 0x7cb35c, dark: 0 },
  day:     { top: 0x4db2ff, mid: 0x9fdcff, low: 0xe3f6ff, sun: 0xfff59d, sunY: 0.16, hill: 0x5da85f, ground: 0x6fae4e, dark: 0 },
  evening: { top: 0x3b3f7a, mid: 0xe76f51, low: 0xffb26b, sun: 0xff8c42, sunY: 0.52, hill: 0x3d5a45, ground: 0x446e4a, dark: 0.35 },
};

// 空〜地面の背景を描く（時間帯で色が変わる）。戻り値は Graphics。
export function drawSky(scene, mode = 'day', horizonRatio = 0.62) {
  const c = SKY[mode] || SKY.day;
  const g = scene.add.graphics();
  const horizon = H * horizonRatio;
  const bands = 24;
  const cols = [c.top, c.mid, c.low];
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const col = t < 0.5
      ? Phaser.Display.Color.Interpolate.ColorWithColor(
          Phaser.Display.Color.ValueToColor(cols[0]), Phaser.Display.Color.ValueToColor(cols[1]), 50, t * 100)
      : Phaser.Display.Color.Interpolate.ColorWithColor(
          Phaser.Display.Color.ValueToColor(cols[1]), Phaser.Display.Color.ValueToColor(cols[2]), 50, (t - 0.5) * 100);
    g.fillStyle(Phaser.Display.Color.GetColor(col.r, col.g, col.b), 1);
    g.fillRect(0, (horizon / bands) * i, W, horizon / bands + 1);
  }
  // 太陽（光の滲みつき）
  g.fillStyle(c.sun, 0.16); g.fillCircle(W * 0.82, H * c.sunY, 92);
  g.fillStyle(c.sun, 0.32); g.fillCircle(W * 0.82, H * c.sunY, 58);
  g.fillStyle(c.sun, 1); g.fillCircle(W * 0.82, H * c.sunY, 38);
  // 雲（影＋ハイライトで写真風に）
  for (const [cx, cy, s] of [[140, 80, 1], [420, 54, 0.7], [700, 110, 0.85]]) {
    g.fillStyle(0x9db8cc, mode === 'evening' ? 0.25 : 0.45);
    g.fillEllipse(cx + 4 * s, cy + 9 * s, 150 * s, 38 * s);
    g.fillEllipse(cx + 50 * s, cy + 17 * s, 110 * s, 30 * s);
    g.fillStyle(0xffffff, mode === 'evening' ? 0.35 : 0.92);
    g.fillEllipse(cx, cy, 150 * s, 42 * s);
    g.fillEllipse(cx + 46 * s, cy + 8 * s, 110 * s, 34 * s);
    g.fillEllipse(cx - 40 * s, cy + 11 * s, 96 * s, 29 * s);
  }
  // 遠くの山並み（霞んだ青緑）
  g.fillStyle(mode === 'evening' ? 0x4a4a7a : 0x6f9db8, 0.5);
  g.beginPath(); g.moveTo(0, horizon);
  for (let i = 0; i <= 8; i++) {
    g.lineTo(i * (W / 8) + W / 16, horizon - 40 - ((i * 37) % 30));
    g.lineTo((i + 1) * (W / 8), horizon);
  }
  g.closePath(); g.fillPath();
  // 丘（濃淡2層）
  g.fillStyle(c.hill, 0.5);
  g.fillEllipse(W * 0.3, horizon + 18, W * 0.8, 118);
  g.fillEllipse(W * 0.95, horizon + 22, W * 0.7, 128);
  g.fillStyle(c.hill, 0.8);
  g.fillEllipse(W * 0.16, horizon + 26, W * 0.72, 130);
  g.fillEllipse(W * 0.86, horizon + 30, W * 0.78, 150);
  g.fillStyle(0xffffff, 0.16); g.fillRect(0, horizon - 14, W, 18);
  // 地面
  g.fillStyle(c.ground, 1); g.fillRect(0, horizon, W, H - horizon);
  if (c.dark) { g.fillStyle(0x101038, c.dark * 0.5); g.fillRect(0, 0, W, H); }
  return g;
}

export function panel(scene, x, y, w, h, alpha = 0.92) {
  const g = scene.add.graphics();
  g.fillStyle(0xffffff, alpha); g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 22);
  g.lineStyle(4, 0x008c44, 1); g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 22);
  return g;
}

export function text(scene, x, y, str, size = 24, color = '#0b3d2e', opts = {}) {
  return scene.add.text(x, y, str, {
    fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold',
    align: opts.align || 'center', lineSpacing: opts.lineSpacing || 6,
    stroke: opts.stroke || undefined, strokeThickness: opts.stroke ? (opts.strokeThickness || 5) : 0,
    wordWrap: opts.wrap ? { width: opts.wrap } : undefined,
  }).setOrigin(opts.originX ?? 0.5, opts.originY ?? 0.5);
}

// 大きめボタン（スマホでも押しやすい高さ56px以上）
export function button(scene, x, y, w, h, label, onClick, opts = {}) {
  const bg = opts.color ?? 0x008c44;
  const container = scene.add.container(x, y);
  const g = scene.add.graphics();
  const draw = (color, dy = 0) => {
    g.clear();
    g.fillStyle(0x000000, 0.22); g.fillRoundedRect(-w / 2, -h / 2 + 5, w, h, 18);
    g.fillStyle(color, 1); g.fillRoundedRect(-w / 2, -h / 2 + dy, w, h, 18);
    g.lineStyle(3, 0xffffff, 0.9); g.strokeRoundedRect(-w / 2, -h / 2 + dy, w, h, 18);
  };
  draw(bg);
  const labelText = scene.add.text(0, 0, label, {
    fontFamily: FONT, fontSize: `${opts.fontSize || 26}px`, color: opts.textColor || '#ffffff',
    fontStyle: 'bold', align: 'center', lineSpacing: 4,
  }).setOrigin(0.5);
  container.add([g, labelText]);
  container.setSize(w, h).setInteractive({ useHandCursor: true });
  container.on('pointerover', () => draw(Phaser.Display.Color.IntegerToColor(bg).brighten(18).color));
  container.on('pointerout', () => draw(bg));
  container.on('pointerdown', () => { busAudio.unlock(); busAudio.click(); draw(bg, 3); });
  container.on('pointerup', () => { draw(bg); onClick(); });
  container.setSelected = (sel) => {
    g.clear();
    g.fillStyle(0x000000, 0.22); g.fillRoundedRect(-w / 2, -h / 2 + 5, w, h, 18);
    g.fillStyle(sel ? 0xf58220 : bg, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, 18);
    g.lineStyle(sel ? 6 : 3, sel ? 0xffe600 : 0xffffff, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 18);
  };
  return container;
}

// 実素材（assets/img/）で読み込めた画像か。仮描画のときだけ文字を重ねる等の判定用。
export function hasRealImage(scene, key) {
  return (scene.registry.get('loadedImages') || []).includes(key);
}

// 学校ロゴの白い看板プレート（ロゴは白背景のため、そのまま置けるよう白地で受ける。
// ロゴ自体の色・形・比率は変えない）。x,y は左上、w はプレート幅。
export function logoPlate(scene, x, y, w) {
  if (!scene.textures.exists('logo-wg')) return null;
  const h = Math.round(w * 0.315);
  const g = scene.add.graphics();
  g.fillStyle(0xffffff, 0.96); g.fillRoundedRect(x, y, w, h, 14);
  g.lineStyle(3, 0x008c44, 1); g.strokeRoundedRect(x, y, w, h, 14);
  const wgH = h - 16, wgW = wgH * (386 / 370);
  scene.add.image(x + 10 + wgW / 2, y + h / 2, 'logo-wg').setDisplaySize(wgW, wgH);
  const textX = x + 18 + wgW;
  const textW = x + w - 10 - textX;
  let ty = y + 10;
  if (scene.textures.exists('logo-gakuen')) {
    const gh = textW * (159 / 991);
    scene.add.image(textX, ty, 'logo-gakuen').setOrigin(0, 0).setDisplaySize(textW, gh);
    ty += gh + 6;
  }
  if (scene.textures.exists('logo-tsugaku')) {
    const th = textW * (74 / 978);
    scene.add.image(textX, ty, 'logo-tsugaku').setOrigin(0, 0).setDisplaySize(textW, th);
  }
  return { x, y, w, h };
}

export function formatTime(sec) {
  if (sec == null || !isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
