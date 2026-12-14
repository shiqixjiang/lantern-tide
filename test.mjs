// Lantern Tide engine tests: `node test.mjs`
// A bot angler plays thousands of casts through the real engine and asserts
// the invariants the UI relies on (species reachability, reel termination,
// quest/economy sanity, determinism, balance).
import assert from 'node:assert';
import { SPECIES, SPECIES_BY_ID, BAITS } from './game/src/data.js';
import {
  newGame, phaseOf, stats, advanceTime, sleep, castDistance, maxDepthAt,
  zoneOf, speciesWeight, pickSpecies, biteWait, rollWeight, fishValue,
  newReel, stepReel, recordCatch, baitAvailable, consumeBait, buyBait,
  buyUpgrade, buySnack, sellCreel,
} from './game/src/engine.js';

let checks = 0;
const ok = (cond, msg) => { assert(cond, msg); checks++; };

// --- determinism: same seed, same lake -------------------------------------
{
  const ctx = { dist: 24, depth: 8, bait: 'worm', moving: false };
  const seq = (seed) => {
    const s = newGame(seed);
    return Array.from({ length: 30 }, () => pickSpecies(s, ctx).species?.id || 'junk');
  };
  assert.deepStrictEqual(seq('same'), seq('same')); checks++;
  ok(seq('same').join() !== seq('other').join(), 'different seeds, different lakes');
}

// --- casting geometry --------------------------------------------------------
{
  const s = newGame('cast');
  ok(castDistance(s, 0.9, 1) > castDistance(s, 0.3, 1), 'more power, farther cast');
  const perfect = Array.from({ length: 20 }, () => castDistance(s, 0.78, 1));
  const sloppy = Array.from({ length: 20 }, () => castDistance(s, 0.78, 0));
  ok(Math.min(...perfect) > Math.max(...sloppy) * 0.8, 'sweet-spot release flies truer');
  ok(maxDepthAt(48) === 30 && maxDepthAt(6) < 9, 'far casts reach deep water');
  ok(zoneOf(8) === 'Shallows' && zoneOf(44) === 'The Abyss Edge', 'zones by distance');
  s.upgrades.rod = 3;
  ok(castDistance(s, 1, 1) > 40, 'best rod reaches the abyss edge');
}

// --- every species is reachable in its own conditions ------------------------
const HOUR_FOR = { dawn: 6.5, day: 12, dusk: 19, night: 23 };
for (const sp of SPECIES) {
  const s = newGame('reach-' + sp.id);
  s.hour = HOUR_FOR[sp.times[0]];
  s.weather = sp.weathers[0];
  s.upgrades = { rod: 3, reel: 3, line: 3, lantern: 3, creel: 3, charm: 3 };
  const ctx = {
    dist: sp.dist, depth: (sp.depth[0] + sp.depth[1]) / 2,
    bait: sp.baits[0], moving: true,
  };
  const mine = speciesWeight(s, sp, ctx);
  const total = SPECIES.reduce((a, o) => a + speciesWeight(s, o, ctx), 0);
  ok(mine / total > 0.0015, `${sp.name} has a real chance at home (${(mine / total * 100).toFixed(2)}%)`);
  // and it actually shows up in simulation (legendaries get more casts)
  const casts = sp.rarity >= 4 ? 6000 : 2500;
  let seen = 0;
  for (let i = 0; i < casts; i++) if (pickSpecies(s, ctx).species?.id === sp.id) seen++;
  ok(seen > 0, `${sp.name} appears within ${casts} ideal casts (saw ${seen})`);
  const w = rollWeight(s, sp);
  ok(w >= sp.w[0] && w <= sp.w[1], `${sp.name} weight in range`);
  ok(fishValue(sp, w) >= 1, `${sp.name} worth something`);
  const wait = biteWait(s, ctx, sp);
  ok(wait >= 1.1 && wait <= 16, `${sp.name} bite wait bounded (${wait.toFixed(1)}s)`);
}

// --- the reel fight: terminates, skill matters, gear matters -----------------
function fight(state, sp, weight, dist) {
  const reel = newReel(state, sp, weight, dist);
  let guard = 0, holding = true;
  while (!reel.done && guard++ < 60 * 120) {
    // Bot with human-ish reactions: it only re-decides every 0.15 s.
    if (guard % 9 === 0)
      holding = reel.tension < 0.74 && !(reel.mood === 'run' && reel.tension > 0.45);
    stepReel(state, reel, holding, 1 / 60);
    ok(reel.tension >= 0 && reel.tension <= 1.25, 'tension bounded');
  }
  ok(reel.done, 'fight terminates');
  return reel.done;
}
{
  const rates = {};
  for (const [label, tier] of [['starter', 0], ['best', 3]]) {
    for (const rarity of [0, 2, 4]) {
      const s = newGame(`fight-${label}-${rarity}`);
      s.upgrades = { rod: tier, reel: tier, line: tier, lantern: tier, creel: tier, charm: tier };
      const pool = SPECIES.filter((sp) => sp.rarity === rarity);
      let caught = 0;
      for (let i = 0; i < 120; i++) {
        const sp = pool[i % pool.length];
        if (fight(s, sp, (sp.w[0] + sp.w[1]) / 2, sp.dist) === 'caught') caught++;
      }
      rates[`${label}-r${rarity}`] = caught / 120;
    }
  }
  console.log('bot catch rates:', Object.entries(rates)
    .map(([k, v]) => `${k} ${(v * 100).toFixed(0)}%`).join(' · '));
  ok(rates['starter-r0'] > 0.75, 'commons are friendly on starter gear');
  ok(rates['best-r4'] > 0.25, 'legendaries are landable on best gear');
  ok(rates['best-r4'] >= rates['starter-r4'], 'better gear never hurts');
  ok(rates['starter-r4'] < rates['starter-r0'], 'legendaries fight harder than commons');
  // Holding forever must snap against a strong fish; never holding must fail.
  const s = newGame('reckless');
  const reel = newReel(s, SPECIES_BY_ID.leviathan, 40, 42);
  let guard = 0;
  while (!reel.done && guard++ < 60 * 120) stepReel(s, reel, true, 1 / 60);
  ok(reel.done === 'snapped', 'holding through runs snaps the line');
  const reel2 = newReel(s, SPECIES_BY_ID.perch, 0.6, 14);
  guard = 0;
  while (!reel2.done && guard++ < 60 * 120) stepReel(s, reel2, false, 1 / 60);
  ok(reel2.done !== 'caught', 'never reeling never catches');
}

