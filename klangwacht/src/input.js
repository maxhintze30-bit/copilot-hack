// Tastatur, Maus und Touch landen in einem gemeinsamen Zustand.
const KEYS = {
  KeyJ: 'attack', KeyQ: 'wave', KeyR: 'heal', KeyF: 'potion', KeyC: 'jump', Space: 'dodge', KeyE: 'use',
  Escape: 'menu', KeyN: 'mute', KeyL: 'lock', KeyK: 'heavy', KeyI: 'bag', Tab: 'bag', KeyM: 'map', KeyX: 'swap', Digit1: 't0', Digit2: 't1', Digit3: 't2', Digit4: 't3',
};
export class Input {
  constructor(canvas) {
    this.down = new Set(); this.pressed = new Set();
    this.stick = { x: 0, y: 0 }; this.look = { x: 0, y: 0 };
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.canvas = canvas; this.playing = false; this.block = false;
    addEventListener('keydown', e => {
      if (e.repeat) return;
      this.down.add(e.code);
      if (KEYS[e.code]) this.pressed.add(KEYS[e.code]);
      if (['Tab'].includes(e.code) && this.playing) e.preventDefault();
      if (this.playing && ['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('blur', () => { this.down.clear(); this.block = false; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    let id = null, lx = 0, ly = 0;
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && this.playing) {
        if (e.button === 0) this.pressed.add(this.down.has('ShiftLeft') || this.down.has('ControlLeft') ? 'heavy' : 'attack');
        if (e.button === 1) { this.pressed.add('lock'); e.preventDefault(); }
        if (e.button === 2) this.block = true;
        this.lock();
      }
      if (id === null) { id = e.pointerId; lx = e.clientX; ly = e.clientY; }
    });
    addEventListener('pointermove', e => {
      if (document.pointerLockElement === canvas) { if (Math.abs(e.movementX) + Math.abs(e.movementY) < 260) { this.look.x += e.movementX; this.look.y += e.movementY; } return; } // Sprung beim Einfangen der Maus verwerfen
      // Ohne Pointer Lock (Touch, eingebettete Seiten) dreht Ziehen die Kamera.
      if (e.pointerId !== id) return;
      this.look.x += (e.clientX - lx) * 1.7; this.look.y += (e.clientY - ly) * 1.7;
      lx = e.clientX; ly = e.clientY;
    });
    addEventListener('mouseup', e => { if (e.button === 2) this.block = false; });
    const end = e => { if (e.pointerId === id) id = null; };
    addEventListener('pointerup', end); addEventListener('pointercancel', end);
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.playing) this.pressed.add('menu');
    });
  }
  lock() {
    if (this.touch || document.pointerLockElement) return;
    try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* nicht erlaubt: Ziehen reicht */ }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  move() {
    const d = c => this.down.has(c);
    let x = this.stick.x + (d('KeyD') || d('ArrowRight') ? 1 : 0) - (d('KeyA') || d('ArrowLeft') ? 1 : 0);
    let y = this.stick.y + (d('KeyW') || d('ArrowUp') ? 1 : 0) - (d('KeyS') || d('ArrowDown') ? 1 : 0);
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y, sprint: d('ShiftLeft') || d('ShiftRight') || Math.hypot(this.stick.x, this.stick.y) > 0.95 };
  }
  hit(a) { return this.pressed.has(a); }
  endFrame() { this.pressed.clear(); this.look.x = this.look.y = 0; }
}
