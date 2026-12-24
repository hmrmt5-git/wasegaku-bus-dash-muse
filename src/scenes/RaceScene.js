import { W, H, SKY, text, formatTime, hasRealImage } from '../ui.js';
import { busAudio } from '../audio.js';
import { STUDENT_KEYS, ITEM_IMAGE_KEYS } from '../textures.js';
import { SPEED_OPTIONS, loadSpeedKey, saveSpeedKey, speedFactor, speedLabel } from '../settings.js';

// レース本体：疑似3D道路を routes.json 駆動で生成する。
// 交通ルール（信号・制限速度・衝突）はバスも他の車も等しく適用する。

const SEG = 200;            // 1セグメントの長さ（世界単位）
const ROAD_W = 2100;        // 道路の半分の幅
const CAM_H = 1150;
const CAM_DEPTH = 0.84;
const PLAYER_Z = CAM_H * CAM_DEPTH;
const DRAW_DIST = 110;      // 描画するセグメント数
const MAX_SPEED = SEG * 55; // セグメント55個/秒
const CENTRIFUGAL = 0.31;

// 区間ごとの沿道素材。建物・商店・住宅・木々を両側に密に置き、殺風景な平原を作らない。
const SCENERY_SPRITES = {
  city: ['building', 'shop', 'house', 'building', 'shop', 'tree', 'house'],
  bypass: ['tree', 'building', 'shop', 'house', 'pine-tree', 'shed'],
  airport: ['building', 'tree', 'shed', 'shop', 'pine-tree', 'house'],
  river: ['house', 'tree', 'machiya', 'shed', 'pine-tree', 'house'],
  rail: ['house', 'shop', 'tree', 'machiya', 'house', 'pine-tree'],
  oldtown: ['machiya', 'machiya', 'shop', 'house', 'machiya', 'tree'],
  hill: ['tree', 'pine-tree', 'house', 'tree', 'shed', 'pine-tree'],
  field: ['house', 'shed', 'tree', 'house', 'pine-tree', 'shop'],
  farm: ['shed', 'house', 'tree', 'shed', 'pine-tree', 'house'],
  forest: ['tree', 'pine-tree', 'tree', 'pine-tree', 'house'],
  park: ['tree', 'pine-tree', 'tree', 'house'],
};
// 遠景レイヤー（奥に大きく置く建物・木々）
const FAR_SPRITES = {
  city: ['building', 'building', 'house'], bypass: ['building', 'tree', 'house'],
  airport: ['building', 'building', 'tree'], river: ['house', 'tree', 'machiya'],
  rail: ['house', 'building', 'tree'], oldtown: ['machiya', 'house', 'tree'],
  hill: ['tree', 'pine-tree', 'house'], field: ['house', 'tree', 'shed'],
  farm: ['shed', 'house', 'tree'], forest: ['pine-tree', 'tree', 'pine-tree'],
  park: ['tree', 'pine-tree', 'tree'],
};
const WORLD_W = { tree: 900, 'pine-tree': 950, house: 1550, machiya: 1650, shop: 1750,
  building: 1800, shed: 1400, station: 2600, michinoeki: 2800, torii: 1700,
  'utility-pole': 520, streetlight: 480, 'bus-stop-sign': 420,
  'speed-sign': 460, 'direction-sign': 760, 'stop-sign': 440, 'crossing-sign': 440,
  'traffic-red': 620, 'traffic-yellow': 620, 'traffic-green': 620,
  'student-wave': 480, 'student-wave2': 480, 'student-wave3': 480, 'student-wave4': 480,
  'landmark-board': 1900, train: 5200, school: 5200 };
// 決定的な疑似乱数（同じコースは毎回同じ風景になる）
const hash01 = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const ITEM_EMOJI = { '成田うなぎ': '🍱', '富里スイカ': '🍉', '香取さつまいも': '🍠', '多古米おにぎり': '🍙', '八街落花生': '🥜' };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const overlap = (x1, w1, x2, w2) => Math.abs(x1 - x2) < (w1 + w2) / 2;

export class RaceScene extends Phaser.Scene {
  constructor() { super('Race'); }

  create() {
    this.cfg = this.registry.get('raceConfig');
    const routes = this.registry.get('routes') || [];
    this.route = routes.find((r) => r.id === this.cfg.routeId) || routes[0];
    this.mode = this.cfg.mode;
    this.speedKey = this.cfg.speedKey || loadSpeedKey();
    this.speedFactor = this.cfg.speedFactor || speedFactor(this.speedKey);
    this.diff = { easy: { traffic: 6, oncoming: 3, speed: 0.85 },
                  normal: { traffic: 10, oncoming: 5, speed: 1.0 },
                  hard: { traffic: 15, oncoming: 8, speed: 1.08 } }[this.cfg.difficulty];
    if (this.mode === 'morning') this.diff.traffic = Math.round(this.diff.traffic * 1.3);

    this.buildCourse();
    this.resetState();
    this.buildDisplay();
    this.buildInput();
    this.buildHud();
    this.updateHud(0); // カウントダウン中もHUDを表示する

    busAudio.unlock();
    busAudio.startBgm(this.mode);
    busAudio.startEngine();
    this.announce(this.cfg.reverse ? '下校便、出発！ 駅まで安全運転で！' : '登校便、出発！ 始業チャイムに間に合わせよう！');
    this.countdown = 3.2;
    this.lastCount = 4;
  }

  // ---------- コース生成 ----------
  buildCourse() {
    const r = this.route, rev = this.cfg.reverse;
    this.totalSeg = Math.round(r.distanceKm * 130);
    const sections = (rev
      ? [...r.sections].reverse().map((s) => ({ ...s, from: 1 - s.to, to: 1 - s.from, curve: -s.curve }))
      : r.sections);
    const stopsSrc = rev ? [...r.stops].reverse() : r.stops;
    this.stops = stopsSrc.map((s) => ({
      name: s.name,
      at: rev ? 1 - s.at : s.at,
      students: s.students || 0,
      goal: !!s.goal === !rev ? !!s.goal : false,
      landmark: !!s.landmark,
      done: false, missed: false,
    }));
    // 到着地点は最後の停留所（往路=学校、復路=出発駅）
    this.stops[this.stops.length - 1].goal = true;
    this.stops.forEach((s) => { s.seg = Math.round(s.at * (this.totalSeg - 40)); });
    this.totalStudents = this.stops.reduce((a, s) => a + (s.goal ? 0 : s.students), 0);
    this.items = r.items.map((it) => ({
      name: it.name, seg: Math.round((rev ? 1 - it.at : it.at) * (this.totalSeg - 40)),
      offset: -0.45, taken: false,
    }));

    this.segments = [];
    let y = 0;
    for (let n = 0; n < this.totalSeg; n++) {
      const frac = n / this.totalSeg;
      const sec = sections.find((s) => frac >= s.from && frac < s.to) || sections[sections.length - 1];
      const phase = clamp((frac - sec.from) / Math.max(0.001, sec.to - sec.from), 0, 1);
      const curve = sec.curve * Math.sin(phase * Math.PI * 2);
      const dy = sec.hill * 26 * Math.sin(phase * Math.PI * 2 + sec.from * 9);
      const seg = {
        index: n, curve, y1: y, y2: y + dy, scenery: sec.scenery,
        speedLimit: sec.speedLimit, sprites: [], alt: Math.floor(n / 3) % 2 === 0,
        intersection: false, stopRef: null, screen: null,
      };
      y += dy;
      // 沿道の景色（両側・密に）。川と線路のある左側は建物を置かず、川面・線路を見せる（右上はガイドカード）。
      if (n > 8) {
        const keys = SCENERY_SPRITES[sec.scenery] || ['tree'];
        const farKeys = FAR_SPRITES[sec.scenery] || ['tree'];
        const riverRailLeft = sec.scenery === 'river' || sec.scenery === 'rail';
        for (const side of [-1, 1]) {
          if (side < 0 && riverRailLeft) continue;
          const r = hash01(n * 3 + (side > 0 ? 101 : 7));
          if (n % 4 === (side > 0 ? 2 : 0) && r > 0.12) {
            const key = keys[Math.floor(hash01(n * 13 + side * 7) * keys.length) % keys.length];
            seg.sprites.push({ key, offset: side * (1.88 + hash01(n * 17 + side) * 0.8) });
          }
          if (n % 9 === (side > 0 ? 5 : 1)) {
            const key = farKeys[Math.floor(hash01(n * 19 + side * 3) * farKeys.length) % farKeys.length];
            seg.sprites.push({ key, offset: side * (3.1 + hash01(n * 23 + side) * 1.1), far: true });
          }
        }
        // 電柱（左側中心）と街路灯（市街地）
        if (n % 22 === 6) seg.sprites.push({ key: 'utility-pole', offset: riverRailLeft ? 1.42 : -1.42 });
        if ((sec.scenery === 'city' || sec.scenery === 'oldtown') && n % 30 === 12) {
          seg.sprites.push({ key: 'streetlight', offset: 1.42 });
        }
        if ((sec.scenery === 'rail' || sec.scenery === 'river') && n % 520 === 240) {
          seg.sprites.push({ key: 'crossing-sign', offset: -1.4 });
        }
      }
      // 制限速度標識（定期的に左側）
      if (n % 300 === 30) seg.sprites.push({ key: 'speed-sign', offset: (sec.scenery === 'river' || sec.scenery === 'rail') ? 1.38 : -1.38, label: String(sec.speedLimit) });
      this.segments.push(seg);
    }
    // 交差点（信号つき・両側に信号機）。バス停の近くには置かない
    this.intersections = [];
    for (let n = 430; n < this.totalSeg - 300; n += 430) {
      if (this.stops.some((s) => Math.abs(s.seg - n) < 90)) continue;
      const seg = this.segments[n];
      seg.intersection = true;
      seg.lightOffset = (n % 7) * 1.7;
      seg.sprites.push({ key: 'traffic-green', offset: 1.48, trafficLight: true });
      seg.sprites.push({ key: 'traffic-green', offset: -1.48, trafficLight: true });
      // 交差点の手前に一時停止標識と方向案内標識
      const before = this.segments[n - 26];
      if (before) before.sprites.push({ key: 'stop-sign', offset: -1.4 });
      const ahead = this.stops.find((st) => st.seg > n);
      const dirSeg = this.segments[n - 60];
      if (dirSeg && ahead) {
        dirSeg.sprites.push({ key: 'direction-sign', offset: 1.85,
          label: `➡ ${ahead.name.replace('わせがく高校 ', '')}` });
      }
      this.intersections.push(seg);
    }
    // 駅舎・ランドマーク（コースごとに該当するもの）
    const putAt = (frac, key, offset, label) => {
      const seg = this.segments[clamp(Math.round(frac * (this.totalSeg - 40)), 0, this.totalSeg - 1)];
      if (seg) seg.sprites.push({ key, offset, label: label || null });
    };
    for (const stop of this.stops) {
      if (!stop.goal && stop.seg > 30) {
        const seg = this.segments[Math.max(0, stop.seg - 22)];
        if (seg) seg.sprites.push({ key: 'station', offset: 2.75, label: stop.name });
      }
    }
    if (r.id === 'narita') {
      putAt(rev ? 0.34 : 0.66, 'building', 3.0, '航空科学博物館');
      putAt(rev ? 0.55 : 0.45, 'shop', -2.4, '成田のうなぎ屋');
    } else if (r.id === 'sawara') {
      putAt(rev ? 0.42 : 0.58, 'torii', -2.5, '香取神宮');
      putAt(rev ? 0.30 : 0.70, 'machiya', 2.4, '佐原の町並み');
    } else if (r.id === 'yokaichiba') {
      putAt(rev ? 0.18 : 0.82, 'michinoeki', 2.7, '道の駅 多古あじさい館');
    } else if (r.id === 'togane') {
      putAt(rev ? 0.24 : 0.76, 'torii', 2.6, '三里塚記念公園');
      putAt(rev ? 0.55 : 0.45, 'shed', -2.3, '八街の落花生畑');
    }
    // バス停（標識・生徒・停車ゾーン）。生徒はα/β・男女4種を混ぜる
    this.stops.forEach((stop, stopIdx) => {
      if (stop.seg <= 5) { stop.done = true; return; }
      const seg = this.segments[stop.seg];
      seg.sprites.push({ key: 'bus-stop-sign', offset: -1.5, label: stop.name });
      for (let i = 0; i < stop.students; i++) {
        seg.sprites.push({ key: STUDENT_KEYS[(stopIdx + i) % STUDENT_KEYS.length],
          offset: -1.62 - i * 0.24, stopRef: stop });
      }
      if (stop.landmark) {
        this.segments[Math.max(0, stop.seg - 14)].sprites.push(
          { key: 'landmark-board', offset: 2.1, label: stop.name });
      }
      for (let n = stop.seg - 7; n <= stop.seg + 7; n++) {
        if (this.segments[n]) this.segments[n].stopRef = stop;
      }
    });
    // ゴール校舎（往路）／駅前（復路は看板のみ）。実素材の校舎には看板文字があるので重ねない
    const goalSeg = this.segments[this.totalSeg - 46];
    if (!rev) goalSeg.sprites.push({ key: 'school', offset: 2.6,
      label: hasRealImage(this, 'school') ? null : 'WG wasegaku high school' });
    else goalSeg.sprites.push({ key: 'landmark-board', offset: 2.1, label: this.stops[this.stops.length - 1].name });
  }

