// Lantern Tide engine: pure game logic with a seeded RNG. The browser UI
// (main.js) and the headless tests (test.mjs) drive exactly this code.

import { SPECIES, SPECIES_BY_ID, BAITS, BAIT_BY_ID, UPGRADES, UPGRADE_BY_ID,
  WEATHERS, SNACKS } from './data.js';

export const MAX_DEPTH = 30;
export const JUNK = [
  { id: 'boot', name: 'Old Boot', icon: '🥾', value: 1, desc: 'Someone, somewhere, hops.' },
  { id: 'bottle', name: 'Message Bottle', icon: '🍾', value: 25, desc: '“The big one bites at dusk.” — M.' },
  { id: 'tin', name: 'Tin Lantern', icon: '🏮', value: 18, desc: 'Dented, but it still glows a little.' },
  { id: 'coin', name: 'Sunken Coin Purse', icon: '👛', value: 60, desc: 'The lake pays its debts eventually.' },
  { id: 'weed', name: 'Knot of Riverweed', icon: '🌿', value: 0, desc: 'Vegetarian fishing. It counts, barely.' },
];

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Mulberry32; the state lives inside the save so runs are reproducible.
export function nextRandom(state) {
  state.rng = (state.rng + 0x6D2B79F5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rand = (s, a, b) => a + nextRandom(s) * (b - a);
const pick = (s, arr) => arr[Math.floor(nextRandom(s) * arr.length)];

export function newGame(seed = 'lantern') {
  const state = {
    version: 1, seed, rng: hashSeed(seed),
    day: 1, hour: 6.2, weather: 'clear', weatherIn: 4,
    coins: 60, energy: 100,
    baitInv: { worm: 12, shrimp: 3, corn: 4, glowgrub: 1 },
    lures: { minnow: false, spoon: false },
    selectedBait: 'worm',
    upgrades: Object.fromEntries(UPGRADES.map((u) => [u.id, 0])),
    creel: [], almanac: {}, quests: [], questSeq: 0,
    totals: { caught: 0, earned: 0, casts: 0, biggest: 0, snapped: 0 },
  };
  state.quests = [makeQuest(state), makeQuest(state), makeQuest(state)];
  return state;
}

export function phaseOf(hour) {
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 17.5) return 'day';
  if (hour >= 17.5 && hour < 20.5) return 'dusk';
  return 'night';
}

export function stats(state) {
  const fx = {};
  for (const u of UPGRADES) Object.assign(fx, u.tiers[state.upgrades[u.id]].fx);
  return fx;
}

// --- time & weather ---------------------------------------------------------
const WEATHER_NEXT = {
  clear: ['clear', 'breeze', 'breeze', 'rain', 'fog'],
  breeze: ['clear', 'breeze', 'rain', 'rain', 'fog'],
  rain: ['rain', 'breeze', 'storm', 'clear', 'fog'],
  fog: ['fog', 'clear', 'breeze', 'rain'],
  storm: ['rain', 'breeze', 'clear'],
};
export function advanceTime(state, hours) {
  state.hour += hours;
  state.weatherIn -= hours;
  while (state.hour >= 24) { state.hour -= 24; state.day += 1; }
  if (state.weatherIn <= 0) {
    state.weather = pick(state, WEATHER_NEXT[state.weather]);
    state.weatherIn = rand(state, 2.5, 6);
    return state.weather;
  }
  return null;
}
export function sleep(state) {
  state.day += 1; state.hour = 6.0; state.energy = 100;
  state.weather = pick(state, WEATHER_NEXT[state.weather]);
  state.weatherIn = rand(state, 3, 6);
}

// --- casting ----------------------------------------------------------------
// power 0..1 from the timing bar, quality 0..1 from stopping in the sweet
// spot. A perfect release flies true; a poor one splashes short and wide.
export function castDistance(state, power, quality) {
  const fx = stats(state);
  const base = 6 + power * 34 * fx.power;
  const wobble = (1 - quality) * rand(state, 0.55, 0.9);
  return Math.max(4, Math.min(48, base * (0.72 + 0.28 * quality) * (1 - wobble * 0.25)));
}
export const maxDepthAt = (dist) => Math.min(MAX_DEPTH, 3 + dist * 0.68);
export const zoneOf = (dist) =>
  dist < 14 ? 'Shallows' : dist < 24 ? 'Reed Beds' : dist < 34 ? 'Deep Water' : 'The Abyss Edge';

// --- what bites -------------------------------------------------------------
export function speciesWeight(state, sp, ctx) {
  const fx = stats(state);
  const phase = phaseOf(state.hour);
  let w = [100, 46, 18, 6, 1.7][sp.rarity];
  // depth band
  if (ctx.depth >= sp.depth[0] && ctx.depth <= sp.depth[1]) w *= 6;
  else {
    const off = ctx.depth < sp.depth[0] ? sp.depth[0] - ctx.depth : ctx.depth - sp.depth[1];
    w *= Math.exp(-off / 4.5);
  }
  // cast distance
  w *= Math.exp(-Math.abs(ctx.dist - sp.dist) / 16);
  // time of day (legendaries keep strict hours)
  w *= sp.times.includes(phase) ? 4 : (sp.rarity >= 4 ? 0.015 : 0.1);
  // weather
  w *= sp.weathers.includes(state.weather) ? 2.6 : 0.45;
  // bait: a listed bait is a feast, a worm is a shrug, anything else is odd
  if (sp.baits.includes(ctx.bait)) w *= 5;
  else if (ctx.bait === 'worm') w *= 0.85;
  else w *= 0.22;
  // lantern light and luck draw the rare ones in
  if (sp.rarity >= 2) w *= 1 + (fx.rare + fx.luck) * (sp.rarity - 1) * 2.2;
  if (phase === 'night') w *= fx.nightBite;
  return w;
}

export function pickSpecies(state, ctx) {
  if (nextRandom(state) < 0.055) return { junk: pick(state, JUNK) };
  const weights = SPECIES.map((sp) => speciesWeight(state, sp, ctx));
  let total = weights.reduce((a, b) => a + b, 0);
  let roll = nextRandom(state) * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return { species: SPECIES[i] };
  }
  return { species: SPECIES[0] };
}

