// 仮描画テクスチャ生成。assets/img/ に同名ファイルがあればそちらが優先される
// （BootScene が存在確認して読み込み、無いキーだけここで図形描画する）。
// 素材のファイル名・サイズ仕様は ASSETS.md を参照。

export const OPTIONAL_IMAGES = [
  ['title-bg', 'assets/img/title-bg.webp'],
  ['bus-rear', 'assets/img/bus-rear.webp'],
  ['bus-side', 'assets/img/bus-side.webp'],
  ['car-red', 'assets/img/car-red.webp'],
  ['car-blue', 'assets/img/car-blue.webp'],
  ['car-white', 'assets/img/car-white.webp'],
  ['car-red-front', 'assets/img/car-red-front.webp'],
  ['car-blue-front', 'assets/img/car-blue-front.webp'],
  ['car-white-front', 'assets/img/car-white-front.webp'],
  ['sports-car', 'assets/img/sports-car.webp'],
  ['police-car', 'assets/img/police-car.webp'],
  ['student-wave', 'assets/img/student-wave.webp'],
  ['student-wave2', 'assets/img/student-wave2.webp'],
  ['student-wave3', 'assets/img/student-wave3.webp'],
  ['student-wave4', 'assets/img/student-wave4.webp'],
  ['item-unagi', 'assets/img/item-unagi.webp'],
  ['item-suika', 'assets/img/item-suika.webp'],
  ['item-satsumaimo', 'assets/img/item-satsumaimo.webp'],
  ['item-onigiri', 'assets/img/item-onigiri.webp'],
  ['item-rakkasei', 'assets/img/item-rakkasei.webp'],
  ['mascot-unicorn', 'assets/img/mascot-unicorn.webp'],
  ['logo-wg', 'assets/img/logo-wg.png'],
  ['logo-gakuen', 'assets/img/logo-gakuen.png'],
  ['logo-tsugaku', 'assets/img/logo-tsugaku.png'],
  ['school', 'assets/img/school.webp'],
  ['train', 'assets/img/train.webp'],
  ['plane', 'assets/img/plane.webp'],
  ['tree', 'assets/img/tree.webp'],
  ['house', 'assets/img/house.webp'],
  ['building', 'assets/img/building.webp'],
  ['bus-stop-sign', 'assets/img/bus-stop-sign.webp'],
  ['shop', 'assets/img/shop.webp'],
  ['machiya', 'assets/img/machiya.webp'],
  ['utility-pole', 'assets/img/utility-pole.webp'],
  ['torii', 'assets/img/torii.webp'],
  ['michinoeki', 'assets/img/michinoeki.webp'],
  ['station', 'assets/img/station.webp'],
  ['shed', 'assets/img/shed.webp'],
  ['pine-tree', 'assets/img/pine-tree.webp'],
];

export const OPTIONAL_AUDIO = [
  ['title', 'assets/audio/bgm-title.mp3'],
  ['morning', 'assets/audio/bgm-morning.mp3'],
  ['day', 'assets/audio/bgm-day.mp3'],
  ['evening', 'assets/audio/bgm-evening.mp3'],
];
export const OPTIONAL_SE = [
  ['chime', 'assets/audio/se-chime.mp3'],
  ['pickup', 'assets/audio/se-pickup.mp3'],
  ['crash', 'assets/audio/se-crash.mp3'],
  ['boost', 'assets/audio/se-boost.mp3'],
  ['siren', 'assets/audio/se-siren.mp3'],
  ['fanfare', 'assets/audio/se-fanfare.mp3'],
  ['cheer', 'assets/audio/se-cheer.mp3'],
  ['click', 'assets/audio/se-click.mp3'],
];
export const OPENING_VIDEO = 'assets/video/opening.mp4';
export const VOICE_MANIFEST = 'assets/audio/voice-manifest.json';

// 生徒4種（男子α／女子β／女子α／男子β）を混ぜて登場させる
export const STUDENT_KEYS = ['student-wave', 'student-wave2', 'student-wave3', 'student-wave4'];
// ご当地アイテム名 → 画像キー（無ければ item-orb の仮描画にフォールバック）
export const ITEM_IMAGE_KEYS = {
  '成田うなぎ': 'item-unagi',
  '富里スイカ': 'item-suika',
  '香取さつまいも': 'item-satsumaimo',
  '多古米おにぎり': 'item-onigiri',
  '八街落花生': 'item-rakkasei',
};