  resetState() {
    this.position = 0;
    this.playerX = -0.45;
    this.speed = 0;
    this.steerVis = 0;
    this.timeSec = 0;
    this.score = 0;
    this.safety = 100;
    this.passengers = 0;
    this.boost = 35;
    this.boosting = false;
    this.boarding = null;       // { stop, t }
    this.invuln = 0;
    this.speedingT = 0;
    this.penaltyCooldown = 0;
    this.policeT = 0;
    this.brakeHoldT = 0;
    this.finished = false;
    this.paused = false;
    this.skyOffset = 0;
    this.hillOffset = 0;
    this.shake = 0;
    this.cars = [];
    for (let i = 0; i < this.diff.traffic; i++) this.spawnCar(false, 60 + i * 55);
    for (let i = 0; i < this.diff.oncoming; i++) this.spawnCar(true, 140 + i * 130);
    this.trainZ = 900 * SEG;
    this.planeT = 0;
    this.limit = this.segments[0] ? this.segments[0].speedLimit : 60;
    this.commentTimer = 20 + Math.random() * 10; // 解説コメントの間隔
    this.lastPenaltyAt = -999;
    this.boostVoiceAt = -999;
    this.boardingVoicePending = false;
  }

  spawnCar(oncoming, aheadSeg) {
    const playerSeg = Math.floor(this.position / SEG);
    const keys = ['car-red', 'car-blue', 'car-white']; // 同方向＝後ろ姿
    const frontKeys = ['car-red-front', 'car-blue-front', 'car-white-front']; // 対向＝正面
    const sports = !oncoming && Math.random() < 0.14;
    this.cars.push({
      oncoming, sports,
      z: (playerSeg + aheadSeg + Math.random() * 60) * SEG,
      offset: oncoming ? 0.52 : -0.45,
      speed: MAX_SPEED * (sports ? 0.72 : 0.3 + Math.random() * 0.22),
      key: oncoming ? frontKeys[(Math.random() * 3) | 0] : (sports ? 'sports-car' : keys[(Math.random() * 3) | 0]),
      w: 0.52, caught: false,
    });
  }

  // ---------- 表示 ----------
  buildDisplay() {
    this.worldG = this.add.graphics().setDepth(0);
    this.spritePool = [];
    for (let i = 0; i < 300; i++) {
      const img = this.add.image(-500, -500, 'tree').setOrigin(0.5, 1).setDepth(10).setVisible(false);
      this.spritePool.push(img);
    }
    this.labelPool = [];
    for (let i = 0; i < 20; i++) {
      const t = this.add.text(-500, -500, '', {
        fontFamily: 'sans-serif', fontSize: '16px', fontStyle: 'bold', color: '#0b3d2e',
        backgroundColor: 'rgba(255,255,255,0.92)', padding: { x: 8, y: 3 },
      }).setOrigin(0.5, 1).setDepth(60).setVisible(false);
      this.labelPool.push(t);
    }
    this.planeImg = this.add.image(-400, 110, 'plane').setDisplaySize(340, 104).setDepth(5)
      .setVisible(this.route.special === 'plane');
    // 実素材の飛行機は機首が左向き。左→右へ飛ぶので左右反転して機首を進行方向へ。
    // （仮描画は機首が右向きなので反転しない）
    if (hasRealImage(this, 'plane')) this.planeImg.setFlipX(true);
    this.busImg = this.add.image(W / 2, H - 8, 'bus-rear').setOrigin(0.5, 1).setDepth(50);
    this.busImg.setDisplaySize(252, 277);
    // 実素材のバスには車体文字があるので、仮描画のときだけラベルを重ねる
    this.busLabel = text(this, W / 2, H - 150, 'わせがく高等学校 WG', 17, '#00582e', { stroke: '#ffffff', strokeThickness: 4 })
      .setDepth(51).setVisible(!hasRealImage(this, 'bus-rear'));
    this.fxG = this.add.graphics().setDepth(49);
    this.policeImg = this.add.image(W - 150, H - 6, 'police-car').setOrigin(0.5, 1)
      .setDisplaySize(190, 161).setDepth(52).setVisible(false);
  }

