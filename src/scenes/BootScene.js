// 起動シーン：ルートデータ読み込み、素材ファイルの存在確認、仮描画の用意。
// assets/ に素材があれば読み込み、無ければ図形描画で完全に遊べる。
import { OPTIONAL_IMAGES, OPTIONAL_AUDIO, OPTIONAL_SE, OPENING_VIDEO, VOICE_MANIFEST, generateFallbackTextures } from '../textures.js';
import { busAudio } from '../audio.js';

async function exists(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch (e) { return false; }
}

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  create() {
    const fill = document.getElementById('loading-fill');
    const label = document.getElementById('loading-text');
    const setProgress = (p, msg) => {
      if (fill) fill.style.width = `${Math.round(p * 100)}%`;
      if (label && msg) label.textContent = msg;
    };
    setProgress(0.05, 'ルートをよみこみ中…');

    (async () => {
      // 1) ルートデータ
      let routes = [];
      try {
        const res = await fetch('data/routes.json');
        const json = await res.json();
        routes = json.routes || [];
      } catch (e) {
        if (label) label.textContent = 'ルートデータが読めませんでした。通信環境を確認して再読み込みしてください。';
        return;
      }
      this.registry.set('routes', routes);
      setProgress(0.3, '素材を確認中…');

      // 2) 素材ファイルの存在確認（あるものだけ読み込む）
      const imgChecks = await Promise.all(OPTIONAL_IMAGES.map(async ([key, path]) => [key, path, await exists(path)]));
      const found = imgChecks.filter(([, , ok]) => ok);
      const [bgmChecks, seChecks, hasVideo] = await Promise.all([
        Promise.all(OPTIONAL_AUDIO.map(async ([k, p]) => [k, p, await exists(p)])),
        Promise.all(OPTIONAL_SE.map(async ([k, p]) => [k, p, await exists(p)])),
        exists(OPENING_VIDEO),
      ]);
      for (const [k, p, ok] of bgmChecks) if (ok) busAudio.fileBgm[k] = p;
      for (const [k, p, ok] of seChecks) if (ok) busAudio.fileSe[k] = p;
      this.registry.set('hasOpeningVideo', hasVideo);
      // 実素材で読み込めた画像キー（仮描画との区別。文字入り素材への重ね書き防止用）
      this.registry.set('loadedImages', found.map(([key]) => key));

      // 2.5) アナウンス音声（voice-manifest.json の file/subtitle/trigger に従う）
      try {
        const res = await fetch(VOICE_MANIFEST);
        if (res.ok) {
          const manifest = await res.json();
          await Promise.all(manifest.map(async (entry) => {
            const url = `assets/audio/${entry.file}`;
            if (!(await exists(url))) return;
            const key = entry.file.replace(/^voice-/, '').replace(/\.mp3$/, '');
            busAudio.voiceFiles[key] = { url, subtitle: entry.subtitle, speaker: entry.speaker };
          }));
        }
      } catch (e) { /* 音声が無ければ字幕のみで遊べる */ }
      setProgress(0.55, found.length ? '画像をよみこみ中…' : '仮の絵で準備中…');

      // 3) 画像読み込み → 無い分は図形描画で補う
      const finish = () => {
        generateFallbackTextures(this);
        setProgress(1, '出発準備OK！');
        setTimeout(() => {
          document.getElementById('loading')?.remove();
          this.maybePlayOpening();
        }, 250);
      };
      if (!found.length) { finish(); return; }
      for (const [key, path] of found) this.load.image(key, path);
      this.load.on('progress', (v) => setProgress(0.55 + v * 0.4));
      this.load.once('complete', finish);
      this.load.start();
    })();
  }

  // オープニング動画があれば再生（スキップ可）。無ければそのままタイトルへ。
  maybePlayOpening() {
    const video = document.getElementById('opening-video');
    const skip = document.getElementById('skip-video');
    if (!this.registry.get('hasOpeningVideo') || !video) { this.scene.start('Title'); return; }
    video.src = OPENING_VIDEO;
    video.hidden = false; skip.hidden = false;
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      video.pause(); video.hidden = true; skip.hidden = true;
      video.removeAttribute('src');
      video.load();
      this.scene.start('Title');
    };
    video.onended = done;
    video.onerror = done;
    skip.onclick = done;
    video.play().catch(done);
  }
}