// Seconds until the bobber goes under. Right bait, right weather, lantern
// light at night: all shorten the wait. Lures need movement (ctx.moving).
export function biteWait(state, ctx, species) {
  const fx = stats(state);
  let rate = WEATHERS[state.weather].bite;
  if (species) rate *= species.baits.includes(ctx.bait) ? 1.7 : ctx.bait === 'worm' ? 0.9 : 0.55;
  if (BAIT_BY_ID[ctx.bait]?.lure) rate *= ctx.moving ? 1.5 : 0.45;
  if (phaseOf(state.hour) === 'night') rate *= fx.nightBite;
  const base = rand(state, 3.5, 9);
  return Math.max(1.1, Math.min(16, base / rate));
}

export function rollWeight(state, sp) {
  // Skewed small; the top of the range is a story you tell for years.
  const t = Math.pow(nextRandom(state), 1.6);
  return +(sp.w[0] + t * (sp.w[1] - sp.w[0])).toFixed(2);
}
// Value grows slower than weight: a 30 kg legend is a jackpot, not a bank.
export const fishValue = (sp, weight) =>
  Math.max(1, Math.round(sp.value * Math.pow(weight, 0.72) * (1 + sp.rarity * 0.3) * 0.85));

// --- the reel-in fight ------------------------------------------------------
// Hold to reel: distance closes, tension climbs. Release: tension falls but
// a running fish takes line. Keep tension in the green to tire it out.
export function newReel(state, sp, weight, dist) {
  return {
    speciesId: sp.id, weight, dist, startDist: dist,
    tension: 0.25, stamina: 0.5 + sp.fight * 0.5 + weight / Math.max(4, sp.w[1]) * 0.5,
    mood: 'rest', moodIn: rand(state, 0.8, 1.8), snap: 0, time: 0, done: null,
  };
}
export function stepReel(state, reel, holding, dt) {
  if (reel.done) return reel.done;
  const sp = SPECIES_BY_ID[reel.speciesId];
  const fx = stats(state);
  reel.time += dt;
  reel.moodIn -= dt;
  if (reel.moodIn <= 0) {
    reel.mood = reel.mood === 'run' ? 'rest' : (nextRandom(state) < 0.72 ? 'run' : 'rest');
    reel.moodIn = reel.mood === 'run' ? rand(state, 0.9, 1.9) / Math.sqrt(sp.fight)
                                      : rand(state, 0.8, 1.7);
    // A fresh run surges against a held line — the moment lines snap.
    if (reel.mood === 'run' && holding) reel.tension += 0.08 * sp.fight / fx.strength;
  }
  const pull = sp.fight * (0.35 + reel.stamina * 0.65);
  if (holding) {
    const gain = (2.5 * fx.reel) * (reel.mood === 'run' ? 0.18 : 1)
      * (1.2 - reel.stamina * 0.5) / (0.65 + sp.fight * 0.42);
    reel.dist -= gain * dt;
    reel.tension += (reel.mood === 'run' ? 0.62 : 0.23) * pull / fx.strength * dt * 2.2;
  } else {
    reel.tension -= 0.85 * dt;
    if (reel.mood === 'run') reel.dist += pull * 3.1 * reel.stamina * dt;
  }
  reel.tension = Math.max(0, Math.min(1.25, reel.tension));
  // Green zone tires the fish; slack line lets it recover a little.
  if (reel.tension > 0.32 && reel.tension < 0.85) reel.stamina -= dt * 0.14;
  else if (reel.tension <= 0.1) reel.stamina += dt * 0.05;
  reel.stamina = Math.max(0.12, Math.min(1.6, reel.stamina));
  if (reel.tension >= 1) reel.snap += dt; else reel.snap = Math.max(0, reel.snap - dt * 1.2);
  if (reel.snap > 0.5) reel.done = 'snapped';
  else if (reel.dist <= 0.4) reel.done = 'caught';
  else if (reel.dist > reel.startDist + 11) reel.done = 'escaped';
  else if (reel.time > 90) reel.done = 'escaped';
  return reel.done;
}