function rr(g, x, y, w, h, r, color, alpha = 1) {
  g.fillStyle(color, alpha); g.fillRoundedRect(x, y, w, h, r);
}
function circle(g, x, y, r, color, alpha = 1) { g.fillStyle(color, alpha); g.fillCircle(x, y, r); }

function drawBusRear(g) {
  rr(g, 14, 26, 172, 150, 26, 0xf7f7f2);
  g.lineStyle(5, 0x9aa5a0, 1); g.strokeRoundedRect(14, 26, 172, 150, 26);
  rr(g, 30, 44, 140, 52, 12, 0x9fd4e8);
  rr(g, 30, 44, 140, 16, 8, 0xcdeefb, 0.8);
  rr(g, 14, 104, 172, 5, 2, 0xd8dcd8); // 白車体・緑帯なし（実物どおり）
  rr(g, 24, 128, 34, 26, 6, 0xd7263d);
  rr(g, 142, 128, 34, 26, 6, 0xd7263d);
  rr(g, 70, 130, 60, 24, 4, 0xffffff);
  g.lineStyle(2, 0x666666, 1); g.strokeRoundedRect(70, 130, 60, 24, 4);
  circle(g, 44, 182, 20, 0x222222); circle(g, 44, 182, 9, 0xbbbbbb);
  circle(g, 156, 182, 20, 0x222222); circle(g, 156, 182, 9, 0xbbbbbb);
  rr(g, 4, 60, 14, 30, 6, 0x333333); rr(g, 182, 60, 14, 30, 6, 0x333333);
}

function drawBusSide(g) {
  rr(g, 10, 40, 380, 130, 30, 0xf7f7f2);
  g.lineStyle(5, 0x9aa5a0, 1); g.strokeRoundedRect(10, 40, 380, 130, 30);
  for (let i = 0; i < 5; i++) rr(g, 30 + i * 58, 58, 46, 44, 8, 0x9fd4e8);
  rr(g, 330, 58, 48, 74, 8, 0xbfe6f5);
  rr(g, 10, 116, 380, 6, 3, 0xd8dcd8); // 白車体・緑帯なし（実物どおり）
  circle(g, 86, 178, 30, 0x222222); circle(g, 86, 178, 13, 0xbbbbbb);
  circle(g, 316, 178, 30, 0x222222); circle(g, 316, 178, 13, 0xbbbbbb);
}

function drawCar(g, body, opts = {}) {
  rr(g, 18, 66, 164, 74, 22, body);
  rr(g, 42, 26, 116, 58, 20, body);
  rr(g, 54, 36, 92, 40, 12, 0x9fd4e8);
  // 正面（対向車）はヘッドライト、後ろ姿はテールランプ
  const lamp = opts.front ? 0xfff6c9 : 0xd7263d;
  rr(g, 24, 96, 30, 20, 6, lamp); rr(g, 146, 96, 30, 20, 6, lamp);
  rr(g, 74, 100, 52, 20, 4, 0xffffff);
  circle(g, 46, 146, 19, 0x222222); circle(g, 154, 146, 19, 0x222222);
  if (opts.police) {
    rr(g, 18, 66, 164, 30, 10, 0x1b2a6b);
    rr(g, 66, 8, 68, 20, 8, 0xd7263d);
    circle(g, 100, 82, 13, 0xffffff);
  }
  if (opts.sports) {
    rr(g, 8, 52, 184, 16, 8, 0x222222);
    rr(g, 30, 96, 140, 10, 4, 0xffe600);
  }
}

function drawStudent(g, shirt, hair) {
  circle(g, 50, 30, 20, 0xffd9b3);
  g.fillStyle(hair, 1); g.fillEllipse(50, 20, 44, 26);
  rr(g, 28, 52, 44, 56, 14, shirt);
  g.lineStyle(13, shirt, 1); g.lineBetween(68, 62, 94, 18);
  circle(g, 96, 14, 9, 0xffd9b3);
  g.lineStyle(13, shirt, 1); g.lineBetween(32, 62, 14, 96);
  rr(g, 30, 106, 16, 44, 6, 0x2b3a55); rr(g, 54, 106, 16, 44, 6, 0x2b3a55);
  rr(g, 14, 58, 18, 40, 8, 0xf58220);
}

