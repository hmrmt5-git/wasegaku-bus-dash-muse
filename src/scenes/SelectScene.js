import { W, H, drawSky, panel, text, button, formatTime } from '../ui.js';
import { busAudio } from '../audio.js';
import { SPEED_OPTIONS, loadSpeedKey, saveSpeedKey, speedFactor } from '../settings.js';

const MODES = [
  ['morning', '🌅 朝（登校）'],
  ['day', '☀️ 昼'],
  ['evening', '🌇 夕方（下校）'],
];
const DIFFS = [
  ['easy', 'かんたん\nのんびり通学'],
  ['normal', 'ふつう\nいつもの通学'],
  ['hard', 'むずかしい\n激アツ爆走！'],
];

export class SelectScene extends Phaser.Scene {
  constructor() { super('Select'); }

  create() {
    this.routes = this.registry.get('routes') || [];
    this.sel = { route: 0, mode: 'morning', diff: 'normal', players: 1, reverse: false, speed: loadSpeedKey() };
    drawSky(this, 'day', 0.86);
    text(this, W / 2, 34, 'ルートとモードをえらぼう', 36, '#ffffff', { stroke: '#008c44', strokeThickness: 8 });

    // ルートカード（4枚）
    this.routeCards = this.routes.map((route, i) => {
      const x = 126 + i * 236, y = 158;
      const c = this.add.container(x, y);
      const g = this.add.graphics();
      const color = Phaser.Display.Color.HexStringToColor(route.color).color;
      const draw = (sel) => {
        g.clear();
        g.fillStyle(0xffffff, 0.96); g.fillRoundedRect(-110, -96, 220, 192, 18);
        g.fillStyle(color, 1); g.fillRoundedRect(-110, -96, 220, 48, 18);
        g.fillRect(-110, -64, 220, 16);
        g.lineStyle(sel ? 7 : 3, sel ? 0xffe600 : color, 1);
        g.strokeRoundedRect(-110, -96, 220, 192, 18);
      };
      draw(i === 0);
      const stops = route.stops.map((s) => s.name.replace('わせがく高校 ', '')).join(' → ');
      const best = localStorage.getItem(`busdash-best-${route.id}`);
      c.add([g,
        this.add.text(0, -72, route.name, { fontSize: '21px', fontStyle: 'bold', color: '#ffffff', fontFamily: 'sans-serif' }).setOrigin(0.5),
        this.add.text(0, -32, `${route.distanceKm}km・約${route.minutes}分`, { fontSize: '19px', fontStyle: 'bold', color: '#0b3d2e', fontFamily: 'sans-serif' }).setOrigin(0.5),
        this.add.text(0, 2, stops, { fontSize: '14px', color: '#333333', fontFamily: 'sans-serif', align: 'center', wordWrap: { width: 196, useAdvancedWrap: true }, lineSpacing: 3 }).setOrigin(0.5),
        this.add.text(0, 56, route.description, { fontSize: '12px', color: '#666666', fontFamily: 'sans-serif', align: 'center', wordWrap: { width: 196, useAdvancedWrap: true }, lineSpacing: 2 }).setOrigin(0.5),
        this.add.text(0, 82, best ? `ベスト ${formatTime(parseFloat(best))}` : 'ベスト --:--.-',
          { fontSize: '14px', fontStyle: 'bold', color: '#f58220', fontFamily: 'sans-serif' }).setOrigin(0.5),
      ]);
      c.setSize(220, 192).setInteractive({ useHandCursor: true });
      c.on('pointerdown', () => {
        busAudio.unlock(); busAudio.click();
        this.sel.route = i;
        this.routeCards.forEach((card, j) => card.redraw(j === i));
      });
      c.redraw = draw;
      return c;
    });

    // 時間帯・難易度・人数
    const row = (y, label, items, key, w = 196) => {
      text(this, 92, y, label, 21, '#0b3d2e', { stroke: '#ffffff', strokeThickness: 4 });
      const btns = items.map(([value, lbl], i) => {
        const b = button(this, 300 + i * (w + 18), y, w, 50, lbl, () => {
          this.sel[key] = value;
          btns.forEach((bb, j) => bb.setSelected(items[j][0] === value));
          this.refreshDirection();
        }, { fontSize: 19, color: 0x5a7d6a });
        b.setSelected(this.sel[key] === value);
        return b;
      });
      return btns;
    };
    row(284, '時間帯', MODES, 'mode');
    row(342, '難易度', DIFFS, 'diff');
    // スピード調整（選択は保存され、次回も引き継がれる）
    const speedBtns = row(400, 'ゲーム速度', SPEED_OPTIONS.map(([k, lbl]) => [k, lbl]), 'speed');
    speedBtns.forEach((b, i) => b.on('pointerup', () => saveSpeedKey(SPEED_OPTIONS[i][0])));
    text(this, 300, 434, 'ゆっくり＝初心者・子ども向け。走行も交通も時間もゆっくり進みます', 15, '#0b3d2e',
      { stroke: '#ffffff', strokeThickness: 4, originX: 0 });
    row(476, '人数', [[1, '1人プレイ'], [2, '2人対戦（交代）']], 'players', 240);

    this.dirText = text(this, W - 110, 34, '', 16, '#0b3d2e', { stroke: '#ffffff', strokeThickness: 4 });
    this.refreshDirection();

    button(this, W - 128, 476, 216, 60, '出発！ ▶', () => {
      const route = this.routes[this.sel.route];
      this.registry.set('raceConfig', {
        routeId: route.id, mode: this.sel.mode, difficulty: this.sel.diff,
        players: this.sel.players,
        speedKey: this.sel.speed, speedFactor: speedFactor(this.sel.speed),
        reverse: this.sel.mode === 'evening' ? true : this.sel.mode === 'morning' ? false : this.sel.reverse,
        playerIndex: 0, results: [],
      });
      this.scene.start('Departure');
    }, { fontSize: 30, color: 0xf58220 });
    button(this, 92, 34, 150, 48, '← タイトル', () => this.scene.start('Title'),
      { fontSize: 19, color: 0x2470c9 });
  }

  refreshDirection() {
    if (!this.dirText) return;
    const clampX = () => {
      this.dirText.x = Math.min(W - this.dirText.width / 2 - 8, W - 110);
    };
    if (this.sel.mode === 'morning') this.dirText.setText('往路：駅 → 学校');
    else if (this.sel.mode === 'evening') this.dirText.setText('復路：学校 → 駅');
    else this.dirText.setText('昼は往路（タップで復路）').setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.sel.reverse = !this.sel.reverse;
        this.dirText.setText(this.sel.reverse ? '昼：復路（タップで往路）' : '昼：往路（タップで復路）');
        clampX();
      });
    clampX();
  }
}
