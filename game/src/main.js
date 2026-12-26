// Embervale — Ride the Ashwind. A complete open-world game in one canvas:
// cross a 3400x2500 continent on foot or horseback, light 9 shrines, gather
// 30 ember shards, talk to 5 villagers, fight slimes and wolves, and face the
// Ashwind dragon once every shrine flame is lit. Day/night, weather, minimap,
// full map, quest tracker, XP levels and potions included. No assets, no network.
import { WORLD, biomeAt, riverDist, onBridge, inWater, SHRINES, LANDMARKS, HOUSES, NPCS, ROADS, scatter, shardSpots, mulberry } from './world.js';

const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
}
addEventListener('resize', resize); resize();

const decor = scatter(7), shards = shardSpots(7);
const shrines = SHRINES.map(s => ({ ...s, lit: false }));
const rnd = mulberry(1234);
const enemies = [];
for (let i = 0; i < 26; i++) {
  const x = 200 + rnd() * 3000, y = 200 + rnd() * 2100;
  if (inWater(x, y) || Math.hypot(x - 1180, y - 1180) < 350) continue;
  enemies.push({ x, y, hp: 3, kind: biomeAt(x, y) === 'pine' || biomeAt(x, y) === 'snow' ? 'wolf' : 'slime',
    vx: 0, vy: 0, t: rnd() * 9, hit: 0, dead: false });
}
const player = { x: 1180, y: 1330, vx: 0, vy: 0, dir: 1, hp: 100, maxhp: 100, stam: 100,
  xp: 0, level: 1, shards: 0, potions: 3, riding: false, swing: 0, hurt: 0, walk: 0 };
const horse = { x: 1310, y: 1260, dir: -1, graze: 0 };
const dragon = { x: 3050, y: 1780, hp: 30, awake: false, t: 0, hit: 0, dead: false };
let keys = {}, cam = { x: player.x, y: player.y }, time = 0.32, day = 1; // time 0..1, .32 = morning
let toast = '', toastT = 0, dialog = '', mapOpen = false, started = !!SHOT, won = false, rain = false;
let particles = [], floaters = [], quest = 'Light the 9 shrines of Embervale';
const mouse = { x: 0, y: 0, down: false };

function say(msg, secs = 4) { toast = msg; toastT = secs; status.textContent = msg; }
function burst(x, y, color, n = 16, spd = 130) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = spd * (0.3 + Math.random());
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: .8, color, r: 2 + Math.random() * 3 }); }
}
function floater(x, y, text, color = '#ffe66d') { floaters.push({ x, y, text, color, life: 1.4 }); }

// Tiny WebAudio synth: sword, pickup, shrine chime, hurt. Created on first input.
let AC = null;
function beep(freq, dur = .12, type = 'sine', vol = .12, slide = 0) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur);
  } catch (e) { /* silent is fine */ }
}
const sfx = {
  swing: () => beep(520, .09, 'triangle', .06, -320),
  hit: () => beep(180, .1, 'square', .07, -80),
  shard: () => { beep(880, .12); setTimeout(() => beep(1320, .16), 70); },
  shrine: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, .35, 'sine', .1), i * 110)),
  hurt: () => beep(120, .18, 'sawtooth', .08, -50),
  level: () => [392, 523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, .25, 'triangle', .1), i * 90)),
};

addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (!started && (e.key === 'Enter' || e.key === ' ')) { started = true; say('Find a shrine — follow the golden beacon. M opens the map.', 5); }
  if (e.key.toLowerCase() === 'm') mapOpen = !mapOpen;
  if (e.key === ' ') { e.preventDefault(); swing(); }
  if (e.key.toLowerCase() === 'e') interact();
  if (e.key.toLowerCase() === 'q') drinkPotion();
});
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
cv.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
cv.addEventListener('pointerdown', e => { mouse.down = true; if (!started) started = true; else swing(); });
addEventListener('pointerup', () => mouse.down = false);

function swing() {
  if (!started || player.swing > 0) return;
  player.swing = .28; sfx.swing();
  const reach = 86;
  for (const en of [...enemies, dragon]) {
    if (en.dead || (en === dragon && !dragon.awake)) continue;
    if (Math.hypot(en.x - player.x, en.y - player.y) < reach + (en === dragon ? 60 : 0)) hurtEnemy(en);
  }
}
function hurtEnemy(en) {
  en.hp -= 1; en.hit = .25; sfx.hit();
  burst(en.x, en.y - 14, en === dragon ? '#ff7b54' : '#b8f26d', 12);
  floater(en.x, en.y - 46, '-1', '#fff');
  if (en.hp <= 0 && !en.dead) {
    en.dead = true; gainXp(en === dragon ? 200 : 25);
    burst(en.x, en.y - 16, '#ffe66d', 42, 220);
    if (en === dragon) { won = true; quest = 'The Ashwind is calm. Embervale is free!'; say('You calmed the Ashwind dragon. Embervale is free — keep exploring!', 8); }
    else { say(en.kind === 'wolf' ? 'Wolf driven off! +25 XP' : 'Slime splatted! +25 XP', 2.5); if (Math.random() < .35) { player.potions++; floater(player.x, player.y - 60, '+1 potion', '#ff9ecb'); } }
  }
}
function gainXp(n) {
  player.xp += n;
  const need = player.level * 100;
  if (player.xp >= need) { player.xp -= need; player.level++; player.maxhp += 20; player.hp = player.maxhp; sfx.level(); say('Level ' + player.level + '! Max health up.', 4); burst(player.x, player.y - 30, '#ffe66d', 36, 200); }
}
function drinkPotion() {
  if (player.potions > 0 && player.hp < player.maxhp) {
    player.potions--; player.hp = Math.min(player.maxhp, player.hp + 45);
    floater(player.x, player.y - 60, '+45 HP', '#8affc1'); beep(660, .2, 'sine', .1, 220);
  } else if (player.potions === 0) say('No potions left — slimes sometimes drop one.', 3);
}
function interact() {
  if (!started) return;
  const nearHorse = Math.hypot(horse.x - player.x, horse.y - player.y) < 80;
  if (nearHorse || player.riding) {
    player.riding = !player.riding;
    say(player.riding ? 'Riding Biscuit! SHIFT gallops, E dismounts.' : 'Dismounted. Good horse.', 3);
    beep(player.riding ? 440 : 330, .15, 'triangle', .08);
    return;
  }
  for (const s of shrines) if (!s.lit && Math.hypot(s.x - player.x, s.y - player.y) < 95) return lightShrine(s);
  for (const n of NPCS) if (Math.hypot(n.x - player.x, n.y - player.y) < 80) { dialog = n.name + ': "' + n.line + '"'; say(dialog, 6); return; }
}
function lightShrine(s) {
  s.lit = true; sfx.shrine(); gainXp(60);
  burst(s.x, s.y - 70, '#ffb703', 60, 260);
  const lit = shrines.filter(v => v.lit).length;
  say(s.name + ' lit! ' + lit + ' of 9 shrines burning. +60 XP', 5);
  if (lit === 9) { dragon.awake = true; quest = 'Face the Ashwind dragon at its nest (south-east)'; say('All 9 shrines lit — the Ashwind dragon wakes in the south-east!', 8); }
  else quest = 'Light the 9 shrines of Embervale (' + lit + '/9)';
}

