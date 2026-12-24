import { W, H, drawSky, panel, text, button, formatTime } from '../ui.js';
import { busAudio } from '../audio.js';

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
    this.sel = { route: 0, mode: 'morning', diff: 'normal', players: 1, reverse: false };
    drawSky(this, 'day', 0.86);
    text(this, W / 2, 34, 'ルートとモードをえらぼう', 36, '#ffffff', { stroke: '#008c44', strokeThickness: 8 });

    // ルートカード（4枚）
    this.routeCards = this.routes.map((route, i) => {
      const x = 126 + i * 236, y = 168;
      const c = this.add.container(x, y);
      const g = this.add.graphics();
      const color = Phaser.Display.Color.HexStringToColor(route.color).color;
      const draw = (sel) => {
        g.clear();
        g.fillStyle(0xffffff, 0.96); g.fillRoundedRect(-110, -104, 220, 208, 18);
        g.fillStyle(color, 1); g.fillRoundedRect(-110, -104, 220, 52, 18);
        g.fillRect(-110, -70, 220, 18);
        g.lineStyle(sel ? 7 : 3, sel ? 0xffe600 : color, 1);
        g.strokeRoundedRect(-110, -104, 220, 208, 18);
      };
      draw(i === 0);
      const stops = route.stops.map((s) => s.name.replace('わせがく高校 ', '')).join(' → ');
      const best = localStorage.getItem(`busdash-best-${route.id}`);
      c.add([g,
        this.add.text(0, -78, route.name, { fontSize: '21px', fontStyle: 'bold', color: '#ffffff', fontFamily: 'sans-serif' }).setOrigin(0.5),
        this.add.text(0, -34, `${route.distanceKm}km・約${route.minutes}分`, { fontSize: '19px', fontStyle: 'bold', color: '#0b3d2e', fontFamily: 'sans-serif' }).setOrigin(0.5),
        this.add.text(0, 4, stops, { fontSize: '14px', color: '#333333', fontFamily: 'sans-serif', align: 'center', wordWrap: { width: 196, useAdvancedWrap: true }, lineSpacing: 3 }).setOrigin(0.5),
        this.add.text(0, 62, route.description, { fontSize: '12px', color: '#666666', fontFamily: 'sans-serif', align: 'center', wordWrap: { width: 196, useAdvancedWrap: true }, lineSpacing: 2 }).setOrigin(0.5),
        this.add.text(0, 92, best ? `ベスト ${formatTime(parseFloat(best))}` : 'ベスト --:--.-',
          { fontSize: '14px', fontStyle: 'bold', color: '#f58220', fontFamily: 'sans-serif' }).setOrigin(0.5),
      ]);
      c.setSize(220, 208).setInteractive({ useHandCursor: true });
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
        const b = button(this, 300 + i * (w + 18), y, w, 58, lbl, () => {
          this.sel[key] = value;
          btns.forEach((bb, j) => bb.setSelected(items[j][0] === value));
          this.refreshDirection();
        }, { fontSize: 20, color: 0x5a7d6a });
        b.setSelected(this.sel[key] === value);
        return b;
      });
      return btns;
    };
    row(318, '時間帯', MODES, 'mode');
    row(390, '難易度', DIFFS, 'diff');
    row(462, '人数', [[1, '1人プレイ'], [2, '2人対戦（交代）']], 'players', 240);

    this.dirText = text(this, W - 80, 354, '', 16, '#0b3d2e', { stroke: '#ffffff', strokeThickness: 4 });
    this.refreshDirection();

    button(this, W - 128, 462, 216, 64, '出発！ ▶', () => {
      const route = this.routes[this.sel.route];
      this.registry.set('raceConfig', {
        routeId: route.id, mode: this.sel.mode, difficulty: this.sel.diff,
        players: this.sel.players,
        reverse: this.sel.mode === 'evening' ? true : this.sel.mode === 'morning' ? false : this.sel.reverse,
        playerIndex: 0, results: [],
      });
      this.scene.start('Departure');
    }, { fontSize: 30, color: 0xf58220 });
    button(this, 92, H - 34, 150, 48, '← タイトル', () => this.scene.start('Title'),
      { fontSize: 19, color: 0x2470c9 });
  }

  refreshDirection() {
    if (!this.dirText) return;
    const clampX = () => {
      this.dirText.x = Math.min(W - this.dirText.width / 2 - 8, W - 80);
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
