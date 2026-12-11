// game.js - the run itself: one @, one turn at a time.
// Stamina is the game's clock: moving costs 1, attacking costs 2, deep snow
// costs 2 (1 with the Warm Cloak). At 0 stamina you are winded: you cannot
// move or strike full force, but you may rest ('.') to catch your breath, or
// land a winded strike for 1 damage on an adjacent enemy, so a run can never
// soft-lock beside a foe. Death ends the run; the quest item changes the
// pass behind you; reaching Base Camp with it ends the run in victory.

import { buildWorld, regionAt, regionName, MAP_W, MAP_H } from './world.js';
import { questFor, GEAR } from './quest.js';
import { makeEnemy, enemyAct, ENEMY_TYPES } from './enemies.js';
import { makeRng, spreadSeed } from './random.js';

export const MAX_HP = 12;
export const MAX_ST = 10;

const TERRAIN_COST = { '.': 1, '~': 2, '=': 1, '%': 1, '!': 1, '?': 1, H: 1, C: 1, R: 1, L: 1, K: 1 };

export class Game {
  constructor(seed) {
    this.seed = seed;
    this.rng = makeRng(spreadSeed(seed) ^ 0x51ab);
    this.quest = questFor(seed);
    this.world = buildWorld(seed, this.quest);
    this.grid = this.world.grid;
    this.player = { x: this.world.start.x, y: this.world.start.y, hp: MAX_HP, st: MAX_ST };
    this.enemies = this.world.enemies.map((e) => makeEnemy(e.type, e.x, e.y));
    this.gear = [];
    this.turns = 0;
    this.kills = 0;
    this.state = 'playing'; // 'playing' | 'won' | 'dead'
    this.outcome = '';
    this.questDone = false;
    this.restless = false; // the pass changed: enemies hit harder
    this.passChanged = false;
    this.changedDoors = [];
    this.logLines = [];
    this.encounter = null; // set by shots.js for the staged play screenshot
    this.log(`Seed ${seed} - ${this.quest.name}.`);
    this.log(this.quest.clue);
    this.log('Reach the far regions. Watch your stamina.');
  }

  log(text) {
    this.logLines.push(text);
    if (this.logLines.length > 6) this.logLines.shift();
  }

  hasGear(key) {
    return this.gear.includes(key);
  }

  regionId() {
    return regionAt(this.player.x, this.player.y);
  }

  enemyAt(x, y) {
    return this.enemies.find((e) => e.x === x && e.y === y) || null;
  }

  // Can the player step onto this tile? Walls, boulders and avalanche
  // rubble never; ice needs Crampons, chasm needs Rope.
  canEnter(x, y) {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return false;
    const t = this.grid[y][x];
    if (t === '#' || t === '^' || t === 'X') return false;
    if (t === '=' && !this.hasGear('crampons')) return false;
    if (t === '%' && !this.hasGear('rope')) return false;
    return true;
  }

  enemyCanStep(enemy, x, y) {
    if (!this.canEnter(x, y)) return false;
    if (this.enemyAt(x, y)) return false;
    const t = this.grid[y][x];
    // Enemies never pick up gear, the relic or the shrine's secret.
    if ('CRLK!?'.includes(t)) return false;
    return true;
  }

  moveCost(x, y) {
    const t = this.grid[y][x];
    let cost = TERRAIN_COST[t] ?? 1;
    if (t === '~' && this.hasGear('cloak')) cost = 1;
    return cost;
  }

  // One player turn: step, attack, or wait. Returns true when a turn passed.
  move(dx, dy) {
    if (this.state !== 'playing') return false;
    const nx = this.player.x + dx;
    const ny = this.player.y + dy;
    const foe = this.enemyAt(nx, ny);
    if (foe) return this.attack(foe);
    if (!this.canEnter(nx, ny)) {
      const t = this.grid[ny]?.[nx];
      if (t === '=') this.log('Slick ice - you need Crampons to cross.');
      else if (t === '%') this.log('The chasm is too wide - you need Rope.');
      else if (t === 'X') this.log('Avalanche rubble blocks the old way.');
      else this.log('No way through there.');
      return false;
    }
    const cost = this.moveCost(nx, ny);
    if (this.player.st < cost) {
      this.log('WINDED - no stamina left. Press . to catch your breath.');
      return false;
    }
    this.player.st -= cost;
    this.player.x = nx;
    this.player.y = ny;
    this.afterStep();
    this.endTurn();
    return true;
  }

  // Bump an adjacent enemy: 2 damage for 2 stamina, or a winded strike of
  // 1 damage when stamina is spent - never a soft-lock beside a foe.
  attack(foe) {
    if (this.state !== 'playing') return false;
    if (this.player.st >= 2) {
      this.player.st -= 2;
      this.hitEnemy(foe, 2, 'You strike');
    } else if (this.player.st === 0) {
      this.hitEnemy(foe, 1, 'WINDED STRIKE - you hit');
    } else {
      this.log('Not enough stamina for a full strike - press . to rest, or step back.');
      return false;
    }
    this.endTurn();
    return true;
  }

