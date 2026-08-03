/**
 * Keyboard + mouse state for the battle screen.
 *
 * Bindings
 *   WASD / arrows  move the troop you are driving
 *   mouse          aim
 *   left click     attack   (or place the armed card)
 *   right / Space  ability
 *   Tab / Q        switch to your next troop (hold Shift to go back)
 *   1-4            arm a card from your hand
 *   Esc            cancel the armed card, or pause
 */
export class BattleInput {
  private down = new Set<string>();
  private pressed = new Set<string>();

  mouseX = 0;
  mouseY = 0;
  mouseInside = false;
  mouseDown = false;
  mouseClicked = false;
  rightClicked = false;

  private bound: Array<[EventTarget, string, EventListener]> = [];

  attach(target: HTMLElement): void {
    this.detach();

    const add = (t: EventTarget, type: string, fn: EventListener, opts?: AddEventListenerOptions) => {
      t.addEventListener(type, fn, opts);
      this.bound.push([t, type, fn]);
    };

    add(window, 'keydown', ((e: KeyboardEvent) => {
      if (e.repeat) {
        // Still swallow browser defaults for held keys we own.
        if (OWNED_KEYS.has(e.code)) e.preventDefault();
        return;
      }
      if (OWNED_KEYS.has(e.code)) e.preventDefault();
      this.down.add(e.code);
      this.pressed.add(e.code);
      if (e.shiftKey) this.down.add('Shift');
    }) as EventListener);

    add(window, 'keyup', ((e: KeyboardEvent) => {
      this.down.delete(e.code);
      if (!e.shiftKey) this.down.delete('Shift');
    }) as EventListener);

    add(window, 'blur', (() => {
      this.down.clear();
      this.mouseDown = false;
    }) as EventListener);

    add(target, 'pointermove', ((e: PointerEvent) => {
      const r = target.getBoundingClientRect();
      this.mouseX = e.clientX - r.left;
      this.mouseY = e.clientY - r.top;
      this.mouseInside = true;
    }) as EventListener);

    add(target, 'pointerleave', (() => {
      this.mouseInside = false;
      this.mouseDown = false;
    }) as EventListener);

    add(target, 'pointerdown', ((e: PointerEvent) => {
      const r = target.getBoundingClientRect();
      this.mouseX = e.clientX - r.left;
      this.mouseY = e.clientY - r.top;
      this.mouseInside = true;
      if (e.button === 0) {
        this.mouseDown = true;
        this.mouseClicked = true;
      } else if (e.button === 2) {
        this.rightClicked = true;
      }
      target.focus?.();
    }) as EventListener);

    add(window, 'pointerup', ((e: PointerEvent) => {
      if (e.button === 0) this.mouseDown = false;
    }) as EventListener);

    add(target, 'contextmenu', ((e: Event) => e.preventDefault()) as EventListener);
  }

  detach(): void {
    for (const [t, type, fn] of this.bound) t.removeEventListener(type, fn);
    this.bound = [];
    this.down.clear();
    this.pressed.clear();
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }

  /** True once per physical key press; consumed by the first caller. */
  takePress(code: string): boolean {
    if (!this.pressed.has(code)) return false;
    this.pressed.delete(code);
    return true;
  }

  get shift(): boolean {
    return this.down.has('ShiftLeft') || this.down.has('ShiftRight') || this.down.has('Shift');
  }

  moveVector(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.isDown('KeyA') || this.isDown('ArrowLeft')) x -= 1;
    if (this.isDown('KeyD') || this.isDown('ArrowRight')) x += 1;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) y -= 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) y += 1;
    const l = Math.hypot(x, y);
    return l > 0 ? { x: x / l, y: y / l } : { x: 0, y: 0 };
  }

  /** Clears one-shot state. Call once per frame after reading input. */
  endFrame(): void {
    this.pressed.clear();
    this.mouseClicked = false;
    this.rightClicked = false;
  }
}

const OWNED_KEYS = new Set([
  'Tab',
  'Space',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
]);
