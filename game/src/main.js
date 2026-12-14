// Lantern Tide UI: canvas scene (sky, dock, lantern, living water), HUD,
// panels (title / shop / almanac / catch / help) and input. All rules live
// in engine.js; this file only shows them and listens.
import {
  newGame, phaseOf, stats, advanceTime, sleep, castDistance, maxDepthAt,
  zoneOf, pickSpecies, biteWait, rollWeight, fishValue, newReel, stepReel,
  recordCatch, baitAvailable, consumeBait, buyBait, buyUpgrade, buySnack,
  sellCreel, sellOne, MAX_DEPTH,
} from './engine.js';
import { SPECIES, SPECIES_BY_ID, BAITS, BAIT_BY_ID, UPGRADES, WEATHERS,
  PHASES, RARITIES, RARITY_COLORS, SNACKS } from './data.js';
import { sfx, startAmbient, setWeather, setMuted, isMuted } from './audio.js';

const $ = (sel) => document.querySelector(sel);
const canvas = $('#scene');
const ctx = canvas.getContext('2d');
const hud = $('#hud');
const panel = $('#panel');
const toastEl = $('#toast');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SAVE_KEY = 'lantern-tide-v1';

let W = 1280, H = 800, DPR = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * DPR; canvas.height = H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize); resize();

// ---------- state ----------
let state;
let mode = 'title'; // title | idle | charging | casting | waiting | bite | reeling
let panelOpen = null;
let charge = null;   // {t, power}
let castAnim = null; // {t, fromX, fromY, toX, dist, quality}
let line = null;     // {dist, depth, targetDepth, bait, biteIn, nibbleIn, pick, weight, moving}
let reel = null;
let biteWindow = 0;
let holding = false;
let lastCatch = null;
let timeAcc = 0;

function save() { if (!SHOT) try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch {} }
function load() {
  try { const raw = localStorage.getItem(SAVE_KEY); if (raw) return JSON.parse(raw); } catch {}
  return null;
}

const surfaceY = () => H * 0.44;
const dockX = () => Math.min(210, W * 0.17);
const distToX = (dist) => dockX() + 90 + (dist / 48) * (W - dockX() - 170);
const depthToY = (depth) => surfaceY() + 14 + (depth / MAX_DEPTH) * (H - surfaceY() - 90);
const clock = () => {
  const h = Math.floor(state.hour), m = Math.floor((state.hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

// ---------- ambient life ----------
const ambientFish = Array.from({ length: 15 }, (_, i) => ({
  sp: SPECIES[(i * 7 + 3) % SPECIES.length],
  x: Math.random(), depth: 1.5 + (i % 6) * 4.6 + Math.random() * 2,
  dir: i % 2 ? 1 : -1, speed: 0.008 + Math.random() * 0.02, phase: Math.random() * 9,
}));
const ripples = [], particles = [], rainDrops = [], fireflies = [];
for (let i = 0; i < 26; i++) fireflies.push({ x: Math.random(), y: Math.random(), p: Math.random() * 9 });
let toastTimer = 0;
function toast(msg, ms = 3400) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
}
function ripple(x, y, big = false) { ripples.push({ x, y, r: big ? 8 : 4, a: 0.55 }); }
function splash(x, y, n = 16, color = '#dff3f2') {
  for (let i = 0; i < n; i++) particles.push({
    x, y, vx: (Math.random() - 0.5) * 190, vy: -Math.random() * 210 - 40,
    life: 0.55 + Math.random() * 0.4, color, size: 1.6 + Math.random() * 2.4,
  });
}

// ---------- fish drawing ----------
function drawFish(g, x, y, len, sp, dir = 1, opts = {}) {
  const { alpha = 1, silhouette = false, wiggle = 0, t = 0 } = opts;
  const hgt = len * sp.shape[1] / sp.shape[0] * 0.92;
  const body = silhouette ? 'rgba(8,26,38,0.85)' : sp.colors[0];
  const fin = silhouette ? 'rgba(8,26,38,0.85)' : sp.colors[1];
  g.save();
  g.translate(x, y); g.scale(dir, 1); g.globalAlpha = alpha;
  g.rotate(Math.sin(t * 6 + wiggle) * 0.05);
  const wag = Math.sin(t * 7 + wiggle) * len * 0.06;
  if (sp.id === 'kingcrab') {
    g.fillStyle = body;
    g.beginPath(); g.ellipse(0, 0, len * 0.34, len * 0.24, 0, 0, 7); g.fill();
    for (const s of [-1, 1]) {
      g.beginPath(); g.ellipse(s * len * 0.42, -len * 0.16, len * 0.15, len * 0.11, s * 0.5, 0, 7); g.fill();
      g.strokeStyle = fin; g.lineWidth = len * 0.045; g.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        g.beginPath(); g.moveTo(s * len * 0.26, len * 0.1);
        g.lineTo(s * len * (0.44 + i * 0.05), len * (0.26 + i * 0.07)); g.stroke();
      }
    }
    g.fillStyle = '#fff7e8';
    for (const s of [-1, 1]) { g.beginPath(); g.arc(s * len * 0.11, -len * 0.2, len * 0.045, 0, 7); g.fill(); }
    g.restore(); return;
  }
  // tail
  g.fillStyle = fin;
  g.beginPath();
  g.moveTo(-len * 0.42, 0);
  g.quadraticCurveTo(-len * 0.62, -hgt * 0.75 + wag, -len * 0.66, -hgt * 0.8 + wag);
  g.quadraticCurveTo(-len * 0.56, wag * 0.4, -len * 0.66, hgt * 0.8 + wag);
  g.quadraticCurveTo(-len * 0.6, hgt * 0.6 + wag, -len * 0.42, 0);
  g.fill();
  // dorsal fin
  g.beginPath();
  g.moveTo(-len * 0.16, -hgt * 0.42);
  g.quadraticCurveTo(len * 0.02, -hgt * 0.95, len * 0.2, -hgt * 0.4);
  g.quadraticCurveTo(0, -hgt * 0.3, -len * 0.16, -hgt * 0.42);
  g.fill();
  // body
  const grad = g.createLinearGradient(0, -hgt / 2, 0, hgt / 2);
  grad.addColorStop(0, body); grad.addColorStop(1, silhouette ? body : '#f4efe0');
  g.fillStyle = silhouette ? body : grad;
  g.beginPath();
  g.moveTo(len * 0.5, 0);
  g.quadraticCurveTo(len * 0.22, -hgt * 0.58, -len * 0.18, -hgt * 0.44);
  g.quadraticCurveTo(-len * 0.46, -hgt * 0.2, -len * 0.46, 0);
  g.quadraticCurveTo(-len * 0.46, hgt * 0.2, -len * 0.18, hgt * 0.44);
  g.quadraticCurveTo(len * 0.22, hgt * 0.58, len * 0.5, 0);
  g.fill();
  if (!silhouette) {
    // markings: stripes or spots, stable per species
    g.save(); g.clip();
    g.fillStyle = fin; g.globalAlpha = alpha * 0.5;
    const seed = [...sp.id].reduce((a, c) => a + c.charCodeAt(0), 0);
    if (seed % 2) {
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.ellipse(len * (0.24 - i * 0.17), 0, len * 0.035, hgt * 0.55, 0.25, 0, 7);
        g.fill();
      }
    } else {
      for (let i = 0; i < 9; i++) {
        const px = len * (0.36 - ((seed * (i + 3)) % 80) / 100);
        const py = ((seed * (i + 7)) % 50 - 25) / 100 * hgt;
        g.beginPath(); g.arc(px, py, len * 0.028, 0, 7); g.fill();
      }
    }
    g.restore();
    // pectoral fin + gill
    g.globalAlpha = alpha;
    g.fillStyle = fin;
    g.beginPath();
    g.moveTo(len * 0.14, hgt * 0.14);
    g.quadraticCurveTo(len * 0.02, hgt * 0.52, -len * 0.1, hgt * 0.44);
    g.quadraticCurveTo(len * 0.02, hgt * 0.16, len * 0.14, hgt * 0.14);
    g.fill();
    g.strokeStyle = 'rgba(20,40,50,.35)'; g.lineWidth = Math.max(1, len * 0.014);
    g.beginPath(); g.arc(len * 0.3, 0, hgt * 0.42, -1.1, 1.1); g.stroke();
    // eye
    g.fillStyle = '#12222e';
    g.beginPath(); g.arc(len * 0.36, -hgt * 0.14, Math.max(1.6, len * 0.035), 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.beginPath(); g.arc(len * 0.375, -hgt * 0.17, Math.max(0.7, len * 0.013), 0, 7); g.fill();
    if (sp.id === 'angler' || sp.id === 'eel' || sp.id === 'leviathan') {
      const glow = g.createRadialGradient(len * 0.55, -hgt * 0.55, 0, len * 0.52, -hgt * 0.55, len * 0.19);
      glow.addColorStop(0, 'rgba(255,220,130,.95)'); glow.addColorStop(1, 'rgba(255,220,130,0)');
      g.fillStyle = glow;
      g.beginPath(); g.arc(len * 0.52, -hgt * 0.55, len * 0.19, 0, 7); g.fill();
    }
  }
  g.restore();
}

// ---------- scene ----------
function skyColors() {
  const h = state.hour;
  const stops = [
    [0, '#060d1d', '#10233c'], [4.5, '#060d1d', '#12283f'], [6, '#3a4a72', '#e8906b'],
    [7.5, '#7fb2d9', '#f2d8a7'], [11, '#5fa8d8', '#cfe8ee'], [16, '#5b9cc9', '#d9e4d8'],
    [18.5, '#46608c', '#f29a5f'], [19.8, '#2c3560', '#c96a5e'], [21, '#0a1526', '#1c3050'],
    [24, '#060d1d', '#10233c'],
  ];
  let a = stops[0], b = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++)
    if (h >= stops[i][0] && h <= stops[i + 1][0]) { a = stops[i]; b = stops[i + 1]; break; }
  const mix = (c1, c2, t) => {
    const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    const [r1, g1, b1] = p(c1), [r2, g2, b2] = p(c2);
    return `rgb(${r1 + (r2 - r1) * t | 0},${g1 + (g2 - g1) * t | 0},${b1 + (b2 - b1) * t | 0})`;
  };
  const t = (h - a[0]) / Math.max(0.001, b[0] - a[0]);
  return [mix(a[1], b[1], t), mix(a[2], b[2], t)];
}
const isNight = () => phaseOf(state.hour) === 'night';

