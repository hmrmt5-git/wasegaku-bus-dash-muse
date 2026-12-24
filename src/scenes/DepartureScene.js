import { W, H, drawSky, text, button, hasRealImage } from '../ui.js';
import { busAudio } from '../audio.js';

// 出発／到着シーン（プレースホルダ演出）。
// 将来 assets/video/departure.mp4 / arrival.mp4 が入ったら差し替え口にする。
export class DepartureScene extends Phaser.Scene {
  constructor() { super('Departure'); }

  init(data) { this.phase = data.phase || 'departure'; }

  create() {
    const cfg = this.registry.get('raceConfig');
    const routes = this.registry.get('routes') || [];
    const route = routes.find((r) => r.id === cfg.routeId) || routes[0];
    const stops = cfg.reverse ? [...route.stops].reverse() : route.stops;
    const from = this.phase === 'departure' ? stops[0].name : stops[stops.length - 1].name;

    drawSky(this, cfg.mode, 0.72);
    const g = this.add.graphics();
    g.fillStyle(0x555b60, 1); g.fillRect(0, H * 0.78, W, H * 0.22);
    g.fillStyle(0xffffff, 0.9);
    for (let x = 10; x < W; x += 90) g.fillRect(x, H * 0.885, 48, 7);

    if (cfg.reverse || this.phase === 'arrival') {
      this.add.image(W * 0.82, H * 0.56, 'school').setDisplaySize(360, 143);
      if (!hasRealImage(this, 'school')) {
        text(this, W * 0.82, H * 0.56 - 74, 'WG wasegaku high school', 15, '#ffffff');
      }
    }
    this.add.image(W * 0.12, H * 0.62, 'bus-stop-sign').setDisplaySize(28, 130);
    const fromText = text(this, W * 0.12, H * 0.44, from, 22, '#0b3d2e', { stroke: '#ffffff', strokeThickness: 5 });
    fromText.x = Math.max(fromText.width / 2 + 8, W * 0.12); // 画面端で切れないように

    const bus = this.add.image(this.phase === 'departure' ? W * 0.34 : -220, H * 0.72, 'bus-side')
      .setDisplaySize(420, 169);
    // 到着時は左から右へ入ってくるので機首（車首）は右向きのまま。
    // 復路の出発シーン（静止）だけ左向きにする。
    if (cfg.reverse && this.phase === 'departure') bus.setFlipX(true);

    const studentKeys = ['student-wave4', 'student-wave2', 'student-wave3'];
    const students = studentKeys.map((key, i) =>
      this.add.image(W * 0.6 + i * 56, H * 0.74, key)
        .setDisplaySize(34, 90));
    students.forEach((s, i) => this.tweens.add({
      targets: s, y: s.y - 12, duration: 380 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.InOut',
    }));

    const headline = this.phase === 'departure'
      ? (cfg.players === 2 ? `${cfg.playerIndex + 1}P の番！ ${route.name} 出発！` : `${route.name} 出発！`)
      : '到着しました！ おつかれさま！';
    text(this, W / 2, 64, headline, 38, '#ffffff', { stroke: '#008c44', strokeThickness: 8 });
    text(this, W / 2, 108, this.phase === 'departure'
      ? '生徒を全員乗せて、安全運転でいこう！' : '生徒のみんなが手を振っています', 21, '#0b3d2e',
      { stroke: '#ffffff', strokeThickness: 4 });

    busAudio.unlock();
    if (this.phase === 'departure') busAudio.chime(); else busAudio.cheer();

    let advanced = false;
    const advance = () => {
      if (advanced) return; advanced = true;
      if (this.phase === 'departure') this.scene.start('Race');
      else this.scene.start('Result');
    };
    if (this.phase === 'arrival') {
      this.tweens.add({ targets: bus, x: W * 0.4, duration: 1400, ease: 'Cubic.Out' });
    }
    this.time.delayedCall(2600, advance);
    button(this, W - 110, H - 42, 180, 52, this.phase === 'departure' ? 'すぐ出発 ▶' : '結果へ ▶',
      advance, { fontSize: 21 });
  }
}
