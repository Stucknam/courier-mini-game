import { AudioManager } from './audio.js';
import { DevMode } from './dev.js';
import { Game } from './game.js';
import { InputController } from './input.js';
import { Renderer } from './renderer.js';
import { UI } from './ui.js';

const canvas = document.querySelector('#gameCanvas');
const shell = document.querySelector('#gameShell');
const audio = new AudioManager();
let ui;

const game = new Game((type, payload) => ui?.handleGameEvent(type, payload));
const renderer = new Renderer(canvas);

ui = new UI({
  audio,
  onStart: () => game.start(),
  onHome: () => {
    game.reset();
    ui.showStart();
  },
  onPause: () => game.togglePause(),
});
const devMode = new DevMode({ game, ui });

new InputController({
  canvas,
  leftButton: document.querySelector('#leftButton'),
  rightButton: document.querySelector('#rightButton'),
  isEnabled: () => game.mode === 'playing',
  onMove: (direction) => game.changeLane(direction),
  isPauseEnabled: () => ['countdown', 'playing', 'finishing', 'paused'].includes(game.mode),
  onPause: () => game.togglePause(),
});

function resize() {
  game.setViewHeight(renderer.resize());
}

const resizeObserver = new ResizeObserver(resize);
resizeObserver.observe(shell);
resize();

let previousTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - previousTime) / 1000));
  previousTime = now;

  if (!document.hidden) {
    const iterations = devMode.enabled ? devMode.timeScale : 1;
    for (let iteration = 0; iteration < iterations; iteration += 1) game.update(dt);
  }
  renderer.render(game, now / 1000);
  ui.updateHUD(game);
  devMode.update(dt);
  window.requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  previousTime = performance.now();
});

ui.showStart();
ui.updateHUD(game);
window.requestAnimationFrame(frame);

// Named exports also make the game state inspectable during integration tests.
export { game, ui, devMode };
