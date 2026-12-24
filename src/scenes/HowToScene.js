import { W, H, drawSky, panel, text, button } from '../ui.js';

// あそびかた：バス停での乗せ方4手順を図解する
export class HowToScene extends Phaser.Scene {
  constructor() { super('HowTo'); }

  create() {
    drawSky(this, 'day', 0.8);
    text(this, W / 2, 44, 'あそびかた', 40, '#ffffff', { stroke: '#008c44', strokeThickness: 8 });

    const steps = [
      ['1', 'バス停に近づく', '手を挙げた生徒と\n「ここで止まる！」の\n矢印が見えたら減速'],
      ['2', 'ブレーキで止まる', '緑の停車ゾーンの中で\nピタリと止まろう\n（長押しでバックもOK）'],
      ['3', '生徒が乗車！', '止まれば自動で乗車\n1人 +300点\n全員乗車で +1000点'],
      ['4', '学校へゴール！', '信号と制限速度を守って\n全員乗せて学校へ！\n速いだけではSにならない'],
    ];
    steps.forEach(([num, head, body], i) => {
      const x = 132 + i * 232, y = 238;
      panel(this, x, y, 216, 300);
      const badge = this.add.graphics();
      badge.fillStyle(0xf58220, 1); badge.fillCircle(x - 78, y - 122, 24);
      text(this, x - 78, y - 122, num, 28, '#ffffff');
      text(this, x + 14, y - 122, head, 22);
      // 図解アイコン
      if (i === 0) {
        this.add.image(x - 34, y - 34, 'bus-stop-sign').setDisplaySize(52, 105);
        this.add.image(x + 40, y - 28, 'student-wave3').setDisplaySize(62, 90);
      } else if (i === 1) {
        const g = this.add.graphics();
        g.fillStyle(0x2ecc71, 0.85); g.fillRoundedRect(x - 78, y - 6, 156, 34, 10);
        text(this, x, y + 11, 'ここで止まる！', 19, '#ffffff');
        this.add.image(x, y - 52, 'bus-rear').setDisplaySize(86, 90);
      } else if (i === 2) {
        this.add.image(x - 30, y - 30, 'bus-side').setDisplaySize(140, 77);
        this.add.image(x + 58, y - 26, 'student-wave4').setDisplaySize(56, 81);
        text(this, x, y + 30, '+300点！', 26, '#f58220');
      } else {
        this.add.image(x, y - 44, 'school').setDisplaySize(180, 104);
        text(this, x, y + 26, 'ランク S をめざせ！', 21, '#008c44');
      }
      text(this, x, y + 88, body, 17, '#333333', { lineSpacing: 5 });
    });

    panel(this, W / 2, 448, 880, 74, 0.95);
    // 操作図：左下ハンドル／右下ブレーキ・アクセル（実際の画面と同じ配置）
    const cg = this.add.graphics();
    const roundBtn = (x, label, color) => {
      cg.fillStyle(color, 0.9); cg.fillCircle(x, 448, 27);
      cg.lineStyle(3, 0xffffff, 1); cg.strokeCircle(x, 448, 27);
      text(this, x, 440, label, 22, '#ffffff');
    };
    const pedal = (x, label, color) => {
      cg.fillStyle(color, 0.92); cg.fillRoundedRect(x - 42, 448 - 29, 84, 58, 14);
      cg.lineStyle(3, 0xffffff, 1); cg.strokeRoundedRect(x - 42, 448 - 29, 84, 58, 14);
      text(this, x, 448, label, 17, '#ffffff');
    };
    roundBtn(96, '◀', 0x1c4e80); text(this, 96, 486, '', 10);
    roundBtn(162, '▶', 0x1c4e80);
    text(this, 129, 448 + 40, 'ハンドル', 15, '#0b3d2e');
    pedal(W - 196, 'ブレーキ', 0xb02318);
    pedal(W - 96, 'アクセル', 0x0d7a3e);
    text(this, W / 2, 438,
      '操作：スマホは画面のボタン／PCは ←→ ハンドル・↑ アクセル・↓ ブレーキ・Space ブースト',
      18, '#0b3d2e');
    text(this, W / 2, 466,
      'ゲーム速度は選択画面と一時停止（Esc）で「ゆっくり／ふつう／はやい」に調整できます',
      17, '#0b3d2e');

    button(this, W / 2 - 150, H - 36, 270, 56, '▶ スタート', () => this.scene.start('Select'), { fontSize: 26 });
    button(this, W / 2 + 150, H - 36, 270, 56, 'タイトルへ', () => this.scene.start('Title'),
      { fontSize: 24, color: 0x2470c9 });
  }
}