function drawSchool(g) {
  // ベージュのレンガ調校舎・淡い屋根・クリーム色のアーチ・濃緑の看板
  rr(g, 20, 90, 460, 190, 6, 0xe8d5b5);
  g.lineStyle(2, 0xc9ae82, 0.7);
  for (let y = 110; y < 280; y += 22) g.lineBetween(20, y, 480, y);
  g.fillStyle(0xd9c9a8, 1); g.fillTriangle(0, 92, 250, 18, 500, 92); // 屋根
  for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) {
    if (r === 2 && c >= 2 && c <= 4) continue;
    rr(g, 44 + c * 62, 112 + r * 52, 40, 34, 4, 0x9fd4e8);
  }
  // クリーム色のアーチ（玄関）
  g.fillStyle(0xfff3d6, 1); g.fillEllipse(250, 196, 130, 110);
  rr(g, 185, 196, 130, 84, 4, 0xfff3d6);
  rr(g, 222, 216, 56, 64, 20, 0x6b4a2b);
  // 濃緑の看板
  rr(g, 150, 96, 200, 34, 6, 0x00582e);
}

function drawTrain(g) {
  rr(g, 6, 30, 388, 92, 18, 0xdfe6ea);
  g.lineStyle(4, 0x8a979e, 1); g.strokeRoundedRect(6, 30, 388, 92, 18);
  rr(g, 6, 88, 388, 16, 4, 0x1e9e4a);
  for (let i = 0; i < 6; i++) rr(g, 24 + i * 62, 46, 46, 34, 6, 0x9fd4e8);
  circle(g, 60, 132, 14, 0x333333); circle(g, 340, 132, 14, 0x333333);
}

function drawPlane(g) {
  g.fillStyle(0xf2f5f7, 1); g.fillEllipse(150, 60, 290, 54);
  g.fillTriangle(40, 52, 6, 6, 66, 58);              // 尾翼
  g.fillStyle(0x2470c9, 1); g.fillTriangle(40, 52, 6, 6, 40, 58);
  g.fillStyle(0xd7dee3, 1); g.fillTriangle(140, 76, 200, 118, 228, 74); // 主翼
  for (let i = 0; i < 9; i++) circle(g, 84 + i * 22, 52, 6, 0x9fd4e8);
}

function drawTree(g) {
  rr(g, 44, 96, 14, 56, 5, 0x6b4a2b);
  circle(g, 51, 62, 46, 0x2e8b3a);
  circle(g, 26, 84, 30, 0x37a047);
  circle(g, 78, 84, 30, 0x27803a);
}

function drawHouse(g) {
  rr(g, 16, 78, 128, 84, 4, 0xf3e3c2);
  g.fillStyle(0xb5542d, 1); g.fillTriangle(4, 80, 80, 22, 156, 80);
  rr(g, 34, 96, 30, 30, 4, 0x9fd4e8); rr(g, 96, 96, 30, 30, 4, 0x9fd4e8);
  rr(g, 66, 116, 28, 46, 4, 0x6b4a2b);
}

function drawBuilding(g) {
  rr(g, 22, 10, 96, 180, 4, 0xcfd8dc);
  for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++)
    rr(g, 36 + c * 30, 26 + r * 28, 20, 18, 3, 0x9fd4e8);
}

function drawBusStopSign(g) {
  rr(g, 34, 40, 8, 110, 3, 0x666666);
  circle(g, 38, 34, 34, 0x008c44);
  g.lineStyle(5, 0xffffff, 1); g.strokeCircle(38, 34, 27);
}

function drawTrafficLight(g, lit) {
  rr(g, 26, 60, 8, 110, 3, 0x444444);
  rr(g, 2, 4, 56, 62, 10, 0x2b2b2b);
  circle(g, 16, 22, 9, lit === 'red' ? 0xff2a2a : 0x5a2222);
  circle(g, 30, 22, 9, lit === 'yellow' ? 0xffc400 : 0x5a4a16);
  circle(g, 44, 22, 9, lit === 'green' ? 0x22dd66 : 0x1d4a2c);
  rr(g, 2, 40, 56, 18, 6, 0x3a3a3a);
}

