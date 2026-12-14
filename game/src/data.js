// Lantern Tide content tables: species, bait, tackle upgrades, weather.
// Everything here is declarative; engine.js decides what bites and when.

export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
export const RARITY_COLORS = ['#b8c7c2', '#7fd08a', '#5db7e8', '#c792ea', '#ffc857'];

export const WEATHERS = {
  clear:  { name: 'Clear',  icon: '☀', bite: 1.0,  desc: 'Glass-calm water, honest fishing.' },
  breeze: { name: 'Breeze', icon: '≋', bite: 1.15, desc: 'A ripple on the surface wakes the shallows.' },
  rain:   { name: 'Rain',   icon: '☂', bite: 1.35, desc: 'Rain rings the surface; fish feed boldly.' },
  fog:    { name: 'Fog',    icon: '☁', bite: 1.1,  desc: 'The lantern makes a small warm world.' },
  storm:  { name: 'Storm',  icon: 'ϟ', bite: 0.8,  desc: 'Wild water. Only the brave and the huge stir.' },
};

export const PHASES = {
  dawn:  { name: 'Dawn',  icon: '◐' },
  day:   { name: 'Day',   icon: '☀' },
  dusk:  { name: 'Dusk',  icon: '◑' },
  night: { name: 'Night', icon: '☾' },
};

// Baits are consumed on a catch or a snapped line. Lures (spoon, minnow)
// are reusable but only work while you keep the line moving (depth changes).
export const BAITS = [
  { id: 'worm',    name: 'Earthworm',    icon: '🪱', price: 2,  lure: false,
    desc: 'The honest classic. Everything nibbles a worm.' },
  { id: 'shrimp',  name: 'River Shrimp', icon: '🦐', price: 6,  lure: false,
    desc: 'Sweet and pink; bottom-feeders cannot resist.' },
  { id: 'corn',    name: 'Golden Corn',  icon: '🌽', price: 5,  lure: false,
    desc: 'Bright kernels that carp and bream hunt by sight.' },
  { id: 'minnow',  name: 'Silver Minnow', icon: '🐟', price: 40, lure: true,
    desc: 'Reusable lure. Predators chase it — keep adjusting depth.' },
  { id: 'spoon',   name: 'Brass Spoon',  icon: '🥄', price: 65, lure: true,
    desc: 'Reusable lure that flashes in deep, dark water.' },
  { id: 'glowgrub', name: 'Glow Grub',   icon: '✨', price: 14, lure: false,
    desc: 'Phosphorescent grub. Night things follow the light.' },
];
export const BAIT_BY_ID = Object.fromEntries(BAITS.map((b) => [b.id, b]));

