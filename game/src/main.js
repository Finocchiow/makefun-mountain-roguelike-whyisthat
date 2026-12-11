// main.js - boots the climb.
//   ?seed=N            any seed; a fresh one when absent.
//   ?shot=start|play|return|end&seed=N
//                      a deterministic scene for the screenshots, rendered
//                      from the same Game the player plays.
// Without a shot, the game opens on a title card; Enter begins the climb.

import { Game } from './game.js';
import { render } from './render.js';
import { bindInput } from './input.js';
import { buildShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : 1 + Math.floor(Math.random() * 9999);
const shot = params.get('shot');
const root = document.getElementById('game');
document.title = `When the Mountain Calls - seed ${seed}`;

let game;
let started = shot !== null;

if (shot) {
  game = buildShot(shot, seed);
} else {
  game = new Game(seed);
}

function draw() {
  render(game, root);
  if (!started) {
    const title = document.createElement('div');
    title.className = 'titlecard';
    title.innerHTML =
      `<h1>WHEN THE MOUNTAIN CALLS</h1>` +
      `<p>An ASCII roguelike. One <b>@</b>, nine regions, one quest per seed.</p>` +
      `<p>Seed <b>${game.seed}</b> - ${game.quest.name}.<br>${game.quest.clue}</p>` +
      `<p>Arrows / WASD to move - bump a foe to strike - . to rest<br>` +
      `Gear opens the way: Crampons for ice, Rope for the chasm, Lantern for the dark.</p>` +
      `<p class="press">- press ENTER to begin the climb -</p>`;
    root.appendChild(title);
  }
}

function newRun() {
  const nextSeed = 1 + Math.floor(Math.random() * 9999);
  game = new Game(nextSeed);
  started = true;
  draw();
}

window.addEventListener('keydown', (event) => {
  if (!started && event.key === 'Enter') {
    started = true;
    draw();
  }
});

bindInput(() => game, draw, newRun, root);
draw();
