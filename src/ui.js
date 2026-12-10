import { GAME, PRIZES } from './config.js';
import { formatTime, random, randomInt } from './utils.js';

const PRODUCT_NAMES = {
  bread: 'Хлеб',
  milk: 'Молоко',
  apple: 'Яблоко',
  cheese: 'Сыр',
};

export class UI {
  constructor({ audio, onStart, onHome, onPause }) {
    this.audio = audio;
    this.onStart = onStart;
    this.onHome = onHome;
    this.onPause = onPause;
    this.toastTimer = null;
    this.tutorialTimer = null;
    this.tutorialActive = false;
    this.tutorialSeen = false;
    this.wheelTimer = null;
    this.spinning = false;
    this.selectedPrize = null;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.lastHUD = {};

    this.hud = document.querySelector('#hud');
    this.controls = document.querySelector('#gameControls');
    this.toastElement = document.querySelector('#toast');
    this.hearts = [...document.querySelectorAll('.heart')];
    this.progressText = document.querySelector('#progressText');
    this.progressFill = document.querySelector('#progressFill');
    this.timeValue = document.querySelector('#timeValue');
    this.livesElement = document.querySelector('#lives');
    this.pauseButton = document.querySelector('#pauseButton');
    this.countdownOverlay = document.querySelector('#countdownOverlay');
    this.countdownValue = document.querySelector('#countdownValue');
    this.tutorialHint = document.querySelector('#tutorialHint');
    this.screens = [...document.querySelectorAll('.screen')].map((element) => ({
      id: element.id,
      element,
    }));

    this.wheel = document.querySelector('#wheel');
    this.spinButton = document.querySelector('#spinButton');
    this.applyPrizeButton = document.querySelector('#applyPrizeButton');
    this.playAgainButton = document.querySelector('#playAgainButton');
    this.prizeResult = document.querySelector('#prizeResult');
    this.applyNote = document.querySelector('#applyNote');
    this.wheelHint = document.querySelector('#wheelHint');

    document.querySelector('#startButton').addEventListener('click', () => {
      this.audio.unlock();
      this.onStart();
    });
    document.querySelector('#retryButton').addEventListener('click', () => {
      this.audio.unlock();
      this.onStart();
    });
    this.playAgainButton.addEventListener('click', () => {
      this.audio.unlock();
      this.onStart();
    });
    document.querySelector('#homeButton').addEventListener('click', () => this.onHome());
    this.pauseButton.addEventListener('click', () => this.onPause());
    document.querySelector('#resumeButton').addEventListener('click', () => this.onPause());
    document.querySelector('#pauseRestartButton').addEventListener('click', () => {
      this.audio.unlock();
      this.onStart();
    });
    document.querySelector('#pauseHomeButton').addEventListener('click', () => this.onHome());
    document.querySelector('#openWheelButton').addEventListener('click', () => this.showWheel());
    this.spinButton.addEventListener('click', () => this.spinWheel());
    this.applyPrizeButton.addEventListener('click', () => this.applyPrize());
    document.querySelector('#soundButton').addEventListener('click', () => {
      this.audio.setMuted(!this.audio.muted);
      if (!this.audio.muted) this.audio.unlock();
      this.updateSoundButton();
    });
    this.updateSoundButton();
  }