// depth: preferred band in metres (water is 30 m deep at the far cast).
// dist: preferred cast distance in metres. times/weathers/baits: affinities.
export const SPECIES = [
  { id: 'minnow', name: 'Glass Minnow', rarity: 0, depth: [0, 4], dist: 8,
    times: ['dawn', 'day', 'dusk'], weathers: ['clear', 'breeze'], baits: ['worm'],
    w: [0.05, 0.3], value: 18, fight: 0.25, colors: ['#cfe8e2', '#8fc7bd'], shape: [1.5, 0.42],
    desc: 'So clear you can watch its heart hurry.' },
  { id: 'perch', name: 'Amber Perch', rarity: 0, depth: [1, 7], dist: 14,
    times: ['dawn', 'day', 'dusk'], weathers: ['clear', 'breeze', 'rain'], baits: ['worm', 'minnow'],
    w: [0.2, 1.1], value: 22, fight: 0.45, colors: ['#e8a94d', '#b96f2e'], shape: [1.7, 0.62],
    desc: 'Striped like late sunlight through reeds.' },
  { id: 'bream', name: 'Pale Bream', rarity: 0, depth: [3, 10], dist: 18,
    times: ['day', 'dusk'], weathers: ['clear', 'fog'], baits: ['corn', 'worm'],
    w: [0.4, 2.2], value: 16, fight: 0.4, colors: ['#d9d3b8', '#a8a078'], shape: [1.45, 0.85],
    desc: 'A slow silver plate that grazes the silt.' },
  { id: 'carp', name: 'Mirror Carp', rarity: 1, depth: [4, 12], dist: 22,
    times: ['dawn', 'day'], weathers: ['rain', 'breeze'], baits: ['corn', 'shrimp'],
    w: [1.0, 6.5], value: 20, fight: 0.85, colors: ['#c98f4e', '#8f5c2a'], shape: [1.9, 0.72],
    desc: 'Scales like coins scattered by a rich ghost.' },
  { id: 'catfish', name: 'Mud Catfish', rarity: 1, depth: [10, 22], dist: 26,
    times: ['dusk', 'night'], weathers: ['rain', 'fog'], baits: ['shrimp', 'worm'],
    w: [1.5, 9.0], value: 24, fight: 1.0, colors: ['#6b7a72', '#44534c'], shape: [2.3, 0.55],
    desc: 'Whiskers first, questions never.' },
  { id: 'pike', name: 'Reed Pike', rarity: 1, depth: [1, 6], dist: 16,
    times: ['dawn', 'dusk'], weathers: ['breeze', 'rain'], baits: ['minnow'],
    w: [0.8, 5.0], value: 30, fight: 1.05, colors: ['#7fae5a', '#4d7038'], shape: [2.6, 0.45],
    desc: 'A green torpedo with a grudge.' },
  { id: 'trout', name: 'Ember Trout', rarity: 1, depth: [2, 9], dist: 20,
    times: ['dawn', 'day'], weathers: ['clear', 'rain'], baits: ['worm', 'minnow'],
    w: [0.3, 2.4], value: 38, fight: 0.8, colors: ['#e07a4f', '#9c4a2e'], shape: [1.9, 0.55],
    desc: 'Flecked with sparks that never quite went out.' },
  { id: 'eel', name: 'Lantern Eel', rarity: 2, depth: [8, 20], dist: 24,
    times: ['night'], weathers: ['fog', 'rain'], baits: ['glowgrub', 'shrimp'],
    w: [0.5, 3.2], value: 55, fight: 0.9, colors: ['#f2d06b', '#b8932e'], shape: [3.1, 0.34],
    desc: 'It carries its own small lamp through the dark.' },
  { id: 'sturgeon', name: 'Old Sturgeon', rarity: 2, depth: [16, 28], dist: 34,
    times: ['day', 'night'], weathers: ['clear', 'fog'], baits: ['shrimp'],
    w: [4, 22], value: 48, fight: 1.5, colors: ['#8b93a3', '#5b6375'], shape: [2.5, 0.6],
    desc: 'Older than the dock, older than the village bell.' },
  { id: 'koi', name: 'Paper Koi', rarity: 2, depth: [0, 5], dist: 12,
    times: ['dawn', 'dusk'], weathers: ['clear'], baits: ['corn'],
    w: [0.6, 3.8], value: 70, fight: 0.65, colors: ['#f4efe4', '#e0644f'], shape: [1.8, 0.66],
    desc: 'White as a letter, sealed in vermilion.' },
  { id: 'bass', name: 'Cinder Bass', rarity: 1, depth: [3, 11], dist: 24,
    times: ['day', 'dusk'], weathers: ['breeze', 'storm'], baits: ['minnow', 'spoon'],
    w: [0.7, 4.6], value: 34, fight: 1.1, colors: ['#5a6e7f', '#35485c'], shape: [1.85, 0.7],
    desc: 'Hits like a dropped bucket, runs like a rumour.' },
  { id: 'mackerel', name: 'Storm Mackerel', rarity: 2, depth: [2, 10], dist: 30,
    times: ['day', 'dusk'], weathers: ['storm', 'rain'], baits: ['spoon', 'minnow'],
    w: [0.5, 2.8], value: 52, fight: 1.15, colors: ['#4f9db8', '#2e6b82'], shape: [2.2, 0.5],
    desc: 'Only surfaces when the sky is shouting.' },
  { id: 'angler', name: 'Abyss Angler', rarity: 3, depth: [20, 30], dist: 38,
    times: ['night'], weathers: ['fog', 'clear'], baits: ['glowgrub', 'spoon'],
    w: [1.2, 7.5], value: 110, fight: 1.35, colors: ['#4a4468', '#2c2848'], shape: [1.6, 0.9],
    desc: 'Its lure is a lie it tells beautifully.' },
  { id: 'moonfish', name: 'Moonfish', rarity: 3, depth: [0, 6], dist: 28,
    times: ['night'], weathers: ['clear'], baits: ['glowgrub'],
    w: [0.4, 2.0], value: 130, fight: 0.7, colors: ['#e8ecf7', '#a9b6dd'], shape: [1.25, 1.05],
    desc: 'A disc of moonlight that learned to swim.' },
  { id: 'salmon', name: 'Copper Salmon', rarity: 2, depth: [4, 14], dist: 32,
    times: ['dawn'], weathers: ['rain', 'breeze'], baits: ['spoon', 'minnow'],
    w: [1.4, 8.0], value: 62, fight: 1.4, colors: ['#d98a5f', '#9c5a38'], shape: [2.1, 0.58],
    desc: 'Swims uphill through its own memory.' },
  { id: 'puffer', name: 'Bubble Puffer', rarity: 1, depth: [1, 8], dist: 15,
    times: ['day'], weathers: ['clear', 'breeze'], baits: ['shrimp'],
    w: [0.2, 1.0], value: 44, fight: 0.35, colors: ['#e8d06b', '#b8a03a'], shape: [1.15, 0.95],
    desc: 'Mostly surprise, held together by optimism.' },
  { id: 'ray', name: 'Velvet Ray', rarity: 3, depth: [12, 24], dist: 36,
    times: ['dusk', 'night'], weathers: ['fog', 'clear'], baits: ['shrimp', 'spoon'],
    w: [3, 16], value: 95, fight: 1.45, colors: ['#6a5a8f', '#463a66'], shape: [1.5, 0.4],
    desc: 'A shadow that flaps, slow as a held breath.' },
  { id: 'gar', name: 'Needle Gar', rarity: 2, depth: [0, 4], dist: 26,
    times: ['day'], weathers: ['clear', 'breeze'], baits: ['minnow'],
    w: [0.6, 3.4], value: 58, fight: 1.2, colors: ['#9db87f', '#6b844e'], shape: [3.0, 0.36],
    desc: 'Half fish, half sewing kit.' },
  { id: 'loach', name: 'Clockwork Loach', rarity: 2, depth: [14, 26], dist: 30,
    times: ['dawn', 'night'], weathers: ['fog'], baits: ['glowgrub', 'worm'],
    w: [0.3, 1.4], value: 85, fight: 0.6, colors: ['#b8935a', '#7f6136'], shape: [2.4, 0.42],
    desc: 'Ticks faintly. Nobody knows who wound it.' },
  { id: 'arowana', name: 'Jade Arowana', rarity: 3, depth: [0, 7], dist: 20,
    times: ['dawn', 'dusk'], weathers: ['rain', 'clear'], baits: ['minnow', 'shrimp'],
    w: [0.8, 4.2], value: 150, fight: 1.25, colors: ['#5fc7a0', '#348a6b'], shape: [2.4, 0.52],
    desc: 'A dragon that settled for being a jewel.' },
  { id: 'leviathan', name: 'Lantern Leviathan', rarity: 4, depth: [22, 30], dist: 42,
    times: ['night'], weathers: ['storm', 'fog'], baits: ['glowgrub', 'spoon'],
    w: [18, 60], value: 220, fight: 2.1, colors: ['#2e5f6e', '#17363f'], shape: [2.8, 0.75],
    desc: 'The lake lights its lanterns for this one.' },
  { id: 'phoenix', name: 'Phoenix Koi', rarity: 4, depth: [0, 6], dist: 18,
    times: ['dawn'], weathers: ['clear'], baits: ['corn', 'glowgrub'],
    w: [1.0, 5.0], value: 260, fight: 1.3, colors: ['#f79d4f', '#d94f30'], shape: [2.0, 0.62],
    desc: 'Seen once a season, remembered all year.' },
  { id: 'ghost', name: 'Ghost Char', rarity: 3, depth: [10, 22], dist: 33,
    times: ['night', 'dawn'], weathers: ['fog'], baits: ['glowgrub'],
    w: [0.5, 2.6], value: 140, fight: 0.95, colors: ['#dfe9ea', '#9fb8ba'], shape: [1.9, 0.55],
    desc: 'You feel the bite before you see the fish.' },
  { id: 'kingcrab', name: 'Lantern Crab', rarity: 2, depth: [18, 30], dist: 35,
    times: ['dusk', 'night'], weathers: ['rain', 'clear'], baits: ['shrimp'],
    w: [0.8, 4.5], value: 90, fight: 0.8, colors: ['#d96b4f', '#9c3f2a'], shape: [1.3, 0.8],
    desc: 'Not a fish. The almanac has accepted this.' },
];
export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

