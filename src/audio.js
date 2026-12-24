// 音まわり。素材ファイル（assets/audio/*.mp3）があればそちらを優先し、
// 無ければ Web Audio で生成する仮の音を鳴らす差し替え口。
// スマホの自動再生制限に対応し、最初のタップ／キー入力で有効化する。

class BusAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = localStorage.getItem('busdash-muted') === '1';
    this.engineOsc = null;
    this.engineGain = null;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmMode = null;
    this.fileBgm = {};      // { title: url, morning: url, day: url, evening: url }
    this.fileAudio = null;  // ファイルBGM再生用
    this.fileSe = {};       // { chime: url, ... } があれば効果音もファイル優先
    this.bgmWanted = null;  // 自動再生制限で保留中のBGM（最初の操作で再生開始）
    this.voiceFiles = {};   // { approach: { url, subtitle, speaker }, ... } voice-manifest.json 由来
    this.voiceAudio = null; // 再生中のアナウンス音声
    this.voicePriority = -1;
    this.pendingVoice = null; // 再生終了後に流す予約（ピタリ停車→乗車 など）
    this.voiceLog = [];     // 動作確認用（直近のアナウンス再生記録）
    this.lastSe = null;     // 動作確認用（直近にファイル再生した効果音）
  }

  // 最初のユーザー操作で呼ぶ
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        this.master.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    // 自動再生制限で保留されていたBGMを開始する
    if (this.bgmWanted) this.startBgm(this.bgmWanted);
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem('busdash-muted', m ? '1' : '0');
    if (this.master) this.master.gain.value = m ? 0 : 0.9;
    if (this.fileAudio) this.fileAudio.muted = m;
    if (this.voiceAudio) this.voiceAudio.muted = m;
  }
  toggleMuted() { this.setMuted(!this.muted); return this.muted; }

  tone(freq, dur, { type = 'sine', vol = 0.25, when = 0, slideTo = null } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  noise(dur, { vol = 0.3, when = 0, freq = 800 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
  }

  playFileSe(name) {
    const url = this.fileSe[name];
    if (!url || this.muted) return false;
    const a = new Audio(url); a.volume = 0.9; a.play().catch(() => {});
    this.lastSe = { name, url, at: Date.now() };
    return true;
  }

  // アナウンス音声。重ならないよう優先度で制御する。
  // priority: 3=ゴール/全員乗車/パトカー/衝突, 2=接近/ピタリ/乗車, 1=ブースト, 0=解説
  // opts.queue=true なら再生中の音声の終了後に流す（字幕は onStart で同期表示）。
  // 戻り値: 'played' | 'queued' | 'suppressed' | 'muted' | 'unavailable'
  playVoice(key, priority = 1, opts = {}) {
    const entry = this.voiceFiles[key];
    if (!entry) return 'unavailable';
    if (this.muted) { if (opts.onStart) opts.onStart(); return 'muted'; }
    const playing = this.voiceAudio && !this.voiceAudio.paused && !this.voiceAudio.ended;
    if (playing) {
      const canInterrupt = priority > this.voicePriority
        || (priority === this.voicePriority && priority >= 2);
      if (opts.queue && !canInterrupt) {
        this.pendingVoice = { key, priority, onStart: opts.onStart };
        return 'queued';
      }
      if (opts.queue && priority === this.voicePriority) {
        // 同優先度は割り込まず後ろに並べる（ピタリ停車→乗車）
        this.pendingVoice = { key, priority, onStart: opts.onStart };
        return 'queued';
      }
      if (!canInterrupt) return 'suppressed';
      this.pendingVoice = null;
      this.voiceAudio.pause();
    }
    this.startVoice(key, priority, opts.onStart);
    return 'played';
  }

  startVoice(key, priority, onStart) {
    const entry = this.voiceFiles[key];
    if (!entry) return;
    const a = new Audio(entry.url);
    a.volume = 0.95; a.muted = this.muted;
    this.voiceAudio = a;
    this.voicePriority = priority;
    this.voiceLog.push({ key, at: Date.now() });
    if (this.voiceLog.length > 50) this.voiceLog.shift();
    if (this.fileAudio) this.fileAudio.volume = 0.22; // アナウンス中はBGMを下げる
    const finish = () => {
      if (this.voiceAudio !== a) return;
      this.voiceAudio = null;
      this.voicePriority = -1;
      if (this.fileAudio) this.fileAudio.volume = 0.55;
      const pending = this.pendingVoice;
      this.pendingVoice = null;
      if (pending) this.startVoice(pending.key, pending.priority, pending.onStart);
    };
    a.onended = finish;
    a.onerror = finish;
    a.play()
      .then(() => { if (onStart) onStart(); })
      .catch(() => { if (onStart) onStart(); finish(); });
  }

  click()    { if (!this.playFileSe('click')) this.tone(880, 0.08, { type: 'triangle', vol: 0.18 }); }
  chime()    { if (this.playFileSe('chime')) return; [659, 523, 659, 784].forEach((f, i) => this.tone(f, 0.35, { type: 'sine', vol: 0.3, when: i * 0.16 })); }
  pickup()   { if (this.playFileSe('pickup')) return; [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', vol: 0.28, when: i * 0.07 })); }
  cheer()    { if (this.playFileSe('cheer')) return; this.noise(0.7, { vol: 0.12, freq: 2500 }); [523, 659, 784].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.2, when: i * 0.09 })); }
  crash()    { if (this.playFileSe('crash')) return; this.noise(0.35, { vol: 0.45, freq: 500 }); this.tone(90, 0.35, { type: 'square', vol: 0.25, slideTo: 45 }); }
  boost()    { if (this.playFileSe('boost')) return; this.tone(300, 0.55, { type: 'sawtooth', vol: 0.16, slideTo: 1400 }); this.noise(0.5, { vol: 0.1, freq: 3000 }); }
  siren()    { if (this.playFileSe('siren')) return; for (let i = 0; i < 4; i++) { this.tone(770, 0.22, { type: 'triangle', vol: 0.2, when: i * 0.44 }); this.tone(960, 0.22, { type: 'triangle', vol: 0.2, when: i * 0.44 + 0.22 }); } }
  warn()     { this.tone(1175, 0.14, { type: 'square', vol: 0.16 }); this.tone(1175, 0.14, { type: 'square', vol: 0.16, when: 0.2 }); }
  countBeep(final) { this.tone(final ? 1047 : 587, final ? 0.5 : 0.18, { type: 'square', vol: 0.22 }); }
  fanfare()  {
    if (this.playFileSe('fanfare')) return;
    [523, 523, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, i === 5 ? 0.9 : 0.22, { type: 'triangle', vol: 0.3, when: i * 0.16 }));
    [262, 330, 392, 523].forEach((f) => this.tone(f, 1.0, { type: 'sine', vol: 0.16, when: 0.8 }));
  }

  // エンジン音（速度で音程が変わるループ）
  startEngine() {
    if (!this.ctx || this.engineOsc) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(f).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }
  setEngine(ratio, boosting) {
    if (!this.engineOsc) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(55 + ratio * 165 + (boosting ? 40 : 0), t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.035 + ratio * 0.05, t, 0.1);
  }
  stopEngine() {
    if (this.engineOsc) { try { this.engineOsc.stop(); } catch (e) {} this.engineOsc = null; this.engineGain = null; }
  }

  // BGM：ファイルがあればファイル、無ければ簡易シーケンサ。
  // 最初のタップ／キー入力前は自動再生制限で保留し、unlock() で開始する。
  startBgm(mode) {
    this.bgmWanted = mode;
    if (this.bgmMode === mode) {
      if (this.fileAudio) {
        if (this.fileAudio.paused) this.fileAudio.play().catch(() => {});
        return;
      }
      if (this.bgmTimer) return;
      if (!this.ctx) return; // シーケンサ保留中。unlock() で再試行する
    }
    this.stopBgm(false);
    this.bgmMode = mode;
    const url = this.fileBgm[mode];
    if (url) {
      this.fileAudio = new Audio(url);
      this.fileAudio.loop = true; this.fileAudio.volume = 0.55; this.fileAudio.muted = this.muted;
      this.fileAudio.play().catch(() => {});
      return;
    }
    if (!this.ctx) return;
    const conf = {
      title:   { bpm: 112, base: 262, scale: [0, 4, 7, 12, 7, 4], wave: 'triangle' },
      morning: { bpm: 132, base: 294, scale: [0, 4, 7, 12, 11, 7, 4, 7], wave: 'triangle' },
      day:     { bpm: 144, base: 330, scale: [0, 4, 7, 12, 7, 12, 16, 12], wave: 'square' },
      evening: { bpm: 96,  base: 247, scale: [0, 3, 7, 12, 10, 7, 3, 7], wave: 'sine' },
    }[mode] || { bpm: 120, base: 262, scale: [0, 4, 7, 12], wave: 'triangle' };
    const stepDur = 60 / conf.bpm / 2;
    this.bgmStep = 0;
    const tick = () => {
      if (!this.ctx) return;
      const s = this.bgmStep++;
      const note = conf.scale[s % conf.scale.length];
      this.tone(conf.base * Math.pow(2, note / 12), stepDur * 0.95, { type: conf.wave, vol: 0.07 });
      if (s % 4 === 0) this.tone(conf.base / 2, stepDur * 3.5, { type: 'sine', vol: 0.11 });
      if (s % 2 === 1) this.noise(0.03, { vol: 0.015, freq: 6000 });
    };
    tick();
    this.bgmTimer = setInterval(tick, stepDur * 1000);
  }
  stopBgm(clearWanted = true) {
    if (this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer = null; }
    if (this.fileAudio) { this.fileAudio.pause(); this.fileAudio = null; }
    this.bgmMode = null;
    if (clearWanted) this.bgmWanted = null;
  }

  // 動作確認用：現在の音まわりの状態
  debugState() {
    return {
      muted: this.muted,
      ctxState: this.ctx ? this.ctx.state : null,
      bgmMode: this.bgmMode, bgmWanted: this.bgmWanted,
      bgmFile: this.fileAudio ? this.fileAudio.src.split('/').pop() : null,
      bgmPaused: this.fileAudio ? this.fileAudio.paused : null,
      bgmTime: this.fileAudio ? +this.fileAudio.currentTime.toFixed(2) : null,
      bgmLoop: this.fileAudio ? this.fileAudio.loop : null,
      voiceKeys: Object.keys(this.voiceFiles),
      voicePlaying: this.voiceAudio && !this.voiceAudio.paused
        ? this.voiceAudio.src.split('/').pop() : null,
      voiceLog: this.voiceLog.map((v) => v.key),
      lastSe: this.lastSe ? this.lastSe.name : null,
      fileSeKeys: Object.keys(this.fileSe),
      fileBgmKeys: Object.keys(this.fileBgm),
    };
  }
}

export const busAudio = new BusAudio();
