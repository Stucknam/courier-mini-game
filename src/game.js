import { GAME, OBSTACLES, OBSTACLE_TYPES, PRODUCT_TYPES, ROAD } from './config.js';
import { approach, chooseRandom, clamp, lerp, random, randomInt } from './utils.js';

const PAUSABLE_MODES = new Set(['countdown', 'playing', 'finishing']);

export class Game {
  constructor(onEvent = () => {}) {
    this.onEvent = onEvent;
    this.viewHeight = 800;
    this.debugHitboxes = false;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.reset();
  }

  reset() {
    this.mode = 'start';
    this.resumeMode = null;
    this.countdownRemaining = 0;
    this.elapsed = 0;
    this.distance = 0;
    this.speed = GAME.baseSpeed;
    this.lives = GAME.startingLives;
    this.collected = 0;
    this.missed = 0;
    this.obstacles = [];
    this.lastObstacleLane = null;
    this.lastObstacleType = null;
    this.product = null;
    this.decoy = null;
    this.particles = [];
    this.floaters = [];
    this.obstacleTimer = 2.2;
    this.productTimer = GAME.initialProductDelay;
    this.decoyTimer = GAME.initialDecoyDelay;
    this.invulnerable = 0;
    this.shake = 0;
    this.flash = 0;
    this.finishY = null;
    this.finishElapsed = 0;
    this.finishStartPlayerY = this.viewHeight * GAME.playerYRatio;
    this.player = {
      lane: 0,
      targetLane: 0,
      x: ROAD.laneX[0],
      y: this.viewHeight * GAME.playerYRatio,
      lean: 0,
    };
  }

  start(skipCountdown = false) {
    this.reset();
    this.mode = skipCountdown ? 'playing' : 'countdown';
    this.countdownRemaining = skipCountdown ? 0 : GAME.countdownDuration;
    this.onEvent('start');
    if (skipCountdown) this.onEvent('countdown-end');
  }

  setViewHeight(height) {
    this.viewHeight = height;
    this.player.y = height * GAME.playerYRatio;
  }

  get difficulty() {
    return clamp((this.speed - GAME.baseSpeed) / (GAME.maxSpeed - GAME.baseSpeed), 0, 1);
  }

  changeLane(direction) {
    if (this.mode !== 'playing') return;
    const nextLane = clamp(this.player.targetLane + direction, 0, ROAD.laneX.length - 1);
    if (nextLane === this.player.targetLane) return;
    this.player.targetLane = nextLane;
    this.onEvent('lane-change', { targetLane: nextLane });
  }

  togglePause() {
    if (this.mode === 'paused') {
      this.mode = this.resumeMode || 'playing';
      this.resumeMode = null;
      this.onEvent('resume');
      return;
    }
    if (!PAUSABLE_MODES.has(this.mode)) return;
    this.resumeMode = this.mode;
    this.mode = 'paused';
    this.onEvent('pause');
  }

  update(dt) {
    if (this.mode === 'countdown') {
      this.countdownRemaining = Math.max(0, this.countdownRemaining - dt);
      this.updateEffects(dt);
      if (this.countdownRemaining === 0) {
        this.mode = 'playing';
        this.onEvent('countdown-end');
      }
      return;
    }

    if (this.mode !== 'playing' && this.mode !== 'finishing') return;

    this.elapsed += dt;
    this.speed = Math.min(GAME.maxSpeed, GAME.baseSpeed + this.elapsed * GAME.acceleration);
    this.distance += this.speed * dt;

    this.updatePlayer(dt);
    this.updateEffects(dt);

    if (this.mode === 'playing') {
      this.updateSpawners(dt);
    }

    this.updateObstacles(dt);

    if (this.mode === 'playing') {
      this.checkObstacleCollisions();
    }
    if (this.mode === 'playing') {
      this.updateProduct(dt);
    }
    if (this.mode === 'playing') {
      this.updateDecoy(dt);
    }
    if (this.mode === 'finishing') {
      this.updateFinish(dt);
    }
  }

