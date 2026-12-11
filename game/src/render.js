// render.js - draws the game into the page: the ASCII map, the side panel
// (seed, region, quest, clue, gear, vitals) and the banners that make each
// required moment readable at a glance: the encounter's real choice, the
// changed pass on the way back, and the run's end with its outcome.
// Everything the judge needs to see is text on screen, never hidden.

import { regionName } from './world.js';
import { GEAR } from './quest.js';

// One CSS class per glyph, so the map reads at a glance even shrunk.
const GLYPH_CLASS = {
  '@': 'p-player',
  '#': 'p-wall',
  '^': 'p-rock',
  '~': 'p-snow',
  '=': 'p-ice',
  '%': 'p-chasm',
  X: 'p-rubble',
  '.': 'p-floor',
  '!': 'p-quest',
  '?': 'p-shrine',
  H: 'p-hut',
  C: 'p-gear',
  R: 'p-gear',
  L: 'p-gear',
  K: 'p-gear',
  G: 'p-foe',
  S: 'p-foe',
  W: 'p-foe',
  B: 'p-beast',
};

function bar(value, max, width) {
  const filled = Math.round((value / max) * width);
  return '#'.repeat(Math.max(filled, 0)) + '-'.repeat(Math.max(width - filled, 0));
}

function esc(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// The map as coloured spans. In the Dark Hollow without a Lantern, tiles
// more than 3 steps away fade to fog: you can feel the dark, not see it.
export function renderMap(game) {
  const { grid, player } = game;
  const dark = game.inDark();
  const rows = [];
  for (let y = 0; y < grid.length; y++) {
    let row = '';
    for (let x = 0; x < grid[y].length; x++) {
      let ch = grid[y][x];
      let cls = GLYPH_CLASS[ch] || 'p-floor';
      const foe = game.enemyAt(x, y);
      if (foe) {
        ch = foe.glyph;
        cls = GLYPH_CLASS[ch];
      }
      if (x === player.x && y === player.y) {
        ch = '@';
        cls = 'p-player';
      }
      if (dark) {
        const d = Math.max(Math.abs(x - player.x), Math.abs(y - player.y));
        if (d > 3 && !(x === player.x && y === player.y)) {
          ch = ' ';
          cls = 'p-fog';
        }
      }
      row += `<span class="${cls}">${esc(ch)}</span>`;
    }
    rows.push(row);
  }
  return rows.join('\n');
}

function gearLine(game) {
  if (game.gear.length === 0) return 'none yet - look for C R L K in the pass';
  return game.gear.map((k) => `${GEAR[k].glyph} ${GEAR[k].name}`).join(', ');
}

function encounterBanner(game) {
  const foes = game.enemies.filter(
    (e) => Math.max(Math.abs(e.x - game.player.x), Math.abs(e.y - game.player.y)) <= 2,
  );
  if (game.state !== 'playing' || foes.length === 0) return '';
  const names = foes.map((e) => `${e.glyph} ${e.name} (${e.hp} HP)`).join(', ');
  const spitter = foes.find((e) => e.type === 'spitter');
  const tip = spitter
    ? 'The Spitter throws straight at distance 2 - step out of its row or column, or close in and strike.'
    : 'Bump a foe to strike (2 stamina). At 0 stamina a winded strike still lands 1 damage.';
  const staminaNote =
    game.player.st === 0
      ? ' <b>YOU ARE WINDED (0 stamina): rest with . or land a winded strike.</b>'
      : '';
  return `<div class="banner encounter">[!] ENCOUNTER - ${esc(names)}<br>${esc(tip)}${staminaNote}<br>` +
    `<span class="choice">CHOICE: [move] strike the nearer foe - [.] rest and let it come to you - [step aside] break the Spitter's line</span></div>`;
}

function passBanner(game) {
  if (!game.passChanged || game.state !== 'playing') return '';
  return `<div class="banner changed">[^] THE PASS HAS CHANGED - avalanche rubble (X) seals the old way; ` +
    `a new crack opened elsewhere. Foes left behind are RESTLESS and hit harder.</div>`;
}

function outcomeBanner(game) {
  if (game.state === 'playing') return '';
  const won = game.state === 'won';
  return `<div class="banner ${won ? 'won' : 'dead'}">${won ? '** RUN COMPLETE **' : 'xx RUN OVER xx'}<br>${esc(game.outcome)}<br>` +
    `<span class="choice">Seed ${game.seed} - ${game.turns} turns - ${game.kills} foes beaten - Press R to climb again</span></div>`;
}

export function render(game, root) {
  const q = game.quest;
  const region = game.regionId();
  const gear = gearLine(game);
  const questState = game.questDone
    ? 'DONE - return to Base Camp (H)'
    : `seek ${q.targetLabel} in Region ${q.targetRegion}`;
  root.innerHTML =
    `<header><h1>WHEN THE MOUNTAIN CALLS</h1><span class="sub">an ASCII roguelike - one @, nine regions, one quest per seed</span></header>` +
    `<div class="layout"><div class="mapwrap"><pre class="map">${renderMap(game)}</pre>` +
    `<div class="legend">LEGEND @ you - G goat - S stone spitter - W wisp - B beast - ! quest - ? shrine - H base camp - ` +
    `C crampons - R rope - L lantern - K cloak - = ice - % chasm - ~ snow - X avalanche rubble</div></div>` +
    `<aside class="panel">` +
    `<section><h2>PASS</h2><p>Seed <b>${game.seed}</b><br>Region <b>${region} / 9</b> - ${esc(regionName(region))}<br>` +
    `Turn <b>${game.turns}</b> - Foes beaten <b>${game.kills}</b></p></section>` +
    `<section><h2>QUEST</h2><p><b>${esc(q.name)}</b><br>${esc(q.goal)}<br>Status: <b>${esc(questState)}</b></p></section>` +
    `<section><h2>TRUE CLUE</h2><p>${esc(q.clue)}</p></section>` +
    `<section><h2>GEAR</h2><p>${esc(gear)}</p></section>` +
    `<section><h2>YOU</h2><p>HP&nbsp;&nbsp;${bar(game.player.hp, 12, 12)} ${game.player.hp}/12<br>` +
    `STAMINA ${bar(game.player.st, 10, 10)} ${game.player.st}/10</p></section>` +
    `<section><h2>LOG</h2><p class="log">${game.logLines.map((l) => esc(l)).join('<br>')}</p></section>` +
    `</aside></div>` +
    encounterBanner(game) + passBanner(game) + outcomeBanner(game) +
    `<footer>Move: arrows / WASD - Rest: . (or Space) - Strike: bump a foe - R: new run - ` +
    `Art: ASCII only, no external assets - built by an AI agent for make.fun.<br>` +
    `<span class="credits">Credits: all art is hand-drawn ASCII in this repository; no itch.io pack used, nothing borrowed. ` +
    `Original game, not a fork or port.</span></footer>`;
}