  buildInput() {
    this.keys = this.input.keyboard.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D,SPACE,ENTER');
    this.input.addPointer(3);
    this.touch = { left: false, right: false, accel: false, brake: false, boost: false };
    this.isTouch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    this.controlBtns = {};
    // ハンドル（左下・大きな丸ボタン）／アクセル・ブレーキ（右下・ペダル型）
    // スマホでもPC（マウス）でも押せて、キーボード操作でも光って分かる。
    const mkRound = (x, y, r, main, sub, keyName, color) => {
      const c = this.add.container(x, y).setDepth(90);
      const g = this.add.graphics();
      const draw = (pressed) => {
        g.clear();
        g.fillStyle(0x000000, 0.35); g.fillCircle(0, 5, r);
        g.fillStyle(color, pressed ? 0.98 : 0.62); g.fillCircle(0, 0, r);
        g.lineStyle(pressed ? 6 : 4, pressed ? 0xffe600 : 0xffffff, 0.95); g.strokeCircle(0, 0, r);
        g.lineStyle(3, 0xffffff, 0.35); g.strokeCircle(0, 0, r * 0.68);
      };
      draw(false);
      const t1 = this.add.text(0, -14, main, { fontSize: '34px', fontStyle: 'bold', color: '#ffffff', fontFamily: 'sans-serif' }).setOrigin(0.5);
      const t2 = this.add.text(0, 20, sub, { fontSize: '15px', fontStyle: 'bold', color: '#ffffff', fontFamily: 'sans-serif' }).setOrigin(0.5);
      c.add([g, t1, t2]);
      c.setSize(r * 2 + 12, r * 2 + 12).setInteractive({ useHandCursor: true });
      c.on('pointerdown', () => { this.touch[keyName] = true; busAudio.unlock(); });
      c.on('pointerup', () => { this.touch[keyName] = false; });
      c.on('pointerout', () => { this.touch[keyName] = false; });
      c.redraw = draw;
      this.controlBtns[keyName] = c;
      return c;
    };
    const mkPedal = (x, y, w, h, main, sub, keyName, color) => {
      const c = this.add.container(x, y).setDepth(90);
      const g = this.add.graphics();
      const draw = (pressed) => {
        g.clear();
        g.fillStyle(0x000000, 0.35); g.fillRoundedRect(-w / 2, -h / 2 + 5, w, h, 20);
        g.fillStyle(color, pressed ? 0.98 : 0.66); g.fillRoundedRect(-w / 2, -h / 2, w, h, 20);
        g.lineStyle(pressed ? 6 : 4, pressed ? 0xffe600 : 0xffffff, 0.95);
        g.strokeRoundedRect(-w / 2, -h / 2, w, h, 20);
        // ペダルの滑り止め溝
        g.lineStyle(3, 0xffffff, 0.35);
        for (let i = -1; i <= 1; i++) g.lineBetween(-w / 2 + 12, i * 18 - 14, w / 2 - 12, i * 18 - 14);
      };
      draw(false);
      const t1 = this.add.text(0, 12, main, { fontSize: '21px', fontStyle: 'bold', color: '#ffffff', fontFamily: 'sans-serif' }).setOrigin(0.5);
      const t2 = this.add.text(0, 36, sub, { fontSize: '14px', fontStyle: 'bold', color: '#ffffff', fontFamily: 'sans-serif' }).setOrigin(0.5);
      c.add([g, t1, t2]);
      c.setSize(w + 10, h + 10).setInteractive({ useHandCursor: true });
      c.on('pointerdown', () => { this.touch[keyName] = true; busAudio.unlock(); });
      c.on('pointerup', () => { this.touch[keyName] = false; });
      c.on('pointerout', () => { this.touch[keyName] = false; });
      c.redraw = draw;
      this.controlBtns[keyName] = c;
      return c;
    };
    mkRound(74, H - 78, 56, '◀', 'ハンドル', 'left', 0x1c4e80);
    mkRound(206, H - 78, 56, '▶', 'ハンドル', 'right', 0x1c4e80);
    mkPedal(W - 216, H - 78, 104, 118, 'ブレーキ', this.isTouch ? '▼ 長押しでバック' : '▼ / S', 'brake', 0xb02318);
    mkPedal(W - 88, H - 78, 104, 118, 'アクセル', this.isTouch ? '▲ すすむ' : '▲ / W', 'accel', 0x0d7a3e);
    mkRound(W - 352, H - 62, 40, '⚡', 'ブースト', 'boost', 0xd97a06);
    // PC向けキー案内（常時表示・小さく）
    if (!this.isTouch) {
      text(this, W / 2, H - 18, 'PC操作： ←→ ハンドル ／ ↑ アクセル ／ ↓ ブレーキ（長押しでバック） ／ Space ブースト ／ Esc 一時停止',
        15, '#ffffff', { stroke: '#0b3d2e', strokeThickness: 4 }).setDepth(89);
    }
    this.controlState = {};
  }

  // 押しているボタン（タッチ／マウス／キーボード）を光らせる
  refreshControls() {
    if (!this.controlBtns) return;
    const k = this.keys, t = this.touch;
    const state = {
      left: k.LEFT.isDown || k.A.isDown || t.left,
      right: k.RIGHT.isDown || k.D.isDown || t.right,
      accel: k.UP.isDown || k.W.isDown || t.accel,
      brake: k.DOWN.isDown || k.S.isDown || t.brake,
      boost: k.SPACE.isDown || k.ENTER.isDown || t.boost,
    };
    for (const [name, pressed] of Object.entries(state)) {
      if (this.controlState[name] !== pressed) {
        this.controlState[name] = pressed;
        const btn = this.controlBtns[name];
        if (btn) { btn.redraw(pressed); btn.setScale(pressed ? 0.94 : 1); }
      }
    }
  }

  buildHud() {
    const bar = this.add.graphics().setDepth(80);
    bar.fillStyle(0x0b3d2e, 0.72); bar.fillRoundedRect(8, 8, W - 16, 54, 14);
    this.hudNext = text(this, 168, 35, '', 19, '#ffffff', { originX: 0 }).setDepth(81);
    this.hudPass = text(this, 612, 35, '', 20, '#ffe600').setDepth(81);
    this.hudSpeed = text(this, 760, 35, '', 26, '#ffffff').setDepth(81);
    this.hudLimit = text(this, 872, 35, '', 18, '#ffb3b3').setDepth(81);
    // ブーストゲージ
    this.boostG = this.add.graphics().setDepth(81);
    // ガイドカード
    this.guideG = this.add.graphics().setDepth(82);
    this.guideText = text(this, 24, 218, '', 18, '#0b3d2e', { originX: 0, originY: 0, align: 'left', lineSpacing: 5 }).setDepth(83);
    // 実況字幕（アナウンス音声と同期表示。背景付きで読みやすく）
    this.announceText = text(this, W / 2, 118, '', 23, '#ffffff',
      { stroke: '#0b3d2e', strokeThickness: 6 }).setDepth(84).setAlpha(0);
    this.announceText.setBackgroundColor('rgba(11,61,46,0.78)');
    this.announceText.setPadding(14, 6, 14, 6);
    // ポップアップ
    this.popupText = text(this, W / 2, 196, '', 38, '#ffe600',
      { stroke: '#0b3d2e', strokeThickness: 8 }).setDepth(85).setAlpha(0);
    // カウントダウン
    this.countText = text(this, W / 2, H / 2 - 60, '', 110, '#ffffff',
      { stroke: '#008c44', strokeThickness: 14 }).setDepth(86);
    // 一時停止
    const pause = text(this, W - 96, 88, '⏸', 30, '#ffffff', { stroke: '#0b3d2e', strokeThickness: 5 })
      .setDepth(87).setInteractive({ useHandCursor: true });
    pause.on('pointerdown', () => this.togglePause());
    this.input.keyboard.on('keydown-ESC', () => this.togglePause());
    this.input.keyboard.on('keydown-P', () => this.togglePause());
    this.pauseText = text(this, W / 2, H / 2 - 118, '一時停止中', 38, '#ffffff',
      { stroke: '#0b3d2e', strokeThickness: 8 }).setDepth(88).setVisible(false);
    // 一時停止中のスピード調整パネル
    this.pausePanel = this.add.container(0, 0).setDepth(88).setVisible(false);
    const pg = this.add.graphics();
    pg.fillStyle(0x0b3d2e, 0.82); pg.fillRoundedRect(W / 2 - 320, H / 2 - 92, 640, 224, 24);
    pg.lineStyle(4, 0xffffff, 0.9); pg.strokeRoundedRect(W / 2 - 320, H / 2 - 92, 640, 224, 24);
    this.pausePanel.add(pg);
    const pLabel = text(this, W / 2, H / 2 - 58, 'ゲーム速度（スピード調整）', 24, '#ffffff');
    this.pausePanel.add(pLabel);
    this.pauseSpeedBtns = SPEED_OPTIONS.map(([key, lbl], i) => {
      const b = this.makeSpeedButton(W / 2 - 200 + i * 200, H / 2 + 2, lbl, () => this.setSpeed(key));
      this.pausePanel.add(b);
      return b;
    });
    const resume = this.makeSpeedButton(W / 2, H / 2 + 78, '▶ 再開する（Esc）', () => this.togglePause(), 300);
    this.pausePanel.add(resume);
    this.refreshPauseSpeed();
  }

  makeSpeedButton(x, y, label, onClick, w = 184) {
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    const draw = (sel) => {
      g.clear();
      g.fillStyle(sel ? 0xf58220 : 0x5a7d6a, 1); g.fillRoundedRect(-w / 2, -27, w, 54, 16);
      g.lineStyle(sel ? 6 : 3, sel ? 0xffe600 : 0xffffff, 1);
      g.strokeRoundedRect(-w / 2, -27, w, 54, 16);
    };
    draw(false);
    c.add([g, this.add.text(0, 0, label, {
      fontSize: '22px', fontStyle: 'bold', color: '#ffffff', fontFamily: 'sans-serif',
    }).setOrigin(0.5)]);
    c.setSize(w, 54).setInteractive({ useHandCursor: true });
    c.on('pointerup', () => { busAudio.unlock(); busAudio.click(); onClick(); });
    c.redraw = draw;
    return c;
  }

  setSpeed(key) {
    this.speedKey = key;
    this.speedFactor = speedFactor(key);
    if (this.cfg) { this.cfg.speedKey = key; this.cfg.speedFactor = this.speedFactor; }
    saveSpeedKey(key);
    this.refreshPauseSpeed();
    this.announce(`ゲーム速度：${speedLabel(key)}`);
  }

  refreshPauseSpeed() {
    if (!this.pauseSpeedBtns) return;
    this.pauseSpeedBtns.forEach((b, i) => b.redraw(SPEED_OPTIONS[i][0] === this.speedKey));
  }

  togglePause() {
    if (this.finished) return;
    this.paused = !this.paused;
    this.pauseText.setVisible(this.paused);
    if (this.pausePanel) this.pausePanel.setVisible(this.paused);
    if (this.paused) { busAudio.setEngine(0, false); this.refreshPauseSpeed(); }
  }

  announce(msg) {
    this.announceText.setText(`🎙 ${msg}`);
    this.tweens.killTweensOf(this.announceText);
    this.announceText.setAlpha(1);
    this.tweens.add({ targets: this.announceText, alpha: 0, delay: 3400, duration: 600 });
  }