function drawScene(now) {
  const t = now / 1000;
  const sy = surfaceY();
  const [skyTop, skyBot] = skyColors();
  const sky = ctx.createLinearGradient(0, 0, 0, sy);
  sky.addColorStop(0, skyTop); sky.addColorStop(1, skyBot);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, sy + 2);

  // stars
  const starA = isNight() ? 0.9 : phaseOf(state.hour) === 'dusk' ? 0.35 : 0;
  if (starA > 0 && state.weather !== 'rain' && state.weather !== 'storm') {
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 130; i++) {
      const x = (i * 173.3) % W, y = (i * 97.7) % (sy * 0.85);
      ctx.globalAlpha = starA * (0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + i)));
      ctx.fillRect(x, y, i % 7 === 0 ? 2.2 : 1.3, i % 7 === 0 ? 2.2 : 1.3);
    }
    ctx.globalAlpha = 1;
  }
  // sun / moon on an arc
  const dayT = (state.hour - 6) / 12; // 0 dawn .. 1 dusk
  if (dayT > -0.05 && dayT < 1.05 && state.weather !== 'storm') {
    const x = W * (0.12 + dayT * 0.76), y = sy - Math.sin(Math.max(0, Math.min(1, dayT)) * Math.PI) * H * 0.3 - 14;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 90);
    glow.addColorStop(0, 'rgba(255,205,120,.75)'); glow.addColorStop(1, 'rgba(255,205,120,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 90, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(x, y, 24, 0, 7); ctx.fill();
  }
  if (isNight() || phaseOf(state.hour) === 'dusk') {
    const x = W * 0.82, y = H * 0.13;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 80);
    glow.addColorStop(0, 'rgba(210,225,255,.5)'); glow.addColorStop(1, 'rgba(210,225,255,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 80, 0, 7); ctx.fill();
    ctx.fillStyle = '#eef2fb'; ctx.beginPath();
    ctx.arc(x, y, 21, 0, 7); ctx.arc(x + 10, y - 6, 18, 0, 7);
    ctx.fill('evenodd');
  }
  // clouds
  ctx.fillStyle = state.weather === 'storm' ? 'rgba(38,48,66,.85)'
    : state.weather === 'rain' ? 'rgba(90,105,125,.7)' : 'rgba(255,250,240,.5)';
  const cloudN = state.weather === 'clear' ? 4 : 9;
  for (let i = 0; i < cloudN; i++) {
    const cx = ((i * 291 + t * (6 + i * 2)) % (W + 340)) - 170;
    const cy = 34 + (i * 53) % (sy * 0.42);
    const s = 0.7 + (i % 4) * 0.28;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 74 * s, 19 * s, 0, 0, 7);
    ctx.ellipse(cx + 44 * s, cy + 5 * s, 52 * s, 15 * s, 0, 0, 7);
    ctx.ellipse(cx - 48 * s, cy + 6 * s, 46 * s, 13 * s, 0, 0, 7);
    ctx.fill();
  }
  // distant hills + far shore lanterns
  ctx.fillStyle = 'rgba(16,38,52,.75)';
  ctx.beginPath(); ctx.moveTo(0, sy);
  for (let x = 0; x <= W; x += 40)
    ctx.lineTo(x, sy - 26 - Math.sin(x * 0.004 + 2) * 30 - Math.sin(x * 0.011) * 12);
  ctx.lineTo(W, sy); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 9; i++) {
    const x = W * 0.36 + i * W * 0.07, y = sy - 12 - Math.sin(x * 0.004 + 2) * 18;
    const fl = 0.6 + 0.4 * Math.sin(t * 3 + i * 2.4);
    ctx.fillStyle = `rgba(255,180,84,${0.75 * fl})`;
    ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill();
  }

  // water body (cross-section so depth is readable)
  const water = ctx.createLinearGradient(0, sy, 0, H);
  const night = isNight();
  water.addColorStop(0, night ? '#14405c' : '#2e7d9b');
  water.addColorStop(0.35, night ? '#0d2f4a' : '#1d5f7e');
  water.addColorStop(1, '#06182a');
  ctx.fillStyle = water; ctx.fillRect(0, sy, W, H - sy);
  // light shafts
  if (!night && state.weather === 'clear') {
    ctx.fillStyle = 'rgba(255,240,200,.05)';
    for (let i = 0; i < 5; i++) {
      const x = W * (0.3 + i * 0.15) + Math.sin(t * 0.4 + i) * 14;
      ctx.beginPath();
      ctx.moveTo(x, sy); ctx.lineTo(x + 46, sy); ctx.lineTo(x + 130, H); ctx.lineTo(x + 30, H);
      ctx.closePath(); ctx.fill();
    }
  }
  // depth grid
  ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.fillStyle = 'rgba(220,240,240,.4)';
  ctx.font = '11px Georgia'; ctx.lineWidth = 1;
  for (const d of [5, 10, 15, 20, 25, 30]) {
    const y = depthToY(d);
    ctx.beginPath(); ctx.setLineDash([3, 7]); ctx.moveTo(dockX() + 60, y); ctx.lineTo(W - 46, y); ctx.stroke();
    ctx.setLineDash([]); ctx.fillText(`${d}m`, W - 42, y + 4);
  }
  // lake bed + weeds
  ctx.fillStyle = '#0a2436';
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 50) ctx.lineTo(x, H - 16 - Math.sin(x * 0.01 + 1) * 9);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(64,150,110,.55)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const x = dockX() + 90 + (i * 97) % Math.max(200, W - dockX() - 160);
    const hgt = 26 + (i * 37) % 46;
    ctx.beginPath(); ctx.moveTo(x, H - 14);
    ctx.quadraticCurveTo(x + Math.sin(t + i) * 7, H - 14 - hgt * 0.6,
      x + Math.sin(t * 0.8 + i * 1.7) * 12, H - 14 - hgt);
    ctx.stroke();
  }
  // ambient fish
  for (const f of ambientFish) {
    const x = dockX() + 80 + f.x * (W - dockX() - 150);
    const y = depthToY(f.depth) + Math.sin(t * 0.9 + f.phase) * 5;
    const near = line && mode === 'waiting' &&
      Math.abs(x - distToX(line.dist)) < 130 && Math.abs(f.depth - line.depth) < 4;
    drawFish(ctx, x, y, 40 + (f.sp.rarity * 5), f.sp, f.dir,
      { alpha: near ? 0.75 : 0.42, silhouette: !near, t, wiggle: f.phase });
  }
  // surface waves
  ctx.strokeStyle = 'rgba(230,248,248,.5)'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  const amp = state.weather === 'storm' ? 5 : state.weather === 'breeze' ? 3 : 1.7;
  for (let x = 0; x <= W; x += 8) {
    const y = sy + Math.sin(x * 0.03 + t * 2.1) * amp + Math.sin(x * 0.008 - t) * amp * 0.7;
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
  // lantern reflection shimmer
  const lx = dockX() + 56;
  for (let i = 0; i < 26; i++) {
    const y = sy + 8 + i * 7;
    const wdt = 6 + i * 1.9 + Math.sin(t * 3 + i * 1.8) * 9;
    ctx.fillStyle = `rgba(255,${165 + (i % 3) * 22},80,${Math.max(0, 0.2 - i * 0.007)})`;
    ctx.fillRect(lx - wdt / 2 + Math.sin(t * 2 + i * 2.3) * 8, y, wdt, 2.2);
  }
  drawDockAndAngler(t);
  drawLineAndBobber(t);
  // ripples & particles
  for (const r of ripples) {
    ctx.strokeStyle = `rgba(225,248,248,${r.a})`; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.26, 0, 0, 7); ctx.stroke();
  }
  for (const p of particles) {
    ctx.fillStyle = p.color; ctx.globalAlpha = Math.min(1, p.life * 1.8);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // rain
  if (state.weather === 'rain' || state.weather === 'storm') {
    ctx.strokeStyle = 'rgba(190,220,240,.5)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const d of rainDrops) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 3, d.y + 13); }
    ctx.stroke();
  }
  if (state.weather === 'fog') {
    const fog = ctx.createLinearGradient(0, sy - H * 0.3, 0, sy + H * 0.24);
    fog.addColorStop(0, 'rgba(205,220,222,0)');
    fog.addColorStop(0.55, 'rgba(205,220,222,.42)');
    fog.addColorStop(1, 'rgba(205,220,222,.08)');
    ctx.fillStyle = fog; ctx.fillRect(0, sy - H * 0.3, W, H * 0.54);
  }
  if (isNight()) {
    for (const f of fireflies) {
      const x = f.x * W + Math.sin(t * 0.6 + f.p) * 26;
      const y = sy - 30 - f.y * H * 0.24 + Math.cos(t * 0.8 + f.p) * 14;
      const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + f.p * 3));
      ctx.fillStyle = `rgba(255,224,140,${a})`;
      ctx.beginPath(); ctx.arc(x, y, 2.1, 0, 7); ctx.fill();
    }
  }
  if (mode === 'charging' && charge) drawCharge(t);
  if (mode === 'reeling' && reel) drawReelMeters();
  if (mode === 'waiting' || mode === 'bite') drawDepthMeter();
  if (mode === 'bite') {
    const bx = distToX(line.dist);
    ctx.font = 'bold 64px Georgia'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffc857';
    ctx.shadowColor = 'rgba(255,150,40,.9)'; ctx.shadowBlur = 22;
    ctx.fillText('!', bx, surfaceY() - 52 - Math.sin(t * 18) * 4);
    ctx.shadowBlur = 0; ctx.textAlign = 'left';
  }
}

