// test.js — checks the mountain's rules without a browser.
// Run: node test.js        (exits 1 on any failure, prints the count)
// Covers: seeded determinism, nine connected regions, the quest/clue/gear,
// the stone spitter's line-of-sight throw at distance 2, the winded strike
// at 0 stamina, gear gating ice and chasm, the changed pass on the way back,
// and death ending the run.

import { Game, MAX_HP } from './game/src/game.js';
import { buildWorld, regionAt, MAP_W, MAP_H } from './game/src/world.js';
import { questFor, QUEST_KINDS, GEAR_HOME } from './game/src/quest.js';
import { spitterCanShoot, losClear, makeEnemy } from './game/src/enemies.js';

let passed = 0;
let failed = 0;
function check(name, ok) {
  if (ok) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL: ${name}`);
  }
}
const gridOf = (game) => game.grid;
const tile = (grid, x, y) => grid[y][x];

function bfsReach(grid, sx, sy) {
  const seen = new Set([`${sx},${sy}`]);
  const q = [[sx, sy]];
  const open = (t) => '.~=%!?H CRLK'.includes(t);
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      if (seen.has(`${nx},${ny}`)) continue;
      if (!open(grid[ny][nx])) continue;
      seen.add(`${nx},${ny}`);
      q.push([nx, ny]);
    }
  }
  return seen;
}

// --- 1. Seeded determinism -----------------------------------------------
{
  const a = new Game(1);
  const b = new Game(1);
  check('same seed: identical grid', JSON.stringify(a.grid) === JSON.stringify(b.grid));
  check('same seed: identical quest', a.quest.name === b.quest.name && a.quest.clue === b.quest.clue);
  check(
    'same seed: identical enemies',
    JSON.stringify(a.enemies.map((e) => [e.type, e.x, e.y])) ===
      JSON.stringify(b.enemies.map((e) => [e.type, e.x, e.y])),
  );
  const c = new Game(2);
  check('different seed: different grid', JSON.stringify(a.grid) !== JSON.stringify(c.grid));
  check('different seed: different quest or clue', a.quest.clue !== c.quest.clue || a.quest.name !== c.quest.name);
}

// --- 2. Nine connected regions --------------------------------------------
for (const seed of [1, 2, 3, 7, 42, 99]) {
  const world = buildWorld(seed, questFor(seed));
  const reach = bfsReach(world.grid, world.start.x, world.start.y);
  const regionsSeen = new Set();
  for (const key of reach) {
    const [x, y] = key.split(',').map(Number);
    regionsSeen.add(regionAt(x, y));
  }
  check(`seed ${seed}: all 9 regions reachable`, regionsSeen.size === 9);
  check(`seed ${seed}: quest target reachable`, reach.has(`${world.targetSpot.x},${world.targetSpot.y}`));
  check(`seed ${seed}: shrine reachable`, reach.has(`${world.shrine.x},${world.shrine.y}`));
  for (const [key, spot] of Object.entries(world.gearSpots)) {
    check(`seed ${seed}: gear ${key} reachable`, reach.has(`${spot.x},${spot.y}`));
  }
}

// --- 3. Quest, clue and gear -----------------------------------------------
for (const seed of [1, 2, 3, 4, 5, 6]) {
  const q = questFor(seed);
  check(`seed ${seed}: one quest kind`, QUEST_KINDS.includes(q.kind));
  check(`seed ${seed}: target region is far (7-9)`, q.targetRegion >= 7 && q.targetRegion <= 9);
  check(`seed ${seed}: clue names the target region`, q.clue.includes(`Region ${q.targetRegion}`));
  check(`seed ${seed}: clue names the key gear`, q.clue.includes(q.keyGear === 'crampons' ? 'Crampons' : q.keyGear === 'rope' ? 'Rope' : 'Lantern'));
  const world = buildWorld(seed, q);
  for (const [key, regionId] of Object.entries(GEAR_HOME)) {
    const spot = world.gearSpots[key];
    check(`seed ${seed}: ${key} lies in region ${regionId}`, regionAt(spot.x, spot.y) === regionId);
    check(`seed ${seed}: ${key} glyph on the map`, tile(world.grid, spot.x, spot.y) === spot.glyph);
  }
}

// --- 4. Stone spitter: straight line, distance 2, clear sight -------------
{
  const grid = Array.from({ length: 10 }, () => new Array(10).fill('.'));
  const spitter = makeEnemy('spitter', 5, 5);
  check('spitter: shoots at distance 2 east, clear', spitterCanShoot(grid, spitter, 7, 5));
  check('spitter: shoots at distance 2 north, clear', spitterCanShoot(grid, spitter, 5, 3));
  check('spitter: no shot at distance 3', !spitterCanShoot(grid, spitter, 8, 5));
  check('spitter: no shot at distance 1', !spitterCanShoot(grid, spitter, 6, 5));
  check('spitter: no shot diagonally', !spitterCanShoot(grid, spitter, 7, 7));
  grid[5][6] = '#';
  check('spitter: wall blocks the throw', !spitterCanShoot(grid, spitter, 7, 5));
  check('losClear: wall blocks', !losClear(grid, 5, 5, 7, 5));
  grid[5][6] = '^';
  check('spitter: boulder blocks the throw', !spitterCanShoot(grid, spitter, 7, 5));
  grid[5][6] = '.';
  spitter.cooldown = 1;
  check('spitter: cooldown blocks the throw', !spitterCanShoot(grid, spitter, 7, 5));
}

// --- 5. Winded strike: 1 damage at 0 stamina, no soft-lock ----------------
{
  const game = new Game(1);
  const foe = makeEnemy('goat', game.player.x + 1, game.player.y);
  game.enemies.push(foe);
  game.player.st = 0;
  const hpBefore = foe.hp;
  const moved = game.move(1, 0); // bump: winded strike
  check('winded strike: the attack happens', moved === true);
  check('winded strike: 1 damage', foe.hp === hpBefore - 1);
  check('winded strike: stamina stays 0', game.player.st === 0);
  check('winded strike: run still alive', game.state === 'playing');
  // And resting restores stamina, so the run is never stuck.
  game.wait();
  check('rest: stamina returns', game.player.st === 3);
}

// --- 6. Gear gates ice and chasm -------------------------------------------
{
  const game = new Game(1);
  let ice = null;
  let chasm = null;
  for (let y = 1; y < MAP_H - 1 && (!ice || !chasm); y++) {
    for (let x = 1; x < MAP_W - 1 && (!ice || !chasm); x++) {
      if (game.grid[y][x] === '=' && !ice) ice = { x, y };
      if (game.grid[y][x] === '%' && !chasm) chasm = { x, y };
    }
  }
  check('ice exists on the map', ice !== null);
  check('chasm exists on the map', chasm !== null);
  if (ice) {
    check('ice: blocked without Crampons', !game.canEnter(ice.x, ice.y));
    game.gear.push('crampons');
    check('ice: open with Crampons', game.canEnter(ice.x, ice.y));
  }
  if (chasm) {
    check('chasm: blocked without Rope', !game.canEnter(chasm.x, chasm.y));
    game.gear.push('rope');
    check('chasm: open with Rope', game.canEnter(chasm.x, chasm.y));
  }
  check('wall: never enterable', !game.canEnter(0, 0));
}

// --- 7. The pass changes on the way back -----------------------------------
{
  const game = new Game(1);
  game.completeQuest();
  check('pass change: flagged', game.passChanged === true);
  check('pass change: foes turn restless', game.restless === true);
  let rubble = 0;
  for (const row of game.grid) for (const t of row) if (t === 'X') rubble++;
  check('pass change: avalanche rubble on the map', rubble >= 2);
  check('pass change: rubble blocks entry', game.grid.some((row, y) => row.some((t, x) => t === 'X' && !game.canEnter(x, y))));
  check('pass change: quest is done', game.questDone === true);
}

// --- 8. Death ends the run; victory ends it too -----------------------------
{
  const game = new Game(1);
  game.hurtPlayer(MAX_HP, 'Test');
  check('death: state is dead', game.state === 'dead');
  check('death: outcome names the region', game.outcome.includes('Region'));
  check('death: no further moves', game.move(1, 0) === false);
  check('death: no further waits', game.wait() === false);
}
{
  const game = new Game(1);
  game.questDone = true;
  game.player.x = game.world.start.x;
  game.player.y = game.world.start.y;
  game.afterStep();
  check('victory: stepping home with the quest wins', game.state === 'won');
  check('victory: outcome carries the quest win line', game.outcome.includes(game.quest.winLine));
}

// --- 9. Full attack costs stamina; a normal strike deals 2 -----------------
{
  const game = new Game(1);
  const foe = makeEnemy('goat', game.player.x + 1, game.player.y);
  game.enemies.push(foe);
  const stBefore = game.player.st;
  game.move(1, 0);
  check('strike: costs 2 stamina', game.player.st === stBefore - 2);
  check('strike: deals 2 damage', foe.hp === foe.maxHp - 2);
}

console.log(`tests: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
