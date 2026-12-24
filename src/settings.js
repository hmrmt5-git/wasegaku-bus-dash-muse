// ゲーム速度設定（スピード調整）。選択は端末内（localStorage）に保存される。
// factor はレース中の時間の進み方そのものに掛かる（走行・交通・タイマーが一貫して
// ゆっくり／はやくなる）ので、「ゆっくり」は初心者・子どもでも止まりやすく遊べる。
export const SPEED_OPTIONS = [
  ['slow', '🐢 ゆっくり', 0.55],
  ['normal', '🚌 ふつう', 1.0],
  ['fast', '🚀 はやい', 1.35],
];

const KEY = 'busdash-speed';

export function loadSpeedKey() {
  try {
    const v = localStorage.getItem(KEY);
    return SPEED_OPTIONS.some(([k]) => k === v) ? v : 'normal';
  } catch (e) { return 'normal'; }
}

export function saveSpeedKey(key) {
  try { localStorage.setItem(KEY, key); } catch (e) { /* 保存できなくても遊べる */ }
}

export function speedFactor(key) {
  const found = SPEED_OPTIONS.find(([k]) => k === key);
  return found ? found[2] : 1.0;
}

export function speedLabel(key) {
  const found = SPEED_OPTIONS.find(([k]) => k === key);
  return found ? found[1] : '🚌 ふつう';
}