  hitEnemy(foe, dmg, verb) {
    foe.hp -= dmg;
    this.log(`${verb} the ${foe.name} for ${dmg}. (${Math.max(foe.hp, 0)}/${foe.maxHp})`);
    if (foe.hp <= 0) {
      this.enemies = this.enemies.filter((e) => e !== foe);
      this.kills++;
      this.log(`The ${foe.name} falls.`);
      if (foe.type === 'beast' && this.quest.kind === 'beast') {
        this.completeQuest();
      }
    }
  }

  // Rest a turn: regain 3 stamina. The answer to being winded.
  wait() {
    if (this.state !== 'playing') return false;
    this.player.st = Math.min(MAX_ST, this.player.st + 3);
    this.log('You catch your breath. (+3 stamina)');
    this.endTurn();
    return true;
  }

  // What the tile underfoot does: gear, the shrine's clue, the quest target.
  afterStep() {
    const { x, y } = this.player;
    const t = this.grid[y][x];
    const gearKey = { C: 'crampons', R: 'rope', L: 'lantern', K: 'cloak' }[t];
    if (gearKey && !this.hasGear(gearKey)) {
      this.gear.push(gearKey);
      this.grid[y][x] = '.';
      this.log(`Picked up ${GEAR[gearKey].name} - ${GEAR[gearKey].help}.`);
      if (gearKey === this.quest.keyGear) {
        this.log(`That opens the way to the ${this.quest.targetLabel}.`);
      }
    }
    if (t === '?') {
      this.log(`The shrine whispers: ${this.quest.clue}`);
    }
    if (t === '!' && (this.quest.kind === 'relic' || this.quest.kind === 'curse')) {
      this.grid[y][x] = '.';
      this.completeQuest();
    }
    if (t === 'H' && this.questDone) {
      this.winRun();
    }
  }

  completeQuest() {
    if (this.questDone) return;
    this.questDone = true;
    this.log(`${this.quest.targetLabel} settled. Now get back to Base Camp - alive.`);
    this.changePass();
  }

  // The return journey changes the pass: an avalanche seals the door you
  // came through nearest your position, a new crack opens elsewhere, and
  // everything left in the pass turns restless and hits harder.
  changePass() {
    if (this.passChanged) return;
    this.passChanged = true;
    this.restless = true;
    const doors = this.world.doors;
    if (doors.length > 0) {
      // Seal the door nearest the player: the way back is never the way in.
      // A door is a pair of tiles; both are buried.
      let nearest = doors[0];
      let best = Infinity;
      for (const d of doors) {
        const dist = Math.abs(d.x - this.player.x) + Math.abs(d.y - this.player.y);
        if (dist < best) {
          best = dist;
          nearest = d;
        }
      }
      for (const d of doors) {
        if (d.vertical === nearest.vertical && Math.abs(d.x - nearest.x) + Math.abs(d.y - nearest.y) <= 1) {
          this.grid[d.y][d.x] = 'X';
          this.changedDoors.push({ ...d, change: 'sealed by avalanche' });
        }
      }
      // Open a new crack: find a shut stretch of a far border and break a
      // two-tile gap through it, on the far side from the sealed door.
      const openVertical = nearest.vertical === false;
      const openAt = (x, y) => {
        if (x > 0 && y > 0 && x < MAP_W - 1 && y < MAP_H - 1 && this.grid[y][x] === '#') {
          this.grid[y][x] = '.';
          this.changedDoors.push({ x, y, vertical: openVertical, change: 'new crack opened' });
          return true;
        }
        return false;
      };
      if (openVertical) {
        const bx = 2 * 22 - 1;
        for (let y = 10; y <= 16; y++) {
          if (this.grid[y][bx] === '#' && this.grid[y + 1][bx] === '#') {
            openAt(bx, y);
            openAt(bx, y + 1);
            break;
          }
        }
      } else {
        const by = 2 * 9 - 1;
        for (let x = 23; x <= 41; x++) {
          if (this.grid[by][x] === '#' && this.grid[by][x + 1] === '#') {
            openAt(x, by);
            openAt(x + 1, by);
            break;
          }
        }
      }
    }
    this.log('THE PASS HAS CHANGED - an avalanche seals the old way; a new crack opens. The pass grows restless.');
  }

  hurtPlayer(dmg, what) {
    this.player.hp -= dmg;
    this.log(`${what} for ${dmg}. (${Math.max(this.player.hp, 0)}/${MAX_HP} HP)`);
    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this.state = 'dead';
      this.outcome = `YOU DIED in Region ${this.regionId()}, ${regionName(this.regionId())}. ${this.quest.loseLine}`;
      this.log(this.outcome);
    }
  }

  winRun() {
    this.state = 'won';
    this.outcome = `${this.quest.winLine} Finished in ${this.turns} turns, ${this.kills} foes beaten, ${this.player.hp}/${MAX_HP} HP left.`;
    this.log(this.outcome);
  }

  // After the player's action, every enemy takes its turn.
  endTurn() {
    if (this.state !== 'playing') return;
    this.turns++;
    for (const enemy of this.enemies.slice()) {
      if (this.state !== 'playing') break;
      enemyAct(this, enemy);
    }
  }

  // Is the player standing in the Dark Hollow without a Lantern?
  inDark() {
    return this.regionId() === 6 && !this.hasGear('lantern');
  }
}
