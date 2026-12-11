// world.js - builds the seeded mountain pass: nine connected regions.
// Layout: a 66 x 27 grid, nine regions in a 3 x 3 grid (each 22 x 9).
// Region borders are walls with door gaps; the gaps follow a spanning tree
// over the region graph plus two extra links, so the nine regions are always
// connected. Terrain gates the way: slick ice (=) needs Crampons, the chasm
// (%) needs Rope, deep snow (~) costs extra stamina, and Region 6 is dark
// without a Lantern. A BFS repair pass carves a path to any key tile that
// boulders cut off, so every quest, gear and exit is always reachable.

import { makeRng, spreadSeed } from './random.js';
import { GEAR, GEAR_HOME, REGIONS } from './quest.js';

export const MAP_W = 66;
export const MAP_H = 27;
export const REGION_W = 22;
export const REGION_H = 9;

// Region id (1-9) for a tile, or 0 outside the map.
export function regionAt(x, y) {
  if (x < 1 || y < 1 || x >= MAP_W - 1 || y >= MAP_H - 1) return 0;
  return Math.floor(y / REGION_H) * 3 + Math.floor(x / REGION_W) + 1;
}

export function regionCenter(id) {
  const col = (id - 1) % 3;
  const row = Math.floor((id - 1) / 3);
  return { x: col * REGION_W + Math.floor(REGION_W / 2), y: row * REGION_H + Math.floor(REGION_H / 2) };
}

export function regionName(id) {
  return REGIONS[id - 1] ? REGIONS[id - 1].name : 'the pass';
}

// Neighbour region ids (up/down/left/right) of a region.
function regionNeighbours(id) {
  const col = (id - 1) % 3;
  const row = Math.floor((id - 1) / 3);
  const out = [];
  if (col > 0) out.push(id - 1);
  if (col < 2) out.push(id + 1);
  if (row > 0) out.push(id - 3);
  if (row < 2) out.push(id + 3);
  return out;
}

// A spanning tree over the 3 x 3 region grid (randomised Prim), plus two
// extra links so the pass has loops and a choice of route.
function regionLinks(rng) {
  const inTree = new Set([1]);
  const tree = [];
  const frontier = [];
  const pushFrontier = (id) => {
    for (const n of regionNeighbours(id)) {
      if (!inTree.has(n)) frontier.push([id, n]);
    }
  };
  pushFrontier(1);
  while (inTree.size < 9 && frontier.length > 0) {
    const i = rng.int(0, frontier.length - 1);
    const [a, b] = frontier.splice(i, 1)[0];
    if (inTree.has(b)) continue;
    inTree.add(b);
    tree.push([Math.min(a, b), Math.max(a, b)]);
    pushFrontier(b);
  }
  const all = [];
  for (let id = 1; id <= 9; id++) {
    for (const n of regionNeighbours(id)) {
      if (n > id) all.push([id, n]);
    }
  }
  const extra = rng.shuffle(all.filter(([a, b]) => !tree.some(([x, y]) => x === a && y === b)));
  return tree.concat(extra.slice(0, 2));
}

function blankGrid() {
  const grid = [];
  for (let y = 0; y < MAP_H; y++) {
    grid.push(new Array(MAP_W).fill('.'));
  }
  for (let x = 0; x < MAP_W; x++) {
    grid[0][x] = '#';
    grid[MAP_H - 1][x] = '#';
  }
  for (let y = 0; y < MAP_H; y++) {
    grid[y][0] = '#';
    grid[y][MAP_W - 1] = '#';
  }
  return grid;
}

function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;
}

// Breadth-first walkable distance over floor-like tiles (ignores gear gates:
// the repair pass only needs to know whether boulders cut a tile off).
const WALKABLE = new Set(['.', '~', '=', '%', '!', '?', 'H', 'C', 'R', 'L', 'K']);
function bfs(grid, sx, sy) {
  const seen = new Set([`${sx},${sy}`]);
  const queue = [[sx, sy]];
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(nx, ny) || seen.has(`${nx},${ny}`)) continue;
      if (!WALKABLE.has(grid[ny][nx])) continue;
      seen.add(`${nx},${ny}`);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