// ---- simulation ------------------------------------------------------------
function update(dt) {
  if (!started) return;
  time += dt / 240; // a full day every 4 minutes
  if (time >= 1) { time -= 1; day++; rain = Math.random() < .3; say('Day ' + day + ' dawns over Embervale' + (rain ? ' — rain today.' : '.'), 4); }
  toastT = Math.max(0, toastT - dt);
  player.swing = Math.max(0, player.swing - dt);
  player.hurt = Math.max(0, player.hurt - dt);

  let dx = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
  let dy = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
  const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
  const sprint = keys['shift'] && player.stam > 1 && (dx || dy);
  if (sprint) player.stam = Math.max(0, player.stam - dt * (player.riding ? 7 : 16));
  else player.stam = Math.min(100, player.stam + dt * 14);
  let speed = player.riding ? (sprint ? 460 : 300) : (sprint ? 265 : 175);
  if (inWater(player.x, player.y)) speed *= .45; // wading the shallows
  const nx = player.x + dx * speed * dt, ny = player.y + dy * speed * dt;
  // Deep river blocks the horse; on foot you wade slowly. Bridges are always dry.
  if (!(player.riding && riverDist(nx, ny) < -26 && !onBridge(nx, ny))) {
    player.x = Math.max(40, Math.min(WORLD.w - 40, nx));
    player.y = Math.max(40, Math.min(WORLD.h - 40, ny));
  } else if (toastT <= 0) say('Too deep for Biscuit — use a bridge (gold planks on the map).', 3);
  if (dx) player.dir = Math.sign(dx);
  if (dx || dy) player.walk += dt * (player.riding ? 11 : 9);
  if (player.riding) { horse.x = player.x; horse.y = player.y + 6; horse.dir = player.dir; }
  else horse.graze += dt;

  // Pickups, shrine proximity hint, enemy AI.
  for (const sh of shards) if (!sh.taken && Math.hypot(sh.x - player.x, sh.y - player.y) < 42) {
    sh.taken = true; player.shards++; sfx.shard(); gainXp(10);
    floater(sh.x, sh.y - 30, 'Ember shard ' + player.shards + '/30', '#ffb703');
    if (player.shards === 30) say('All 30 ember shards! Trader Sef owes you his respect.', 6);
  }
  for (const en of enemies) {
    if (en.dead) continue;
    en.t += dt; en.hit = Math.max(0, en.hit - dt);
    const d = Math.hypot(player.x - en.x, player.y - en.y);
    const night = time > .78 || time < .22;
    if (d < (night ? 380 : 270) && d > 34) {
      const sp = en.kind === 'wolf' ? 128 : 74;
      en.x += (player.x - en.x) / d * sp * dt; en.y += (player.y - en.y) / d * sp * dt;
    } else { en.x += Math.sin(en.t * .7) * 14 * dt; en.y += Math.cos(en.t * .5) * 11 * dt; }
    if (d < 40 && player.hurt <= 0) {
      player.hp -= en.kind === 'wolf' ? 9 : 6; player.hurt = .9; sfx.hurt();
      burst(player.x, player.y - 24, '#ff5d5d', 10);
      if (player.hp <= 0) respawn();
    }
  }
  if (dragon.awake && !dragon.dead) {
    dragon.t += dt; dragon.hit = Math.max(0, dragon.hit - dt);
    const d = Math.hypot(player.x - dragon.x, player.y - dragon.y);
    if (d < 620 && d > 120) { dragon.x += (player.x - dragon.x) / d * 92 * dt; dragon.y += (player.y - dragon.y) / d * 92 * dt; }
    if (d < 300 && Math.random() < dt * .8) { // fire breath
      burst(player.x, player.y - 20, '#ff7b54', 26, 190);
      if (player.hurt <= 0) { player.hp -= 12; player.hurt = 1; sfx.hurt(); if (player.hp <= 0) respawn(); }
      say('Dragon fire! Keep moving and strike with SPACE.', 2.5);
    }
  }
  particles = particles.filter(p => (p.life -= dt) > 0);
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; }
  floaters = floaters.filter(f => (f.life -= dt) > 0);
  for (const f of floaters) f.y -= 34 * dt;
  cam.x += (player.x - cam.x) * Math.min(1, dt * 5);
  cam.y += (player.y - cam.y) * Math.min(1, dt * 5);
}
function respawn() {
  player.hp = player.maxhp; player.x = 1180; player.y = 1330; player.riding = false;
  horse.x = 1310; horse.y = 1260;
  say('You wake in Embervale Village, shrines still lit. The road remembers you.', 6);
}

// ---- rendering -------------------------------------------------------------
const BIOME_COLORS = { meadow: '#79b657', pine: '#4e7d4a', snow: '#e8f1f8', ember: '#c97b4a', gold: '#dcb84f' };
function toScreen(x, y) { return [x - cam.x + W / 2, y - cam.y + H / 2]; }
function visible(x, y, m = 160) { const [sx, sy] = toScreen(x, y); return sx > -m && sy > -m && sx < W + m && sy < H + m; }
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function circle(x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill(); }

