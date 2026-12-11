// input.js - keyboard (and click) turns for the climb.
// Arrows or WASD step; bumping a foe strikes it; '.' or Space rests and
// regains stamina; R starts a new run once the old one is over.
// getGame is a function returning the current Game, so a new run rebinds
// without re-attaching listeners.

const MOVE_KEYS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  W: [0, -1],
  s: [0, 1],
  S: [0, 1],
  a: [-1, 0],
  A: [-1, 0],
  d: [1, 0],
  D: [1, 0],
  k: [0, -1],
  K: [0, -1],
  j: [0, 1],
  J: [0, 1],
  h: [-1, 0],
  H: [-1, 0],
  l: [1, 0],
  L: [1, 0],
};

export function bindInput(getGame, rerender, onNewRun, root) {
  window.addEventListener('keydown', (event) => {
    const game = getGame();
    if (event.key === 'r' || event.key === 'R') {
      if (game.state !== 'playing') {
        onNewRun();
        return;
      }
    }
    if (game.state !== 'playing') return;
    const step = MOVE_KEYS[event.key];
    if (step) {
      event.preventDefault();
      game.move(step[0], step[1]);
      rerender(); // a blocked step still updates the log on screen
      return;
    }
    if (event.key === '.' || event.key === ' ' || event.key === 'z' || event.key === 'Z' || event.key === '5') {
      event.preventDefault();
      game.wait();
      rerender();
    }
  });

  // Click a tile next to you to step (or strike) there. Delegated on the
  // root, because render() rebuilds the map element every turn.
  root.addEventListener('click', (event) => {
    const game = getGame();
    if (game.state !== 'playing') return;
    const span = event.target.closest('.map span');
    if (!span) return;
    const pre = root.querySelector('.map');
    if (!pre) return;
    const spans = [...pre.querySelectorAll('span')];
    const index = spans.indexOf(span);
    if (index < 0) return;
    const width = game.grid[0].length;
    const tx = index % width;
    const ty = Math.floor(index / width);
    const dx = tx - game.player.x;
    const dy = ty - game.player.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      game.move(dx, dy);
      rerender();
    }
  });
}