// --- recording a catch ------------------------------------------------------
export function recordCatch(state, sp, weight, ctx) {
  const value = fishValue(sp, weight);
  const first = !state.almanac[sp.id];
  const entry = state.almanac[sp.id] || { count: 0, best: 0 };
  entry.count += 1; entry.best = Math.max(entry.best, weight);
  state.almanac[sp.id] = entry;
  state.totals.caught += 1;
  state.totals.biggest = Math.max(state.totals.biggest, weight);
  const fx = stats(state);
  let kept = false;
  if (state.creel.length < fx.capacity) {
    state.creel.push({ speciesId: sp.id, weight, value }); kept = true;
  }
  const done = questEvent(state, { kind: 'catch', sp, weight, value, first, ctx });
  return { value, first, kept, questsDone: done };
}

// --- quests -----------------------------------------------------------------
const QUEST_KINDS = [
  { kind: 'count', make: (s) => { const n = pick(s, [3, 5, 8]); return { target: n, reward: n * 14, label: `Catch ${n} fish` }; } },
  { kind: 'rare', make: (s) => { const n = pick(s, [1, 2]); return { target: n, reward: 90 * n, label: `Catch ${n} rare-or-better fish` }; } },
  { kind: 'new', make: () => ({ target: 1, reward: 70, label: 'Discover a new species for the almanac' }) },
  { kind: 'weight', make: (s) => { const n = pick(s, [4, 8, 14]); return { target: n, reward: n * 11, label: `Land ${n} kg of fish in total` }; } },
  { kind: 'night', make: (s) => { const n = pick(s, [2, 3]); return { target: n, reward: n * 34, label: `Catch ${n} fish at night` }; } },
  { kind: 'rain', make: (s) => { const n = pick(s, [2, 3]); return { target: n, reward: n * 30, label: `Catch ${n} fish in the rain` }; } },
  { kind: 'deep', make: (s) => { const n = pick(s, [1, 2]); return { target: n, reward: n * 55, label: `Catch ${n} fish below 16 m` }; } },
  { kind: 'big', make: (s) => { const n = pick(s, [3, 5]); return { target: 1, need: n, reward: n * 26, label: `Land a single fish of ${n} kg or more` }; } },
];
export function makeQuest(state) {
  const def = pick(state, QUEST_KINDS);
  const q = def.make(state);
  return { id: ++state.questSeq, kind: def.kind, progress: 0, ...q };
}
export function questEvent(state, ev) {
  const completed = [];
  for (const q of state.quests) {
    let add = 0;
    if (q.kind === 'count') add = 1;
    else if (q.kind === 'rare' && ev.sp.rarity >= 2) add = 1;
    else if (q.kind === 'new' && ev.first) add = 1;
    else if (q.kind === 'weight') add = ev.weight;
    else if (q.kind === 'night' && ev.ctx.phase === 'night') add = 1;
    else if (q.kind === 'rain' && ev.ctx.weather === 'rain') add = 1;
    else if (q.kind === 'deep' && ev.ctx.depth >= 16) add = 1;
    else if (q.kind === 'big' && ev.weight >= q.need) add = 1;
    if (!add) continue;
    q.progress = Math.min(q.target, +(q.progress + add).toFixed(2));
    if (q.progress >= q.target) completed.push(q);
  }
  for (const q of completed) {
    state.coins += q.reward;
    state.quests[state.quests.indexOf(q)] = makeQuest(state);
  }
  return completed;
}

