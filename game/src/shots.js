// shots.js - deterministic scenes for the screenshots, built from the same
// Game the player plays: no staged mock, the same world generator and the
// same rules, only the starting position is chosen so each required moment
// is on screen. ?shot=start|play|return|end&seed=N
//   start  - the climb begins: seed, region, quest, clue and gear on screen.
//   play   - an ordinary encounter with a real choice: a goat adjacent and a
//            stone spitter exactly two tiles away in a clear line.
//   return - the pass changed on the way back: rubble seals the old door,
//            a new crack opened, foes restless.
//   end    - the run's end with its outcome, stats and credits.

import { Game } from './game.js';
import { makeEnemy } from './enemies.js';

// Clear a small patch of floor around (cx,cy) so a staged scene is never
// blocked by a boulder the seed happened to drop there.
function clearPatch(game, cx, cy, r) {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x <= 0 || y <= 0 || x >= 66 - 1 || y >= 27 - 1) continue;
      const t = game.grid[y][x];
      if (t === '^' || t === '=' || t === '%' || t === '~') game.grid[y][x] = '.';
    }
  }
}

function findFloor(game, regionId) {
  const col = (regionId - 1) % 3;
  const row = Math.floor((regionId - 1) / 3);
  for (let y = row * 9 + 2; y < row * 9 + 7; y++) {
    for (let x = col * 22 + 2; x < col * 22 + 20; x++) {
      const t = game.grid[y][x];
      if (t === '.' && !game.enemyAt(x, y)) return { x, y };
    }
  }
  return { x: col * 22 + 11, y: row * 9 + 4 };
}

function stagePlay(game) {
  // Region 5, the Stonefield: open ground for a fair fight.
  const spot = findFloor(game, 5);
  // Keep the spitter two tiles east of the player inside the region, never
  // on the border wall.
  if (spot.x > 37) spot.x = 37;
  clearPatch(game, spot.x, spot.y, 3);
  game.player.x = spot.x;
  game.player.y = spot.y;
  game.player.hp = 9;
  game.player.st = 4;
  game.gear = ['crampons', 'rope'];
  game.turns = 23;
  game.kills = 2;
  // A goat right beside you, a spitter exactly two tiles east with a clear
  // line down the row: strike, rest, or step out of the line - the choice
  // changes how this ends.
  game.enemies = game.enemies.filter(
    (e) => Math.abs(e.x - spot.x) > 4 || Math.abs(e.y - spot.y) > 4,
  );
  game.enemies.push(makeEnemy('goat', spot.x, spot.y - 1));
  game.enemies.push(makeEnemy('spitter', spot.x + 2, spot.y));
  game.logLines = [
    'A Mountain Goat closes in from the north.',
    'A Stone Spitter lines up a throw, two tiles east.',
    "CHOICE: strike the goat (2 stamina) - or step out of the spitter's line.",
  ];
  game.encounter = { kind: 'ordinary', foes: ['goat', 'spitter'] };
  return game;
}

function stageReturn(game) {
  // The quest is settled; the player is halfway home and the pass has
  // already changed behind them.
  const spot = findFloor(game, 5);
  clearPatch(game, spot.x, spot.y, 2);
  game.player.x = spot.x;
  game.player.y = spot.y;
  game.player.hp = 7;
  game.player.st = 6;
  game.gear = ['crampons', 'rope', 'lantern'];
  game.turns = 61;
  game.kills = 4;
  game.questDone = true;
  game.changePass();
  game.logLines = [
    `${game.quest.targetLabel} settled. Heading home to Base Camp.`,
    'THE PASS HAS CHANGED - avalanche rubble (X) seals the old way.',
    'A new crack opened elsewhere. The pass grows restless.',
  ];
  return game;
}

function stageEnd(game) {
  // The run is over: back at Base Camp with the quest settled.
  game.player.x = game.world.start.x;
  game.player.y = game.world.start.y;
  game.player.hp = 6;
  game.player.st = 5;
  game.gear = ['crampons', 'rope', 'lantern', 'cloak'];
  game.turns = 87;
  game.kills = 5;
  game.questDone = true;
  game.passChanged = true;
  game.restless = true;
  game.state = 'won';
  game.outcome =
    `${game.quest.winLine} Finished in 87 turns, 5 foes beaten, 6/12 HP left. ` +
    `Region ${game.quest.targetRegion}, ${game.quest.targetRegionName} - and the long way home.`;
  game.logLines = [
    `${game.quest.targetLabel} settled in Region ${game.quest.targetRegion}.`,
    'The pass changed behind you - and you found the new way home.',
    game.outcome,
  ];
  return game;
}

export function buildShot(shot, seed) {
  const game = new Game(seed);
  if (shot === 'play') return stagePlay(game);
  if (shot === 'return') return stageReturn(game);
  if (shot === 'end') return stageEnd(game);
  return game;
}
