import { GAME } from './config.js';

export class DevMode {
  constructor({ game, ui }) {
    this.game = game;
    this.ui = ui;
    this.enabled = false;
    this.timeScale = 1;
    this.fps = 60;
    this.refreshTimer = 0;

    this.panel = document.querySelector('#devPanel');
    this.panelBody = document.querySelector('#devPanelBody');
    this.hitboxesInput = document.querySelector('#devHitboxes');
    this.collapseButton = document.querySelector('#devCollapseButton');

    document.querySelectorAll('[data-dev-screen]').forEach((button) => {
      button.addEventListener('click', () => this.showScreen(button.dataset.devScreen));
    });
    document.querySelectorAll('[data-dev-action]').forEach((button) => {
      button.addEventListener('click', () => this.runAction(button.dataset.devAction));
    });
    document.querySelectorAll('[data-dev-speed]').forEach((button) => {
      button.addEventListener('click', () => this.setTimeScale(Number(button.dataset.devSpeed)));
    });

    this.hitboxesInput.addEventListener('change', () => {
      this.game.debugHitboxes = this.enabled && this.hitboxesInput.checked;
    });
    this.collapseButton.addEventListener('click', () => {
      const collapsed = !this.panelBody.hidden;
      this.panelBody.hidden = collapsed;
      this.collapseButton.textContent = collapsed ? 'Показать' : 'Скрыть';
      this.collapseButton.setAttribute('aria-expanded', String(!collapsed));
    });
    document.addEventListener('keydown', (event) => {
      if (event.ctrlKey && event.shiftKey && event.code === 'KeyD' && !event.repeat) {
        event.preventDefault();
        this.setEnabled(!this.enabled);
      }
    });

    const params = new URLSearchParams(window.location.search);
    this.setEnabled(params.get('dev') === '1');
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.panel.hidden = !enabled;
    this.game.debugHitboxes = enabled && this.hitboxesInput.checked;
    document.body.classList.toggle('dev-mode', enabled);
    if (!enabled) this.setTimeScale(1);
    this.refresh();
  }

  setTimeScale(value) {
    this.timeScale = [1, 2, 4].includes(value) ? value : 1;
    document.querySelectorAll('[data-dev-speed]').forEach((button) => {
      const active = Number(button.dataset.devSpeed) === this.timeScale;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    this.refresh();
  }

  showScreen(screen) {
    if (screen === 'start') {
      this.game.reset();
      this.ui.showStart();
    }
    if (screen === 'game') this.game.start(true);
    if (screen === 'finish') {
      this.prepareSuccess();
      this.ui.showFinish(this.game.getStats());
    }
    if (screen === 'wheel') {
      this.prepareSuccess();
      this.ui.showWheel();
    }
    if (screen === 'gameover') {
      this.game.lives = 0;
      this.game.mode = 'lost';
      this.game.product = null;
      this.game.decoy = null;
      this.ui.showGameOver(this.game.getStats());
    }
    this.refresh();
  }

  prepareSuccess() {
    this.game.collected = GAME.targetProducts;
    this.game.lives = Math.max(1, this.game.lives);
    this.game.mode = 'won';
    this.game.product = null;
    this.game.obstacles = [];
    this.game.decoy = null;
    this.game.finishY = this.game.player.y - 12;
  }

  runAction(action) {
    if (action === 'product') this.collectProduct();
    if (action === 'hit') this.hitPlayer();
    if (action === 'roadwork') this.spawnRoadwork();
    if (action === 'decoy') this.spawnDecoy();
    this.refresh();
  }

  collectProduct() {
    if (this.game.mode !== 'playing') this.game.start(true);
    if (this.game.collected >= GAME.targetProducts) return;

    const product = this.game.product || this.game.spawnProduct();
    if (!product) return;
    product.x = this.game.player.x;
    product.y = this.game.player.y;
    this.game.collectProduct(product);
  }

  hitPlayer() {
    if (this.game.mode !== 'playing') this.game.start(true);
    this.game.invulnerable = 0;
    const obstacle = this.game.spawnObstacle();
    obstacle.x = this.game.player.x;
    obstacle.y = this.game.player.y;
    this.game.hitObstacle(obstacle);
  }

  spawnRoadwork() {
    if (this.game.mode !== 'playing') this.game.start(true);
    this.game.spawnObstacle({
      type: 'roadwork',
      lane: this.game.player.targetLane,
      y: this.game.player.y - 260,
    });
  }

  spawnDecoy() {
    if (this.game.mode !== 'playing') this.game.start(true);
    this.game.obstacles = [];
    this.game.product = null;
    const decoy = this.game.spawnDecoy();
    if (decoy) decoy.y = this.game.player.y - 240;
  }

  update(dt) {
    if (!this.enabled) return;
    if (dt > 0) this.fps += (Math.min(240, 1 / dt) - this.fps) * 0.12;
    this.refreshTimer -= dt;
    if (this.refreshTimer <= 0) {
      this.refresh();
      this.refreshTimer = 0.15;
    }
  }

  refresh() {
    if (!this.panel) return;
    const game = this.game;
    const setText = (id, text) => {
      document.querySelector(`#${id}`).textContent = text;
    };

    setText('devFps', this.fps.toFixed(0));
    setText('devMode', `${game.mode} ×${this.timeScale}`);
    setText('devElapsed', `${game.elapsed.toFixed(1)} c`);
    setText('devSpeed', `${game.speed.toFixed(0)} · ${Math.round(game.difficulty * 100)}%`);
    setText('devDistance', game.distance.toFixed(0));
    setText('devProgress', `${game.collected}/${GAME.targetProducts} · пропуск ${game.missed}`);
    setText('devLives', `${game.lives}/${GAME.startingLives}`);
    setText('devPlayer', `${game.player.lane + 1}→${game.player.targetLane + 1} · x ${game.player.x.toFixed(0)}`);
    setText('devObjects', `${game.obstacles.length}/${game.product ? 1 : 0}/${game.decoy ? 1 : 0}`);
    setText('devTimers', `${Math.max(0, game.obstacleTimer).toFixed(1)}/${Math.max(0, game.productTimer).toFixed(1)}/${Math.max(0, game.decoyTimer).toFixed(1)}`);
    setText('devInvulnerable', `${game.invulnerable.toFixed(2)} c`);
  }
}
