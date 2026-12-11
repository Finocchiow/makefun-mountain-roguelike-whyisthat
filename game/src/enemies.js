// enemies.js - the things that live in the pass, and how they act.
// Four kinds, each with one clear behaviour:
//   Goat 'G' - walks up and butts you (1 damage, adjacent).
//   Stone Spitter 'S' - stands off and throws a stone straight down a row
//     or column at exactly distance 2, but only with a clear line of sight.
//     Boulders, walls and ice block the throw; a rock between you is cover.
//   Wisp 'W' - drifts in the Dark Hollow, 1 damage, unpredictable.
//   Beast 'B' - the quest beast: 8 HP, 2 damage, hunts you across its den.
// A spitter only shoots every other turn, so stepping into its line is a
// calculated risk, and stepping out of the line is the answer to it.

export const ENEMY_TYPES = {
  goat: { name: 'Mountain Goat', glyph: 'G', hp: 4, dmg: 1, restlessDmg: 2 },
  spitter: { name: 'Stone Spitter', glyph: 'S', hp: 3, dmg: 1, restlessDmg: 2 },
  wisp: { name: 'Hollow Wisp', glyph: 'W', hp: 2, dmg: 1, restlessDmg: 2 },
  beast: { name: 'Beast of the Pass', glyph: 'B', hp: 8, dmg: 2, restlessDmg: 3 },
};

export function makeEnemy(type, x, y) {
  const def = ENEMY_TYPES[type];
  return { type, name: def.name, glyph: def.glyph, x, y, hp: def.hp, maxHp: def.hp, cooldown: 0 };
}

// Straight-line line of sight between two tiles on the same row or column:
// every tile between them must be open ground (not a wall, boulder, ice or
// rubble). Anything else is cover.
export function losClear(grid, x0, y0, x1, y1) {
  if (x0 !== x1 && y0 !== y1) return false;
  const stepX = Math.sign(x1 - x0);
  const stepY = Math.sign(y1 - y0);
  let x = x0 + stepX;
  let y = y0 + stepY;
  while (x !== x1 || y !== y1) {
    const t = grid[y][x];
    if (t === '#' || t === '^' || t === '=' || t === 'X') return false;
    x += stepX;
    y += stepY;
  }
  return true;
}

// Can this spitter shoot the player right now? Same row or column,
// exactly distance 2, clear line of sight, and its throw recharged.
export function spitterCanShoot(grid, spitter, px, py) {
  const dx = Math.abs(spitter.x - px);
  const dy = Math.abs(spitter.y - py);
  const straight = (dx === 2 && dy === 0) || (dx === 0 && dy === 2);
  if (!straight) return false;
  if (spitter.cooldown > 0) return false;
  return losClear(grid, spitter.x, spitter.y, px, py);
}

const CHEBYSHEV = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

// One enemy's turn. Returns a list of log lines describing what happened.
// `game` supplies the grid, the player, and the helpers canEnter / hurtPlayer.
export function enemyAct(game, enemy) {
  const lines = [];
  const { grid, player } = game;
  const def = ENEMY_TYPES[enemy.type];
  const dmg = game.restless ? def.restlessDmg : def.dmg;

  if (enemy.cooldown > 0) enemy.cooldown--;

  const dist = CHEBYSHEV(enemy.x, enemy.y, player.x, player.y);

  // The spitter's throw: straight line, distance 2, clear sight.
  if (enemy.type === 'spitter' && dist === 2 && (enemy.x === player.x || enemy.y === player.y)) {
    if (spitterCanShoot(grid, enemy, player.x, player.y)) {
      game.hurtPlayer(dmg, `${enemy.name} throws a stone`);
      enemy.cooldown = 2;
      return lines;
    }
  }

  // Adjacent: attack in place.
  if (dist === 1) {
    game.hurtPlayer(dmg, `${enemy.name} hits you`);
    return lines;
  }

  // Otherwise move. Goats and the beast hunt; wisps drift; a spitter holds
  // its ground and only steps closer when you are near. When a spitter is
  // lined up at distance 2 but its throw is blocked, it sidesteps to regain
  // a clear line instead of blundering closer.
  const hunting = enemy.type === 'goat' || enemy.type === 'beast';
  const near = dist <= 6;
  const blockedLine =
    enemy.type === 'spitter' &&
    dist === 2 &&
    (enemy.x === player.x || enemy.y === player.y) &&
    !losClear(grid, enemy.x, enemy.y, player.x, player.y);
  if (blockedLine) {
    const side = enemy.x === player.x ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
    for (const [sx, sy] of game.rng.shuffle(side)) {
      if (game.enemyCanStep(enemy, enemy.x + sx, enemy.y + sy)) {
        enemy.x += sx;
        enemy.y += sy;
        return lines;
      }
    }
  }
  if (enemy.type === 'wisp') {
    const dirs = game.rng.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]]);
    for (const [dx, dy] of dirs) {
      if (game.enemyCanStep(enemy, enemy.x + dx, enemy.y + dy)) {
        enemy.x += dx;
        enemy.y += dy;
        break;
      }
    }
    return lines;
  }
  if (!hunting && !near) return lines;

  // Greedy step toward the player: the axis with the bigger gap first.
  const dx = Math.sign(player.x - enemy.x);
  const dy = Math.sign(player.y - enemy.y);
  const trySteps = [];
  if (Math.abs(player.x - enemy.x) >= Math.abs(player.y - enemy.y)) {
    trySteps.push([dx, 0], [0, dy], [0, -dy], [-dx, 0]);
  } else {
    trySteps.push([0, dy], [dx, 0], [-dx, 0], [0, -dy]);
  }
  for (const [sx, sy] of trySteps) {
    if (sx === 0 && sy === 0) continue;
    const nx = enemy.x + sx;
    const ny = enemy.y + sy;
    if (game.enemyCanStep(enemy, nx, ny)) {
      // Do not step onto the player; the attack happens next turn.
      if (nx === player.x && ny === player.y) continue;
      enemy.x = nx;
      enemy.y = ny;
      break;
    }
  }
  return lines;
}