  // アナウンス音声＋字幕。字幕文は voice-manifest.json の subtitle を使う。
  // 音声が無い／再生できない場合は fallback の字幕だけ表示する。
  // 他の音声の再生中で抑制された場合は字幕も出さない（音と字幕のずれ防止）。
  announceVoice(key, fallback, priority = 1, opts = {}) {
    const entry = busAudio.voiceFiles[key];
    const subtitle = entry ? entry.subtitle : fallback;
    if (busAudio.muted && opts.queue) return 'muted-queued'; // 字幕の即時上書きを避ける
    const status = busAudio.playVoice(key, priority, {
      queue: opts.queue,
      onStart: () => { this.announce(subtitle); if (opts.onStart) opts.onStart(); },
    });
    if (status === 'unavailable') this.announce(fallback);
    return status;
  }

  popup(msg, color = '#ffe600') {
    this.popupText.setFontSize(msg.length > 14 ? 30 : 38);
    this.popupText.setText(msg).setColor(color).setAlpha(1).setScale(0.7);
    this.tweens.killTweensOf(this.popupText);
    this.tweens.add({ targets: this.popupText, scale: 1.05, duration: 180, ease: 'Back.Out' });
    this.tweens.add({ targets: this.popupText, alpha: 0, delay: 1500, duration: 500 });
  }

  penalty(points, safetyLoss, msg) {
    if (this.penaltyCooldown > 0) return;
    this.penaltyCooldown = 4;
    this.score = Math.max(0, this.score - points);
    this.safety = Math.max(0, this.safety - safetyLoss);
    this.policeT = 4;
    this.lastPenaltyAt = this.timeSec;
    busAudio.siren();
    this.popup(msg, '#ff6b6b');
    this.announceVoice('police', 'あっと、パトカーに捕まってしまった！ 安全運転でいこう', 3);
  }

  lightState(seg) {
    const t = (this.timeSec + (seg.lightOffset || 0)) % 12;
    return t < 6 ? 'green' : t < 8 ? 'yellow' : 'red';
  }

  nextStop() {
    return this.stops.find((s) => !s.done && !s.goal) || this.stops[this.stops.length - 1];
  }

  // ---------- 更新 ----------
  update(time, deltaMs) {
    const rawDt = Math.min(0.05, deltaMs / 1000);
    this.refreshControls();
    if (this.paused) return;
    // スピード調整：走行・交通・タイマーを一貫してゆっくり／はやくする
    const dt = this.countdown > 0 ? rawDt : rawDt * this.speedFactor;

    if (this.countdown > 0) {
      this.countdown -= dt;
      const c = Math.ceil(this.countdown);
      if (c !== this.lastCount && c >= 1) { this.lastCount = c; busAudio.countBeep(false); }
      this.countText.setText(this.countdown > 0.4 ? String(Math.max(1, c)) : 'GO!');
      if (this.countdown <= 0) {
        busAudio.countBeep(true);
        this.time.delayedCall(500, () => this.countText.setText(''));
      }
      this.render(dt);
      return;
    }
    if (this.finished) { this.render(dt); return; }

    this.timeSec += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.penaltyCooldown = Math.max(0, this.penaltyCooldown - dt);
    this.policeT = Math.max(0, this.policeT - dt);
    this.shake = Math.max(0, this.shake - dt * 2);

    const playerSegIdx = clamp(Math.floor((this.position + PLAYER_Z) / SEG), 0, this.totalSeg - 1);
    const playerSeg = this.segments[playerSegIdx];
    const speedPercent = this.speed / MAX_SPEED;
    const dx = dt * 2.1 * clamp(Math.abs(speedPercent), 0.12, 1);
    const rain = this.cfg.difficulty === 'hard';

    // 入力
    const k = this.keys, t = this.touch;
    const left = k.LEFT.isDown || k.A.isDown || t.left;
    const right = k.RIGHT.isDown || k.D.isDown || t.right;
    const accel = k.UP.isDown || k.W.isDown || t.accel;
    const brake = k.DOWN.isDown || k.S.isDown || t.brake;
    const boostKey = k.SPACE.isDown || k.ENTER.isDown || t.boost;

    this.steerVis += ((left ? -1 : right ? 1 : 0) - this.steerVis) * Math.min(1, dt * 8);
    if (!this.boarding) {
      const grip = rain ? 0.72 : 1;
      if (left) this.playerX -= dx * grip;
      if (right) this.playerX += dx * grip;
      this.playerX -= dx * speedPercent * playerSeg.curve * CENTRIFUGAL;
    }
    this.playerX = clamp(this.playerX, -2.1, 2.1);

    // ブースト
    this.boosting = boostKey && this.boost > 1 && this.speed > MAX_SPEED * 0.25 && !this.boarding;
    if (this.boosting) {
      this.boost = Math.max(0, this.boost - dt * 30);
      if (!this.wasBoosting) {
        busAudio.boost();
        if (this.timeSec - this.boostVoiceAt > 9) {
          this.boostVoiceAt = this.timeSec;
          this.announceVoice('boost', 'ブースト全開！', 1);
        }
      }
    } else if (Math.abs(this.playerX) < 0.85 && speedPercent > 0.3 && this.invuln <= 0) {
      this.boost = Math.min(100, this.boost + dt * 4.5); // 安全運転で溜まる
    }
    this.wasBoosting = this.boosting;

    // 速度
    const maxSpeed = MAX_SPEED * this.diff.speed * (this.boosting ? 1.42 : 1);
    if (this.boarding) {
      this.speed = 0;
    } else if (accel) {
      this.speed += MAX_SPEED * 0.34 * dt;
    } else if (brake) {
      if (this.speed > 0) { this.speed -= MAX_SPEED * 0.85 * dt; this.brakeHoldT = 0; }
      else {
        this.brakeHoldT += dt;
        if (this.brakeHoldT > 0.45) this.speed -= MAX_SPEED * 0.3 * dt; // 長押しでバック
      }
    } else {
      // アクセルもブレーキも無ければ自然に止まる（勝手にバックしない）
      if (this.speed > 0) this.speed = Math.max(0, this.speed - MAX_SPEED * 0.12 * dt);
      else if (this.speed < 0) this.speed = Math.min(0, this.speed + MAX_SPEED * 0.2 * dt);
      this.brakeHoldT = 0;
    }
    if (Math.abs(this.playerX) > 1 && this.speed > MAX_SPEED * 0.32) {
      this.speed -= MAX_SPEED * 0.55 * dt; // 路肩・草地で減速
      this.shake = Math.max(this.shake, 0.35);
    }
    this.speed = clamp(this.speed, -MAX_SPEED * 0.16, maxSpeed);

    const prevSegIdx = playerSegIdx;
    this.position = clamp(this.position + this.speed * dt, 0, (this.totalSeg - 30) * SEG);
    const newSegIdx = clamp(Math.floor((this.position + PLAYER_Z) / SEG), 0, this.totalSeg - 1);

    this.updateTraffic(dt, newSegIdx);
    this.checkCollisions(newSegIdx);
    this.checkSignals(prevSegIdx, newSegIdx);
    this.checkSpeeding(dt, playerSeg);
    this.checkItems(newSegIdx);
    this.checkStops(dt, newSegIdx);

    this.currentScenery = playerSeg.scenery;
    // 背景パララックス
    this.skyOffset += playerSeg.curve * speedPercent * dt * 0.6;
    this.hillOffset += playerSeg.curve * speedPercent * dt * 2.2;

    busAudio.setEngine(clamp(Math.abs(speedPercent), 0, 1.2), this.boosting);

    // 解説コメント（好走行時・摘発後の落ち着いた場面にランダム）
    this.commentTimer -= dt;
    if (this.commentTimer <= 0) {
      this.commentTimer = 22 + Math.random() * 14;
      if (!this.boarding && speedPercent > 0.3 && this.safety >= 88 && Math.random() < 0.75) {
        if (this.timeSec - this.lastPenaltyAt < 25) {
          this.announceVoice('comment-safe', '安全運転が一番大事ですね', 0);
        } else {
          this.announceVoice('comment-nice', 'いい走りです。この調子でいきましょう', 0);
        }
      }
    }

    // ゴール
    if (newSegIdx >= this.totalSeg - 42) this.finish();
    this.render(dt);
    this.updateHud(newSegIdx);
  }

  updateTraffic(dt, playerSegIdx) {
    for (const car of this.cars) {
      const carSegIdx = clamp(Math.floor(car.z / SEG), 0, this.totalSeg - 1);
      const carSeg = this.segments[carSegIdx];
      let target = car.speed;
      if (!car.oncoming) {
        // 信号で止まる（他の車もルールを守る）
        for (const inter of this.intersections) {
          const d = inter.index - carSegIdx;
          if (d > 0 && d < 14 && this.lightState(inter) === 'red') { target = 0; break; }
        }
        // 乗車中のバスに追突しない／すり抜けない
        const gap = (this.position + PLAYER_Z) - car.z;
        if (gap > 0 && gap < SEG * 7 && Math.abs(car.offset - this.playerX) < 0.7) {
          target = Math.min(target, Math.max(0, this.speed));
          if (this.boarding) target = 0;
        }
        // スポーツカーの速度超過はネズミ捕りに捕まる
        if (car.sports && !car.caught && carSegIdx > playerSegIdx && carSegIdx - playerSegIdx < 40
            && car.speed > MAX_SPEED * 0.6) {
          car.caught = true;
          car.speed = MAX_SPEED * 0.32;
          this.popup('スポーツカー、ネズミ捕りに捕まった！', '#aee2ff');
          this.announce('速い車もルールは同じ。安全運転がいちばん速い！');
        }
      }
      car.curSpeed = car.curSpeed == null ? car.speed : car.curSpeed + (target - car.curSpeed) * Math.min(1, dt * 2);
      car.z += (car.oncoming ? -car.curSpeed : car.curSpeed) * dt;
    }
    // 遠ざかった車を前方に再配置
    const playerZ = this.position + PLAYER_Z;
    for (const car of this.cars) {
      if (car.z < playerZ - SEG * 30 || car.z > playerZ + SEG * 420) {
        car.z = playerZ + SEG * (car.oncoming ? 260 + Math.random() * 160 : 150 + Math.random() * 220);
        car.caught = false;
        if (!car.oncoming) car.speed = MAX_SPEED * (car.sports ? 0.72 : 0.3 + Math.random() * 0.22);
      }
    }
    // 電車（線路の上だけを走る）
    if (this.route.special === 'train') {
      this.trainZ += MAX_SPEED * 0.62 * dt;
      if (this.trainZ < playerZ - SEG * 60 || this.trainZ > playerZ + SEG * 500) {
        this.trainZ = playerZ + SEG * 320;
      }
    }
    if (this.route.special === 'plane') this.planeT += dt;
  }

