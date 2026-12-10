const LEFT_KEYS = new Set(['ArrowLeft', 'KeyA']);
const RIGHT_KEYS = new Set(['ArrowRight', 'KeyD']);

export class InputController {
  constructor({ canvas, leftButton, rightButton, isEnabled, onMove, isPauseEnabled, onPause }) {
    this.canvas = canvas;
    this.isEnabled = isEnabled;
    this.onMove = onMove;
    this.isPauseEnabled = isPauseEnabled;
    this.onPause = onPause;
    this.swipe = null;

    document.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      if ((event.code === 'Escape' || event.code === 'KeyP') && this.isPauseEnabled()) {
        event.preventDefault();
        this.onPause();
        return;
      }
      if (!this.isEnabled()) return;
      if (LEFT_KEYS.has(event.code)) {
        event.preventDefault();
        this.onMove(-1);
      } else if (RIGHT_KEYS.has(event.code)) {
        event.preventDefault();
        this.onMove(1);
      }
    });

    this.bindButton(leftButton, -1);
    this.bindButton(rightButton, 1);
    this.bindSwipe();
  }

  bindButton(button, direction) {
    const release = () => button.classList.remove('is-pressed');

    button.addEventListener('pointerdown', (event) => {
      if (!this.isEnabled()) return;
      event.preventDefault();
      button.classList.add('is-pressed');
      this.onMove(direction);
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('pointerleave', release);
    button.addEventListener('click', (event) => {
      // Keyboard-generated clicks have detail 0; pointer input is handled above.
      if (event.detail === 0 && this.isEnabled()) this.onMove(direction);
    });
  }

  bindSwipe() {
    this.canvas.addEventListener('pointerdown', (event) => {
      if (!this.isEnabled() || !event.isPrimary) return;
      event.preventDefault();
      this.swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture(event.pointerId);
    });

    this.canvas.addEventListener('pointerup', (event) => {
      if (!this.swipe || this.swipe.id !== event.pointerId) return;
      const dx = event.clientX - this.swipe.x;
      const dy = event.clientY - this.swipe.y;
      this.swipe = null;

      if (Math.abs(dx) >= 26 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        this.onMove(dx < 0 ? -1 : 1);
      }
    });

    this.canvas.addEventListener('pointercancel', () => {
      this.swipe = null;
    });
  }
}
