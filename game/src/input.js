// Keyboard, pointer and wheel input. Normalizes browser events into logical canvas coordinates.

const MOVE_KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
};

export class Input {
  constructor(canvas, handlers = {}) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.keys = new Set();
    this.pointer = { x: 0, y: 0, inside: false };
    this.lastInputWasPointer = false;
    this.axisX = 0;
    this.axisY = 0;
    this.sprinting = false;
    this.brake = false;
    this.enabled = true;
    this._firstInputFired = false;
    this._bind();
  }

  _firstInput() {
    if (this._firstInputFired) return;
    this._firstInputFired = true;
    this.handlers.onFirstInput?.();
  }

  _toLogical(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const logicalW = this.canvas.logicalWidth || rect.width || window.innerWidth;
    const logicalH = this.canvas.logicalHeight || rect.height || window.innerHeight;
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * logicalW,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * logicalH,
    };
  }

  _bind() {
    window.addEventListener('keydown', (event) => {
      const code = event.code || event.key;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) event.preventDefault();
      if (!this.enabled) return;
      this._firstInput();
      this.lastInputWasPointer = false;
      this.keys.add(code);
      if (event.repeat) {
        this._refreshAxes();
        return;
      }
      let action = null;
      if (code === 'Enter' || code === 'NumpadEnter') action = 'confirm';
      else if (code === 'KeyM' || code === 'Tab') action = 'map';
      else if (code === 'Escape') action = 'escape';
      else if (code === 'KeyP') action = 'pause';
      else if (code === 'KeyH') action = 'help';
      else if (code === 'Digit0' || code === 'Numpad0') action = 'mute';
      else if (code === 'KeyF') action = 'cart';
      else if (code === 'KeyE') action = 'interact';
      else if (code === 'KeyR') action = 'route';
      else if (code === 'KeyQ' || code === 'KeyX') action = 'clearPin';
      else if (code === 'Space') action = 'space';
      this._refreshAxes();
      if (action) this.handlers.onAction?.(action, event);
    }, { passive: false });

    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code || event.key);
      this._refreshAxes();
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this._refreshAxes();
    });

    this.canvas.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (!this.enabled) return;
      this._firstInput();
      this.lastInputWasPointer = true;
      const p = this._toLogical(event.clientX, event.clientY);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.inside = true;
      this.handlers.onPointerDown?.(p.x, p.y, event.button ?? 0, event);
    }, { passive: false });

    this.canvas.addEventListener('pointermove', (event) => {
      const p = this._toLogical(event.clientX, event.clientY);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.inside = true;
      this.handlers.onPointerMove?.(p.x, p.y, event);
    }, { passive: true });

    this.canvas.addEventListener('pointerleave', () => {
      this.pointer.inside = false;
    });

    this.canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      if (!this.enabled) return;
      this._firstInput();
      const p = this._toLogical(event.clientX, event.clientY);
      this.handlers.onWheel?.(event.deltaY, p.x, p.y, event);
    }, { passive: false });

    window.addEventListener('contextmenu', (event) => {
      if (event.target === this.canvas) event.preventDefault();
    });
  }

  _refreshAxes() {
    let x = 0;
    let y = 0;
    for (const code of this.keys) {
      const dir = MOVE_KEYS[code];
      if (dir === 'left') x -= 1;
      else if (dir === 'right') x += 1;
      else if (dir === 'up') y -= 1;
      else if (dir === 'down') y += 1;
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    this.axisX = x;
    this.axisY = y;
    this.sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    this.brake = this.keys.has('Space');
  }

  axis() {
    return { x: this.axisX, y: this.axisY };
  }

  isDown(code) {
    return this.keys.has(code);
  }

  clear() {
    this.keys.clear();
    this._refreshAxes();
  }
}
