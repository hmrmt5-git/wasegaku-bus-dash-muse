import { W, H, drawSky, panel, text, button, formatTime, logoPlate, hasRealImage } from '../ui.js';
import { busAudio } from '../audio.js';

// リザルト：タイム × 安全運転度 × 乗車人数 の総合で S/A/B/C。
// 速いだけではSにならない。結果画像の保存（SNS用）つき。
export class ResultScene extends Phaser.Scene {
  constructor() { super('Result'); }

  create() {
    const cfg = this.registry.get('raceConfig');
    const result = cfg.results[cfg.playerIndex];
    drawSky(this, cfg.mode, 0.78);
    this.add.image(W * 0.85, H * 0.6, 'school').setDisplaySize(330, 191);
    if (!hasRealImage(this, 'school')) {
      text(this, W * 0.85, H * 0.6 - 68, 'WG wasegaku high school', 14, '#ffffff');
    }
    this.add.image(W * 0.14, H * 0.78, 'bus-side').setDisplaySize(300, 165);
    this.add.image(W * 0.32, H * 0.8, 'student-wave3').setDisplaySize(66, 96);
    this.add.image(W * 0.38, H * 0.82, 'student-wave4').setDisplaySize(60, 87);
    // 学校ロゴ（左上）とマスコット（結果パネルの右上コーナー）
    logoPlate(this, 10, 8, 186);
    if (this.textures.exists('mascot-unicorn')) {
      const mascot = this.add.image(768, 72, 'mascot-unicorn').setDisplaySize(100, 100).setDepth(5);
      this.tweens.add({ targets: mascot, y: 66, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }

    const rank = this.calcRank(result);
    panel(this, W / 2, 252, 560, 392);
    text(this, W / 2, 84, cfg.players === 2 ? `${cfg.playerIndex + 1}P の結果` : '結果発表！', 34);
    text(this, W / 2, 122, result.routeName, 21, '#666666');

    const rankText = text(this, W / 2 - 150, 222, rank.rank, 118, rank.color,
      { stroke: '#0b3d2e', strokeThickness: 10 });
    this.tweens.add({ targets: rankText, scale: { from: 0.3, to: 1 }, duration: 500, ease: 'Back.Out' });
    text(this, W / 2 - 150, 300, 'ランク', 20, '#666666');

    if (result.isBest) text(this, W / 2 - 150, 330, '🏆 ベスト更新！', 20, '#f58220');
    const lines = [
      `⏱ タイム　${formatTime(result.time)}`,
      `🧑‍🎓 乗車　${result.passengers} / ${result.totalStudents} 人`,
      `🛡 安全運転度　${result.safety} 点`,
      `⭐ スコア　${result.score} 点`,
    ];
    text(this, W / 2 + 6, 222, lines.join('\n'), 25, '#0b3d2e', { align: 'left', lineSpacing: 14, originX: 0 });
    text(this, W / 2, 366, rank.comment, 22, '#f58220', { wrap: 500, lineSpacing: 6 });

    // 2人対戦：1P終了後は交代、2P終了後は勝敗表示
    if (cfg.players === 2 && cfg.playerIndex === 0) {
      button(this, W / 2, H - 52, 340, 62, '2P の番へ ▶', () => {
        cfg.playerIndex = 1;
        this.scene.start('Departure');
      }, { fontSize: 27, color: 0xf58220 });
    } else {
      if (cfg.players === 2) {
        const [a, b] = cfg.results;
        const winner = a.score === b.score ? '引き分け！' : (a.score > b.score ? '🏆 1P の勝ち！' : '🏆 2P の勝ち！');
        text(this, W / 2, 402, `${winner}（1P ${a.score}点 / 2P ${b.score}点）`, 24, '#008c44');
      }
      button(this, W / 2 - 240, H - 52, 220, 58, 'もう一度', () => {
        cfg.playerIndex = 0; cfg.results = [];
        this.scene.start('Departure');
      }, { fontSize: 25 });
      button(this, W / 2, H - 52, 220, 58, 'ルート選択', () => this.scene.start('Select'),
        { fontSize: 25, color: 0x2470c9 });
      button(this, W / 2 + 240, H - 52, 220, 58, '結果画像を保存', () => this.saveResultImage(result, rank),
        { fontSize: 23, color: 0x8e44ad });
    }
    busAudio.startBgm('title');
  }

  calcRank(r) {
    const timeScore = Math.max(0, Math.min(100, (r.parTime / r.time) * 78));
    const passScore = r.totalStudents ? (r.passengers / r.totalStudents) * 100 : 100;
    const total = timeScore * 0.35 + r.safety * 0.4 + passScore * 0.25;
    if (total >= 85 && r.safety >= 85 && passScore >= 100)
      return { rank: 'S', color: '#f5a623', comment: '完璧！ 全員乗せて、安全に、時間内。\nこれがわせがくの通学バスだ！' };
    if (total >= 72)
      return { rank: 'A', color: '#008c44', comment: 'すばらしい運転！ あと少しでSランク。\n安全運転を続ければ届くよ。' };
    if (total >= 55)
      return { rank: 'B', color: '#2470c9', comment: 'よくがんばった！ 信号と制限速度、\nバス停の停車を意識してみよう。' };
    return { rank: 'C', color: '#888888', comment: 'おつかれさま！ まずは生徒を全員乗せることと\n安全運転から。次はきっとうまくいく！' };
  }

  // 結果画像（個人情報なし）をPNGで保存
  saveResultImage(result, rank) {
    const canvas = document.createElement('canvas');
    canvas.width = 1200; canvas.height = 630;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 630);
    grad.addColorStop(0, '#9fdcff'); grad.addColorStop(0.65, '#e8f7ee'); grad.addColorStop(1, '#7ec850');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 1200, 630);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.roundRect(90, 70, 1020, 490, 36); ctx.fill();
    ctx.lineWidth = 8; ctx.strokeStyle = '#008c44'; ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillStyle = '#0b3d2e';
    ctx.font = '900 64px sans-serif';
    ctx.fillText('わせがくバス・ダッシュ！', 600, 170);
    ctx.font = '700 36px sans-serif'; ctx.fillStyle = '#666666';
    ctx.fillText(result.routeName, 600, 228);
    ctx.font = '900 210px sans-serif'; ctx.fillStyle = rank.color;
    ctx.fillText(rank.rank, 340, 460);
    ctx.textAlign = 'left'; ctx.fillStyle = '#0b3d2e'; ctx.font = '700 42px sans-serif';
    ctx.fillText(`タイム ${formatTime(result.time)}`, 560, 330);
    ctx.fillText(`乗車 ${result.passengers}/${result.totalStudents}人`, 560, 398);
    ctx.fillText(`安全運転度 ${result.safety}点`, 560, 466);
    ctx.textAlign = 'center'; ctx.font = '700 30px sans-serif'; ctx.fillStyle = '#008c44';
    ctx.fillText('わせがく高等学校 多古本校・無料通学バス', 600, 612);
    const a = document.createElement('a');
    a.download = 'wasegaku-bus-dash-result.png';
    a.href = canvas.toDataURL('image/png');
    a.click();
  }
}
