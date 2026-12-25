// On-screen controls for phones and tablets without a controller. They act as one more Xbox controller in the
// browser's own list, so the game needs no special case for them.
const Touch = (() => {
  const SLOT = 15; // far behind any real controller
  const REACH = 50; // how far the stick moves, in pixels
  const HOLD = 80; // a quick tap lasts at least this long, so that the game sees it (ms)
  // name: [text, button in the standard layout] or [text, axis, direction]
  const KEYS = {
    a: ['A', 0], b: ['B', 2], z: ['Z', 6], r: ['R', 7], y: ['Hat', 3], start: ['Start', 9],
    cu: ['▲', 3, -1], cd: ['▼', 3, 1], cl: ['◀', 2, -1], cr: ['▶', 2, 1],
  };
  const real = navigator.getGamepads.bind(navigator);
  const pad = {
    id: 'Touch screen (STANDARD GAMEPAD Vendor: 045e Product: 02fd)', index: SLOT, mapping: 'standard', connected: false,
    timestamp: 1, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
  };
  const fingers = new Map(); // pointer -> 'stick' or the key under it
  const crouching = new Set(); // pointers that touched Z. It stays down until they lift, so Z to A is a long jump or a backflip
  const since = {}, keys = {};
  let hat = false; // the key for the magic hat comes with it
  let root = null, base, knob, centre = null;

  // Some phones list other hardware, such as a fingerprint reader, as a controller
  const usable = p => p && p.connected && p.axes.length >= 2 && p.buttons.length >= 8;
  const anyReal = () => [...real()].some(usable);

  function connect(on) {
    if (pad.connected === on) return;
    if (!on) letGo();
    pad.connected = on;
    pad.timestamp = performance.now();
    document.body.classList.toggle('touch', on);
    dispatchEvent(Object.assign(new Event(on ? 'gamepadconnected' : 'gamepaddisconnected'), { gamepad: pad }));
  }

  function set(name, down) {
    const [, at, way] = KEYS[name];
    if (way) {
      if (down) pad.axes[at] = way; else if (pad.axes[at] === way) pad.axes[at] = 0;
    } else { Object.assign(pad.buttons[at], { pressed: down, touched: down, value: +down }); }
    keys[name].classList.toggle('down', down);
    pad.timestamp = performance.now();
  }
  function update() {
    const now = performance.now(), held = new Set(fingers.values());
    for (const [id, name] of fingers) if (name === 'z') crouching.add(id);
    if (crouching.size) held.add('z');
    for (const name in KEYS) {
      if (held.has(name)) {
        if (!since[name]) { since[name] = now; set(name, true); }
      } else if (since[name]) {
        const left = since[name] + HOLD - now;
        if (left > 0) setTimeout(update, left + 1); else { since[name] = 0; set(name, false); }
      }
    }
  }
  function stick(x, y) {
    const far = Math.max(1, Math.hypot(x, y) / REACH);
    pad.axes[0] = x / far / REACH;
    pad.axes[1] = y / far / REACH;
    pad.timestamp = performance.now();
    knob.style.transform = `translate(${x / far}px, ${y / far}px)`;
  }
  function letGo() {
    fingers.clear();
    crouching.clear();
    if (root) { endStick(); for (const name in KEYS) { since[name] = 0; set(name, false); } }
  }
  function endStick() { centre = null; base.style.translate = ''; stick(0, 0); }

  // The nearest key, with some room around it. Fingers are not exact
  function keyAt(x, y) {
    let best = null, least = 16;
    for (const name in keys) {
      if (keys[name].hidden) continue;
      const r = keys[name].getBoundingClientRect();
      const d = Math.hypot(x - r.x - r.width / 2, y - r.y - r.height / 2) - r.width / 2;
      if (d < least) { least = d; best = name; }
    }
    return best;
  }
  function down(e) {
    e.preventDefault();
    const { clientX: x, clientY: y } = e, name = keyAt(x, y);
    if (name) { fingers.set(e.pointerId, name); return update(); }
    const area = root.getBoundingClientRect();
    if (x > area.x + area.width / 2 || centre) { fingers.set(e.pointerId, null); return; }
    // The stick starts wherever the thumb lands
    const r = base.getBoundingClientRect();
    centre = [x, y];
    base.style.translate = `${x - r.x - r.width / 2}px ${y - r.y - r.height / 2}px`;
    fingers.set(e.pointerId, 'stick');
  }
  function move(e) {
    if (!fingers.has(e.pointerId)) return;
    if (fingers.get(e.pointerId) === 'stick') return stick(e.clientX - centre[0], e.clientY - centre[1]);
    fingers.set(e.pointerId, keyAt(e.clientX, e.clientY)); // a thumb can slide from one key to the next
    update();
  }
  function up(e) {
    if (fingers.get(e.pointerId) === 'stick') endStick();
    fingers.delete(e.pointerId);
    crouching.delete(e.pointerId);
    update();
  }

  function build() {
    root = document.createElement('div');
    root.id = 'touch';
    root.setAttribute('aria-hidden', 'true');
    base = root.appendChild(document.createElement('div'));
    base.id = 'stick';
    knob = base.appendChild(document.createElement('i'));
    for (const name in KEYS) {
      const key = keys[name] = root.appendChild(document.createElement('b'));
      key.className = 'key key-' + name;
      key.textContent = KEYS[name][0] + (KEYS[name][2] ? '\ufe0e' : ''); // plain arrows, not emoji
    }
    root.addEventListener('pointerdown', down);
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', up);
    // No zooming, scrolling, selecting or menus from a long press
    for (const type of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart']) root.addEventListener(type, e => e.preventDefault(), { passive: false });
    keys.y.hidden = !hat;
    document.addEventListener('visibilitychange', letGo);
    document.body.append(root);
  }

  return {
    showHat(on) { hat = on; if (root) keys.y.hidden = !on; },
    // Shows the controls whenever there is no real controller. Call it before the game starts
    start() {
      if (root) return;
      build();
      navigator.getGamepads = () => {
        const all = [...real()];
        if (pad.connected) all[SLOT] = pad;
        return all;
      };
      // These come before the game's own listeners, so player 1 goes straight from one to the other
      addEventListener('gamepadconnected', e => { if (e.gamepad !== pad && usable(e.gamepad)) connect(false); });
      addEventListener('gamepaddisconnected', e => {
        if (e.gamepad !== pad && ![...real()].some(p => usable(p) && p.index !== e.gamepad.index)) connect(true);
      });
      if (!anyReal()) connect(true);
    },
  };
})();