// --- a bot plays 30 days: economy, quests, almanac ---------------------------
{
  const s = newGame('bot-month');
  let questsDone = 0;
  for (let day = 0; day < 30; day++) {
    while (s.energy >= 5) {
      // pick a bait we own, preferring variety; restock worms when broke-ish
      const owned = BAITS.filter((b) => baitAvailable(s, b.id));
      if (!owned.length) { if (!buyBait(s, 'worm')) break; continue; }
      const bait = owned[day % owned.length].id;
      s.energy -= 5; s.totals.casts += 1;
      const dist = castDistance(s, 0.55 + (day % 5) * 0.1, 0.9);
      const depth = Math.min(maxDepthAt(dist), 2 + (s.totals.casts % 9) * 3.2);
      const ctx = { dist, depth, bait, moving: true, phase: phaseOf(s.hour), weather: s.weather };
      const pick = pickSpecies(s, ctx);
      if (pick.junk) {
        s.coins += pick.junk.value; consumeBait(s, bait);
      } else {
        const weight = rollWeight(s, pick.species);
        if (fight(s, pick.species, weight, dist) === 'caught') {
          const res = recordCatch(s, pick.species, weight, ctx);
          questsDone += res.questsDone.length;
          ok(s.creel.length <= stats(s).capacity, 'creel never overflows');
        }
        consumeBait(s, bait);
      }
      advanceTime(s, 0.45);
      ok(s.coins >= 0 && s.energy >= 0, 'coins/energy never negative');
      ok(s.quests.length === 3, 'always three quests');
      for (const q of s.quests) ok(q.progress <= q.target, 'quest progress capped');
    }
    sellCreel(s);
    // spend on the cheapest available upgrade, keep a bait float
    for (const track of ['rod', 'reel', 'line', 'lantern', 'creel', 'charm'])
      if (s.coins > 500) buyUpgrade(s, track);
    if (!baitAvailable(s, 'shrimp') && s.coins > 200) buyBait(s, 'shrimp');
    if (!s.lures.minnow && s.coins > 160) buyBait(s, 'minnow');
    sleep(s);
    ok(s.energy === 100 && s.hour === 6, 'sleep restores the angler');
  }
  const found = Object.keys(s.almanac).length;
  console.log(`bot month: ${s.totals.caught} fish, ${found}/${SPECIES.length} species, ` +
    `${questsDone} quests, 🪙${s.coins} left, biggest ${s.totals.biggest} kg`);
  ok(s.totals.caught > 120, 'bot catches plenty in a month');
  ok(found >= 12, 'bot discovers at least half the almanac');
  ok(questsDone >= 5, 'quests complete and pay out');
  ok(s.totals.earned > 1000, 'the lake pays its way');
}

// --- shop rules ----------------------------------------------------------------
{
  const s = newGame('shop');
  s.coins = 30;
  ok(!buyUpgrade(s, 'rod'), 'cannot afford rod upgrade yet');
  ok(buyBait(s, 'worm') && s.baitInv.worm === 17 && s.coins === 20, 'buying worms works');
  ok(!buyBait(s, 'spoon'), 'cannot afford the spoon yet');
  s.coins = 5000;
  ok(buyBait(s, 'spoon') && s.lures.spoon, 'buying a lure works');
  ok(!buyBait(s, 'spoon'), 'no duplicate lures');
  consumeBait(s, 'spoon');
  ok(baitAvailable(s, 'spoon'), 'lures are not consumed');
  for (let i = 0; i < 3; i++) ok(buyUpgrade(s, 'lantern'), 'lantern upgrades');
  ok(!buyUpgrade(s, 'lantern'), 'no tier beyond the last');
  ok(stats(s).nightBite > 2, 'star lantern draws night fish');
  s.energy = 40;
  ok(buySnack(s, 'bun') && s.energy === 95, 'snacks restore energy');
  s.energy = 100;
  ok(!buySnack(s, 'tea'), 'no snack at full energy');
  const before = s.coins;
  s.creel = [{ speciesId: 'perch', weight: 1, value: 25 }];
  ok(sellCreel(s) === 25 && s.coins === before + 25 && !s.creel.length, 'selling the creel');
}

// --- time & weather -------------------------------------------------------------
{
  const s = newGame('clock');
  s.hour = 23.5; const day = s.day;
  advanceTime(s, 1);
  ok(s.day === day + 1 && s.hour < 1, 'midnight rolls the day');
  ok(phaseOf(6.5) === 'dawn' && phaseOf(12) === 'day' &&
     phaseOf(19) === 'dusk' && phaseOf(23) === 'night', 'phases of the day');
  const seen = new Set();
  for (let i = 0; i < 400; i++) { advanceTime(s, 1); seen.add(s.weather); }
  ok(seen.size >= 4, `weather varies (${[...seen].join(', ')})`);
}

console.log(`All ${checks} checks passed.`);
