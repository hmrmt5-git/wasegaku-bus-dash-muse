import { busAudio } from './audio.js';

// Phaser（CDN）の読み込み完了を待ってからシーンを読み込む。
// CDNが遅い／失敗した場合も、ローディング画面で理由を表示する。
async function waitForPhaser(timeoutMs = 12000) {
  const start = Date.now();
  while (typeof window.Phaser === 'undefined') {
    if (Date.now() - start > timeoutMs) return false;
    await new Promise((r) => setTimeout(r, 100));
  }
  return true;
}

async function init() {
  const ok = await waitForPhaser();
  if (!ok) {
    const label = document.getElementById('loading-text');
    if (label) label.textContent = 'ゲームエンジン（Phaser）の読み込みに失敗しました。通信環境を確認して再読み込みしてください。';
    return;
  }
  const [{ BootScene }, { TitleScene }, { HowToScene }, { SelectScene },
    { DepartureScene }, { RaceScene }, { ResultScene }] = await Promise.all([
    import('./scenes/BootScene.js'),
    import('./scenes/TitleScene.js'),
    import('./scenes/HowToScene.js'),
    import('./scenes/SelectScene.js'),
    import('./scenes/DepartureScene.js'),
    import('./scenes/RaceScene.js'),
    import('./scenes/ResultScene.js'),
  ]);

  // 論理サイズ 960×540。画面に合わせて拡大縮小（スマホ縦・横／PC対応）。
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 960,
    height: 540,
    backgroundColor: '#0b3d2e',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    render: { antialias: true },
    scene: [BootScene, TitleScene, HowToScene, SelectScene, DepartureScene, RaceScene, ResultScene],
  });
  window.__busGame = game; // 動作確認用フック
  window.__busAudio = busAudio;
}

init();

// ミュートボタン（DOM側）と音声の有効化
const muteBtn = document.getElementById('mute-btn');
const refreshMute = () => { if (muteBtn) muteBtn.textContent = busAudio.muted ? '🔇' : '🔊'; };
refreshMute();
muteBtn?.addEventListener('click', () => {
  busAudio.unlock();
  busAudio.toggleMuted();
  refreshMute();
});
window.addEventListener('pointerdown', () => busAudio.unlock(), { once: true });
window.addEventListener('keydown', () => busAudio.unlock(), { once: true });