function drawSpeedSign(g) {
  rr(g, 34, 56, 8, 94, 3, 0x666666);
  circle(g, 38, 34, 34, 0xffffff);
  g.lineStyle(9, 0xd7263d, 1); g.strokeCircle(38, 34, 29);
}

function drawItemOrb(g) {
  circle(g, 40, 40, 36, 0xffe600, 0.92);
  g.lineStyle(5, 0xf58220, 1); g.strokeCircle(40, 40, 34);
  circle(g, 28, 26, 10, 0xffffff, 0.75);
}

function drawLandmarkBoard(g) {
  rr(g, 60, 66, 12, 84, 4, 0x6b4a2b); rr(g, 188, 66, 12, 84, 4, 0x6b4a2b);
  rr(g, 6, 8, 248, 66, 12, 0x0b5a34);
  g.lineStyle(5, 0xffffff, 1); g.strokeRoundedRect(12, 14, 236, 54, 9);
}

function drawDirectionSign(g) {
  // 青い方向案内標識（文字はラベルで重ねる）
  rr(g, 86, 92, 10, 84, 3, 0x666666);
  rr(g, 4, 8, 176, 88, 10, 0x1450a0);
  g.lineStyle(5, 0xffffff, 1); g.strokeRoundedRect(10, 14, 164, 76, 8);
  g.fillStyle(0xffffff, 1);
  g.fillTriangle(138, 30, 162, 52, 138, 74);
  rr(g, 112, 44, 30, 16, 3, 0xffffff);
}

function drawStopSign(g) {
  // 一時停止（赤い逆三角形）
  rr(g, 34, 66, 8, 88, 3, 0x666666);
  g.fillStyle(0xd7263d, 1);
  g.beginPath(); g.moveTo(4, 10); g.lineTo(72, 10); g.lineTo(38, 68); g.closePath(); g.fillPath();
  g.lineStyle(5, 0xffffff, 1);
  g.beginPath(); g.moveTo(13, 17); g.lineTo(63, 17); g.lineTo(38, 58); g.closePath(); g.strokePath();
}

function drawCrossingSign(g) {
  // 踏切注意（黄色いひし形）
  rr(g, 34, 72, 8, 82, 3, 0x666666);
  g.fillStyle(0xffc400, 1);
  g.beginPath(); g.moveTo(38, 2); g.lineTo(74, 38); g.lineTo(38, 74); g.lineTo(2, 38); g.closePath(); g.fillPath();
  g.lineStyle(4, 0x222222, 1);
  g.beginPath(); g.moveTo(38, 9); g.lineTo(67, 38); g.lineTo(38, 67); g.lineTo(9, 38); g.closePath(); g.strokePath();
  g.lineStyle(7, 0x222222, 1);
  g.lineBetween(24, 24, 52, 52); g.lineBetween(52, 24, 24, 52);
}

function drawStreetlight(g) {
  rr(g, 10, 30, 7, 150, 3, 0x555f66);
  g.lineStyle(7, 0x555f66, 1); g.lineBetween(13, 34, 62, 20);
  rr(g, 52, 12, 34, 13, 6, 0x333a40);
  circle(g, 69, 26, 7, 0xfff2b0);
}

function drawShopFallback(g) {
  rr(g, 10, 70, 220, 110, 4, 0xf2ede2);
  rr(g, 0, 44, 240, 34, 6, 0x2470c9);
  rr(g, 24, 96, 80, 60, 4, 0x9fd4e8); rr(g, 126, 96, 80, 60, 4, 0x9fd4e8);
  rr(g, 96, 118, 48, 62, 4, 0x6b4a2b);
}

function drawHouseFallback(g, roof, wall) {
  rr(g, 20, 84, 200, 96, 4, wall);
  g.fillStyle(roof, 1); g.fillTriangle(4, 86, 120, 24, 236, 86);
  rr(g, 44, 104, 42, 42, 4, 0x9fd4e8); rr(g, 154, 104, 42, 42, 4, 0x9fd4e8);
  rr(g, 102, 118, 36, 62, 4, 0x6b4a2b);
}