  updatePlayer(dt) {
    const player = this.player;
    player.y = this.viewHeight * GAME.playerYRatio;
    const laneTargetX = ROAD.laneX[player.targetLane];
    const targetX = this.mode === 'finishing' ? (ROAD.laneX[0] + ROAD.laneX[1]) / 2 : laneTargetX;
    const previousX = player.x;

    // Lane changes become faster together with forward speed, keeping them readable.
    player.x = approach(player.x, targetX, this.speed * GAME.laneChangeSpeedFactor * dt);
    const movementDirection = Math.sign(player.x - previousX);
    const targetLean = Math.abs(targetX - player.x) > 0.5 ? Math.sign(targetX - player.x) : movementDirection;
    player.lean = lerp(player.lean, targetLean, Math.min(1, dt * 10));

    if (Math.abs(player.x - targetX) < 0.1) {
      player.x = targetX;
      player.lane = player.targetLane;
      player.lean = lerp(player.lean, 0, Math.min(1, dt * 12));
    }

    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.shake = Math.max(0, this.shake - dt);
    this.flash = Math.max(0, this.flash - dt);
  }

  updateSpawners(dt) {
    this.obstacleTimer -= dt;
    if (this.obstacleTimer <= 0) {
      if (this.decoy) {
        this.obstacleTimer = 0.45;
      } else {
        const previousLane = this.lastObstacleLane;
        const previousType = this.lastObstacleType;
        const pattern = this.spawnObstaclePattern();
        const minInterval = lerp(1.65, 1.15, this.difficulty);
        const maxInterval = lerp(2.25, 1.55, this.difficulty);
        let recoveryTime = 0;

        if (pattern.length > 0) {
          const lastInPattern = pattern.reduce((latest, obstacle) => (
            obstacle.y < latest.y ? obstacle : latest
          ));
          this.lastObstacleLane = lastInPattern.lane;
          this.lastObstacleType = lastInPattern.type;
          if (previousLane !== null && previousLane !== lastInPattern.lane) {
            recoveryTime += lerp(0.5, 0.3, this.difficulty);
          }
          if (previousType === 'roadwork' || pattern.some((obstacle) => obstacle.type === 'roadwork')) {
            recoveryTime += 0.35;
          }
        }
        this.obstacleTimer = random(minInterval, maxInterval) + recoveryTime;
      }
    }

    this.productTimer -= dt;
    if (this.productTimer <= 0) {
      if (!this.product) {
        const product = this.spawnProduct();
        this.productTimer = product ? random(GAME.productSpawnMin, GAME.productSpawnMax) : 0.75;
      } else {
        // A product can remain visible slightly longer on very tall screens.
        this.productTimer = 0.25;
      }
    }

    this.decoyTimer -= dt;
    if (this.decoyTimer <= 0) {
      if (this.decoy) {
        this.decoyTimer = 0.5;
      } else {
        const decoy = this.spawnDecoy();
        this.decoyTimer = decoy ? random(GAME.decoySpawnMin, GAME.decoySpawnMax) : 1.2;
      }
    }
  }

  spawnObstaclePattern() {
    const pairTypes = OBSTACLE_TYPES.filter((type) => type !== 'roadwork');
    const canUsePair = this.difficulty >= 0.25 && !this.decoy && Math.random() < 0.28;

    if (canUsePair) {
      const firstLane = randomInt(0, 1);
      return [
        this.spawnObstacle({ type: chooseRandom(pairTypes), lane: firstLane, y: -100 }),
        this.spawnObstacle({ type: chooseRandom(pairTypes), lane: 1 - firstLane, y: -340 }),
      ].filter(Boolean);
    }

    return [this.spawnObstacle()].filter(Boolean);
  }

  spawnObstacle({ type = chooseRandom(OBSTACLE_TYPES), lane = null, y = null } = {}) {
    const spawnY = y ?? (type === 'roadwork' ? -180 : -100);
    let lanes = lane === null ? [0, 1] : [lane];

    // Keep a newly spawned product and obstacle from covering each other.
    if (lane === null && this.product && Math.abs(this.product.y - spawnY) < 150) {
      lanes = lanes.filter((candidate) => candidate !== this.product.lane);
    }
    if (lanes.length === 0) return null;

    const selectedLane = lane ?? chooseRandom(lanes);
    const shape = OBSTACLES[type];
    const obstacle = {
      type,
      lane: selectedLane,
      x: ROAD.laneX[selectedLane],
      y: spawnY,
      ...shape,
      rotation: random(-0.08, 0.08),
      dead: false,
    };
    this.obstacles.push(obstacle);
    return obstacle;
  }