// Six upgrade tracks, four tiers each. `fx` is read by engine.stats().
export const UPGRADES = [
  { id: 'rod', name: 'Rod', icon: '🎣', tiers: [
    { name: 'Bamboo Rod', cost: 0, fx: { power: 1.0, sweet: 0.16 } },
    { name: 'Willow Rod', cost: 180, fx: { power: 1.18, sweet: 0.2 } },
    { name: 'Carbon Rod', cost: 650, fx: { power: 1.38, sweet: 0.25 } },
    { name: 'Lanternwood Rod', cost: 1600, fx: { power: 1.62, sweet: 0.32 } } ] },
  { id: 'reel', name: 'Reel', icon: '🌀', tiers: [
    { name: 'Hand Reel', cost: 0, fx: { reel: 1.0 } },
    { name: 'Brass Reel', cost: 170, fx: { reel: 1.3 } },
    { name: 'Silk Reel', cost: 580, fx: { reel: 1.65 } },
    { name: 'Tide Reel', cost: 1400, fx: { reel: 2.1 } } ] },
  { id: 'line', name: 'Line', icon: '🧵', tiers: [
    { name: 'Twine Line', cost: 0, fx: { strength: 1.0 } },
    { name: 'Braided Line', cost: 160, fx: { strength: 1.35 } },
    { name: 'Moon Silk Line', cost: 540, fx: { strength: 1.8 } },
    { name: 'Dragonhair Line', cost: 1300, fx: { strength: 2.5 } } ] },
  { id: 'lantern', name: 'Lantern', icon: '🏮', tiers: [
    { name: 'Paper Lantern', cost: 0, fx: { nightBite: 1.0, rare: 0 } },
    { name: 'Oil Lantern', cost: 220, fx: { nightBite: 1.3, rare: 0.04 } },
    { name: 'Firefly Lantern', cost: 500, fx: { nightBite: 1.65, rare: 0.09 } },
    { name: 'Star Lantern', cost: 1200, fx: { nightBite: 2.1, rare: 0.16 } } ] },
  { id: 'creel', name: 'Creel', icon: '🧺', tiers: [
    { name: 'Small Creel', cost: 0, fx: { capacity: 8 } },
    { name: 'Wicker Creel', cost: 120, fx: { capacity: 14 } },
    { name: 'Iced Creel', cost: 440, fx: { capacity: 22 } },
    { name: 'Bottomless Creel', cost: 1700, fx: { capacity: 36 } } ] },
  { id: 'charm', name: 'Charm', icon: '🔔', tiers: [
    { name: 'Wooden Charm', cost: 0, fx: { luck: 0 } },
    { name: 'Shell Charm', cost: 220, fx: { luck: 0.06 } },
    { name: 'Jade Charm', cost: 720, fx: { luck: 0.13 } },
    { name: 'Tide Bell', cost: 1700, fx: { luck: 0.22 } } ] },
];
export const UPGRADE_BY_ID = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

export const SNACKS = [
  { id: 'tea', name: 'Thermos of Tea', icon: '🍵', price: 15, energy: 30,
    desc: 'Restores 30 energy. Tastes of ginger and patience.' },
  { id: 'bun', name: 'Steamed Bun', icon: '🥟', price: 25, energy: 55,
    desc: 'Restores 55 energy. Still warm, somehow.' },
];