// Carve an L-shaped floor corridor from (x0,y0) to (x1,y1) through boulders,
// rubble and region-border walls (never the outer wall), used only to repair
// a cut-off key tile.
function carveCorridor(grid, x0, y0, x1, y1) {
  let x = x0;
  let y = y0;
  const put = (px, py) => {
    if (!inBounds(px, py)) return;
    if (px === 0 || py === 0 || px === MAP_W - 1 || py === MAP_H - 1) return;
    if (grid[py][px] !== '.') grid[py][px] = '.';
  };
  while (x !== x1) {
    put(x, y);
    x += Math.sign(x1 - x);
  }
  while (y !== y1) {
    put(x, y);
    y += Math.sign(y1 - y);
  }
  put(x, y);
}

// A random floor tile inside a region, away from its edges.
function randomFloorInRegion(rng, grid, regionId, avoid) {
  const col = (regionId - 1) % 3;
  const row = Math.floor((regionId - 1) / 3);
  for (let tries = 0; tries < 200; tries++) {
    const x = col * REGION_W + rng.int(2, REGION_W - 3);
    const y = row * REGION_H + rng.int(2, REGION_H - 3);
    if (grid[y][x] !== '.') continue;
    if (avoid.some(([ax, ay]) => Math.abs(ax - x) + Math.abs(ay - y) < 3)) continue;
    return { x, y };
  }
  const c = regionCenter(regionId);
  return { x: c.x, y: c.y };
}