  checkCollisions(playerSegIdx) {
    if (this.invuln > 0 || this.boarding) return;
    const playerZ = this.position + PLAYER_Z;
    for (const car of this.cars) {
      if (Math.abs(car.z - playerZ) < SEG * 0.95 && overlap(this.playerX, 0.58, car.offset, car.w)) {
        this.invuln = 1.6;
        this.shake = 1;
        busAudio.crash();
        if (car.oncoming) {
          this.speed = 0;
          this.playerX += this.playerX < car.offset ? -0.45 : 0.45;
          this.popup('⚠ 正面衝突！', '#ff6b6b');
          this.safety = Math.max(0, this.safety - 18);
          this.score = Math.max(0, this.score - 500);
          this.policeT = 4;
          this.lastPenaltyAt = this.timeSec;
          this.announceVoice('crash', '対向車と正面衝突！ 右側は対向車線、気をつけよう', 3);
        } else {
          this.speed = Math.min(this.speed, (car.curSpeed || 0) * 0.5);
          this.popup('追突！', '#ff6b6b');
          this.safety = Math.max(0, this.safety - 10);
          this.score = Math.max(0, this.score - 300);
          this.announceVoice('crash', '前の車に追突。車間距離をとろう', 3);
        }
        break;
      }
    }
  }

  checkSignals(prevSegIdx, newSegIdx) {
    if (newSegIdx <= prevSegIdx) return;
    for (const inter of this.intersections) {
      if (prevSegIdx < inter.index && newSegIdx >= inter.index) {
        if (this.lightState(inter) === 'red' && this.speed > MAX_SPEED * 0.08) {
          this.penalty(400, 12, '信号無視！ -400点');
        } else if (this.lightState(inter) === 'green') {
          this.score += 50;
        }
      }
    }
  }

  checkSpeeding(dt, playerSeg) {
    const kmh = Math.abs(this.speed) / MAX_SPEED * 120;
    this.kmh = kmh;
    this.limit = playerSeg.speedLimit;
    if (kmh > this.limit + 15 && !this.boosting) {
      this.speedingT += dt;
      if (this.speedingT > 1.2) {
        this.speedingT = 0;
        this.penalty(300, 8, `速度超過！ 制限${this.limit}km/h -300点`);
      }
    } else {
      this.speedingT = Math.max(0, this.speedingT - dt * 2);
    }
  }

  checkItems(playerSegIdx) {
    for (const item of this.items) {
      if (item.taken) continue;
      if (Math.abs(item.seg - playerSegIdx) <= 2 && overlap(this.playerX, 0.58, item.offset, 0.5)) {
        item.taken = true;
        this.score += 800;
        this.boost = Math.min(100, this.boost + 50);
        busAudio.pickup();
        this.popup(`${ITEM_EMOJI[item.name] || '⭐'} ${item.name} +800点！`);
        this.announce(`${item.name}をゲット！ ブースト回復！`);
      }
    }
  }

  checkStops(dt, playerSegIdx) {
    if (this.boarding) {
      this.boarding.t += dt;
      if (this.boarding.t >= 1.7) {
        const stop = this.boarding.stop;
        stop.done = true;
        this.passengers += stop.students;
        this.score += stop.students * 300;
        busAudio.chime(); busAudio.cheer();
        const remaining = this.stops.filter((s) => !s.done && !s.goal);
        if (!remaining.length && this.passengers >= this.totalStudents && this.totalStudents > 0) {
          this.score += 1000;
          this.popup('全員乗車！ +1000点ボーナス！');
          this.boardingVoicePending = false;
          this.announceVoice('all-aboard', '生徒全員が乗車！ あとは学校まで安全運転！', 3);
        } else {
          this.popup(`${stop.name} ${stop.students}人乗車！ +${stop.students * 300}点`);
          // 乗車アナウンスが予約済みなら、その字幕を優先して出発字幕は出さない
          if (!this.boardingVoicePending) {
            this.announce(`${stop.name}を出発。次は${this.nextStop().name}！`);
          }
        }
        this.boarding = null;
      }
      return;
    }
    const stop = this.nextStop();
    if (stop.goal) return;
    const dist = stop.seg - playerSegIdx;
    if (dist === 60 && !stop.announced) {
      stop.announced = true;
      this.announceVoice('approach', `まもなく${stop.name}、生徒が待っています！`, 2);
    }
    // 停車ゾーン内で止まったら乗車開始
    if (Math.abs(dist) <= 7 && Math.abs(this.speed) < MAX_SPEED * 0.02 && this.playerX < 0.25) {
      this.boarding = { stop, t: 0 };
      this.speed = 0;
      busAudio.chime();
      this.announceVoice('perfect', 'ピタリ停車！ 見事です！', 2);
      // 乗車アナウンスはピタリ停車の後に続けて流す
      const status = this.announceVoice('boarding', '生徒が乗り込みます！', 2, {
        queue: true,
        onStart: () => { this.boardingVoicePending = false; },
      });
      this.boardingVoicePending = status === 'queued';
    } else if (dist < -45 && !stop.missed) {
      stop.missed = true;
      this.popup(`${stop.name}を乗り過ごした！`, '#ffb26b');
      this.announce('乗り過ごし！ ブレーキ長押しでバックして戻ろう');
    }
    if (stop.missed && dist >= -45) stop.missed = false;
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    busAudio.stopEngine();
    busAudio.fanfare();
    const parTime = this.totalSeg / (55 * 0.58);
    const result = {
      time: this.timeSec, score: this.score, safety: Math.round(this.safety),
      passengers: this.passengers, totalStudents: this.totalStudents, parTime,
      routeId: this.route.id, routeName: this.route.name,
    };
    this.cfg.results[this.cfg.playerIndex] = result;
    // ベストタイム保存（端末内のみ）
    const key = `busdash-best-${this.route.id}`;
    const prev = parseFloat(localStorage.getItem(key));
    result.isBest = !prev || this.timeSec < prev;
    if (result.isBest) localStorage.setItem(key, String(this.timeSec));
    this.popup('ゴール！ 🎉');
    // 復路（学校→駅）は字幕「多古本校に到着」が合わないため音声なし・字幕のみ
    if (!this.cfg.reverse) {
      this.announceVoice('goal', 'ゴール！多古本校に到着です！', 3);
    } else {
      this.announce('ゴール！駅に到着です！');
    }
    this.time.delayedCall(1600, () => {
      busAudio.stopBgm();
      this.scene.start('Departure', { phase: 'arrival' });
    });
  }

  // ---------- 描画 ----------
  project(p, cameraX, cameraY, cameraZ) {
    const dz = Math.max(1, p.worldZ - cameraZ);
    const scale = CAM_DEPTH / dz;
    p.screenX = Math.round(W / 2 + scale * (p.worldX - cameraX) * W / 2);
    p.screenY = Math.round(H / 2 - scale * (p.worldY - cameraY) * H / 2);
    p.screenW = Math.round(scale * ROAD_W * W / 2);
    p.scale = scale;
  }