  spawnProduct() {
    if (this.product || this.collected >= GAME.targetProducts || this.mode !== 'playing') return null;

    const y = -76;
    if (this.decoy && Math.abs(this.decoy.y - y) < 180) return null;

    let lanes = [0, 1];
    const blockingLanes = new Set(
      this.obstacles
        .filter((obstacle) => !obstacle.dead && Math.abs(obstacle.y - y) < 160)
        .map((obstacle) => obstacle.lane),
    );
    const clearLanes = lanes.filter((lane) => !blockingLanes.has(lane));
    if (clearLanes.length > 0) lanes = clearLanes;

    const lane = chooseRandom(lanes);
    const type = PRODUCT_TYPES[this.collected % PRODUCT_TYPES.length];
    this.product = {
      type,
      lane,
      x: ROAD.laneX[lane],
      y,
      phase: random(0, Math.PI * 2),
    };
    this.onEvent('product-spawn', { type, lane });
    return this.product;
  }

  spawnDecoy() {
    if (this.decoy || this.mode !== 'playing') return null;

    const y = -86;
    const hasNearbyObstacle = this.obstacles.some(
      (obstacle) => !obstacle.dead && Math.abs(obstacle.y - y) < 210,
    );
    const hasNearbyProduct = this.product && Math.abs(this.product.y - y) < 180;
    if (hasNearbyObstacle || hasNearbyProduct) return null;

    const lane = randomInt(0, 1);
    this.decoy = {
      type: 'garbageBag',
      lane,
      x: ROAD.laneX[lane],
      y,
      phase: random(0, Math.PI * 2),
    };
    this.onEvent('decoy-spawn', { lane });
    return this.decoy;
  }

  updateObstacles(dt) {
    for (const obstacle of this.obstacles) {
      obstacle.y += this.speed * dt;
    }
    this.obstacles = this.obstacles.filter(
      (obstacle) => !obstacle.dead && obstacle.y < this.viewHeight + 220,
    );
  }

  checkObstacleCollisions() {
    if (this.invulnerable > 0) return;

    const playerHalfWidth = 19;
    const playerHalfHeight = 31;
    for (const obstacle of this.obstacles) {
      if (obstacle.dead) continue;
      const overlapsX = Math.abs(this.player.x - obstacle.x) < playerHalfWidth + obstacle.hitWidth / 2;
      const overlapsY = Math.abs(this.player.y - obstacle.y) < playerHalfHeight + obstacle.hitHeight / 2;
      if (overlapsX && overlapsY) {
        this.hitObstacle(obstacle);
        break;
      }
    }
  }

  hitObstacle(obstacle) {
    if (this.mode !== 'playing' || this.invulnerable > 0) return false;

    obstacle.dead = true;
    this.lives = Math.max(0, this.lives - 1);
    this.invulnerable = GAME.invulnerabilityDuration;
    this.shake = this.reducedMotion ? 0 : 0.42;
    this.flash = 0.22;
    this.spawnParticles(obstacle.x, obstacle.y, '#ff8873', 14, 150);
    this.onEvent('hit', { lives: this.lives, obstacle: obstacle.type });

    if (this.lives === 0) {
      this.mode = 'lost';
      this.onEvent('gameover', this.getStats());
    }
    return true;
  }

  updateProduct(dt) {
    if (!this.product) return;

    this.product.y += this.speed * dt;
    const overlapsX = Math.abs(this.player.x - this.product.x) < 58;
    const overlapsY = Math.abs(this.player.y - this.product.y) < 62;

    if (overlapsX && overlapsY) {
      this.collectProduct(this.product);
      return;
    }

    if (this.product.y > this.player.y + 48) {
      const missedType = this.product.type;
      this.product = null;
      this.missed += 1;
      this.onEvent('product-miss', { type: missedType, missed: this.missed });
    }
  }