  handleGameEvent(type, payload) {
    if (type === 'start') {
      this.showGame();
      this.beginTutorial();
    }
    if (type === 'countdown-end') {
      this.showToast('Поехали! Соберите 10 продуктов', '', 1400);
    }
    if (type === 'lane-change') {
      this.completeTutorial();
    }
    if (type === 'pause') {
      this.showScreen('pauseScreen', '#resumeButton');
    }
    if (type === 'resume') {
      this.showGame();
    }
    if (type === 'product') {
      this.audio.collect();
      if (payload.collected < GAME.targetProducts) {
        this.showToast(`${PRODUCT_NAMES[payload.type]} — в заказе`, '', 1000);
      }
    }
    if (type === 'product-miss') {
      this.showToast('Продукт пропущен и появится снова', 'miss', 1800);
    }
    if (type === 'hit') {
      this.audio.hit();
      if (payload.lives > 0) {
        this.showToast(`Столкновение. Осталось жизней: ${payload.lives}`, '', 1300);
      }
    }
    if (type === 'decoy-hit') {
      this.audio.hit();
      if (payload.lives > 0) {
        this.showToast(`Это мусор, а не заказ! Осталось жизней: ${payload.lives}`, 'miss', 1800);
      }
    }
    if (type === 'finish-open') {
      this.hud.hidden = true;
      this.controls.hidden = true;
      this.pauseButton.hidden = true;
      this.hideToast();
    }
    if (type === 'win') {
      this.audio.finish();
      this.showFinish(payload);
    }
    if (type === 'gameover') {
      this.showGameOver(payload);
    }
  }

  hideScreens() {
    this.screens.forEach(({ element }) => {
      element.hidden = true;
    });
  }

  showScreen(id, focusSelector) {
    this.hideScreens();
    this.hud.hidden = true;
    this.controls.hidden = true;
    this.pauseButton.hidden = true;
    this.countdownOverlay.hidden = true;
    this.tutorialHint.hidden = true;
    this.hideToast();
    const screen = document.getElementById(id);
    screen.hidden = false;
    if (focusSelector) {
      window.requestAnimationFrame(() => {
        screen.querySelector(focusSelector)?.focus({ preventScroll: true });
      });
    }
  }

  showStart() {
    this.clearWheelActivity();
    this.showScreen('startScreen', '#startButton');
  }