// --- shop -------------------------------------------------------------------
export function baitAvailable(state, baitId) {
  const bait = BAIT_BY_ID[baitId];
  return bait.lure ? state.lures[baitId] : (state.baitInv[baitId] || 0) > 0;
}
export function consumeBait(state, baitId) {
  const bait = BAIT_BY_ID[baitId];
  if (!bait.lure) state.baitInv[baitId] = Math.max(0, (state.baitInv[baitId] || 0) - 1);
}
export function buyBait(state, baitId, qty = 5) {
  const bait = BAIT_BY_ID[baitId];
  if (bait.lure) {
    if (state.lures[baitId] || state.coins < bait.price) return false;
    state.coins -= bait.price; state.lures[baitId] = true; return true;
  }
  const cost = bait.price * qty;
  if (state.coins < cost) return false;
  state.coins -= cost;
  state.baitInv[baitId] = (state.baitInv[baitId] || 0) + qty;
  return true;
}
export function buyUpgrade(state, trackId) {
  const track = UPGRADE_BY_ID[trackId];
  const tier = state.upgrades[trackId];
  if (tier >= track.tiers.length - 1) return false;
  const cost = track.tiers[tier + 1].cost;
  if (state.coins < cost) return false;
  state.coins -= cost; state.upgrades[trackId] += 1; return true;
}
export function buySnack(state, snackId) {
  const snack = SNACKS.find((s) => s.id === snackId);
  if (!snack || state.coins < snack.price || state.energy >= 100) return false;
  state.coins -= snack.price;
  state.energy = Math.min(100, state.energy + snack.energy);
  return true;
}
export function sellCreel(state) {
  const total = state.creel.reduce((a, f) => a + f.value, 0);
  state.creel = [];
  state.coins += total; state.totals.earned += total;
  return total;
}
export function sellOne(state, index) {
  const [fish] = state.creel.splice(index, 1);
  if (!fish) return 0;
  state.coins += fish.value; state.totals.earned += fish.value;
  return fish.value;
}
export { SPECIES, SPECIES_BY_ID, BAITS, BAIT_BY_ID, UPGRADES, WEATHERS, SNACKS };
