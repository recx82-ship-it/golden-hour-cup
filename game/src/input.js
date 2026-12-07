// Golden Hour Cup — keyboard and mouse. The game polls this once per frame:
// held keys for movement, edge-triggered presses for shoot / pass / pause,
// and mouse position + clicks for aiming and for the menu buttons.
const MOVE_KEYS = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  KeyW: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 },
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, inside: false };
    this.clicked = null;
    this.pressed = new Set();
    this.released = new Set();
    this.shootHeld = false;
    this.shootPressedAt = 0;
    this.attach();
  }

  attach() {
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Space') event.preventDefault();
      if (event.code.startsWith('Arrow')) event.preventDefault();
      if (!event.repeat) {
        this.keys.add(event.code);
        this.pressed.add(event.code);
        if (event.code === 'Space') {
          this.shootHeld = true;
          this.shootPressedAt = performance.now();
        }
      }
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
      this.released.add(event.code);
      if (event.code === 'Space') this.shootHeld = false;
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.shootHeld = false;
    });
    this.canvas.addEventListener('mousemove', (event) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      this.mouse.x = (event.clientX - rect.left) * scaleX;
      this.mouse.y = (event.clientY - rect.top) * scaleY;
      this.mouse.inside = true;
    });
    this.canvas.addEventListener('mouseleave', () => {
      this.mouse.inside = false;
    });
    this.canvas.addEventListener('mousedown', (event) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      this.clicked = {
        x: (event.clientX - rect.left) * scaleX,
        y: (event.clientY - rect.top) * scaleY,
        button: event.button,
      };
    });
  }

  /** Movement vector from held keys, normalised. */
  moveVector() {
    let x = 0;
    let y = 0;
    for (const code of this.keys) {
      const dir = MOVE_KEYS[code];
      if (dir) {
        x += dir.x;
        y += dir.y;
      }
    }
    const mag = Math.hypot(x, y);
    if (mag < 0.01) return { x: 0, y: 0, sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') };
    return {
      x: x / mag,
      y: y / mag,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    };
  }

  /** Was `code` pressed since the last frame? */
  wasPressed(code) {
    return this.pressed.has(code);
  }

  /** Was `code` released since the last frame? */
  wasReleased(code) {
    return this.released.has(code);
  }

  /** Seconds the shoot key has been held (0 when it is not held). */
  shootChargeSeconds() {
    if (!this.shootHeld) return 0;
    return (performance.now() - this.shootPressedAt) / 1000;
  }

  /** The mouse click since the last frame, if any. */
  takeClick() {
    const click = this.clicked;
    this.clicked = null;
    return click;
  }

  /** Clear the edge-triggered sets; call once per frame after polling. */
  endFrame() {
    this.pressed.clear();
    this.released.clear();
  }
}
