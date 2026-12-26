// Embervale world data: one hand-placed continent, seeded scatter for trees/rocks/flowers.
// The whole map is crossable on foot, faster on horseback, and the river has two bridges.
export const WORLD = { w: 3400, h: 2500 };

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Biome bands: snow north, meadow centre, ember desert south-east, pine forest west.
export function biomeAt(x, y) {
  if (y < 430 + Math.sin(x / 420) * 70) return 'snow';
  if (x > 2350 && y > 1350) return 'ember';
  if (x < 760 && y > 620) return 'pine';
  if (x > 2500 && y < 900) return 'gold';
  return 'meadow';
}

// River: a sine channel running north-south near x=1750, widening into a lake.
export function riverDist(x, y) {
  const cx = 1750 + Math.sin(y / 380) * 190;
  const lake = Math.hypot(x - 1780, y - 1180) - 300;
  return Math.min(Math.abs(x - cx) - 78, lake);
}
export const BRIDGES = [{ x: 1690, y: 760 }, { x: 1860, y: 1760 }];
export function onBridge(x, y) {
  return BRIDGES.some(b => Math.abs(x - b.x) < 190 && Math.abs(y - b.y) < 42);
}
export function inWater(x, y) { return riverDist(x, y) < 0 && !onBridge(x, y); }

export const SHRINES = [
  { x: 420, y: 300, name: 'Frostbell Shrine' }, { x: 1500, y: 260, name: 'Aurora Shrine' },
  { x: 2920, y: 420, name: 'Wheatwind Shrine' }, { x: 380, y: 1250, name: 'Pinewhisper Shrine' },
  { x: 1180, y: 1050, name: 'Embervale Shrine' }, { x: 2480, y: 1300, name: 'Lighthouse Shrine' },
  { x: 700, y: 2050, name: 'Mossgate Shrine' }, { x: 2050, y: 2050, name: 'Fordkeeper Shrine' },
  { x: 3050, y: 2150, name: 'Ashwind Shrine' },
];
export const LANDMARKS = [
  { x: 1180, y: 1180, kind: 'village', name: 'Embervale Village' },
  { x: 2620, y: 980, kind: 'lighthouse', name: 'Gullcry Lighthouse' },
  { x: 2920, y: 620, kind: 'windmill', name: 'Wheatwind Mill' },
  { x: 520, y: 820, kind: 'castle', name: 'Pinewatch Keep' },
  { x: 3050, y: 1900, kind: 'dragon', name: 'Ashwind Dragon Nest' },
  { x: 1500, y: 420, kind: 'stones', name: 'Aurora Standing Stones' },
  { x: 700, y: 1900, kind: 'ruin', name: 'Mossgate Ruins' },
  { x: 2300, y: 1600, kind: 'camp', name: 'Caravan Camp' },
];
export const HOUSES = [];
{
  const spots = [[-170,-90],[-60,-130],[70,-110],[180,-70],[-190,40],[-80,90],[90,80],[200,50],[0,-190],[-150,170],[150,180]];
  for (const [dx, dy] of spots) HOUSES.push({ x: 1180 + dx, y: 1180 + dy, hue: (dx * 7 + dy * 13) % 5 });
  for (const [dx, dy] of [[-90,60],[80,70],[0,140]]) HOUSES.push({ x: 2300 + dx, y: 1600 + dy, hue: 2, tent: true });
}
export const NPCS = [
  { x: 1140, y: 1140, name: 'Mira the Baker', color: '#e86a92', line: 'Light all 9 shrines, rider. The Ashwind dragon only wakes for a lit road.' },
  { x: 1260, y: 1240, name: 'Old Fen', color: '#7fb069', line: 'Hold SHIFT to sprint. Press E by my horse Biscuit — she crosses the whole vale.' },
  { x: 2620, y: 1040, name: 'Keeper Lio', color: '#f2c14e', line: 'From Gullcry you can see every shrine flame. Press M for the full map.' },
  { x: 520, y: 900, name: 'Warden Ash', color: '#8ecae6', line: 'Wolves hunt the pinewood at night. SPACE swings your sword, Q drinks a potion.' },
  { x: 2300, y: 1560, name: 'Trader Sef', color: '#ffb703', line: 'Ember shards glow orange. Thirty of them buy my respect, which is priceless.' },
];
export const ROADS = [
  [[1180,1180],[1500,900],[1690,760],[2050,700],[2620,980]],
  [[1180,1180],[900,1000],[520,820],[420,520],[420,300]],
  [[1180,1180],[1180,1050],[1300,640],[1500,420],[1500,260]],
  [[1180,1180],[1500,1500],[1860,1760],[2300,1600],[2620,1120]],
  [[2300,1600],[2700,1850],[3050,2150]],
  [[1180,1180],[950,1600],[700,1900],[700,2050]],
  [[2620,980],[2800,760],[2920,620],[2920,420]],
  [[1860,1760],[2050,2050],[2500,2150],[3050,2150]],
];

export function scatter(seed) {
  const rnd = mulberry(seed), items = [];
  for (let i = 0; i < 1500; i++) {
    const x = 60 + rnd() * (WORLD.w - 120), y = 60 + rnd() * (WORLD.h - 120);
    if (inWater(x, y)) continue;
    if (LANDMARKS.some(l => Math.hypot(x - l.x, y - l.y) < 210)) continue;
    if (SHRINES.some(s => Math.hypot(x - s.x, y - s.y) < 90)) continue;
    const b = biomeAt(x, y), r = rnd();
    const kind = b === 'ember' ? (r < .5 ? 'cactus' : 'rock')
      : b === 'snow' ? (r < .65 ? 'pine' : 'rock')
      : b === 'gold' ? (r < .55 ? 'wheat' : 'tree')
      : (r < .62 ? 'tree' : r < .8 ? 'flower' : 'rock');
    items.push({ x, y, kind, s: .7 + rnd() * .8, v: rnd() });
  }
  return items;
}
export function shardSpots(seed) {
  const rnd = mulberry(seed + 99), out = [];
  while (out.length < 30) {
    const x = 120 + rnd() * (WORLD.w - 240), y = 120 + rnd() * (WORLD.h - 240);
    if (!inWater(x, y)) out.push({ x, y, taken: false });
  }
  return out;
}