const GENERATORS = [
  ['bus-rear', 200, 210, drawBusRear],
  ['bus-side', 400, 220, drawBusSide],
  ['car-red', 200, 170, (g) => drawCar(g, 0xd7263d)],
  ['car-blue', 200, 170, (g) => drawCar(g, 0x2470c9)],
  ['car-white', 200, 170, (g) => drawCar(g, 0xf2f2f2)],
  ['car-red-front', 200, 170, (g) => drawCar(g, 0xd7263d, { front: true })],
  ['car-blue-front', 200, 170, (g) => drawCar(g, 0x2470c9, { front: true })],
  ['car-white-front', 200, 170, (g) => drawCar(g, 0xf2f2f2, { front: true })],
  ['sports-car', 200, 170, (g) => drawCar(g, 0xffc400, { sports: true })],
  ['police-car', 200, 170, (g) => drawCar(g, 0xffffff, { police: true })],
  ['student-wave', 110, 160, (g) => drawStudent(g, 0x2470c9, 0x333333)],
  ['student-wave2', 110, 160, (g) => drawStudent(g, 0xe85d8a, 0x5a3a1a)],
  ['student-wave3', 110, 160, (g) => drawStudent(g, 0x5a5a5a, 0x222222)],
  ['student-wave4', 110, 160, (g) => drawStudent(g, 0x2b3a6b, 0x111111)],
  ['item-unagi', 80, 80, drawItemOrb],
  ['item-suika', 80, 80, drawItemOrb],
  ['item-satsumaimo', 80, 80, drawItemOrb],
  ['item-onigiri', 80, 80, drawItemOrb],
  ['item-rakkasei', 80, 80, drawItemOrb],
  ['school', 500, 290, drawSchool],
  ['train', 400, 150, drawTrain],
  ['plane', 300, 130, drawPlane],
  ['tree', 104, 156, drawTree],
  ['house', 160, 166, drawHouse],
  ['building', 140, 196, drawBuilding],
  ['bus-stop-sign', 76, 154, drawBusStopSign],
  ['traffic-red', 60, 172, (g) => drawTrafficLight(g, 'red')],
  ['traffic-yellow', 60, 172, (g) => drawTrafficLight(g, 'yellow')],
  ['traffic-green', 60, 172, (g) => drawTrafficLight(g, 'green')],
  ['speed-sign', 76, 154, drawSpeedSign],
  ['item-orb', 80, 80, drawItemOrb],
  ['landmark-board', 260, 154, drawLandmarkBoard],
  ['direction-sign', 184, 180, drawDirectionSign],
  ['stop-sign', 76, 158, drawStopSign],
  ['crossing-sign', 76, 158, drawCrossingSign],
  ['streetlight', 92, 184, drawStreetlight],
  ['shop', 240, 184, drawShopFallback],
  ['machiya', 240, 184, (g) => drawHouseFallback(g, 0x3a3a3a, 0xe8dcc4)],
  ['utility-pole', 90, 260, (g) => { rr(g, 40, 20, 10, 240, 3, 0x6b5a4a); rr(g, 6, 34, 78, 8, 3, 0x6b5a4a); rr(g, 14, 62, 62, 7, 3, 0x6b5a4a); }],
  ['torii', 220, 220, (g) => { g.fillStyle(0xc22e2e, 1); g.fillRect(8, 18, 204, 20); g.fillRect(28, 58, 164, 14); g.fillRect(40, 18, 22, 202); g.fillRect(158, 18, 22, 202); }],
  ['michinoeki', 280, 184, (g) => drawHouseFallback(g, 0x5a6e46, 0xf3e3c2)],
  ['station', 280, 184, (g) => drawHouseFallback(g, 0x4a5a6a, 0xeef0ee)],
  ['shed', 220, 160, (g) => drawHouseFallback(g, 0x7a7f85, 0xd8cfc0)],
  ['pine-tree', 160, 240, (g) => { rr(g, 72, 130, 16, 110, 6, 0x6b4a2b); circle(g, 80, 80, 66, 0x2e6b34); circle(g, 40, 116, 40, 0x35793c); circle(g, 122, 116, 40, 0x285e2e); }],
];

// 素材で読み込めなかったキーだけ図形描画で補う
export function generateFallbackTextures(scene) {
  for (const [key, w, h, fn] of GENERATORS) {
    if (scene.textures.exists(key)) continue;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    fn(g);
    g.generateTexture(key, w, h);
    g.destroy();
  }
}