function drawTerrain() {
  // Paint biome tiles only where the camera looks, with soft noise patches.
  const step = 92, x0 = Math.max(0, cam.x - W / 2 - step), x1 = Math.min(WORLD.w, cam.x + W / 2 + step);
  const y0 = Math.max(0, cam.y - H / 2 - step), y1 = Math.min(WORLD.h, cam.y + H / 2 + step);
  ctx.fillStyle = '#2c4a6b'; ctx.fillRect(0, 0, W, H); // sea beyond the coast
  for (let x = Math.floor(x0 / step) * step; x < x1; x += step)
    for (let y = Math.floor(y0 / step) * step; y < y1; y += step) {
      const [sx, sy] = toScreen(x, y);
      ctx.fillStyle = BIOME_COLORS[biomeAt(x + step / 2, y + step / 2)];
      ctx.fillRect(sx, sy, step + 1, step + 1);
      const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, frac = n - Math.floor(n);
      ctx.fillStyle = frac > .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)';
      ctx.beginPath(); ctx.ellipse(sx + frac * step, sy + (1 - frac) * step, 26, 13, frac * 3, 0, 6.29); ctx.fill();
    }
  // River + lake.
  ctx.strokeStyle = '#3f8fbf'; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let y = 0; y <= WORLD.h; y += 60) { const x = 1750 + Math.sin(y / 380) * 190; const [sx, sy] = toScreen(x, y); y === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy); }
  ctx.lineWidth = 156; ctx.stroke();
  ctx.strokeStyle = '#57a8d8'; ctx.lineWidth = 128; ctx.stroke();
  let [lx, ly] = toScreen(1780, 1180); circle(lx, ly, 300, '#57a8d8'); circle(lx - 60, ly - 50, 190, '#6db6e0');
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3;
  for (let i = 0; i < 7; i++) { const yy = ((performance.now() / 28 + i * 360) % WORLD.h); const xx = 1750 + Math.sin(yy / 380) * 190 + Math.sin(i * 7) * 34; const [sx, sy] = toScreen(xx, yy); ctx.beginPath(); ctx.arc(sx, sy, 16, .2, 2.4); ctx.stroke(); }
  // Roads.
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 30;
  for (const road of ROADS) { ctx.beginPath(); road.forEach(([x, y], i) => { const [sx, sy] = toScreen(x, y); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(120,84,40,.35)'; ctx.lineWidth = 3; ctx.setLineDash([16, 22]);
  for (const road of ROADS) { ctx.beginPath(); road.forEach(([x, y], i) => { const [sx, sy] = toScreen(x, y); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.stroke(); }
  ctx.setLineDash([]);
  // Bridges: gold planks over the river.
  for (const b of [{ x: 1690, y: 760 }, { x: 1860, y: 1760 }]) {
    const [sx, sy] = toScreen(b.x, b.y);
    ctx.fillStyle = '#a9743f'; ctx.fillRect(sx - 195, sy - 40, 390, 80);
    ctx.fillStyle = '#c98d52';
    for (let i = -6; i <= 6; i++) ctx.fillRect(sx + i * 30 - 12, sy - 36, 24, 72);
    ctx.fillStyle = '#7c5227'; ctx.fillRect(sx - 195, sy - 46, 390, 9); ctx.fillRect(sx - 195, sy + 37, 390, 9);
  }
}
function drawDecorItem(d) {
  const [x, y] = toScreen(d.x, d.y), s = d.s;
  ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.beginPath(); ctx.ellipse(x, y + 4, 20 * s, 7 * s, 0, 0, 6.29); ctx.fill();
  if (d.kind === 'tree' || d.kind === 'pine') {
    ctx.fillStyle = '#6b4632'; ctx.fillRect(x - 4 * s, y - 18 * s, 8 * s, 20 * s);
    const greens = d.kind === 'pine' ? ['#2f5d3a', '#3a7048', '#47855a'] : ['#3f7d3a', '#55a04a', '#6fbc5c'];
    greens.forEach((g, i) => circle(x + (i - 1) * 11 * s, y - (30 + i * 13) * s, (24 - i * 4) * s, g));
    if (d.kind === 'tree' && d.v > .6) { circle(x - 12 * s, y - 38 * s, 4 * s, '#ff5d5d'); circle(x + 14 * s, y - 30 * s, 4 * s, '#ff5d5d'); }
  } else if (d.kind === 'rock') {
    ctx.fillStyle = '#8d99ae'; ctx.beginPath(); ctx.moveTo(x - 20 * s, y); ctx.lineTo(x - 8 * s, y - 22 * s); ctx.lineTo(x + 12 * s, y - 26 * s); ctx.lineTo(x + 22 * s, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aeb9cc'; ctx.beginPath(); ctx.moveTo(x - 8 * s, y - 22 * s); ctx.lineTo(x + 12 * s, y - 26 * s); ctx.lineTo(x + 6 * s, y - 6 * s); ctx.closePath(); ctx.fill();
  } else if (d.kind === 'cactus') {
    ctx.strokeStyle = '#3a7d44'; ctx.lineWidth = 11 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 44 * s); ctx.moveTo(x, y - 26 * s); ctx.lineTo(x - 18 * s, y - 26 * s); ctx.lineTo(x - 18 * s, y - 40 * s);
    ctx.moveTo(x, y - 18 * s); ctx.lineTo(x + 18 * s, y - 18 * s); ctx.lineTo(x + 18 * s, y - 34 * s); ctx.stroke();
    circle(x, y - 48 * s, 5 * s, '#ff8fab');
  } else if (d.kind === 'wheat') {
    ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x + i * 7 * s, y); ctx.quadraticCurveTo(x + i * 9 * s, y - 22 * s, x + i * 12 * s, y - 34 * s); ctx.stroke(); circle(x + i * 12 * s, y - 36 * s, 4.5 * s, '#f4d35e'); }
  } else { // flowers
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + d.v * 6; circle(x + Math.cos(a) * 13 * s, y + Math.sin(a) * 7 * s - 4, 4 * s, ['#ff8fab', '#ffe66d', '#c77dff'][i % 3]); }
  }
}
function drawHouse(hs) {
  const [x, y] = toScreen(hs.x, hs.y);
  const walls = ['#f4e1c1', '#f8dcc4', '#e8e3d5', '#f2d5c4', '#e6d7b8'][Math.abs(hs.hue) % 5];
  const roofs = ['#b5523c', '#8c5a2b', '#5b7d99', '#7d4a68', '#a33e31'][Math.abs(hs.hue) % 5];
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x, y + 42, 62, 14, 0, 0, 6.29); ctx.fill();
  if (hs.tent) {
    ctx.fillStyle = '#d98e4a'; ctx.beginPath(); ctx.moveTo(x - 46, y + 40); ctx.lineTo(x, y - 42); ctx.lineTo(x + 46, y + 40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8c5a2b'; ctx.beginPath(); ctx.moveTo(x - 15, y + 40); ctx.lineTo(x, y - 6); ctx.lineTo(x + 15, y + 40); ctx.closePath(); ctx.fill();
    return;
  }
  ctx.fillStyle = walls; ctx.fillRect(x - 46, y - 8, 92, 50);
  ctx.fillStyle = roofs; ctx.beginPath(); ctx.moveTo(x - 56, y - 6); ctx.lineTo(x, y - 58); ctx.lineTo(x + 56, y - 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.beginPath(); ctx.moveTo(x, y - 58); ctx.lineTo(x + 56, y - 6); ctx.lineTo(x, y - 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6b4632'; ctx.fillRect(x - 11, y + 10, 22, 32);
  ctx.fillStyle = '#ffe9a3'; ctx.fillRect(x - 36, y + 6, 17, 17); ctx.fillRect(x + 20, y + 6, 17, 17);
  ctx.strokeStyle = '#6b4632'; ctx.lineWidth = 2; ctx.strokeRect(x - 36, y + 6, 17, 17); ctx.strokeRect(x + 20, y + 6, 17, 17);
  ctx.fillStyle = '#9b8b7a'; ctx.fillRect(x + 26, y - 52, 13, 26);
}
function label(x, y, text, size = 15, color = '#fff') {
  ctx.font = '700 ' + size + 'px system-ui,sans-serif'; ctx.textAlign = 'center';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,16,32,.75)'; ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

function drawLandmark(l) {
  const [x, y] = toScreen(l.x, l.y), t = performance.now() / 1000;
  if (l.kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#e63946' : '#f8f9fa'; const w = 58 - i * 6; ctx.fillRect(x - w / 2, y + 40 - (i + 1) * 44, w, 44); }
    ctx.fillStyle = '#263238'; ctx.fillRect(x - 24, y - 208, 48, 30);
    circle(x, y - 193, 13, '#ffe66d');
    ctx.fillStyle = 'rgba(255,230,109,.20)';
    const a = t * .55; ctx.beginPath(); ctx.moveTo(x, y - 193);
    ctx.lineTo(x + Math.cos(a) * 330, y - 193 + Math.sin(a) * 90 - 46);
    ctx.lineTo(x + Math.cos(a) * 330, y - 193 + Math.sin(a) * 90 + 46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6b4632'; ctx.fillRect(x - 12, y + 8, 24, 34);
  } else if (l.kind === 'windmill') {
    ctx.fillStyle = '#e8dcc3'; ctx.beginPath(); ctx.moveTo(x - 40, y + 50); ctx.lineTo(x - 22, y - 92); ctx.lineTo(x + 22, y - 92); ctx.lineTo(x + 40, y + 50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8c5a2b'; ctx.beginPath(); ctx.moveTo(x - 30, y - 92); ctx.lineTo(x, y - 132); ctx.lineTo(x + 30, y - 92); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(x, y - 104); ctx.rotate(t * .7);
    ctx.fillStyle = '#f8f9fa';
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillRect(6, -11, 86, 22); }
    ctx.restore(); circle(x, y - 104, 10, '#6b4632');
    ctx.fillStyle = '#6b4632'; ctx.fillRect(x - 11, y + 16, 22, 34);
  } else if (l.kind === 'castle') {
    ctx.fillStyle = '#9aa5b1'; ctx.fillRect(x - 92, y - 66, 184, 116);
    for (const tx of [-92, 58]) { ctx.fillRect(x + tx, y - 138, 34, 188); ctx.fillStyle = '#5b7d99'; ctx.beginPath(); ctx.moveTo(x + tx - 6, y - 136); ctx.lineTo(x + tx + 17, y - 182); ctx.lineTo(x + tx + 40, y - 136); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#9aa5b1'; }
    ctx.fillStyle = '#7d8794'; for (let i = 0; i < 7; i++) ctx.fillRect(x - 92 + i * 27, y - 84, 16, 20);
    ctx.fillStyle = '#3a2e2a'; ctx.beginPath(); ctx.arc(x, y + 50, 30, Math.PI, 0); ctx.fillRect(x - 30, y + 20, 60, 30); ctx.fill();
    ctx.fillStyle = '#e63946'; ctx.fillRect(x - 3, y - 168, 5, 52);
    ctx.beginPath(); ctx.moveTo(x + 2, y - 168); ctx.lineTo(x + 42 + Math.sin(t * 5) * 4, y - 156); ctx.lineTo(x + 2, y - 142); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe9a3'; ctx.fillRect(x - 66, y - 34, 15, 22); ctx.fillRect(x + 52, y - 34, 15, 22);
  } else if (l.kind === 'stones') {
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28, sx = x + Math.cos(a) * 96, sy = y + Math.sin(a) * 44;
      ctx.fillStyle = '#8d99ae'; ctx.fillRect(sx - 13, sy - 62 - (i % 3) * 12, 26, 66 + (i % 3) * 12);
      ctx.fillStyle = '#6ee7ff'; circle(sx, sy - 44, 4 + Math.sin(t * 3 + i) * 1.4, '#6ee7ff'); }
  } else if (l.kind === 'ruin') {
    ctx.fillStyle = '#a8a29a';
    for (const [dx, h] of [[-90, 92], [-34, 128], [26, 74], [82, 108]]) { ctx.fillRect(x + dx, y + 46 - h, 26, h); ctx.fillRect(x + dx - 5, y + 40 - h, 36, 12); }
    ctx.fillStyle = '#5f8f4e'; for (let i = 0; i < 9; i++) circle(x - 90 + i * 24, y + 44 - (i % 4) * 18, 10, '#5f8f4e');
  } else if (l.kind === 'dragon') {
    ctx.fillStyle = '#5c4033'; ctx.beginPath(); ctx.ellipse(x, y + 34, 118, 34, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#7a5a40'; ctx.lineWidth = 9;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x, y + 30, 34 + i * 15, .3, 2.9); ctx.stroke(); }
    for (let i = 0; i < 5; i++) { const a = i * 1.3; circle(x + Math.cos(a) * 58, y + 22 + Math.sin(a) * 18, 15, '#ffd6a5'); circle(x + Math.cos(a) * 58 - 4, y + 16 + Math.sin(a) * 18, 5, '#fff3e0'); }
  } else if (l.kind === 'camp') {
    circle(x, y + 52, 26, '#6b4632'); circle(x, y + 46, 17, '#ff7b54'); circle(x, y + 40 + Math.sin(t * 9) * 3, 10, '#ffb703');
    ctx.fillStyle = '#8c5a2b'; ctx.fillRect(x - 120, y + 34, 74, 30); circle(x - 104, y + 70, 13, '#5c4033'); circle(x - 60, y + 70, 13, '#5c4033');
    ctx.fillStyle = '#c77dff'; ctx.fillRect(x - 116, y + 12, 66, 24);
  }
  if (Math.hypot(player.x - l.x, player.y - l.y) < 560) label(x, y + 86, l.name, 16, '#ffe9a3');
}
function drawShrine(s) {
  const [x, y] = toScreen(s.x, s.y), t = performance.now() / 1000;
  // Beacon: unlit shrines call across the map, lit ones burn steady gold.
  const beamH = s.lit ? 300 : 210 + Math.sin(t * 2.4) * 26;
  const grad = ctx.createLinearGradient(x, y - beamH, x, y);
  grad.addColorStop(0, 'rgba(255,183,3,0)'); grad.addColorStop(1, s.lit ? 'rgba(255,183,3,.5)' : 'rgba(255,209,102,.34)');
  ctx.fillStyle = grad; ctx.fillRect(x - 13, y - beamH, 26, beamH);
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(x, y + 34, 58, 14, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#cfd8dc'; ctx.fillRect(x - 48, y + 16, 96, 18); ctx.fillRect(x - 36, y + 0, 72, 18);
  for (const dx of [-40, 28]) { ctx.fillStyle = '#90a4ae'; ctx.fillRect(x + dx, y - 78, 13, 80); }
  ctx.fillStyle = '#b5523c'; ctx.beginPath(); ctx.moveTo(x - 58, y - 76); ctx.lineTo(x, y - 116); ctx.lineTo(x + 58, y - 76); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5c4033'; ctx.fillRect(x - 17, y - 34, 34, 36);
  const fl = 1 + Math.sin(t * 11 + s.x) * .16;
  circle(x, y - 48, 17 * fl, s.lit ? '#ff7b54' : '#90a4ae');
  circle(x, y - 54, 10 * fl, s.lit ? '#ffb703' : '#cfd8dc');
  circle(x, y - 58, 5 * fl, s.lit ? '#fff3b0' : '#eceff1');
  if (Math.hypot(player.x - s.x, player.y - s.y) < 520) label(x, y + 62, (s.lit ? 'Lit: ' : '') + s.name, 15, s.lit ? '#ffb703' : '#fff');
}
function drawPerson(x, y, color, dir, walk, opts = {}) {
  const bob = Math.abs(Math.sin(walk)) * 4, leg = Math.sin(walk) * 9;
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x, y + 22, 17, 6, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#37474f'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y + 2 - bob); ctx.lineTo(x + leg * dir, y + 21); ctx.moveTo(x, y + 2 - bob); ctx.lineTo(x - leg * dir, y + 21); ctx.stroke();
  ctx.fillStyle = color; rr(x - 12, y - 26 - bob, 24, 32, 8); ctx.fill();
  ctx.fillStyle = '#f2c49b'; circle(x, y - 38 - bob, 12, '#f2c49b');
  ctx.fillStyle = opts.hat || '#5c4033'; ctx.beginPath(); ctx.arc(x, y - 42 - bob, 13, Math.PI, 0); ctx.fill();
  ctx.fillRect(x - 15, y - 44 - bob, 30, 5);
  ctx.fillStyle = '#263238'; circle(x + 5 * dir, y - 37 - bob, 2, '#263238');
  if (opts.scarf) { ctx.fillStyle = opts.scarf; ctx.fillRect(x - 11, y - 29 - bob, 22, 7);
    ctx.beginPath(); ctx.moveTo(x - 10 * dir, y - 26 - bob); ctx.lineTo(x - 30 * dir, y - 16 - bob + Math.sin(walk * 1.4) * 4); ctx.lineTo(x - 10 * dir, y - 15 - bob); ctx.closePath(); ctx.fill(); }
}
function drawHorse() {
  const [x, y] = toScreen(horse.x, horse.y), d = horse.dir;
  const gallop = player.riding ? Math.sin(player.walk) : 0;
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x, y + 30, 44, 10, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  for (const [lx, ph] of [[-28, 0], [-16, 3.1], [24, 3.1], [36, 0]]) {
    ctx.beginPath(); ctx.moveTo(x + lx * d, y + 8); ctx.lineTo(x + (lx + Math.sin(player.walk + ph) * (player.riding ? 15 : 0)) * d, y + 32); ctx.stroke();
  }
  ctx.fillStyle = '#9c6642'; ctx.beginPath(); ctx.ellipse(x, y - 4 + gallop * 2, 46, 23, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#9c6642'; ctx.lineWidth = 19;
  ctx.beginPath(); ctx.moveTo(x + 34 * d, y - 14); ctx.lineTo(x + 58 * d, y - 42 + (player.riding ? 0 : Math.sin(horse.graze) * 6)); ctx.stroke();
  ctx.fillStyle = '#9c6642'; ctx.beginPath(); ctx.ellipse(x + 68 * d, y - 44 + (player.riding ? 0 : Math.sin(horse.graze) * 6), 19, 11, .5 * d, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#5c4033'; ctx.beginPath(); ctx.moveTo(x + 30 * d, y - 26); ctx.lineTo(x + 54 * d, y - 58); ctx.lineTo(x + 62 * d, y - 50); ctx.lineTo(x + 42 * d, y - 18); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5c4033'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(x - 44 * d, y - 12); ctx.quadraticCurveTo(x - 66 * d, y + 4, x - 58 * d, y + 28 + gallop * 5); ctx.stroke();
  circle(x + 72 * d, y - 48 + (player.riding ? 0 : Math.sin(horse.graze) * 6), 3, '#263238');
  ctx.fillStyle = '#b5523c'; rr(x - 18, y - 30 + gallop * 2, 38, 15, 5); ctx.fill(); // saddle blanket
  if (!player.riding && Math.hypot(player.x - horse.x, player.y - horse.y) < 300) label(x, y - 84, 'Biscuit — press E to ride', 15, '#ffe9a3');
}
function drawEnemy(en) {
  const [x, y] = toScreen(en.x, en.y), t = performance.now() / 1000;
  if (en.kind === 'slime') {
    const sq = 1 + Math.sin(t * 7 + en.t) * .14;
    ctx.fillStyle = en.hit > 0 ? '#fff' : '#7ed957';
    ctx.beginPath(); ctx.ellipse(x, y, 24 * sq, 19 / sq, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 24 * sq, y - 2, 48 * sq, 5);
    circle(x - 8, y - 12, 3.4, '#17301b'); circle(x + 8, y - 12, 3.4, '#17301b');
    circle(x - 14, y - 5, 4, 'rgba(255,143,171,.8)'); circle(x + 14, y - 5, 4, 'rgba(255,143,171,.8)');
  } else {
    const d = player.x > en.x ? 1 : -1, run = Math.sin(t * 12 + en.t) * 8;
    ctx.fillStyle = en.hit > 0 ? '#fff' : '#607d8b';
    ctx.beginPath(); ctx.ellipse(x, y - 8, 30, 16, 0, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 34 * d, y - 20, 15, 10, .3 * d, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#455a64';
    ctx.beginPath(); ctx.moveTo(x + 26 * d, y - 28); ctx.lineTo(x + 32 * d, y - 42); ctx.lineTo(x + 38 * d, y - 28); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#455a64'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (const lx of [-20, -8, 16, 26]) { ctx.beginPath(); ctx.moveTo(x + lx, y + 4); ctx.lineTo(x + lx + run * (lx % 2 ? 1 : -1), y + 22); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(x - 28 * d, y - 14); ctx.lineTo(x - 48 * d, y - 26); ctx.stroke();
    circle(x + 40 * d, y - 23, 3, '#ff5252');
  }
  if (en.hp < 3) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x - 22, y - 52, 44, 7); ctx.fillStyle = '#ff5d5d'; ctx.fillRect(x - 21, y - 51, 42 * en.hp / 3, 5); }
}
function drawDragon() {
  if (dragon.dead) return;
  const [x, y] = toScreen(dragon.x, dragon.y), t = performance.now() / 1000;
  const flap = Math.sin(t * (dragon.awake ? 5 : 1.2)) * (dragon.awake ? 34 : 7);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + 52, 86, 16, 0, 0, 6.29); ctx.fill();
  for (const side of [-1, 1]) {
    ctx.fillStyle = side < 0 ? '#8e3b2f' : '#a8442f';
    ctx.beginPath(); ctx.moveTo(x + side * 26, y - 46);
    ctx.quadraticCurveTo(x + side * 128, y - 128 - flap, x + side * 178, y - 74 - flap);
    ctx.quadraticCurveTo(x + side * 118, y - 62 - flap * .5, x + side * 96, y - 24);
    ctx.quadraticCurveTo(x + side * 58, y - 44, x + side * 26, y - 16); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = dragon.hit > 0 ? '#fff' : '#c14e33';
  ctx.beginPath(); ctx.ellipse(x, y - 18, 62, 40, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.ellipse(x, y - 4, 36, 26, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#c14e33'; ctx.lineWidth = 26; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + 44, y - 40); ctx.quadraticCurveTo(x + 92, y - 86, x + 112, y - 118); ctx.stroke();
  ctx.fillStyle = '#c14e33'; ctx.beginPath(); ctx.ellipse(x + 128, y - 122, 34, 21, .35, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#f8e3c1';
  for (const dx of [104, 122]) { ctx.beginPath(); ctx.moveTo(x + dx, y - 140); ctx.lineTo(x + dx - 8, y - 172); ctx.lineTo(x + dx + 12, y - 142); ctx.closePath(); ctx.fill(); }
  circle(x + 132, y - 130, 5, dragon.awake ? '#ffe66d' : '#263238');
  if (!dragon.awake) label(x + 60, y - 176, 'Z z z — the Ashwind sleeps', 17, '#cfe8ff');
  else { ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x - 80, y - 196, 160, 13);
    ctx.fillStyle = '#ff7b54'; ctx.fillRect(x - 78, y - 194, 156 * Math.max(0, dragon.hp) / 30, 9);
    label(x, y - 206, 'ASHWIND DRAGON', 16, '#ffb703'); }
}

function bar(x, y, w, frac, color, text) {
  ctx.fillStyle = 'rgba(10,16,32,.62)'; rr(x - 3, y - 3, w + 6, 24, 8); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.18)'; rr(x, y, w, 18, 6); ctx.fill();
  ctx.fillStyle = color; if (frac > 0) { rr(x, y, Math.max(14, w * Math.min(1, frac)), 18, 6); ctx.fill(); }
  ctx.font = '700 13px system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
  ctx.fillText(text, x + 9, y + 14);
}
function drawHUD() {
  bar(22, 20, 240, player.hp / player.maxhp, '#e63946', 'HP ' + Math.ceil(player.hp) + ' / ' + player.maxhp);
  bar(22, 52, 240, player.stam / 100, '#57cc99', player.riding ? 'GALLOP' : 'STAMINA');
  bar(22, 84, 240, player.xp / (player.level * 100), '#c77dff', 'LEVEL ' + player.level + '  XP ' + player.xp + '/' + player.level * 100);
  const lit = shrines.filter(s => s.lit).length;
  ctx.fillStyle = 'rgba(10,16,32,.62)'; rr(19, 114, 252, 98, 10); ctx.fill();
  ctx.font = '700 15px system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffb703';
  ctx.fillText('Shrines lit  ' + lit + ' / 9', 32, 140);
  ctx.fillStyle = '#ffd6a5'; ctx.fillText('Ember shards  ' + player.shards + ' / 30', 32, 163);
  ctx.fillStyle = '#ff9ecb'; ctx.fillText('Potions (Q)  ' + player.potions, 32, 186);
  // Quest tracker, top centre.
  ctx.font = '700 17px system-ui,sans-serif';
  const qw = ctx.measureText(quest).width + 44;
  ctx.fillStyle = 'rgba(10,16,32,.62)'; rr(W / 2 - qw / 2, 16, qw, 40, 12); ctx.fill();
  ctx.fillStyle = '#ffe9a3'; ctx.textAlign = 'center'; ctx.fillText(quest, W / 2, 42);
  // Clock + compass, top right of minimap.
  const hh = Math.floor(time * 24), mm = Math.floor((time * 24 - hh) * 60);
  const phase = time < .25 ? 'Night' : time < .42 ? 'Morning' : time < .68 ? 'Midday' : time < .82 ? 'Sunset' : 'Night';
  label(W - 118, 34, 'Day ' + day + '  ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + '  ' + phase, 15, '#fff');
  drawMinimap();
  // Controls strip.
  ctx.font = '600 14px system-ui,sans-serif'; ctx.textAlign = 'left';
  const help = 'WASD move · SHIFT sprint/gallop · E ride/talk/light · SPACE sword · Q potion · M map';
  ctx.fillStyle = 'rgba(10,16,32,.55)'; rr(18, H - 44, ctx.measureText(help).width + 28, 32, 9); ctx.fill();
  ctx.fillStyle = '#e8f1f8'; ctx.fillText(help, 32, H - 23);
  if (toastT > 0) {
    ctx.font = '700 18px system-ui,sans-serif';
    const tw = Math.min(W - 80, ctx.measureText(toast).width + 48);
    ctx.fillStyle = 'rgba(10,16,32,.78)'; rr(W / 2 - tw / 2, H - 118, tw, 46, 13); ctx.fill();
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 2; rr(W / 2 - tw / 2, H - 118, tw, 46, 13); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(toast, W / 2, H - 89, tw - 30);
  }
  // Nearest unlit shrine arrow at screen edge.
  const next = shrines.filter(s => !s.lit).sort((a, b) =>
    Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
  if (next && started) {
    const [sx, sy] = toScreen(next.x, next.y);
    if (sx < 0 || sy < 0 || sx > W || sy > H) {
      const a = Math.atan2(sy - H / 2, sx - W / 2);
      const ex = W / 2 + Math.cos(a) * (Math.min(W, H) / 2 - 70), ey = H / 2 + Math.sin(a) * (Math.min(W, H) / 2 - 70);
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
      ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(-12, -13); ctx.lineTo(-12, 13); ctx.closePath(); ctx.fill(); ctx.restore();
      label(ex, ey + 34, Math.round(Math.hypot(next.x - player.x, next.y - player.y) / 10) + 'm', 14, '#ffb703');
    }
  }
}
function drawMinimap() {
  const mw = 196, mh = 144, mx = W - mw - 20, my = 48, sc = mw / WORLD.w;
  ctx.fillStyle = 'rgba(10,16,32,.7)'; rr(mx - 5, my - 5, mw + 10, mh + 10, 12); ctx.fill();
  ctx.save(); rr(mx, my, mw, mh, 8); ctx.clip();
  for (let x = 0; x < WORLD.w; x += 170) for (let y = 0; y < WORLD.h; y += 170) {
    ctx.fillStyle = BIOME_COLORS[biomeAt(x, y)]; ctx.fillRect(mx + x * sc, my + y * sc, 170 * sc + 1, 170 * sc + 1);
  }
  ctx.strokeStyle = '#3f8fbf'; ctx.lineWidth = 5; ctx.beginPath();
  for (let y = 0; y <= WORLD.h; y += 120) { const x = 1750 + Math.sin(y / 380) * 190; y ? ctx.lineTo(mx + x * sc, my + y * sc) : ctx.moveTo(mx + x * sc, my + y * sc); }
  ctx.stroke();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2;
  for (const road of ROADS) { ctx.beginPath(); road.forEach(([x, y], i) => i ? ctx.lineTo(mx + x * sc, my + y * sc) : ctx.moveTo(mx + x * sc, my + y * sc)); ctx.stroke(); }
  for (const s of shrines) circle(mx + s.x * sc, my + s.y * sc, 4.5, s.lit ? '#ffb703' : '#fff');
  for (const l of LANDMARKS) circle(mx + l.x * sc, my + l.y * sc, 3, '#263238');
  circle(mx + dragon.x * sc, my + dragon.y * sc, 5, '#e63946');
  circle(mx + player.x * sc, my + player.y * sc, 5.5, '#fff'); circle(mx + player.x * sc, my + player.y * sc, 3.5, '#4361ee');
  ctx.restore();
  label(mx + mw / 2, my + mh + 24, 'EMBERVALE — M for full map', 12, '#cfe8ff');
}
function drawFullMap() {
  ctx.fillStyle = 'rgba(6,10,22,.86)'; ctx.fillRect(0, 0, W, H);
  const mw = Math.min(W - 120, (H - 150) * WORLD.w / WORLD.h), mh = mw * WORLD.h / WORLD.w;
  const mx = (W - mw) / 2, my = (H - mh) / 2 + 24, sc = mw / WORLD.w;
  for (let x = 0; x < WORLD.w; x += 85) for (let y = 0; y < WORLD.h; y += 85) {
    ctx.fillStyle = BIOME_COLORS[biomeAt(x, y)]; ctx.fillRect(mx + x * sc, my + y * sc, 85 * sc + 1, 85 * sc + 1);
  }
  ctx.strokeStyle = '#3f8fbf'; ctx.lineWidth = 13; ctx.beginPath();
  for (let y = 0; y <= WORLD.h; y += 80) { const x = 1750 + Math.sin(y / 380) * 190; y ? ctx.lineTo(mx + x * sc, my + y * sc) : ctx.moveTo(mx + x * sc, my + y * sc); }
  ctx.stroke();
  circle(mx + 1780 * sc, my + 1180 * sc, 300 * sc, '#57a8d8');
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 5;
  for (const road of ROADS) { ctx.beginPath(); road.forEach(([x, y], i) => i ? ctx.lineTo(mx + x * sc, my + y * sc) : ctx.moveTo(mx + x * sc, my + y * sc)); ctx.stroke(); }
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(mx, my, mw, mh);
  for (const s of shrines) { circle(mx + s.x * sc, my + s.y * sc, 8, s.lit ? '#ffb703' : '#fff'); label(mx + s.x * sc, my + s.y * sc - 14, s.name.replace(' Shrine', ''), 13, s.lit ? '#ffb703' : '#fff'); }
  for (const l of LANDMARKS) { circle(mx + l.x * sc, my + l.y * sc, 5, '#263238'); label(mx + l.x * sc, my + l.y * sc + 22, l.name, 13, '#ffffff'); }
  label(mx + dragon.x * sc, my + dragon.y * sc - 16, 'DRAGON', 14, '#e63946');
  circle(mx + player.x * sc, my + player.y * sc, 9, '#fff'); circle(mx + player.x * sc, my + player.y * sc, 6, '#4361ee');
  label(mx + player.x * sc, my + player.y * sc - 16, 'YOU', 14, '#4361ee');
  label(W / 2, my - 22, 'EMBERVALE — one continent, nine shrines, no loading screens (M to close)', 21, '#ffe9a3');
}
function drawTitle() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(11,16,32,.25)'); g.addColorStop(1, 'rgba(11,16,32,.72)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = '900 84px Georgia,serif'; ctx.fillStyle = '#ffe9a3';
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(60,30,10,.85)';
  ctx.strokeText('EMBERVALE', W / 2, H * .3); ctx.fillText('EMBERVALE', W / 2, H * .3);
  ctx.font = '700 30px Georgia,serif'; ctx.fillStyle = '#ffb703';
  ctx.fillText('Ride the Ashwind — light 9 shrines, wake 1 dragon', W / 2, H * .3 + 52);
  ctx.font = '600 19px system-ui,sans-serif'; ctx.fillStyle = '#e8f1f8';
  const lines = ['Cross snowfield, pinewood, wheatgold and ember desert on foot or horseback.',
    'Talk to villagers, gather 30 ember shards, fight slimes and wolves,',
    'and follow the golden beacons until every shrine burns.',
    '', 'WASD move · SHIFT sprint/gallop · E ride, talk, light · SPACE sword · Q potion · M map'];
  lines.forEach((ln, i) => ctx.fillText(ln, W / 2, H * .3 + 104 + i * 30));
  const pulse = 1 + Math.sin(performance.now() / 280) * .04;
  ctx.save(); ctx.translate(W / 2, H * .82); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e63946'; rr(-190, -32, 380, 64, 32); ctx.fill();
  ctx.font = '800 25px system-ui,sans-serif'; ctx.fillStyle = '#fff';
  ctx.fillText('PRESS ENTER TO RIDE', 0, 9); ctx.restore();
}
function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawTerrain();
  const drawables = [];
  for (const d of decor) if (visible(d.x, d.y)) drawables.push({ y: d.y, fn: () => drawDecorItem(d) });
  for (const hs of HOUSES) if (visible(hs.x, hs.y, 220)) drawables.push({ y: hs.y + 44, fn: () => drawHouse(hs) });
  for (const l of LANDMARKS) if (visible(l.x, l.y, 420)) drawables.push({ y: l.y + 50, fn: () => drawLandmark(l) });
  for (const s of shrines) if (visible(s.x, s.y, 420)) drawables.push({ y: s.y + 36, fn: () => drawShrine(s) });
  for (const sh of shards) if (!sh.taken && visible(sh.x, sh.y)) drawables.push({ y: sh.y, fn: () => {
    const [x, y] = toScreen(sh.x, sh.y), bob = Math.sin(performance.now() / 300 + sh.x) * 5;
    circle(x, y - 16 + bob, 15, 'rgba(255,183,3,.3)');
    ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.moveTo(x, y - 34 + bob); ctx.lineTo(x + 10, y - 14 + bob); ctx.lineTo(x, y + 2 + bob); ctx.lineTo(x - 10, y - 14 + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.moveTo(x, y - 34 + bob); ctx.lineTo(x + 5, y - 14 + bob); ctx.lineTo(x, y - 6 + bob); ctx.closePath(); ctx.fill();
  }});
  for (const n of NPCS) if (visible(n.x, n.y)) drawables.push({ y: n.y + 22, fn: () => {
    const [x, y] = toScreen(n.x, n.y);
    drawPerson(x, y, n.color, player.x > n.x ? 1 : -1, performance.now() / 600 + n.x, { hat: '#37474f' });
    if (Math.hypot(player.x - n.x, player.y - n.y) < 340) label(x, y - 66, n.name + ' (E)', 14, '#fff');
  }});
  for (const en of enemies) if (!en.dead && visible(en.x, en.y)) drawables.push({ y: en.y + 20, fn: () => drawEnemy(en) });
  if (visible(dragon.x, dragon.y, 520)) drawables.push({ y: dragon.y + 54, fn: drawDragon });
  drawables.push({ y: horse.y + 32, fn: drawHorse });
  drawables.push({ y: player.y + 40, fn: () => {
    const [x, y] = toScreen(player.x, player.y);
    const py = player.riding ? y - 46 : y;
    if (player.hurt > .55) { ctx.globalAlpha = .55; }
    drawPerson(x, py, '#4361ee', player.dir, player.walk, { hat: '#b5523c', scarf: '#e63946' });
    ctx.globalAlpha = 1;
    // Sword: rests at side, arcs when swinging.
    const ang = player.swing > 0 ? (-1.9 + (0.28 - player.swing) / .28 * 2.6) * player.dir : .7 * player.dir;
    const hx = x + 14 * player.dir, hy = py - 14;
    ctx.strokeStyle = '#e8f1f8'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.sin(ang) * 44, hy - Math.cos(ang) * 44); ctx.stroke();
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(hx - Math.cos(ang) * 9, hy - Math.sin(ang) * 9); ctx.lineTo(hx + Math.cos(ang) * 9, hy + Math.sin(ang) * 9); ctx.stroke();
    if (player.swing > 0) { ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.arc(x, py - 16, 58, player.dir > 0 ? -1.5 : 1.6, player.dir > 0 ? .4 : 4.7, player.dir < 0); ctx.stroke(); }
  }});
  drawables.sort((a, b) => a.y - b.y).forEach(d => d.fn());
  for (const p of particles) { const [x, y] = toScreen(p.x, p.y); ctx.globalAlpha = Math.max(0, p.life); circle(x, y, p.r, p.color); }
  ctx.globalAlpha = 1;
  for (const f of floaters) { const [x, y] = toScreen(f.x, f.y); ctx.globalAlpha = Math.min(1, f.life); label(x, y, f.text, 17, f.color); }
  ctx.globalAlpha = 1;
  // Day/night tint + rain.
  const dark = time < .22 ? .42 : time < .3 ? .42 - (time - .22) / .08 * .42 : time > .8 ? Math.min(.42, (time - .8) / .08 * .42) : time > .68 ? (time - .68) / .12 * .18 : 0;
  if (dark > 0) { ctx.fillStyle = 'rgba(8,12,38,' + dark + ')'; ctx.fillRect(0, 0, W, H); }
  if (time > .66 && time < .84) { ctx.fillStyle = 'rgba(255,122,54,.10)'; ctx.fillRect(0, 0, W, H); }
  if (rain && started) { ctx.strokeStyle = 'rgba(170,210,255,.5)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < 90; i++) { const x = (i * 173 + performance.now() / 3) % W, y = (i * 291 + performance.now() / 1.6) % H; ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 17); } ctx.stroke(); }
  if (!started) drawTitle();
  else { drawHUD(); if (mapOpen) drawFullMap(); }
  if (won && started) label(W / 2, 96, 'EMBERVALE IS FREE — thank you for riding', 24, '#ffe66d');
}

// Screenshot staging (?shot=cover|village|map|dragon): real game state, posed mid-action.
function stageShot(name) {
  if (name === 'cover') { // galloping past a lit shrine toward the lighthouse coast
    player.x = 2240; player.y = 1210; player.riding = true; player.dir = 1; player.walk = 2.2;
    horse.x = player.x; horse.y = player.y + 6; horse.dir = 1;
    shrines[5].lit = true; shrines[4].lit = true; shrines[2].lit = true;
    player.shards = 14; player.level = 4; player.xp = 260; player.hp = 112; player.maxhp = 140;
    quest = 'Light the 9 shrines of Embervale (3/9)'; time = .4;
    say('Lighthouse Shrine lit! 3 of 9 shrines burning. +60 XP', 99);
    burst(2480, 1230, '#ffb703', 40, 240);
  } else if (name === 'village') { // sword swing vs slimes outside the village
    player.x = 1180; player.y = 1520; player.dir = 1; player.walk = 1.1; player.swing = .16;
    horse.x = 1310; horse.y = 1260; time = .55; player.shards = 6; player.level = 2; player.xp = 70;
    enemies.slice(0, 3).forEach((en, i) => { en.dead = false; en.kind = 'slime'; en.x = player.x + 70 + i * 74; en.y = player.y + 78 - i * 30; en.hp = i ? 3 : 1; });
    say('Slime splatted! +25 XP', 99);
  } else if (name === 'map') {
    shrines.forEach((s, i) => s.lit = i % 2 === 0);
    player.x = 1690; player.y = 760; mapOpen = true; time = .45; player.shards = 19;
    quest = 'Light the 9 shrines of Embervale (5/9)';
  } else if (name === 'dragon') { // night, all shrines lit, dragon awake
    shrines.forEach(s => s.lit = true);
    dragon.awake = true; dragon.hp = 21; dragon.x = 3000; dragon.y = 1900;
    player.x = 2820; player.y = 2020; player.riding = true; player.dir = 1; player.walk = 3.4;
    horse.x = player.x; horse.y = player.y + 6; horse.dir = 1;
    player.level = 7; player.xp = 410; player.hp = 96; player.maxhp = 220; player.shards = 27;
    time = .76; quest = 'Face the Ashwind dragon at its nest (south-east)';
    say('All 9 shrines lit — the Ashwind dragon wakes!', 99);
    burst(2920, 1960, '#ff7b54', 36, 230);
  }
  cam.x = player.x; cam.y = player.y;
}
if (SHOT) stageShot(SHOT);

let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (!SHOT) update(dt); else { toastT = 99; cam.x = player.x; cam.y = player.y; }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
