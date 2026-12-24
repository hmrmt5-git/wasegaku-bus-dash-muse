import { W, H, drawSky, text, button, logoPlate } from '../ui.js';
import { busAudio } from '../audio.js';

export class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }

  create() {
    if (this.textures.exists('title-bg')) {
      this.add.image(W / 2, H / 2, 'title-bg').setDisplaySize(W, H);
    } else {
      drawSky(this, 'morning', 0.66);
      // 校舎とバスと生徒（仮描画）
      this.add.image(W * 0.76, H * 0.52, 'school').setDisplaySize(430, 250);
      const wg = text(this, W * 0.76, H * 0.52 - 88, 'WG wasegaku high school', 17, '#ffffff');
      wg.setDepth(2);
      // 道路
      const g = this.add.graphics();
      g.fillStyle(0x555b60, 1); g.fillTriangle(0, H, W * 0.52, H * 0.66, W, H);
      g.fillStyle(0xffffff, 0.9);
      for (let i = 0; i < 5; i++) {
        const t = i / 5, y = H * 0.7 + t * H * 0.3, w = 4 + t * 14;
        g.fillRect(W * 0.52 - (W * 0.52) * t * 0.55 - w / 2, y, w, 6 + t * 22);
      }
      const bus = this.add.image(W * 0.3, H * 0.82, 'bus-side').setDisplaySize(360, 198);
      this.tweens.add({ targets: bus, y: H * 0.82 - 5, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      this.add.image(W * 0.55, H * 0.8, 'student-wave').setDisplaySize(74, 108);
      this.add.image(W * 0.61, H * 0.82, 'student-wave2').setDisplaySize(68, 99);
    }

    // 学校ロゴ（左上の白い看板）とマスコット（右下）。タイトル文字・ボタンと重ねない
    logoPlate(this, 10, 8, 292);
    if (this.textures.exists('mascot-unicorn')) {
      const mascot = this.add.image(W - 102, 348, 'mascot-unicorn').setDisplaySize(196, 196);
      this.tweens.add({ targets: mascot, y: 340, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }

    const title = text(this, W / 2, 130, 'わせがくバス・ダッシュ！', 52, '#ffffff',
      { stroke: '#008c44', strokeThickness: 10 });
    this.tweens.add({ targets: title, scale: 1.03, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    text(this, W / 2, 180, '〜多古本校 爆走チャレンジ〜', 30, '#fff7cc', { stroke: '#0b3d2e', strokeThickness: 6 });
    text(this, W / 2, 214, '生徒を全員乗せて、安全に、時間内に学校へ着こう！', 20, '#0b3d2e',
      { stroke: '#ffffff', strokeThickness: 5 });

    button(this, W / 2 - 150, H - 62, 270, 64, '▶ スタート', () => this.scene.start('Select'), { fontSize: 30 });
    button(this, W / 2 + 150, H - 62, 270, 64, 'あそびかた', () => this.scene.start('HowTo'),
      { fontSize: 28, color: 0x2470c9 });

    // BGMはタイトル表示時から要求し、自動再生制限の間は保留→最初のタップ／キーで開始
    busAudio.startBgm('title');
    this.input.once('pointerdown', () => busAudio.unlock());
    this.input.keyboard?.once('keydown', () => busAudio.unlock());
  }
}