export function buildWorld(seed, quest) {
  const rng = makeRng(spreadSeed(seed));
  const grid = blankGrid();

  // Region border walls, with door gaps where the region graph links.
  const links = regionLinks(rng);
  const doors = []; // {x, y, vertical} door tiles, for the return-journey change
  const doorAt = (x, y, vertical) => {
    grid[y][x] = '.';
    doors.push({ x, y, vertical });
  };
  for (const [a, b] of links) {
    if (b === a + 1) {
      // Side by side: vertical border after region a's column.
      const col = (a - 1) % 3; // border after column (a-1)%3
      const wallX = col * REGION_W + REGION_W - 1;
      const row = Math.floor((a - 1) / 3);
      const gy = row * REGION_H + rng.int(2, REGION_H - 3);
      doorAt(wallX, gy, true);
      doorAt(wallX, gy + 1, true);
    } else {
      // Stacked: horizontal border.
      const row = Math.floor((a - 1) / 3);
      const wallY = row * REGION_H + REGION_H - 1;
      const col = (a - 1) % 3;
      const gx = col * REGION_W + rng.int(2, REGION_W - 3);
      doorAt(gx, wallY, false);
      doorAt(gx + 1, wallY, false);
    }
  }
  // Draw the border walls (doors already cleared above stay open).
  for (let y = 1; y < MAP_H - 1; y++) {
    for (const wx of [REGION_W - 1, 2 * REGION_W - 1]) {
      if (grid[y][wx] !== '.') grid[y][wx] = '#';
    }
  }
  for (let x = 1; x < MAP_W - 1; x++) {
    for (const wy of [REGION_H - 1, 2 * REGION_H - 1]) {
      if (grid[wy][x] !== '.') grid[wy][x] = '#';
    }
  }

  // Scatter boulders inside regions (never on a door, never adjacent to one).
  const doorSet = new Set(doors.map((d) => `${d.x},${d.y}`));
  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      if (grid[y][x] !== '.') continue;
      if (doorSet.has(`${x},${y}`)) continue;
      let nearDoor = false;
      for (const d of doors) {
        if (Math.abs(d.x - x) + Math.abs(d.y - y) <= 1) { nearDoor = true; break; }
      }
      if (!nearDoor && rng.chance(0.05)) grid[y][x] = '^';
    }
  }

  // Terrain that gear gates. Deep snow in Region 3, slick ice in Region 5,
  // a chasm line across Region 4 with no gap: only Rope crosses it.
  const snowPatch = (cx, cy, w, h) => {
    for (let y = cy; y < cy + h; y++) {
      for (let x = cx; x < cx + w; x++) {
        if (grid[y][x] === '.') grid[y][x] = '~';
      }
    }
  };
  snowPatch(2 * REGION_W + 1 + rng.int(0, 6), 2 + rng.int(0, 2), 6, 3);
  snowPatch(2 * REGION_W + 6 + rng.int(0, 5), 5 + rng.int(0, 2), 5, 2);
  const iceX = REGION_W + rng.int(2, 8);
  const iceY = REGION_H + rng.int(2, 3);
  for (let y = iceY; y < iceY + 3; y++) {
    for (let x = iceX; x < iceX + 6; x++) {
      if (grid[y][x] === '.') grid[y][x] = '=';
    }
  }
  const chasmY = REGION_H + rng.int(3, 5);
  for (let x = 2; x < REGION_W - 2; x++) {
    if (grid[chasmY][x] === '.') grid[chasmY][x] = '%';
  }

  // Base Camp hut in Region 1, the shrine in Region 7, the quest target far.
  const start = { x: 3, y: 3 };
  grid[start.y][start.x] = 'H';
  const shrine = randomFloorInRegion(rng, grid, 7, [[start.x, start.y]]);
  grid[shrine.y][shrine.x] = '?';

  // Gear, one item per home region.
  const gearSpots = {};
  const taken = [[start.x, start.y], [shrine.x, shrine.y]];
  for (const [key, info] of Object.entries(GEAR)) {
    const spot = randomFloorInRegion(rng, grid, GEAR_HOME[key], taken);
    grid[spot.y][spot.x] = info.glyph;
    gearSpots[key] = { ...spot, name: info.name, glyph: info.glyph };
    taken.push([spot.x, spot.y]);
  }

  // The Rope must sit on the near (north) side of the chasm, so it can
  // never end up stranded behind the very danger it opens.
  {
    const old = gearSpots.rope;
    grid[old.y][old.x] = '.';
    let rx = 3 + rng.int(0, 15);
    let ry = chasmY - 1;
    if (grid[ry][rx] !== '.') {
      for (let x = 3; x < REGION_W - 2 && grid[ry][rx] !== '.'; x++) rx = x;
    }
    grid[ry][rx] = 'R';
    gearSpots.rope = { x: rx, y: ry, name: 'Rope', glyph: 'R' };
  }

  // Quest target: the relic / altar in its region, or the beast's den.
  const targetSpot = randomFloorInRegion(rng, grid, quest.targetRegion, taken);
  grid[targetSpot.y][targetSpot.x] = quest.targetGlyph;
  taken.push([targetSpot.x, targetSpot.y]);

  // Repair: every key tile must be reachable from Base Camp on foot.
  // If boulders or a wall cut one off, carve a short corridor from the
  // nearest reachable tile to it, and re-check.
  const keyTiles = [start, shrine, targetSpot, ...Object.values(gearSpots)];
  let reachable = bfs(grid, start.x, start.y);
  for (const t of keyTiles) {
    let guard = 0;
    while (!reachable.has(`${t.x},${t.y}`) && guard++ < 20) {
      let best = null;
      let bestD = Infinity;
      for (const key of reachable) {
        const [rx, ry] = key.split(',').map(Number);
        const d = Math.abs(rx - t.x) + Math.abs(ry - t.y);
        if (d < bestD) {
          bestD = d;
          best = { x: rx, y: ry };
        }
      }
      if (!best) break;
      carveCorridor(grid, best.x, best.y, t.x, t.y);
      reachable = bfs(grid, start.x, start.y);
    }
  }

  // Enemies: one or two per region except Base Camp, denser near the target.
  const enemies = [];
  const enemySpots = [];
  for (let regionId = 2; regionId <= 9; regionId++) {
    const count = regionId === quest.targetRegion ? 2 : rng.int(1, 2);
    for (let i = 0; i < count; i++) {
      let type = 'goat';
      if (regionId === 6) type = rng.chance(0.5) ? 'wisp' : 'goat';
      else if (regionId === 5) type = rng.chance(0.5) ? 'spitter' : 'goat';
      else if (regionId >= 8) type = rng.chance(0.4) ? 'spitter' : 'goat';
      const spot = randomFloorInRegion(rng, grid, regionId, [...taken, ...enemySpots]);
      enemySpots.push([spot.x, spot.y]);
      enemies.push({ type, x: spot.x, y: spot.y });
    }
  }
  // The Beast itself waits in the target region for a beast quest.
  if (quest.kind === 'beast') {
    const den = randomFloorInRegion(rng, grid, quest.targetRegion, [...taken, ...enemySpots]);
    enemies.push({ type: 'beast', x: den.x, y: den.y });
  }
  // Every pass holds at least one Stone Spitter: its line-of-sight throw is
  // the game's signature threat, so a seed that rolled none gets one by
  // turning a goat in the Stonefield into a spitter.
  if (!enemies.some((e) => e.type === 'spitter')) {
    const goat = enemies.find((e) => e.type === 'goat' && regionAt(e.x, e.y) === 5)
      || enemies.find((e) => e.type === 'goat');
    if (goat) goat.type = 'spitter';
  }

  return {
    grid,
    doors,
    start,
    shrine,
    gearSpots,
    targetSpot,
    enemies,
    links,
    regionCount: 9,
  };
}