  collectProduct(product = this.product) {
    if (this.mode !== 'playing' || !product || product !== this.product) return false;

    this.product = null;
    this.collected = Math.min(GAME.targetProducts, this.collected + 1);
    this.spawnParticles(product.x, product.y, '#ffd35a', 18, 120);
    this.floaters.push({ x: product.x, y: product.y - 20, text: '+1', life: 0.9, maxLife: 0.9 });
    this.onEvent('product', { collected: this.collected, type: product.type });

    if (this.collected === GAME.targetProducts) {
      this.openFinish();
    }
    return true;
  }

  updateDecoy(dt) {
    if (!this.decoy) return;

    this.decoy.y += this.speed * dt;
    if (this.decoy.y > this.player.y + 50) {
      this.decoy = null;
      this.onEvent('decoy-miss');
      return;
    }

    const overlapsX = Math.abs(this.player.x - this.decoy.x) < 58;
    const overlapsY = Math.abs(this.player.y - this.decoy.y) < 62;
    if (this.invulnerable <= 0 && overlapsX && overlapsY) {
      this.hitDecoy(this.decoy);
    }
  }

  hitDecoy(decoy = this.decoy) {
    if (this.mode !== 'playing' || this.invulnerable > 0 || !decoy || decoy !== this.decoy) return false;

    this.decoy = null;
    this.lives = Math.max(0, this.lives - 1);
    this.invulnerable = GAME.invulnerabilityDuration;
    this.shake = this.reducedMotion ? 0 : 0.42;
    this.flash = 0.22;
    this.spawnParticles(decoy.x, decoy.y, '#59655f', 16, 140);
    this.onEvent('decoy-hit', { lives: this.lives });

    if (this.lives === 0) {
      this.mode = 'lost';
      this.onEvent('gameover', this.getStats());
    }
    return true;
  }

  openFinish() {
    if (this.mode !== 'playing' || this.collected < GAME.targetProducts) return;

    this.mode = 'finishing';
    this.finishY = GAME.deliveryHomeY;
    this.finishElapsed = 0;
    this.finishStartPlayerY = this.player.y;
    this.product = null;
    this.decoy = null;
    this.obstacles = [];
    this.spawnParticles(this.player.x, this.player.y - 70, '#78d9a9', 28, 190);
    this.onEvent('finish-open');
  }

  updateFinish(dt) {
    if (this.finishY === null) return;
    this.finishElapsed += dt;
    const progress = clamp(this.finishElapsed / GAME.deliveryDuration, 0, 1);
    const eased = progress < 0.5
      ? 2 * progress * progress
      : 1 - ((-2 * progress + 2) ** 2) / 2;
    const destinationY = this.finishY + GAME.deliveryPlayerOffset;
    this.player.y = lerp(this.finishStartPlayerY, destinationY, eased);

    if (progress === 1) {
      this.player.y = destinationY;
      this.mode = 'won';
      this.spawnParticles(this.player.x, this.player.y - 80, '#ffd35a', 36, 220);
      this.onEvent('win', this.getStats());
    }
  }

  spawnParticles(x, y, color, count, speed) {
    const available = Math.max(0, GAME.maxParticles - this.particles.length);
    const amount = this.reducedMotion ? Math.min(4, available) : Math.min(count, available);

    for (let index = 0; index < amount; index += 1) {
      const angle = random(0, Math.PI * 2);
      const velocity = random(speed * 0.35, speed);
      const life = random(0.45, 0.9);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - 35,
        size: random(3, 8),
        rotation: random(0, Math.PI),
        spin: random(-6, 6),
        color,
        life,
        maxLife: life,
        shape: randomInt(0, 1),
      });
    }
  }

  updateEffects(dt) {
    for (const particle of this.particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 150 * dt;
      particle.rotation += particle.spin * dt;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);

    for (const floater of this.floaters) {
      floater.life -= dt;
      floater.y -= 38 * dt;
    }
    this.floaters = this.floaters.filter((floater) => floater.life > 0);
  }

  getStats() {
    return {
      elapsed: this.elapsed,
      lives: this.lives,
      collected: this.collected,
      missed: this.missed,
    };
  }
}