  render(dt) {
    const g = this.worldG;
    g.clear();
    const c = SKY[this.mode] || SKY.day;
    const horizon = H * 0.52;
    // 空
    const bands = 20;
    for (let i = 0; i < bands; i++) {
      const t = i / (bands - 1);
      const col = t < 0.5
        ? Phaser.Display.Color.Interpolate.ColorWithColor(
            Phaser.Display.Color.ValueToColor(c.top), Phaser.Display.Color.ValueToColor(c.mid), 50, t * 100)
        : Phaser.Display.Color.Interpolate.ColorWithColor(
            Phaser.Display.Color.ValueToColor(c.mid), Phaser.Display.Color.ValueToColor(c.low), 50, (t - 0.5) * 100);
      g.fillStyle(Phaser.Display.Color.GetColor(col.r, col.g, col.b), 1);
      g.fillRect(0, (horizon / bands) * i, W, horizon / bands + 1);
    }
    g.fillStyle(c.sun, 0.4); g.fillCircle(W * 0.8, H * c.sunY, 54);
    g.fillStyle(c.sun, 1); g.fillCircle(W * 0.8, H * c.sunY, 36);
    // 雲（影＋ハイライトで写真風に）
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 320 - this.skyOffset * 30) % (W + 300) + W + 300) % (W + 300) - 150;
      const cy = 56 + (i % 3) * 34;
      g.fillStyle(0x9db8cc, this.mode === 'evening' ? 0.25 : 0.45);
      g.fillEllipse(cx + 4, cy + 9, 150, 38);
      g.fillEllipse(cx + 48, cy + 17, 104, 30);
      g.fillStyle(0xffffff, this.mode === 'evening' ? 0.35 : 0.92);
      g.fillEllipse(cx, cy, 150, 40);
      g.fillEllipse(cx + 44, cy + 8, 104, 32);
      g.fillEllipse(cx - 38, cy + 10, 92, 28);
    }
    // 遠景：山並み3層（なだらかな稜線＋霞）＋市街地では建物のシルエット
    const ridge = (baseY, amp, par, color, alpha, seed) => {
      g.fillStyle(color, alpha);
      g.beginPath(); g.moveTo(-20, horizon + 4);
      for (let px = -20; px <= W + 20; px += 24) {
        const t = (px + this.hillOffset * par) / 210 + seed;
        const y = baseY - (Math.sin(t) * 0.55 + Math.sin(t * 2.7 + 1.3) * 0.3 + Math.sin(t * 6.1) * 0.15 + 1) * amp;
        g.lineTo(px, y);
      }
      g.lineTo(W + 20, horizon + 4); g.closePath(); g.fillPath();
    };
    const eve = this.mode === 'evening';
    ridge(horizon - 6, 34, 9, eve ? 0x3d3d6e : 0x87aec6, 0.75, 2.1);
    ridge(horizon - 2, 26, 17, eve ? 0x35486b : 0x5f97a8, 0.85, 5.7);
    if (this.currentScenery === 'city' || this.currentScenery === 'airport' || this.currentScenery === 'oldtown') {
      // 遠くの市街地シルエット（ビル・住宅の屋根並み）
      g.fillStyle(eve ? 0x2e3350 : 0x7d97a8, 0.8);
      const off = (this.hillOffset * 26) % 72;
      for (let bx = -72; bx < W + 72; bx += 36) {
        const bh = 16 + hash01(Math.floor((bx + this.hillOffset * 26) / 36) * 3.7) * 42;
        g.fillRect(bx - off, horizon - bh, 32, bh + 4);
      }
    }
    ridge(horizon + 6, 20, 30, c.hill, 0.9, 9.3);
    // 近い丘（パララックス）
    g.fillStyle(c.hill, 0.85);
    for (let i = -1; i < 3; i++) {
      const hx = i * 520 - ((this.hillOffset * 60) % 520);
      g.fillEllipse(hx + 200, horizon + 26, 620, 150);
    }
    // 地平線の霞
    g.fillStyle(0xffffff, 0.18); g.fillRect(0, horizon - 16, W, 20);
    g.fillStyle(c.ground, 1); g.fillRect(0, horizon, W, H - horizon);

    // 飛行機（成田ルート）: 機首を進行方向（右）へ向け、車輪を出した着陸態勢で
    // ゆるやかに降下しながら左→右へ横切る。機首はわずかに下げ気味。
    if (this.planeImg.visible) {
      const px = ((this.planeT * 95) % (W + 560)) - 280;
      const prog = clamp((px + 280) / (W + 560), 0, 1);
      this.planeImg.setPosition(px, 122 + prog * 52 + Math.sin(this.planeT * 0.7) * 4);
      this.planeImg.setRotation(0.045);
    }

    // 道路
    const baseSegIdx = clamp(Math.floor(this.position / SEG), 0, this.totalSeg - 1);
    const basePercent = (this.position % SEG) / SEG;
    const playerSegIdx = clamp(Math.floor((this.position + PLAYER_Z) / SEG), 0, this.totalSeg - 1);
    const playerPercent = ((this.position + PLAYER_Z) % SEG) / SEG;
    const playerSeg = this.segments[playerSegIdx];
    const playerY = playerSeg.y1 + (playerSeg.y2 - playerSeg.y1) * playerPercent;
    let maxy = H;
    let x = 0;
    let dxCurve = -(playerSeg.curve * basePercent);

    const drawn = [];
    for (let n = 0; n < DRAW_DIST; n++) {
      const seg = this.segments[baseSegIdx + n];
      if (!seg) break;
      seg.looped = false;
      seg.fog = Math.pow(n / DRAW_DIST, 2);
      seg.clip = maxy;
      const camZ = this.position;
      const p1 = { worldX: x, worldY: seg.y1, worldZ: seg.index * SEG };
      const p2 = { worldX: x + dxCurve, worldY: seg.y2, worldZ: (seg.index + 1) * SEG };
      this.project(p1, this.playerX * ROAD_W, playerY + CAM_H, camZ);
      this.project(p2, this.playerX * ROAD_W, playerY + CAM_H, camZ);
      seg.p1 = p1; seg.p2 = p2;
      x += dxCurve;
      dxCurve += seg.curve;
      if (p2.screenY >= maxy || p2.screenY >= p1.screenY) continue;
      this.drawSegment(g, seg, c);
      maxy = p1.screenY;
      drawn.push(seg);
    }

    // スプライト（奥→手前）
    let poolIdx = 0;
    const labels = [];
    const place = (key, worldOffset, seg, percent, worldW, flip = false, liftFrac = 0) => {
      if (poolIdx >= this.spritePool.length || !seg.p1 || !seg.p2) return;
      const scale = seg.p1.scale + (seg.p2.scale - seg.p1.scale) * percent;
      const sx = seg.p1.screenX + (seg.p2.screenX - seg.p1.screenX) * percent
        + scale * worldOffset * ROAD_W * W / 2;
      const destW = worldW * scale * W / 2;
      const sy = seg.p1.screenY + (seg.p2.screenY - seg.p1.screenY) * percent - liftFrac * destW;
      if (destW < 3 || sx < -destW || sx > W + destW) return;
      const img = this.spritePool[poolIdx++];
      if (img.texture.key !== key) img.setTexture(key);
      const tex = img.texture.getSourceImage();
      const destH = destW * (tex.height / tex.width);
      img.setVisible(true).setFlipX(flip);
      img.setDisplaySize(destW, destH);
      img.setPosition(sx, sy);
      img.setDepth(10 + Math.round((1 - (seg.index - baseSegIdx) / DRAW_DIST) * 30));
      // 丘の向こう側をクリップ
      const clipY = seg.clip;
      if (sy > clipY) {
        const visibleH = Math.max(0, clipY - (sy - destH));
        if (visibleH <= 0) { img.setVisible(false); poolIdx--; return; }
        img.setCrop(0, 0, tex.width, tex.height * (visibleH / destH));
      } else {
        img.setCrop();
      }
      return { x: sx, y: sy - destH, w: destW };
    };

    for (let i = drawn.length - 1; i >= 0; i--) {
      const seg = drawn[i];
      for (const spr of seg.sprites) {
        if (spr.stopRef && spr.stopRef.done) continue; // 乗車済みの生徒は消える
        let key = spr.key;
        if (spr.trafficLight) key = `traffic-${this.lightState(seg)}`;
        const placed = place(key, spr.offset, seg, 0, WORLD_W[key] || 900);
        if (placed && spr.label && placed.w > 46) {
          labels.push({ x: placed.x, y: placed.y - 4, str: spr.label, size: clamp(placed.w * 0.16, 12, 24) });
        }
      }
      // ご当地アイテム（種類ごとの画像。無ければ仮描画の光る玉）
      for (const item of this.items) {
        if (!item.taken && item.seg === seg.index) {
          const imgKey = ITEM_IMAGE_KEYS[item.name];
          const key = imgKey && this.textures.exists(imgKey) ? imgKey : 'item-orb';
          const lift = 0.16 + Math.sin(this.timeSec * 4) * 0.05;
          const placed = place(key, item.offset, seg, 0.5, 620, false, lift);
          if (placed) labels.push({ x: placed.x, y: placed.y - 6,
            str: `${ITEM_EMOJI[item.name] || '⭐'} ${item.name}`, size: clamp(placed.w * 0.34, 13, 26) });
        }
      }
      // 電車（線路の上・右側を並走）
      if (this.route.special === 'train' && Math.floor(this.trainZ / SEG) === seg.index
          && (seg.scenery === 'rail' || seg.scenery === 'river')) {
        place('train', -1.45, seg,
          (this.trainZ % SEG) / SEG, WORLD_W.train);
      }
      // 車両
      for (const car of this.cars) {
        if (Math.floor(car.z / SEG) === seg.index) {
          // 同方向は後ろ姿、対向は正面の素材を使うので反転はしない
          // （後ろ姿を左右反転しても正面にはならず、バック走行に見える）
          place(car.key, car.offset, seg, (car.z % SEG) / SEG, 980, false);
        }
      }
    }
    for (let i = poolIdx; i < this.spritePool.length; i++) this.spritePool[i].setVisible(false);

    // ラベル（画面端で切れないようクランプ）
    this.labelPool.forEach((t, i) => {
      const l = labels[i];
      if (!l) { t.setVisible(false); return; }
      t.setText(l.str).setFontSize(Math.round(l.size)).setVisible(true);
      t.setPosition(clamp(l.x, t.width / 2 + 6, W - t.width / 2 - 6), Math.max(70, l.y));
    });

    this.renderBusAndFx(dt);
    this.renderMinimap();
    if (this.cfg.difficulty === 'hard') this.renderRain();
    if (c.dark) { g.fillStyle(0x101038, c.dark * 0.45); g.fillRect(0, 0, W, H); }
  }

  drawSegment(g, seg, sky) {
    const p1 = seg.p1, p2 = seg.p2;
    const ground = seg.alt ? sky.ground : Phaser.Display.Color.IntegerToColor(sky.ground).darken(7).color;
    const road = seg.alt ? 0x3f4348 : 0x3a3e43; // アスファルト
    const poly = (x1, y1, x2, y2, x3, y3, x4, y4, color, alpha = 1) => {
      g.fillStyle(color, alpha);
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.lineTo(x4, y4);
      g.closePath(); g.fillPath();
    };
    // 地面（草地・土の質感を斑点で）
    g.fillStyle(ground, 1); g.fillRect(0, p2.screenY, W, p1.screenY - p2.screenY);
    const segH = p1.screenY - p2.screenY;
    if (segH > 3) {
      const rnd = (n) => { const v = Math.sin(seg.index * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };
      g.fillStyle(0x2f6b2f, 0.35);
      for (let i = 0; i < 7; i++) {
        const gx = rnd(i) * W, gy = p2.screenY + rnd(i + 20) * segH;
        const gw = 6 + rnd(i + 40) * Math.max(6, p1.screenW * 0.12);
        g.fillEllipse(gx, gy, gw, Math.max(1.5, gw * 0.18));
      }
    }
    // 区間ごとの地面（川・線路・畑・歩道）。帯は道路中心からの倍率で描く。
    const band = (side, inner, outer, color, alpha = 1) => {
      poly(p1.screenX + side * p1.screenW * inner, p1.screenY,
           p1.screenX + side * p1.screenW * outer, p1.screenY,
           p2.screenX + side * p2.screenW * outer, p2.screenY,
           p2.screenX + side * p2.screenW * inner, p2.screenY, color, alpha);
    };
    const sc = seg.scenery;
    const block = Math.floor(seg.index / 16) % 3;
    if (sc === 'field' || sc === 'farm' || sc === 'river' || sc === 'rail') {
      // 畑・田んぼの区画（川・線路区間は右側が田園、左は川と線路）
      const cropCols = [0x77b255, 0xa8c256, 0x5da24a];
      const cs = (sc === 'river' || sc === 'rail') ? 1 : -1;
      band(cs, 1.12, 2.6, cropCols[block]);
      band(cs, 2.6, 4.6, cropCols[(block + 1) % 3]);
      if (sc === 'field' || sc === 'farm') {
        band(1, 1.12, 2.6, cropCols[(block + 2) % 3]);
        band(1, 2.6, 4.6, cropCols[block]);
      }
      // 畝の筋
      if (seg.alt) { band(cs, 1.7, 1.76, 0x4a7a3a, 0.5); band(cs, 3.4, 3.48, 0x4a7a3a, 0.4); }
    }
    if (sc === 'river') {
      // 利根川：堤防の草地 → 川面（左側）。水面のきらめき付き。
      band(-1, 1.08, 1.20, 0x6da653);
      band(-1, 1.95, 4.2, seg.alt ? 0x3f7fb8 : 0x4789c2);
      if (segH > 2) {
        g.fillStyle(0xdff2ff, 0.55);
        const rnd2 = (n) => { const v = Math.sin(seg.index * 91.7 + n * 57.3) * 24634.6; return v - Math.floor(v); };
        for (let i = 0; i < 4; i++) {
          const fx = 2.1 + rnd2(i) * 1.8;
          const wx = p1.screenX - p1.screenW * fx, wy = p2.screenY + rnd2(i + 9) * segH;
          g.fillRect(wx, wy, Math.max(3, p1.screenW * 0.10), Math.max(1, segH * 0.16));
        }
      }
      // 対岸の緑
      band(-1, 4.2, 6.0, 0x5d9450);
    }
    if (sc === 'rail' || sc === 'river') {
      // 線路（左側）：バラスト → 枕木 → 2本のレール。電車はこの上を走る。
      const railC = 1.45; // 道路と川の間／道路脇
      band(-1, railC - 0.62, railC + 0.62, 0x8a8178);
      if (seg.index % 2 === 0) band(-1, railC - 0.5, railC + 0.5, 0x5d4a38, 0.85); // 枕木
      band(-1, railC - 0.30, railC - 0.24, 0xd9dee2);
      band(-1, railC + 0.24, railC + 0.30, 0xd9dee2);
    }
    if (sc === 'city' || sc === 'oldtown') {
      // 歩道（コンクリート）と建物前の影
      band(-1, 1.02, 1.42, seg.alt ? 0xc4c7c9 : 0xb7babd);
      band(1, 1.02, 1.42, seg.alt ? 0xc4c7c9 : 0xb7babd);
      band(-1, 1.42, 1.55, 0x9aa0a3, 0.7);
      band(1, 1.42, 1.55, 0x9aa0a3, 0.7);
    }
    if (sc === 'forest' || sc === 'hill' || sc === 'park') {
      band(-1, 1.05, 4.6, 0x4e8a42, 0.55);
      band(1, 1.05, 4.6, 0x4e8a42, 0.55);
    }
    if (sc === 'airport' || sc === 'bypass') {
      band(-1, 1.02, 1.30, 0x9aa0a3);
      band(1, 1.02, 1.30, 0x9aa0a3);
    }
    const r1 = p1.screenW / 9, r2 = p2.screenW / 9;
    // 路肩（コンクリート縁石）
    poly(p1.screenX - p1.screenW - r1, p1.screenY, p1.screenX - p1.screenW, p1.screenY,
         p2.screenX - p2.screenW, p2.screenY, p2.screenX - p2.screenW - r2, p2.screenY,
         seg.alt ? 0xb9bcbe : 0xa9adb0);
    poly(p1.screenX + p1.screenW + r1, p1.screenY, p1.screenX + p1.screenW, p1.screenY,
         p2.screenX + p2.screenW, p2.screenY, p2.screenX + p2.screenW + r2, p2.screenY,
         seg.alt ? 0xb9bcbe : 0xa9adb0);
    // 路面（アスファルト＋骨材の斑点＋タイヤ痕）
    poly(p1.screenX - p1.screenW, p1.screenY, p1.screenX + p1.screenW, p1.screenY,
         p2.screenX + p2.screenW, p2.screenY, p2.screenX - p2.screenW, p2.screenY, road);
    if (segH > 4 && p1.screenW > 40) {
      const rnd = (n) => { const v = Math.sin(seg.index * 269.5 + n * 183.3) * 28001.8384; return v - Math.floor(v); };
      g.fillStyle(0xffffff, 0.10);
      for (let i = 0; i < 9; i++) {
        const fx = (rnd(i) * 2 - 1) * 0.94;
        const ax = p1.screenX + p1.screenW * fx, ay = p2.screenY + rnd(i + 30) * segH;
        g.fillRect(ax, ay, Math.max(1, p1.screenW * 0.012), Math.max(1, segH * 0.22));
      }
      // わだち（タイヤの通る跡をうっすら暗く）
      for (const fx of [-0.62, -0.28, 0.28, 0.62]) {
        const w1 = p1.screenW * 0.10, w2 = p2.screenW * 0.10;
        poly(p1.screenX + p1.screenW * fx - w1, p1.screenY, p1.screenX + p1.screenW * fx + w1, p1.screenY,
             p2.screenX + p2.screenW * fx + w2, p2.screenY, p2.screenX + p2.screenW * fx - w2, p2.screenY,
             0x000000, 0.10);
      }
    }
    // ガードレール（バイパス・空港・川・線路区間。支柱＋横桁）
    if (sc === 'bypass' || sc === 'airport' || sc === 'river' || sc === 'rail') {
      for (const side of [-1, 1]) {
        const gx1 = p1.screenX + side * p1.screenW * 1.16;
        const gx2 = p2.screenX + side * p2.screenW * 1.16;
        const gh1 = p1.screenW * 0.085, gh2 = p2.screenW * 0.085;
        poly(gx1, p1.screenY - gh1, gx1, p1.screenY - gh1 * 0.55,
             gx2, p2.screenY - gh2 * 0.55, gx2, p2.screenY - gh2, 0xd4d9dd, 0.95);
        if (seg.index % 3 === 0 && p1.screenW > 26) {
          g.fillStyle(0x8b9299, 1);
          g.fillRect(gx1 - Math.max(1, p1.screenW * 0.012), p1.screenY - gh1,
            Math.max(2, p1.screenW * 0.024), gh1);
        }
      }
    }
    // 外側線（白い実線・路面に平ら）
    for (const side of [-1, 1]) {
      const e1 = p1.screenW * 0.965, e2 = p2.screenW * 0.965;
      const lw1 = Math.max(1, p1.screenW * 0.022), lw2 = Math.max(0.6, p2.screenW * 0.022);
      poly(p1.screenX + side * e1 - lw1, p1.screenY, p1.screenX + side * e1 + lw1, p1.screenY,
           p2.screenX + side * e2 + lw2, p2.screenY, p2.screenX + side * e2 - lw2, p2.screenY,
           0xf4f6f4, 0.95);
    }
    // 停車ゾーン（左側・緑に点滅）
    if (seg.stopRef && !seg.stopRef.done && !seg.stopRef.goal) {
      const blink = 0.42 + 0.32 * Math.sin(this.timeSec * 6);
      poly(p1.screenX - p1.screenW, p1.screenY, p1.screenX - p1.screenW * 0.05, p1.screenY,
           p2.screenX - p2.screenW * 0.05, p2.screenY, p2.screenX - p2.screenW, p2.screenY,
           0x2ecc71, blink);
    }
    // 中央線（黄色い破線・路面に平ら）
    if (seg.alt) {
      const l1 = Math.max(0.8, p1.screenW / 46), l2 = Math.max(0.5, p2.screenW / 46);
      poly(p1.screenX - l1, p1.screenY, p1.screenX + l1, p1.screenY,
           p2.screenX + l2, p2.screenY, p2.screenX - l2, p2.screenY, 0xf2c230, 0.96);
    }
    // 交差点：横断歩道（ゼブラ）と停止線を路面に平らに描く
    if (seg.intersection) {
      const stripes = 7;
      for (let i = 0; i < stripes; i++) {
        const fx1 = -1 + (2 / stripes) * i + 0.05, fx2 = fx1 + 2 / stripes - 0.10;
        poly(p1.screenX + p1.screenW * fx1, p1.screenY, p1.screenX + p1.screenW * fx2, p1.screenY,
             p2.screenX + p2.screenW * fx2, p2.screenY, p2.screenX + p2.screenW * fx1, p2.screenY,
             0xf7f8f7, 0.94);
      }
    }
    // 霧（奥行き）
    if (seg.fog > 0.02) {
      g.fillStyle(sky.low, seg.fog * 0.5);
      g.fillRect(0, p2.screenY, W, p1.screenY - p2.screenY);
    }
  }

  renderBusAndFx(dt) {
    const speedPercent = clamp(this.speed / MAX_SPEED, -0.2, 1.5);
    const bounce = Math.abs(speedPercent) > 0.02 ? Math.sin(this.timeSec * 26) * 2.2 * Math.abs(speedPercent) : 0;
    const shakeX = this.shake > 0 ? (Math.random() - 0.5) * 14 * this.shake : 0;
    const shakeY = this.shake > 0 ? (Math.random() - 0.5) * 10 * this.shake : 0;
    const busX = W / 2 + this.steerVis * 26 + shakeX;
    const busY = H - 6 + bounce + shakeY;
    this.busImg.setPosition(busX, busY);
    this.busImg.setRotation(this.steerVis * 0.035);
    this.busLabel.setPosition(busX, busY - 152);

    const fx = this.fxG;
    fx.clear();
    // 夕方のヘッドライト
    if (this.mode === 'evening') {
      fx.fillStyle(0xfff2b0, 0.28);
      fx.beginPath();
      fx.moveTo(busX - 86, busY - 62); fx.lineTo(busX + 86, busY - 62);
      fx.lineTo(busX + 260, H * 0.52); fx.lineTo(busX - 260, H * 0.52);
      fx.closePath(); fx.fillPath();
    }
    // ブースト炎とスピードライン
    if (this.boosting) {
      fx.fillStyle(0xff8c42, 0.9);
      fx.fillTriangle(busX - 78, busY - 18, busX - 44, busY - 18, busX - 61, busY + 34 + Math.random() * 26);
      fx.fillTriangle(busX + 44, busY - 18, busX + 78, busY - 18, busX + 61, busY + 34 + Math.random() * 26);
      fx.lineStyle(3, 0xffffff, 0.55);
      for (let i = 0; i < 8; i++) {
        const lx = Math.random() * W, ly = Math.random() * H * 0.8;
        fx.lineBetween(lx, ly, lx, ly + 40 + Math.random() * 60);
      }
    }
    // 「ここで止まる！」矢印
    const stop = this.nextStop();
    const playerSegIdx = Math.floor((this.position + PLAYER_Z) / SEG);
    const dist = stop.seg - playerSegIdx;
    if (!stop.goal && !this.boarding && dist > -8 && dist < 55) {
      // ガイドカード（左）とバス（中央下）に隠れない位置
      const ax = W / 2 - 60, ay = H - 330 + Math.sin(this.timeSec * 6) * 10;
      fx.fillStyle(0x2ecc71, 1);
      fx.fillTriangle(ax - 34, ay, ax + 34, ay, ax, ay + 46);
      fx.fillRect(ax - 13, ay - 42, 26, 44);
    }
    // パトカー演出
    this.policeImg.setVisible(this.policeT > 0);
    if (this.policeT > 0) {
      const flash = Math.sin(this.timeSec * 14) > 0;
      fx.fillStyle(flash ? 0xff2a2a : 0x2a6bff, 0.85);
      fx.fillCircle(W - 150, H - 168, 20);
    }
  }

  renderMinimap() {
    if (!this.minimapG) this.minimapG = this.add.graphics().setDepth(81);
    const g = this.minimapG;
    g.clear();
    const mx = 16, my = 74, mw = 168, mh = 122;
    g.fillStyle(0xffffff, 0.88); g.fillRoundedRect(mx, my, mw, mh, 12);
    g.lineStyle(3, 0x008c44, 1); g.strokeRoundedRect(mx, my, mw, mh, 12);
    const pts = (this.cfg.reverse ? [...this.route.mapPoints].reverse() : this.route.mapPoints)
      .map(([px, py]) => [mx + 12 + px * (mw - 24), my + 12 + py * (mh - 24)]);
    g.lineStyle(5, Phaser.Display.Color.HexStringToColor(this.route.color).color, 1);
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (const [px, py] of pts.slice(1)) g.lineTo(px, py);
    g.strokePath();
    // 停留所ドット
    for (const s of this.stops) {
      const [px, py] = this.pointAlong(pts, s.at);
      g.fillStyle(s.done ? 0x2ecc71 : 0xffffff, 1); g.fillCircle(px, py, 5);
      g.lineStyle(2, 0x0b3d2e, 1); g.strokeCircle(px, py, 5);
    }
    // 現在位置
    const progress = clamp((this.position + PLAYER_Z) / (this.totalSeg * SEG), 0, 1);
    const [cx, cy] = this.pointAlong(pts, progress);
    g.fillStyle(0xf58220, 1); g.fillCircle(cx, cy, 8);
    g.lineStyle(3, 0xffffff, 1); g.strokeCircle(cx, cy, 8);
  }

  pointAlong(pts, t) {
    const lengths = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      lengths.push(d); total += d;
    }
    let target = t * total;
    for (let i = 0; i < lengths.length; i++) {
      if (target <= lengths[i]) {
        const f = lengths[i] ? target / lengths[i] : 0;
        return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f,
                pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
      }
      target -= lengths[i];
    }
    return pts[pts.length - 1];
  }

  renderRain() {
    const g = this.fxG;
    g.lineStyle(2, 0xaed6f1, 0.65);
    for (let i = 0; i < 70; i++) {
      const rx = Math.random() * W, ry = Math.random() * H;
      g.lineBetween(rx, ry, rx - 6, ry + 22);
    }
  }

  updateHud(playerSegIdx) {
    const stop = this.nextStop();
    const remainSeg = Math.max(0, stop.seg - playerSegIdx);
    const remainKm = remainSeg / this.totalSeg * this.route.distanceKm;
    const goalRemainKm = Math.max(0, (this.totalSeg - 42 - playerSegIdx) / this.totalSeg * this.route.distanceKm);
    this.hudNext.setText(stop.goal
      ? `🏫 ${stop.name}まで あと${goalRemainKm.toFixed(1)}km`
      : `🚏 次は ${stop.name}（あと${remainKm < 1 ? Math.round(remainKm * 1000) + 'm' : remainKm.toFixed(1) + 'km'}）`);
    this.hudPass.setText(`🧑‍🎓 ${this.passengers}/${this.totalStudents}人`);
    const kmh = Math.round(Math.abs(this.speed) / MAX_SPEED * 120);
    this.hudSpeed.setText(`${this.speed < -10 ? 'R ' : ''}${kmh} km/h`);
    this.hudSpeed.setColor(kmh > (this.limit || 60) + 15 ? '#ff6b6b' : '#ffffff');
    this.hudLimit.setText(`制限${this.limit || '-'} ${speedLabel(this.speedKey).split(' ')[0]}`);
    // ブーストゲージ
    const bg = this.boostG;
    bg.clear();
    bg.fillStyle(0x000000, 0.45); bg.fillRoundedRect(W / 2 - 110, 68, 220, 16, 8);
    bg.fillStyle(this.boosting ? 0xff8c42 : 0xffe600, 1);
    bg.fillRoundedRect(W / 2 - 107, 71, 214 * this.boost / 100, 10, 5);

    // ガイドカード（状況に応じて次にすること）
    let guide;
    const dist = stop.seg - playerSegIdx;
    if (this.boarding) {
      guide = `🚌 ${stop.name}で乗車中…\nそのまま待ってね（${stop.students}人）`;
    } else if (!stop.goal && dist < -8) {
      guide = `⚠ ${stop.name}を乗り過ぎた！\nブレーキ長押しでバックして戻ろう`;
    } else if (!stop.goal && Math.abs(dist) <= 7) {
      guide = this.speed > MAX_SPEED * 0.02
        ? `🛑 ここが停車ゾーン！\nブレーキでピタリと止まろう`
        : `🛑 止まった！ そのまま乗車を待とう`;
    } else if (!stop.goal && dist <= 55) {
      guide = `🚏 まもなく${stop.name}（あと約${Math.max(0, Math.round(dist * 7.7))}m）\n緑のゾーンで止まる準備をしよう`;
    } else if (kmh > (this.limit || 60) + 15) {
      guide = `⚠ 速度超過！ 制限は${this.limit}km/h\nこのままだとパトカーに捕まるよ`;
    } else if (stop.goal) {
      guide = `🏫 ${stop.name}まであと${goalRemainKm.toFixed(1)}km\n最後まで安全運転でいこう！`;
    } else {
      guide = `🚏 次は${stop.name}（あと${remainKm.toFixed(1)}km）\n信号と制限速度を守って走ろう`;
    }
    guide += `\n⭐ ${this.score}点　⏱ ${formatTime(this.timeSec)}`;
    this.guideText.setText(guide);
    const gw = Math.max(300, this.guideText.width + 36);
    const gh = this.guideText.height + 24;
    // 左路肩のバス停・生徒・アイテムを隠さないよう右側に置く
    const gx = W - gw - 12;
    this.guideG.clear();
    this.guideG.fillStyle(0xffffff, 0.92);
    this.guideG.fillRoundedRect(gx, 206, gw, gh, 16);
    this.guideG.lineStyle(3, 0x008c44, 1);
    this.guideG.strokeRoundedRect(gx, 206, gw, gh, 16);
    this.guideText.setPosition(gx + 18, 218);
  }
}