  showGame() {
    this.clearWheelActivity();
    this.hideScreens();
    this.hud.hidden = false;
    this.controls.hidden = false;
    this.pauseButton.hidden = false;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  showFinish(stats) {
    document.querySelector('#finishTime').textContent = formatTime(stats.elapsed);
    document.querySelector('#finishLives').textContent = `${stats.lives} / ${GAME.startingLives}`;
    this.showScreen('finishScreen', '#openWheelButton');
  }

  showGameOver(stats) {
    document.querySelector('#gameOverProgress').textContent = `${stats.collected} / ${GAME.targetProducts}`;
    this.showScreen('gameOverScreen', '#retryButton');
  }

  showWheel() {
    this.resetWheel();
    this.showScreen('wheelScreen', '#spinButton');
  }

  showToast(text, variant = '', duration = 1500) {
    window.clearTimeout(this.toastTimer);
    this.toastElement.textContent = text;
    this.toastElement.classList.toggle('toast--miss', variant === 'miss');
    this.toastElement.classList.add('is-visible');
    this.toastTimer = window.setTimeout(() => this.hideToast(), duration);
  }

  hideToast() {
    window.clearTimeout(this.toastTimer);
    this.toastElement.classList.remove('is-visible');
  }

  beginTutorial() {
    if (this.tutorialSeen) return;
    window.clearTimeout(this.tutorialTimer);
    this.tutorialActive = true;
    this.tutorialTimer = window.setTimeout(() => this.completeTutorial(), 10000);
  }

  completeTutorial() {
    if (!this.tutorialActive) return;
    this.tutorialActive = false;
    this.tutorialSeen = true;
    window.clearTimeout(this.tutorialTimer);
    this.tutorialHint.hidden = true;
  }

  updateHUD(game) {
    const second = Math.floor(game.elapsed);
    if (this.lastHUD.lives !== game.lives) {
      this.hearts.forEach((heart, index) => {
        heart.classList.toggle('heart--lost', index >= game.lives);
      });
      this.livesElement.setAttribute('aria-label', `Осталось жизней: ${game.lives}`);
      this.lastHUD.lives = game.lives;
    }

    if (this.lastHUD.collected !== game.collected) {
      this.progressText.textContent = `${game.collected} / ${GAME.targetProducts}`;
      this.progressFill.style.width = `${(game.collected / GAME.targetProducts) * 100}%`;
      this.lastHUD.collected = game.collected;
    }

    if (this.lastHUD.second !== second) {
      this.timeValue.textContent = formatTime(game.elapsed);
      this.lastHUD.second = second;
    }

    const isCountdown = game.mode === 'countdown';
    this.countdownOverlay.hidden = !isCountdown;
    if (isCountdown) {
      this.countdownValue.textContent = Math.max(1, Math.ceil(game.countdownRemaining));
    }
    this.tutorialHint.hidden = !(this.tutorialActive && game.mode === 'playing');
  }

  updateSoundButton() {
    const button = document.querySelector('#soundButton');
    const label = this.audio.muted ? 'Включить звук' : 'Выключить звук';
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
    button.setAttribute('aria-pressed', String(!this.audio.muted));
    document.querySelector('#soundOnIcon').hidden = this.audio.muted;
    document.querySelector('#soundOffIcon').hidden = !this.audio.muted;
  }

  resetWheel() {
    this.clearWheelActivity();
    this.spinning = false;
    this.selectedPrize = null;
    this.wheel.style.transition = 'none';
    this.wheel.style.transform = 'rotate(0deg)';
    this.spinButton.hidden = false;
    this.spinButton.disabled = false;
    this.spinButton.textContent = 'Крутить';
    this.applyPrizeButton.hidden = true;
    this.applyPrizeButton.disabled = false;
    this.applyPrizeButton.textContent = 'Применить на следующий заказ';
    this.playAgainButton.hidden = true;
    this.prizeResult.hidden = true;
    this.applyNote.hidden = true;
    this.wheelHint.textContent = 'Испытайте удачу: скидка, бонусы или бесплатная доставка.';
  }

  spinWheel() {
    if (this.spinning || this.selectedPrize) return;

    this.audio.unlock();
    this.spinning = true;
    this.spinButton.disabled = true;
    this.spinButton.textContent = 'Колесо крутится…';
    this.wheelHint.textContent = 'Определяем ваш приз';

    const sector = randomInt(0, 5);
    const jitter = random(-18, 18);
    const rotation = 360 * 6 - sector * 60 + jitter;
    const duration = this.reducedMotion ? 250 : 4600;
    this.selectedPrize = PRIZES[sector % PRIZES.length];

    this.wheel.getBoundingClientRect();
    this.wheel.style.transition = `transform ${duration}ms cubic-bezier(0.12, 0.67, 0.12, 1)`;
    this.wheel.style.transform = `rotate(${rotation}deg)`;
    this.audio.spin();
    this.wheelTimer = window.setTimeout(() => this.revealPrize(), duration + 80);
  }

  revealPrize() {
    if (!this.spinning || !this.selectedPrize) return;
    this.spinning = false;
    document.querySelector('#prizeTitle').textContent = this.selectedPrize.title;
    document.querySelector('#prizeDescription').textContent = this.selectedPrize.description;
    document.querySelector('#prizeCode').textContent = this.selectedPrize.code;
    this.prizeResult.hidden = false;
    this.spinButton.hidden = true;
    this.applyPrizeButton.hidden = false;
    this.playAgainButton.hidden = false;
    this.wheelHint.textContent = 'Поздравляем, приз ваш!';
    this.audio.prize();
    this.applyPrizeButton.focus({ preventScroll: true });
  }

  applyPrize() {
    if (!this.selectedPrize) return;
    this.applyPrizeButton.disabled = true;
    this.applyPrizeButton.textContent = 'Приз применён';
    this.applyNote.textContent = 'Демонстрация: приз применён к следующему заказу. Реальный заказ не изменяется.';
    this.applyNote.hidden = false;
  }

  clearWheelActivity() {
    window.clearTimeout(this.wheelTimer);
    this.audio.clearSpinTimers();
    this.spinning = false;
  }
}