function rodTip() {
  const ax = dockX() - 6, ay = surfaceY() + 6;
  let bend = 0;
  if (mode === 'charging' && charge) bend = -charge.power * 26;
  if (mode === 'reeling' && reel) bend = reel.tension * 44;
  if (mode === 'bite') bend = 16;
  return { x: ax + 118 + bend * 0.4, y: ay - 128 + bend, ax, ay, bend };
}

function drawDockAndAngler(t) {
  const sy = surfaceY(), dx = dockX();
  // posts + planks
  ctx.fillStyle = '#4a3524';
  for (const px of [dx - 130, dx - 60, dx + 26, dx + 74]) ctx.fillRect(px, sy + 8, 11, 92);
  ctx.fillStyle = '#6b4c30';
  ctx.fillRect(dx - 168, sy, 268, 13);
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  for (let i = 0; i < 8; i++) ctx.fillRect(dx - 168 + i * 34, sy, 2.5, 13);
  ctx.fillStyle = '#7d5a38'; ctx.fillRect(dx - 168, sy - 3, 268, 4);
  // crates, bucket, coiled rope
  ctx.fillStyle = '#7d5a38'; ctx.fillRect(dx - 150, sy - 34, 36, 31);
  ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.strokeRect(dx - 150, sy - 34, 36, 31);
  ctx.beginPath(); ctx.moveTo(dx - 150, sy - 34); ctx.lineTo(dx - 114, sy - 3);
  ctx.moveTo(dx - 114, sy - 34); ctx.lineTo(dx - 150, sy - 3); ctx.stroke();
  ctx.fillStyle = '#8b93a3';
  ctx.beginPath(); ctx.moveTo(dx - 96, sy - 24); ctx.lineTo(dx - 66, sy - 24);
  ctx.lineTo(dx - 70, sy - 2); ctx.lineTo(dx - 92, sy - 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#c9b18a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(dx + 38, sy - 4, 17, 5, 0, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(dx + 38, sy - 8, 12, 4, 0, 0, 7); ctx.stroke();
  // lantern post
  const lx = dx + 56, ly = sy - 96;
  ctx.fillStyle = '#3d2c1e'; ctx.fillRect(lx - 3.5, ly, 7, 96);
  ctx.fillRect(lx - 16, ly - 4, 32, 6);
  const flick = 0.86 + Math.sin(t * 9) * 0.06 + Math.sin(t * 23) * 0.04;
  const glowR = (isNight() ? 190 : 105) * flick;
  const glow = ctx.createRadialGradient(lx, ly + 20, 0, lx, ly + 20, glowR);
  glow.addColorStop(0, `rgba(255,190,95,${isNight() ? 0.5 : 0.3})`);
  glow.addColorStop(1, 'rgba(255,190,95,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly + 20, glowR, 0, 7); ctx.fill();
  ctx.fillStyle = '#2c2016'; ctx.fillRect(lx - 12, ly + 2, 24, 5);
  const lamp = ctx.createLinearGradient(0, ly + 7, 0, ly + 36);
  lamp.addColorStop(0, '#ffe2a8'); lamp.addColorStop(1, '#ff9d45');
  ctx.fillStyle = lamp;
  ctx.beginPath(); ctx.ellipse(lx, ly + 21, 12.5, 15, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(120,60,20,.55)'; ctx.lineWidth = 1.2;
  for (const off of [-8, -4, 0, 4, 8]) {
    ctx.beginPath(); ctx.ellipse(lx, ly + 21, Math.max(2, 12.5 - Math.abs(off) * 0.8), 15, 0, 0, 7); ctx.stroke();
  }
  ctx.fillStyle = '#2c2016'; ctx.fillRect(lx - 10, ly + 35, 20, 5);
  // angler
  const { ax, ay, bend } = rodTip();
  const bob = Math.sin(t * 1.6) * 1.4;
  ctx.lineCap = 'round';
  // legs + boots
  ctx.strokeStyle = '#33424f'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(ax - 4, ay - 46 + bob); ctx.lineTo(ax - 9, ay - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax + 5, ay - 46 + bob); ctx.lineTo(ax + 13, ay - 4); ctx.stroke();
  ctx.fillStyle = '#241a12';
  ctx.fillRect(ax - 16, ay - 7, 15, 7); ctx.fillRect(ax + 7, ay - 7, 15, 7);
  // coat
  const coat = ctx.createLinearGradient(0, ay - 104, 0, ay - 40);
  coat.addColorStop(0, '#c96a3f'); coat.addColorStop(1, '#9c4a2e');
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(ax - 17, ay - 40 + bob);
  ctx.quadraticCurveTo(ax - 19, ay - 88 + bob, ax - 6, ay - 100 + bob);
  ctx.lineTo(ax + 13, ay - 100 + bob);
  ctx.quadraticCurveTo(ax + 21, ay - 78 + bob, ax + 17, ay - 40 + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2d06b'; ctx.fillRect(ax - 17, ay - 52 + bob, 34, 5); // belt
  // scarf
  ctx.fillStyle = '#3f7d8c';
  ctx.beginPath(); ctx.ellipse(ax + 3, ay - 99 + bob, 13, 6, 0, 0, 7); ctx.fill();
  ctx.fillRect(ax - 12, ay - 98 + bob, 7, 22 + Math.sin(t * 2.4) * 2.5);
  // head + hat
  ctx.fillStyle = '#f0c297';
  ctx.beginPath(); ctx.arc(ax + 4, ay - 112 + bob, 12.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#5a4326';
  ctx.beginPath(); ctx.ellipse(ax + 4, ay - 120 + bob, 20, 5.5, -0.06, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(ax + 4, ay - 121 + bob, 11.5, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#c96a3f'; ctx.fillRect(ax - 7, ay - 124 + bob, 22, 4);
  // arms to rod grip
  const gripX = ax + 30, gripY = ay - 76 + bob + bend * 0.25;
  ctx.strokeStyle = '#b55f36'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(ax + 10, ay - 92 + bob);
  ctx.quadraticCurveTo(ax + 26, ay - 84 + bob, gripX, gripY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax + 6, ay - 88 + bob);
  ctx.quadraticCurveTo(ax + 20, ay - 70 + bob, gripX - 12, gripY + 9); ctx.stroke();
  ctx.fillStyle = '#f0c297';
  ctx.beginPath(); ctx.arc(gripX, gripY, 5.5, 0, 7); ctx.fill();
  // rod (curved by bend)
  const tip = rodTip();
  ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.moveTo(gripX - 16, gripY + 12);
  ctx.quadraticCurveTo(ax + 78, ay - 118 + bend * 0.55, tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,170,.5)'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(gripX - 16, gripY + 10.5);
  ctx.quadraticCurveTo(ax + 78, ay - 119.5 + bend * 0.55, tip.x, tip.y - 1.5);
  ctx.stroke();
}

function drawLineAndBobber(t) {
  const tip = rodTip(), sy = surfaceY();
  ctx.lineCap = 'round';
  if (mode === 'casting' && castAnim) {
    const p = Math.min(1, castAnim.t / 0.85);
    const x = castAnim.fromX + (castAnim.toX - castAnim.fromX) * p;
    const y = castAnim.fromY + (sy - castAnim.fromY) * p - Math.sin(p * Math.PI) * H * 0.24;
    ctx.strokeStyle = 'rgba(240,248,248,.75)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + x) / 2, Math.min(tip.y, y) - 46, x, y); ctx.stroke();
    drawBobber(x, y, t, false);
    return;
  }
  if (!line || !['waiting', 'bite', 'reeling'].includes(mode)) {
    // idle: lure dangling from the tip, swaying
    const sway = Math.sin(t * 1.8) * 7;
    ctx.strokeStyle = 'rgba(240,248,248,.65)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(tip.x + sway * 0.4, tip.y + 34, tip.x + sway, tip.y + 62); ctx.stroke();
    drawBobber(tip.x + sway, tip.y + 66, t, false);
    return;
  }
  const bx = distToX(mode === 'reeling' && reel ? Math.max(2, reel.dist) : line.dist);
  const dip = mode === 'bite' ? 9 : (line.nibbleDip > 0 ? 5 : Math.sin(t * 2.6) * 2.2);
  const by = sy + dip;
  const tension = mode === 'reeling' && reel ? reel.tension : 0.15;
  ctx.strokeStyle = tension > 0.85 ? 'rgba(255,120,90,.95)' : 'rgba(240,248,248,.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + bx) / 2, Math.min(tip.y, by) + (1 - tension) * 42, bx, by - 4);
  ctx.stroke();
  // underwater leader to the bait / fish
  const baitY = depthToY(mode === 'reeling' && reel
    ? Math.max(0.5, line.depth * Math.min(1, reel.dist / Math.max(6, line.dist)))
    : line.depth);
  ctx.strokeStyle = 'rgba(220,242,242,.45)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.sin(t * 1.7) * 4, baitY); ctx.stroke();
  drawBobber(bx, by, t, mode === 'bite');
  if (mode === 'reeling' && reel) {
    const sp = SPECIES_BY_ID[reel.speciesId];
    const thrash = reel.mood === 'run' ? Math.sin(t * 16) * 7 : Math.sin(t * 5) * 3;
    drawFish(ctx, bx - 8, baitY + thrash * 0.4, 86 + Math.min(96, reel.weight * 11), sp, -1,
      { alpha: 0.96, t: t * (reel.mood === 'run' ? 2.2 : 1), wiggle: 2 });
    if (baitY < sy + 44 && Math.random() < 0.35) splash(bx, sy + 2, 3);
    if (Math.random() < 0.2) ripple(bx, sy + 3, reel.mood === 'run');
  } else if (line.pick?.species) {
    // the interested fish, circling the bait
    const sp = line.pick.species;
    const approach = mode === 'bite' ? 14 : 46 + Math.sin(t * 0.9) * 22;
    const fx = bx + approach * (Math.sin(t * 0.45) > 0 ? 1 : -1);
    drawFish(ctx, fx, baitY + Math.sin(t * 2.2) * 5, 46 + sp.rarity * 8, sp,
      fx > bx ? -1 : 1, { alpha: mode === 'bite' ? 0.95 : 0.55, silhouette: mode !== 'bite', t, wiggle: 4 });
  }
  // bait glint
  const bait = BAIT_BY_ID[line.bait];
  ctx.font = '15px serif'; ctx.textAlign = 'center';
  ctx.fillText(bait.icon, bx + Math.sin(t * 1.7) * 4, baitY + 5);
  ctx.textAlign = 'left';
}
function drawBobber(x, y, t, alarmed) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 2.6) * 0.16);
  ctx.fillStyle = '#e8e2d2';
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI); ctx.fill();
  ctx.fillStyle = alarmed ? '#ff5a3c' : '#d94f30';
  ctx.beginPath(); ctx.arc(0, 0, 7, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = '#5a4326'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(0, -15); ctx.stroke();
  ctx.fillStyle = '#ffc857'; ctx.beginPath(); ctx.arc(0, -16, 2.6, 0, 7); ctx.fill();
  ctx.restore();
}

function drawCharge(t) {
  const fx = stats(state);
  const bw = Math.min(460, W * 0.52), bx = W / 2 - bw / 2, by = H - 168;
  ctx.fillStyle = 'rgba(8,20,32,.78)';
  ctx.beginPath(); ctx.roundRect(bx - 14, by - 34, bw + 28, 76, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,180,84,.5)'; ctx.stroke();
  ctx.fillStyle = '#f2e8d5'; ctx.font = '15px Georgia'; ctx.textAlign = 'center';
  const estDist = 6 + charge.power * 34 * fx.power;
  ctx.fillText(`Cast power — release in the gold to fly true · ≈${estDist.toFixed(0)} m (${zoneOf(estDist)})`,
    W / 2, by - 12);
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  ctx.beginPath(); ctx.roundRect(bx, by, bw, 20, 10); ctx.fill();
  const sweetC = 0.78, sweetW = fx.sweet;
  ctx.fillStyle = 'rgba(255,200,87,.55)';
  ctx.fillRect(bx + bw * (sweetC - sweetW / 2), by, bw * sweetW, 20);
  const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  grad.addColorStop(0, '#5db7e8'); grad.addColorStop(0.7, '#7fd08a'); grad.addColorStop(1, '#ffc857');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(bx, by, bw * charge.power, 20, 10); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillRect(bx + bw * charge.power - 2, by - 4, 4, 28);
  ctx.textAlign = 'left';
  // landing marker preview
  const mx = distToX(estDist);
  ctx.strokeStyle = 'rgba(255,200,87,.85)'; ctx.setLineDash([5, 6]); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(mx, surfaceY() - 34); ctx.lineTo(mx, surfaceY() + 16); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.ellipse(mx, surfaceY() + 4, 20 + Math.sin(t * 5) * 4, 6, 0, 0, 7); ctx.stroke();
}

function meter(x, y, w, frac, color, label, zones = null) {
  ctx.fillStyle = 'rgba(8,20,32,.78)';
  ctx.beginPath(); ctx.roundRect(x - 12, y - 24, w + 24, 52, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,180,84,.45)'; ctx.stroke();
  ctx.fillStyle = '#f2e8d5'; ctx.font = '14px Georgia';
  ctx.fillText(label, x, y - 7);
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 15, 7); ctx.fill();
  if (zones) for (const [a, b, c] of zones) { ctx.fillStyle = c; ctx.fillRect(x + w * a, y, w * (b - a), 15); }
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(8, w * Math.min(1, frac)), 15, 7); ctx.fill();
}
function drawReelMeters() {
  const w = Math.min(420, W * 0.46), x = W / 2 - w / 2;
  const sp = SPECIES_BY_ID[reel.speciesId];
  meter(x, H - 196, w, reel.tension,
    reel.tension > 0.85 ? '#ff5a3c' : reel.tension > 0.32 ? '#7fd08a' : '#5db7e8',
    reel.mood === 'run' ? '⚠ It runs! Ease off — release!' : 'Line tension — hold to reel, keep it green',
    [[0.32, 0.85, 'rgba(127,208,138,.35)'], [0.85, 1, 'rgba(255,90,60,.4)']]);
  meter(x, H - 132, w, 1 - reel.dist / Math.max(1, reel.startDist), '#ffc857',
    `Reeling in… ${Math.max(0, reel.dist).toFixed(1)} m to the dock · fish stamina ${Math.round(reel.stamina * 62)}%`);
}
function drawDepthMeter() {
  const x = W - 96, y0 = surfaceY() + 30, y1 = H - 120;
  ctx.fillStyle = 'rgba(8,20,32,.72)';
  ctx.beginPath(); ctx.roundRect(x - 14, y0 - 34, 84, y1 - y0 + 58, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,180,84,.45)'; ctx.stroke();
  ctx.fillStyle = '#f2e8d5'; ctx.font = '13px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('DEPTH', x + 28, y0 - 16);
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  ctx.beginPath(); ctx.roundRect(x + 20, y0, 16, y1 - y0, 8); ctx.fill();
  const maxD = maxDepthAt(line.dist);
  ctx.fillStyle = 'rgba(93,183,232,.5)';
  ctx.fillRect(x + 20, y0, 16, (y1 - y0) * maxD / MAX_DEPTH);
  const fy = y0 + (y1 - y0) * line.depth / MAX_DEPTH;
  ctx.fillStyle = '#ffc857';
  ctx.beginPath(); ctx.arc(x + 28, fy, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#12222e'; ctx.font = 'bold 11px Georgia';
  ctx.fillText(line.depth.toFixed(0), x + 28, fy + 4);
  ctx.fillStyle = '#cfe0d8'; ctx.font = '12px Georgia';
  ctx.fillText(`${line.depth.toFixed(1)} m`, x + 28, y1 + 20);
  ctx.textAlign = 'left';
}

// ---------- HUD ----------
function discovered() { return Object.keys(state.almanac).length; }
function renderHud() {
  if (mode === 'title') { hud.innerHTML = ''; return; }
  const phase = phaseOf(state.hour), w = WEATHERS[state.weather];
  const fx = stats(state);
  hud.innerHTML = `
  <div class="topbar">
    <span class="pill">${PHASES[phase].icon} Day ${state.day} · <b>${clock()}</b>
      <span class="dim">${PHASES[phase].name}</span></span>
    <span class="pill" title="${w.desc}">${w.icon} ${w.name}</span>
    <span class="pill">🪙 <b>${state.coins}</b></span>
    <span class="pill">⚡ ${Math.round(state.energy)}
      <span class="energybar"><i style="width:${state.energy}%"></i></span></span>
    <span class="pill">🧺 ${state.creel.length}/${fx.capacity}
      <span class="dim">· 📖 ${discovered()}/${SPECIES.length}</span></span>
    <span class="spacer"></span>
    <button data-act="shop">🏪 Shop <kbd>B</kbd></button>
    <button data-act="almanac">📖 Almanac <kbd>C</kbd></button>
    <button data-act="sleep">🌙 Sleep <kbd>N</kbd></button>
    <button data-act="help">? <kbd>H</kbd></button>
    <button data-act="mute">${isMuted() ? '🔇' : '🔊'} <kbd>M</kbd></button>
  </div>
  <div class="quests"><h3>✦ QUESTS</h3>
    ${state.quests.map((q) => `
      <div class="quest"><div class="lab"><span>${q.label}</span><span class="rw">🪙${q.reward}</span></div>
      <div class="qbar"><i style="width:${Math.min(100, q.progress / q.target * 100)}%"></i></div>
      <div class="dim" style="color:#9db8b2;font-size:12px">${q.progress} / ${q.target}</div></div>`).join('')}
  </div>
  <div class="prompt" id="prompt"></div>
  <div class="baittray">
    ${BAITS.map((b, i) => {
      const have = b.lure ? state.lures[b.id] : (state.baitInv[b.id] || 0) > 0;
      const count = b.lure ? (state.lures[b.id] ? 'lure' : 'shop') : `×${state.baitInv[b.id] || 0}`;
      return `<div class="bait ${state.selectedBait === b.id ? 'sel' : ''} ${have ? '' : 'locked'}"
        data-bait="${b.id}" title="${b.name} — ${b.desc}">
        <span class="key">${i + 1}</span><div class="ic">${b.icon}</div>
        <div class="nm">${b.name.split(' ').pop()}</div><div class="ct">${count}</div></div>`;
    }).join('')}
  </div>`;
  hud.querySelectorAll('[data-act]').forEach((el) =>
    el.addEventListener('click', () => uiAction(el.dataset.act)));
  hud.querySelectorAll('[data-bait]').forEach((el) =>
    el.addEventListener('click', () => selectBait(el.dataset.bait)));
  updatePrompt(true);
}

let lastPrompt = '';
function updatePrompt(force = false) {
  const el = $('#prompt');
  if (!el) return;
  let html = '';
  const bait = BAIT_BY_ID[state.selectedBait];
  if (panelOpen) html = '';
  else if (mode === 'idle') {
    html = state.energy < 5
      ? `<div class="big">You are worn out</div><div class="sub">Sleep 🌙 or buy a snack in the shop 🏪</div>`
      : `<div>Hold <kbd>Space</kbd> or press-and-hold to cast · bait: ${bait.icon} ${bait.name}</div>
         <div class="sub">Release in the gold for a true flight. Farther casts reach deeper, rarer water.</div>`;
  } else if (mode === 'charging') html = `<div>Release… now?</div>`;
  else if (mode === 'casting') html = `<div>${zoneOf(castAnim.dist)} · ${castAnim.dist.toFixed(0)} m</div>`;
  else if (mode === 'waiting') {
    html = `<div>${zoneOf(line.dist)} · bait at <b>${line.depth.toFixed(1)} m</b>
      <span class="sub">(<kbd>W</kbd>/<kbd>S</kbd> or wheel to change depth${BAIT_BY_ID[line.bait].lure ? ' — keep it moving, it is a lure!' : ''})</span></div>
      <div class="sub">Wait for the <b>!</b> — nibbles are liars. <kbd>Esc</kbd> reels in early.</div>`;
  } else if (mode === 'bite') html = `<div class="big">STRIKE!</div><div class="sub">Press <kbd>Space</kbd> / click — now!</div>`;
  else if (mode === 'reeling') {
    html = reel.mood === 'run'
      ? `<div>It runs — <b>release</b> or the line snaps!</div>`
      : `<div>Hold <kbd>Space</kbd> / mouse to reel it in</div>`;
  }
  if (force || html !== lastPrompt) { el.innerHTML = html; lastPrompt = html; }
}

// ---------- panels ----------
function openPanel(name, html) {
  panelOpen = name;
  panel.innerHTML = `<div class="card ${name === 'catch' ? 'catchcard' : ''}">${html}</div>`;
  panel.classList.add('open');
  updatePrompt(true);
}
function closePanel() {
  panelOpen = null; panel.classList.remove('open'); panel.innerHTML = '';
  renderHud();
}
function portraitCanvases() {
  panel.querySelectorAll('canvas[data-fish]').forEach((c) => {
    const sp = SPECIES_BY_ID[c.dataset.fish];
    const known = c.dataset.known === '1';
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    drawFish(g, c.width / 2, c.height / 2, c.width * 0.66, sp, 1,
      { silhouette: !known, alpha: known ? 1 : 0.8, t: 1.3, wiggle: sp.id.length });
  });
}

function showTitle(hasSave) {
  mode = 'title'; renderHud();
  openPanel('title', `
    <div style="font-size:44px">🏮</div>
    <h1>LANTERN TIDE</h1>
    <div class="tag">A quiet dock, a warm lantern, and twenty-four fish
      keeping their own hours.</div>
    <div class="howto">
      <b>Cast</b> — hold and release in the gold. Farther is deeper, and deeper is stranger.<br>
      <b>Depth</b> — sink the bait with <kbd>W</kbd>/<kbd>S</kbd>; every species keeps its own band.<br>
      <b>Strike</b> — wait for the <b>!</b>, then reel: hold to gain line, release when it runs.<br>
      <b>Live</b> — sell the creel, upgrade rod, reel, line and lantern, fill the almanac,
      chase quests through dawn, rain, fog and starlight.
    </div>
    <div class="row">
      ${hasSave ? '<button class="primary" data-t="continue">▶ Continue — Day ' + state.day + '</button>' : ''}
      <button class="${hasSave ? '' : 'primary'}" data-t="new">🎣 ${hasSave ? 'New game' : 'Start fishing'}</button>
      <button data-t="help">How to play</button>
    </div>
    <div class="titlefish">📖 ${discovered()}/${SPECIES.length} species discovered ·
      🐟 ${state.totals.caught} caught · biggest ${state.totals.biggest} kg</div>`);
  panel.querySelectorAll('[data-t]').forEach((el) => el.addEventListener('click', () => {
    startAmbient(state.weather); sfx.ui();
    if (el.dataset.t === 'new') { state = newGame('lantern-' + Date.now()); save(); }
    if (el.dataset.t === 'help') { showHelp(true); return; }
    closePanel(); mode = 'idle'; renderHud();
    toast('Dawn on the dock. Hold Space to make your first cast. 🏮');
  }));
}

function showHelp(fromTitle = false) {
  openPanel('help', `
    <h2>How to fish Lantern Tide</h2>
    <div class="howto">
      <b>1 · Choose bait</b> — keys <kbd>1</kbd>–<kbd>6</kbd> or click the tray. Worms are honest,
      shrimp tempt bottom-feeders, corn draws carp, glow grubs call night things.
      Lures (minnow, spoon) are reusable but only work while you keep changing depth.<br>
      <b>2 · Cast</b> — hold <kbd>Space</kbd> / mouse; the power bar sweeps back and forth.
      Release inside the gold sweet spot for a true, far flight. Distance chooses the water:
      Shallows, Reed Beds, Deep Water, the Abyss Edge.<br>
      <b>3 · Set depth</b> — <kbd>W</kbd>/<kbd>S</kbd>, arrows or mouse wheel. A moonfish will
      never visit 25 m; a leviathan will never visit 2 m. The almanac remembers hints.<br>
      <b>4 · Strike</b> — small dips are nibbles; striking at them scares the fish.
      On the <b>!</b>, press instantly. Rarer fish give you less time.<br>
      <b>5 · Reel</b> — hold to reel, release when it runs. Keep tension in the green to tire
      it; red tension snaps the line, slack line lets it escape.<br>
      <b>6 · The day</b> — time and weather move on. Rain wakes the lake, fog hides wonders,
      storms stir monsters, night belongs to the lantern. Casting costs energy;
      snacks and sleep restore it. Sell fish, buy tackle, finish quests, fill the almanac.
    </div>
    <div class="row"><button class="primary" data-close>Back to the dock</button></div>`);
  panel.querySelector('[data-close]').addEventListener('click', () => {
    sfx.ui(); if (fromTitle && mode === 'title') showTitle(!!load()); else closePanel();
  });
}

function showShop() {
  if (mode !== 'idle') { toast('Reel in first — the shopkeeper can wait.'); return; }
  const fx = stats(state);
  const creelValue = state.creel.reduce((a, f) => a + f.value, 0);
  openPanel('shop', `
    <h2>🏪 The Tackle Shop</h2>
    <div class="tag">“Lantern oil, honest worms, and line that holds.” · 🪙 <b>${state.coins}</b></div>
    <div class="shopsec">YOUR CREEL (${state.creel.length}/${fx.capacity})</div>
    ${state.creel.length ? `<div class="creellist">${state.creel.map((f, i) => {
        const sp = SPECIES_BY_ID[f.speciesId];
        return `<div>${sp.name} <span style="color:${RARITY_COLORS[sp.rarity]}">●</span>
          ${f.weight} kg <span class="val">🪙${f.value}
          <button data-sell="${i}" style="padding:2px 10px;font-size:13px">Sell</button></span></div>`;
      }).join('')}</div>
      <div class="row"><button class="primary" data-sellall>Sell all for 🪙${creelValue}</button></div>`
      : '<div class="tag">Empty. The lake is generous — go and ask it.</div>'}
    <div class="shopsec">BAIT &amp; LURES</div>
    <div class="shopgrid">${BAITS.map((b) => {
      const owned = b.lure && state.lures[b.id];
      const cost = b.lure ? b.price : b.price * 5;
      return `<div class="shopitem"><div class="hd"><span class="nm">${b.icon} ${b.name}</span>
        <span>${b.lure ? (owned ? 'owned' : 'lure') : '×' + (state.baitInv[b.id] || 0)}</span></div>
        <div class="ds">${b.desc}</div>
        <button data-bait-buy="${b.id}" ${owned || state.coins < cost ? 'disabled' : ''}>
          ${owned ? 'In your box' : `Buy ${b.lure ? '' : '×5 '}· 🪙${cost}`}</button></div>`;
    }).join('')}</div>
    <div class="shopsec">TACKLE UPGRADES</div>
    <div class="shopgrid">${UPGRADES.map((u) => {
      const tier = state.upgrades[u.id];
      const next = u.tiers[tier + 1];
      return `<div class="shopitem"><div class="hd"><span class="nm">${u.icon} ${u.name}</span>
        <span class="tiers">${'●'.repeat(tier + 1)}${'○'.repeat(u.tiers.length - tier - 1)}</span></div>
        <div class="ds">Now: <b>${u.tiers[tier].name}</b>${next ? `<br>Next: ${next.name}` : '<br>The finest there is.'}</div>
        ${next ? `<button data-up="${u.id}" ${state.coins < next.cost ? 'disabled' : ''}>
          Upgrade · 🪙${next.cost}</button>` : '<button disabled>Maxed</button>'}</div>`;
    }).join('')}</div>
    <div class="shopsec">SNACKS (ENERGY ${Math.round(state.energy)}/100)</div>
    <div class="shopgrid">${SNACKS.map((s) => `
      <div class="shopitem"><div class="hd"><span class="nm">${s.icon} ${s.name}</span></div>
      <div class="ds">${s.desc}</div>
      <button data-snack="${s.id}" ${state.coins < s.price || state.energy >= 100 ? 'disabled' : ''}>
        Buy · 🪙${s.price}</button></div>`).join('')}</div>
    <div class="row"><button class="primary" data-close>Back to fishing <kbd>Esc</kbd></button></div>`);
  const refresh = () => { save(); renderHud(); showShop(); };
  panel.querySelectorAll('[data-sell]').forEach((el) => el.addEventListener('click', () => {
    const v = sellOne(state, +el.dataset.sell); sfx.coin(); toast(`Sold for 🪙${v}.`); refresh();
  }));
  panel.querySelector('[data-sellall]')?.addEventListener('click', () => {
    const v = sellCreel(state); sfx.coin(); toast(`The shopkeeper counts out 🪙${v}.`); refresh();
  });
  panel.querySelectorAll('[data-bait-buy]').forEach((el) => el.addEventListener('click', () => {
    if (buyBait(state, el.dataset.baitBuy)) { sfx.coin(); refresh(); } else sfx.denied();
  }));
  panel.querySelectorAll('[data-up]').forEach((el) => el.addEventListener('click', () => {
    if (buyUpgrade(state, el.dataset.up)) { sfx.quest(); toast('New tackle! It feels lucky already.'); refresh(); }
    else sfx.denied();
  }));
  panel.querySelectorAll('[data-snack]').forEach((el) => el.addEventListener('click', () => {
    if (buySnack(state, el.dataset.snack)) { sfx.coin(); refresh(); } else sfx.denied();
  }));
  panel.querySelector('[data-close]').addEventListener('click', () => { sfx.ui(); closePanel(); });
}

function showAlmanac() {
  if (mode !== 'idle' && mode !== 'title') { toast('Reel in first — the almanac is not waterproof.'); return; }
  openPanel('almanac', `
    <h2>📖 The Lantern Almanac</h2>
    <div class="tag">${discovered()} of ${SPECIES.length} species met · ${state.totals.caught} fish caught ·
      biggest ${state.totals.biggest} kg</div>
    <div class="almanac">${SPECIES.map((sp) => {
      const e = state.almanac[sp.id];
      return `<div class="species ${e ? '' : 'unknown'}">
        <canvas data-fish="${sp.id}" data-known="${e ? 1 : 0}" width="208" height="92"></canvas>
        <div class="nm">${e ? sp.name : '???'}</div>
        <div style="color:${RARITY_COLORS[sp.rarity]}">${RARITIES[sp.rarity]}</div>
        <div class="meta">${e
          ? `×${e.count} · best ${e.best} kg<br>${sp.depth[0]}–${sp.depth[1]} m · ${sp.times.join('/')}<br>
             loves ${sp.baits.map((b) => BAIT_BY_ID[b].icon).join(' ')}`
          : `rumoured at ${sp.depth[0]}–${sp.depth[1]} m<br>${sp.times.join('/')} · ${sp.weathers.join('/')}`}</div>
      </div>`;
    }).join('')}</div>
    <div class="row"><button class="primary" data-close>Close <kbd>Esc</kbd></button></div>`);
  portraitCanvases();
  panel.querySelector('[data-close]').addEventListener('click', () => { sfx.ui(); closePanel(); });
}

function showCatch(result) {
  lastCatch = result;
  if (result.junk) {
    openPanel('catch', `
      <div style="font-size:64px">${result.junk.icon}</div>
      <h2>${result.junk.name}</h2>
      <div class="desc">${result.junk.desc}</div>
      <div class="stats">${result.junk.value
        ? `The shopkeeper will give you <b>🪙${result.junk.value}</b> for it.` : 'Worth nothing but the story.'}</div>
      <div class="row"><button class="primary" data-keep>Keep fishing</button></div>`);
  } else {
    const sp = result.sp;
    openPanel('catch', `
      ${result.first ? '<div class="newbadge">✦ NEW SPECIES FOR THE ALMANAC ✦</div>' : ''}
      <div class="rarity" style="color:${RARITY_COLORS[sp.rarity]}">${RARITIES[sp.rarity].toUpperCase()}</div>
      <h2>${sp.name}</h2>
      <canvas data-fish="${sp.id}" data-known="1" width="680" height="300"></canvas>
      <div class="stats"><b>${result.weight} kg</b> · worth <b>🪙${result.value}</b>
        ${result.kept ? '· in the creel 🧺' : '· creel full — it slips back!'}
        ${result.questsDone.length ? `<br>✦ Quest complete: ${result.questsDone.map((q) => `${q.label} (+🪙${q.reward})`).join('; ')}` : ''}
      </div>
      <div class="desc">“${sp.desc}”</div>
      <div class="row">
        <button class="primary" data-keep>Keep &amp; cast again</button>
        ${result.kept ? '<button data-release>Release (+8 ⚡, good karma)</button>' : ''}
        <button data-shop>Sell at the shop</button>
      </div>`);
    portraitCanvases();
  }
  panel.querySelector('[data-keep]').addEventListener('click', () => { sfx.ui(); closePanel(); });
  panel.querySelector('[data-release]')?.addEventListener('click', () => {
    const i = state.creel.findIndex((f) => f.speciesId === result.sp.id && f.weight === result.weight);
    if (i >= 0) state.creel.splice(i, 1);
    state.energy = Math.min(100, state.energy + 8);
    splash(distToX(9), surfaceY() + 2, 22); sfx.splash();
    toast('It flicks its tail once — thanks, probably. +8 ⚡');
    save(); closePanel();
  });
  panel.querySelector('[data-shop]')?.addEventListener('click', () => { closePanel(); showShop(); });
}

// ---------- actions ----------
function selectBait(id) {
  if (!baitAvailable(state, id)) {
    sfx.denied();
    toast(`${BAIT_BY_ID[id].name}: none in the box. The shop 🏪 sells more.`);
    return;
  }
  state.selectedBait = id; sfx.ui(); save(); renderHud();
}
function uiAction(act) {
  startAmbient(state.weather);
  if (act === 'shop') showShop();
  else if (act === 'almanac') showAlmanac();
  else if (act === 'help') showHelp();
  else if (act === 'mute') { setMuted(!isMuted()); renderHud(); }
  else if (act === 'sleep') {
    if (mode !== 'idle') { toast('Reel in first, then sleep.'); return; }
    sleep(state); sfx.sleep(); save(); renderHud();
    toast(`🌅 Day ${state.day}. ${WEATHERS[state.weather].icon} ${WEATHERS[state.weather].name} — ${WEATHERS[state.weather].desc}`);
  }
}

function pressStart() {
  startAmbient(state.weather);
  if (panelOpen || mode === 'title') return;
  holding = true;
  if (mode === 'idle') {
    if (state.energy < 5) { sfx.denied(); toast('Too tired to cast. Sleep 🌙 or buy a snack 🏪.'); holding = false; return; }
    if (!baitAvailable(state, state.selectedBait)) {
      sfx.denied(); toast('No bait on the hook! Pick another (1–6) or visit the shop 🏪.');
      holding = false; return;
    }
    mode = 'charging'; charge = { t: 0, power: 0 }; updatePrompt(true);
  } else if (mode === 'bite') strike();
  else if (mode === 'waiting' && line.nibbleDip > 0) {
    // Struck at a nibble: the fish bolts.
    sfx.splash(); splash(distToX(line.dist), surfaceY() + 2, 12);
    toast('Too soon — that was only a nibble. It bolts! 🐟💨');
    line.pick = pickSpecies(state, lineCtx());
    line.biteIn = biteWait(state, lineCtx(), line.pick.species) + 2.5;
    line.nibbleDip = 0;
  }
}
function pressEnd() {
  holding = false;
  if (mode === 'charging' && charge) releaseCast();
}
function releaseCast() {
  const fx = stats(state);
  const sweetC = 0.78;
  const quality = Math.max(0, 1 - Math.abs(charge.power - sweetC) / Math.max(0.08, fx.sweet));
  const dist = castDistance(state, charge.power, quality);
  state.energy = Math.max(0, state.energy - 5);
  state.totals.casts += 1;
  const tip = rodTip();
  castAnim = { t: 0, fromX: tip.x, fromY: tip.y, toX: distToX(dist), dist, quality };
  charge = null; mode = 'casting';
  sfx.cast(); renderHud(); updatePrompt(true);
}
function landCast() {
  const dist = castAnim.dist, quality = castAnim.quality;
  const bait = state.selectedBait;
  line = {
    dist, bait, depth: Math.min(2.5, maxDepthAt(dist)), targetDepth: null,
    biteIn: 0, nibbleIn: 1.6 + Math.random() * 2.4, nibbleDip: 0,
    pick: null, weight: 0, moving: 0,
  };
  line.targetDepth = line.depth;
  line.pick = pickSpecies(state, lineCtx());
  line.biteIn = biteWait(state, lineCtx(), line.pick.species);
  castAnim = null; mode = 'waiting';
  sfx.splash(dist > 34); splash(distToX(dist), surfaceY() + 2, dist > 34 ? 26 : 15);
  ripple(distToX(dist), surfaceY() + 4, true);
  if (quality >= 0.92) toast('✦ A perfect cast — it flies like it knows the way.');
  renderHud(); updatePrompt(true);
}
const lineCtx = () => ({
  dist: line.dist, depth: line.depth, bait: line.bait,
  moving: line.moving > 0, phase: phaseOf(state.hour), weather: state.weather,
});
function strike() {
  if (!line.pick || line.pick.junk) {
    // Junk hooks instantly — no fight, just the prize.
    consumeBait(state, line.bait);
    const junk = line.pick.junk;
    if (junk.value) { state.coins += junk.value; state.totals.earned += junk.value; }
    finishCast();
    sfx.splash(true); if (junk.value) sfx.coin();
    showCatch({ junk });
    renderHud(); save();
    return;
  }
  const sp = line.pick.species;
  line.weight = rollWeight(state, sp);
  reel = newReel(state, sp, line.weight, line.dist);
  mode = 'reeling';
  sfx.bite(); splash(distToX(line.dist), surfaceY() + 2, 30);
  ripple(distToX(line.dist), surfaceY() + 4, true);
  updatePrompt(true);
}
function finishCast() {
  line = null; reel = null; mode = 'idle';
  advanceTime(state, 0.22);
  setWeather(state.weather);
}
function reelDone(outcome) {
  const sp = SPECIES_BY_ID[reel.speciesId];
  const weight = reel.weight;
  consumeBait(state, line.bait);
  if (outcome === 'caught') {
    const ctxCatch = lineCtx();
    const result = recordCatch(state, sp, weight, ctxCatch);
    finishCast();
    sfx.splash(true); splash(distToX(8), surfaceY() + 2, 34);
    sfx.catchJingle(sp.rarity);
    if (result.questsDone.length) setTimeout(() => sfx.quest(), 420);
    renderHud(); save();
    showCatch({ sp, weight, ...result });
  } else {
    state.totals.snapped += outcome === 'snapped' ? 1 : 0;
    finishCast();
    if (outcome === 'snapped') { sfx.snap(); toast(`💥 The line snaps! The ${sp.name} keeps your ${BAIT_BY_ID[state.selectedBait].name.toLowerCase()} as a souvenir.`); }
    else toast(`The ${sp.name} slips the hook and is gone. 🐟💨`);
    renderHud(); save();
  }
  updatePrompt(true);
}
function retrieve() {
  if (mode !== 'waiting') return;
  sfx.splash(); ripple(distToX(line.dist), surfaceY() + 4);
  finishCast(); renderHud(); updatePrompt(true);
  toast('Reeled in. The lake keeps its secrets a little longer.');
}

// ---------- input ----------
canvas.addEventListener('mousedown', (e) => { e.preventDefault(); pressStart(); });
window.addEventListener('mouseup', pressEnd);
canvas.addEventListener('touchstart', (e) => { e.preventDefault(); pressStart(); }, { passive: false });
window.addEventListener('touchend', pressEnd);
window.addEventListener('wheel', (e) => {
  if (mode === 'waiting' && line) adjustDepth(e.deltaY > 0 ? 1.4 : -1.4);
}, { passive: true });
function adjustDepth(d) {
  if (!line) return;
  line.targetDepth = Math.max(0, Math.min(maxDepthAt(line.dist), line.targetDepth + d));
  line.moving = 2.2; // lures dance while depth changes
}
window.addEventListener('keydown', (e) => {
  if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
  const k = e.key.toLowerCase();
  if (e.code === 'Space') { e.preventDefault(); pressStart(); return; }
  if (k >= '1' && k <= '6' && mode === 'idle') selectBait(BAITS[+k - 1].id);
  else if (k === 'w' || e.key === 'ArrowUp') adjustDepth(-1.6);
  else if (k === 's' || e.key === 'ArrowDown') adjustDepth(1.6);
  else if (k === 'b') panelOpen === 'shop' ? closePanel() : uiAction('shop');
  else if (k === 'c') panelOpen === 'almanac' ? closePanel() : uiAction('almanac');
  else if (k === 'h' || k === '?') panelOpen === 'help' ? closePanel() : uiAction('help');
  else if (k === 'm') uiAction('mute');
  else if (k === 'n') uiAction('sleep');
  else if (e.key === 'Escape') {
    if (panelOpen && mode !== 'title') closePanel();
    else retrieve();
  } else if (k === 'r') retrieve();
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space') pressEnd(); });

// ---------- simulation ----------
let lastNow = performance.now(), reelTickAcc = 0, thunderIn = 9;
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  // the day drifts on (1 game hour ≈ 2.5 real minutes), paused on title/panels
  if (mode !== 'title' && !panelOpen) {
    timeAcc += dt;
    if (timeAcc > 5) {
      const changed = advanceTime(state, timeAcc / 150);
      timeAcc = 0;
      if (changed) {
        setWeather(changed);
        toast(`${WEATHERS[changed].icon} Weather turns: ${WEATHERS[changed].name}. ${WEATHERS[changed].desc}`);
        if (changed === 'storm') sfx.thunder();
      }
      renderHud();
    }
  }
  if (state.weather === 'storm') {
    thunderIn -= dt;
    if (thunderIn <= 0) { thunderIn = 7 + Math.random() * 9; sfx.thunder(); }
  }
  // ambient fish swim
  for (const f of ambientFish) {
    f.x += f.dir * f.speed * dt;
    if (f.x > 1.04) { f.x = 1.04; f.dir = -1; }
    if (f.x < -0.04) { f.x = -0.04; f.dir = 1; }
  }
  // rain
  if (state.weather === 'rain' || state.weather === 'storm') {
    const target = state.weather === 'storm' ? 190 : 120;
    while (rainDrops.length < target)
      rainDrops.push({ x: Math.random() * (W + 60), y: Math.random() * H });
    for (const d of rainDrops) {
      d.y += dt * 620; d.x -= dt * 90;
      if (d.y > surfaceY() + Math.random() * 30) {
        if (Math.random() < 0.06) ripple(d.x, surfaceY() + 3);
        d.y = -12; d.x = Math.random() * (W + 60);
      }
    }
  } else rainDrops.length = 0;
  for (let i = ripples.length - 1; i >= 0; i--) {
    ripples[i].r += dt * 46; ripples[i].a -= dt * 0.55;
    if (ripples[i].a <= 0) ripples.splice(i, 1);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt; p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
  if (Math.random() < dt * 0.7) ripple(dockX() + 120 + Math.random() * (W - dockX() - 200), surfaceY() + 4);

  if (mode === 'charging' && charge) {
    charge.t += dt;
    const cycle = (charge.t * 0.92) % 2;
    charge.power = cycle < 1 ? cycle : 2 - cycle;
  }
  if (mode === 'casting' && castAnim) {
    castAnim.t += dt;
    if (castAnim.t >= 0.85) landCast();
  }
  if ((mode === 'waiting' || mode === 'bite') && line) {
    line.depth += (line.targetDepth - line.depth) * Math.min(1, dt * 2.6);
    line.moving = Math.max(0, line.moving - dt);
    line.nibbleDip = Math.max(0, line.nibbleDip - dt);
    if (mode === 'waiting') {
      // Re-pick occasionally as depth/bait context changes what is down there.
      line.biteIn -= dt * (BAIT_BY_ID[line.bait].lure ? (line.moving > 0 ? 1.5 : 0.45) : 1);
      line.nibbleIn -= dt;
      if (line.nibbleIn <= 0 && line.biteIn > 1.2) {
        line.nibbleDip = 0.42; line.nibbleIn = 1.8 + Math.random() * 3;
        sfx.nibble(); ripple(distToX(line.dist), surfaceY() + 3);
      }
      if (line.biteIn <= 0) {
        // The fish that bites is the one suited to where the bait is now.
        line.pick = pickSpecies(state, lineCtx());
        mode = 'bite';
        const rarity = line.pick.species?.rarity ?? 0;
        biteWindow = 1.05 - rarity * 0.11;
        sfx.bite(); splash(distToX(line.dist), surfaceY() + 2, 18);
        ripple(distToX(line.dist), surfaceY() + 4, true);
        updatePrompt(true);
      }
    } else {
      biteWindow -= dt;
      if (biteWindow <= 0) {
        toast('Too slow — it spits the hook and vanishes. 🐟💨');
        if (Math.random() < 0.35) consumeBait(state, line.bait);
        finishCast(); renderHud(); save(); updatePrompt(true);
      }
    }
  }
  if (mode === 'reeling' && reel) {
    const outcome = stepReel(state, reel, holding, dt);
    if (holding) {
      reelTickAcc += dt;
      if (reelTickAcc > 0.09) { reelTickAcc = 0; sfx.reelTick(); }
      if (reel.tension > 0.88 && Math.random() < dt * 3) sfx.strain();
    }
    updatePrompt();
    if (outcome) reelDone(outcome);
  }
  drawScene(now);
  requestAnimationFrame(frame);
}

// ---------- screenshot staging (?shot=...) ----------
function stageShot(kind) {
  state = newGame('lantern-shot');
  state.coins = 685; state.day = 4; state.hour = 19.15; state.weather = 'rain';
  state.energy = 78;
  state.lures = { minnow: true, spoon: true };
  state.baitInv = { worm: 18, shrimp: 9, corn: 7, glowgrub: 6 };
  state.upgrades = { rod: 2, reel: 1, line: 2, lantern: 2, creel: 1, charm: 1 };
  state.selectedBait = 'glowgrub';
  const met = ['minnow', 'perch', 'bream', 'carp', 'catfish', 'pike', 'trout', 'eel',
    'koi', 'bass', 'puffer', 'salmon', 'moonfish', 'arowana', 'gar', 'loach'];
  for (const id of met) {
    const sp = SPECIES_BY_ID[id];
    state.almanac[id] = { count: 2 + (id.length % 5), best: +(sp.w[1] * 0.62).toFixed(2) };
  }
  state.totals = { caught: 57, earned: 2140, casts: 84, biggest: 6.42, snapped: 3 };
  state.creel = [
    { speciesId: 'trout', weight: 1.84, value: 65 },
    { speciesId: 'koi', weight: 2.31, value: 174 },
    { speciesId: 'catfish', weight: 4.12, value: 73 },
  ];
  state.quests[0].progress = Math.min(state.quests[0].target - 1, 2);
  mode = 'idle';
  if (kind === 'title') { showTitle(true); return; }
  renderHud();
  if (kind === 'shop') showShop();
  else if (kind === 'collection') showAlmanac();
  else { // gameplay: mid-fight with a Jade Arowana at dusk in the rain
    line = { dist: 27, bait: 'glowgrub', depth: 6.5, targetDepth: 6.5,
      biteIn: 0, nibbleIn: 9, nibbleDip: 0, pick: { species: SPECIES_BY_ID.arowana },
      weight: 3.24, moving: 0 };
    reel = newReel(state, SPECIES_BY_ID.arowana, 3.24, 27);
    reel.dist = 15.5; reel.tension = 0.62; reel.stamina = 0.72; reel.mood = 'rest';
    mode = 'reeling'; holding = true;
    updatePrompt(true);
  }
}

// ---------- boot ----------
if (SHOT) stageShot(SHOT);
else {
  const saved = load();
  state = saved && saved.version === 1 ? saved : newGame('lantern-' + Date.now());
  showTitle(!!saved);
}
requestAnimationFrame(frame);
