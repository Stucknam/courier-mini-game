import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = {
  matchMedia: () => ({ matches: false }),
};

const { Game } = await import('../src/game.js');
const { GAME, OBSTACLES } = await import('../src/config.js');

function createPlayingGame() {
  const events = [];
  const game = new Game((type, payload) => events.push({ type, payload }));
  game.start(true);
  game.obstacleTimer = 999;
  game.productTimer = 999;
  game.decoyTimer = 999;
  return { game, events };
}

test('countdown delays the run and pause freezes elapsed time', () => {
  const game = new Game();
  game.start();
  assert.equal(game.mode, 'countdown');
  game.update(1);
  assert.equal(game.countdownRemaining, 2);
  assert.equal(game.elapsed, 0);
  game.update(2);
  assert.equal(game.mode, 'playing');

  game.update(0.5);
  game.togglePause();
  const pausedElapsed = game.elapsed;
  game.update(10);
  assert.equal(game.elapsed, pausedElapsed);
  assert.equal(game.mode, 'paused');
  game.togglePause();
  game.update(0.5);
  assert.equal(game.elapsed, 1);
});

test('lane changes are faster at higher forward speed', () => {
  const duration = (speed) => {
    const { game } = createPlayingGame();
    game.speed = speed;
    game.player.targetLane = 1;
    let steps = 0;
    while (game.player.x < 328 && steps < 600) {
      game.updatePlayer(1 / 60);
      steps += 1;
    }
    return steps / 60;
  };

  assert.ok(duration(GAME.maxSpeed) < duration(GAME.baseSpeed));
});

for (const type of Object.keys(OBSTACLES)) {
  test(`${type} hits on the divider but leaves the opposite lane safe`, () => {
    const middle = createPlayingGame().game;
    middle.player.x = 240;
    middle.spawnObstacle({ type, lane: 0, y: middle.player.y });
    middle.checkObstacleCollisions();
    assert.equal(middle.lives, GAME.startingLives - 1);

    const opposite = createPlayingGame().game;
    opposite.player.x = 328;
    opposite.spawnObstacle({ type, lane: 0, y: opposite.player.y });
    opposite.checkObstacleCollisions();
    assert.equal(opposite.lives, GAME.startingLives);
  });
}

test('roadwork is longer than every regular obstacle', () => {
  for (const [type, shape] of Object.entries(OBSTACLES)) {
    if (type === 'roadwork') continue;
    assert.ok(OBSTACLES.roadwork.height > shape.height);
    assert.ok(OBSTACLES.roadwork.hitHeight > shape.hitHeight);
  }
});

test('staggered obstacle pairs always leave a free lane at each height', () => {
  const { game } = createPlayingGame();
  game.speed = GAME.maxSpeed;
  const originalRandom = Math.random;
  Math.random = () => 0;
  try {
    const created = game.spawnObstaclePattern();
    assert.equal(created.length, 2);
    assert.notEqual(created[0].lane, created[1].lane);
    assert.notEqual(created[0].y, created[1].y);
    assert.ok(Math.abs(created[0].y - created[1].y) >= 220);
  } finally {
    Math.random = originalRandom;
  }
});

test('decoy does not spawn next to obstacles or real products', () => {
  const { game } = createPlayingGame();
  game.spawnObstacle({ lane: 0, y: -86 });
  assert.equal(game.spawnDecoy(), null);

  game.obstacles = [];
  game.spawnProduct();
  assert.equal(game.spawnDecoy(), null);

  game.product = null;
  const decoy = game.spawnDecoy();
  assert.ok(decoy);
  assert.equal(decoy.type, 'garbageBag');
  assert.ok(decoy.lane === 0 || decoy.lane === 1);
});

test('active decoy pauses new obstacle patterns at any height', () => {
  const { game } = createPlayingGame();
  const decoy = game.spawnDecoy();
  decoy.y = game.player.y - 20;
  game.obstacleTimer = 0;
  game.updateSpawners(0);
  assert.equal(game.obstacles.length, 0);
  assert.equal(game.obstacleTimer, 0.45);

  game.decoy = null;
  game.obstacleTimer = 0;
  game.updateSpawners(0);
  assert.ok(game.obstacles.length > 0);
});

test('collecting a decoy removes a life but not real product progress', () => {
  const { game, events } = createPlayingGame();
  game.collected = 4;
  const decoy = game.spawnDecoy();
  decoy.x = game.player.x;
  decoy.y = game.player.y;
  game.updateDecoy(0);

  assert.equal(game.lives, GAME.startingLives - 1);
  assert.equal(game.collected, 4);
  assert.equal(game.decoy, null);
  assert.ok(game.invulnerable > 0);
  assert.ok(events.some((event) => event.type === 'decoy-hit'));
});

test('missing a decoy is safe and three collected decoys end the run', () => {
  const { game } = createPlayingGame();
  let decoy = game.spawnDecoy();
  decoy.y = game.player.y + 51;
  game.updateDecoy(0);
  assert.equal(game.decoy, null);
  assert.equal(game.lives, GAME.startingLives);

  for (let lives = 2; lives >= 0; lives -= 1) {
    game.invulnerable = 0;
    decoy = game.spawnDecoy();
    decoy.x = game.player.x;
    decoy.y = game.player.y;
    game.updateDecoy(0);
    assert.equal(game.lives, lives);
  }
  assert.equal(game.mode, 'lost');
});

test('courier moves to the house path center during delivery', () => {
  const { game } = createPlayingGame();
  game.collected = 10;
  game.openFinish();
  for (let step = 0; step < 60; step += 1) game.updatePlayer(1 / 60);
  assert.equal(game.player.x, 240);
});

test('house stays fixed while courier approaches its doorstep', () => {
  const { game } = createPlayingGame();
  game.collected = 10;
  game.openFinish();
  const homeY = game.finishY;
  const startY = game.player.y;

  game.updateFinish(GAME.deliveryDuration / 2);
  assert.equal(game.finishY, homeY);
  assert.ok(game.player.y < startY);
  assert.ok(game.player.y > homeY);

  game.updateFinish(GAME.deliveryDuration / 2);
  assert.equal(game.mode, 'won');
  assert.equal(game.player.y, homeY + GAME.deliveryPlayerOffset);
});

test('missed real product returns and finish opens only at 10/10', () => {
  const { game } = createPlayingGame();
  const first = game.spawnProduct();
  const firstType = first.type;
  first.y = game.player.y + 100;
  game.updateProduct(0);
  assert.equal(game.missed, 1);
  assert.equal(game.collected, 0);
  const repeated = game.spawnProduct();
  assert.equal(repeated.type, firstType);

  game.collected = 9;
  game.collectProduct(repeated);
  assert.equal(game.collected, 10);
  assert.equal(game.mode, 'finishing');
  assert.equal(game.decoy, null);
});
