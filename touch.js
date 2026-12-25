// On-screen controls for phones and tablets without a controller. They act as one more Xbox controller in the
// browser's own list, so the game needs no special case for them.
const Touch = (() => {
  const SLOT = 15; // far behind any real controller
  const REACH = 50; // how far the stick moves, in pixels
  const HOLD = 80; // a quick tap lasts at least this long, so that the game sees it (ms)
  // name: [text, button in the standard layout] or [text, axis, direction]
  const KEYS = {
    a: ['Jump', 0], b: ['Hit', 2], z: ['Crouch', 6], r: ['Camera', 7], y: ['Hat', 3], start: ['Pause', 9],
    cu: ['▲', 3, -1], cd: ['▼', 3, 1], cl: ['◀', 2, -1], cr: ['▶', 2, 1],
  };
  const real = navigator.getGamepads.bind(navigator);
  const pad = {
    id: 'Touch screen (STANDARD GAMEPAD Vendor: 045e Product: 02fd)', index: SLOT, mapping: 'standard', connected: false,
    timestamp: 1, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
  };
  const fingers = new Map(); // pointer -> a stick or the key under it
  const crouching = new Set(); // pointers that touched Z. It stays down until they lift, so Z to A is a long jump or a backflip
  const since = {}, keys = {};
  let hat = false; // the key for the magic hat comes with it
  let orbit = false; // the second stick, which takes the place of the C keys
  let root = null;
  const sticks = { stick: { axis: 0 }, look: { axis: 2 } }; // each with its base, knob and centre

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
  function push(which, x, y) {
    const far = Math.max(1, Math.hypot(x, y) / REACH), { axis, knob } = sticks[which];
    pad.axes[axis] = x / far / REACH;
    pad.axes[axis + 1] = y / far / REACH;
    pad.timestamp = performance.now();
    knob.style.transform = `translate(${x / far}px, ${y / far}px)`;
  }
  function letGo() {
    fingers.clear();
    crouching.clear();
    if (root) { endStick('stick'); endStick('look'); for (const name in KEYS) { since[name] = 0; set(name, false); } }
  }
  function endStick(which) { sticks[which].centre = null; sticks[which].base.style.translate = ''; push(which, 0, 0); }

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
    const which = x > area.x + area.width / 2 ? 'look' : 'stick', at = sticks[which];
    if (at.centre || (which === 'look' && !orbit)) { fingers.set(e.pointerId, null); return; }
    // The stick starts wherever the thumb lands
    const r = at.base.getBoundingClientRect();
    at.centre = [x, y];
    at.base.style.translate = `${x - r.x - r.width / 2}px ${y - r.y - r.height / 2}px`;
    fingers.set(e.pointerId, which);
  }
  function move(e) {
    if (!fingers.has(e.pointerId)) return;
    const name = fingers.get(e.pointerId), at = sticks[name];
    if (at) { if (at.centre) push(name, e.clientX - at.centre[0], e.clientY - at.centre[1]); return; }
    fingers.set(e.pointerId, keyAt(e.clientX, e.clientY)); // a thumb can slide from one key to the next
    update();
  }
  function up(e) {
    const name = fingers.get(e.pointerId);
    if (sticks[name]) endStick(name);
    fingers.delete(e.pointerId);
    crouching.delete(e.pointerId);
    update();
  }

  function say(name) {
    const text = KEYS[name][0];
    keys[name].textContent = text + (KEYS[name][2] ? '\ufe0e' : ''); // plain arrows, not emoji
    keys[name].classList.toggle('long', text.length > 4);
    keys[name].classList.toggle('idle', !text);
  }
  function layout() {
    if (!root) return;
    keys.y.hidden = !hat;
    for (const name of ['cu', 'cd', 'cl', 'cr']) keys[name].hidden = orbit;
    sticks.look.base.hidden = !orbit;
  }

  function build() {
    root = document.createElement('div');
    root.id = 'touch';
    root.setAttribute('aria-hidden', 'true');
    for (const name in sticks) {
      const base = sticks[name].base = root.appendChild(document.createElement('div'));
      base.id = name;
      base.className = 'stick';
      sticks[name].knob = base.appendChild(document.createElement('i'));
    }
    for (const name in KEYS) {
      const key = keys[name] = root.appendChild(document.createElement('b'));
      key.className = 'key key-' + name;
      say(name);
    }
    root.addEventListener('pointerdown', down);
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', up);
    // No zooming, scrolling, selecting or menus from a long press
    for (const type of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart']) root.addEventListener(type, e => e.preventDefault(), { passive: false });
    layout();
    document.addEventListener('visibilitychange', letGo);
    document.body.append(root);
  }

  return {
    showHat(on) { hat = on; layout(); },
    // The game says what a key does at the moment
    word(name, text) { KEYS[name][0] = text; if (root) say(name); },
    get on() { return pad.connected; },
    showLook(on) { letGo(); orbit = on; layout(); },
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
