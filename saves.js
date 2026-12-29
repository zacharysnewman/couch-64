// Backups of the saves. A code on the game's screen opens this page on a phone, which gets a copy of the saves at once, straight from
// browser to browser (pair.js), and can put any of its copies back.
const Saves = (() => {
  const BIN = 'sm64_save_file.bin', FILES = [BIN, 'sm64config.txt'], MOST = 30, KIND = 'super-couch-64-saves';
  const FILE = 56, BLOCK = 512; // sizeof(struct SaveFile), and all the saves of one world. See save_file.h

  const filled = (d, at) => d[at + 52] === 0x44 && d[at + 53] === 0x41 && !!(d[at + 11] & 1); // signed by the game, and played
  const bits = byte => { let n = 0; for (let b = byte & 0x7f; b; b >>= 1) n += b & 1; return n; };
  // Is this a save file of the game?
  function good(files) {
    const d = files?.[BIN];
    if (!(d instanceof Uint8Array) || (d.length !== BLOCK && d.length !== 2 * BLOCK)) return false;
    return FILES.every(n => files[n] === undefined || (files[n] instanceof Uint8Array && files[n].length < 65536)) && stars(files).length > 0;
  }
  // The stars of every file that has been played, of both castles and with hard mode: [['A', 12], ...]
  function stars(files) {
    const d = files?.[BIN], all = [];
    for (let k = 0; d && k < 4; k++) {
      let n = 0, played = false;
      for (let world = 0; world < d.length; world += BLOCK) for (let hard = 0; hard < 2; hard++) {
        const at = world + (k * 2 + hard) * FILE;
        if (!filled(d, at)) continue;
        played = true;
        n += bits(d[at + 8]);
        for (let c = 0; c < 25; c++) n += bits(d[at + 12 + c]);
      }
      if (played) all.push(['ABCD'[k], n]);
    }
    return all;
  }
  const describe = files => stars(files).map(([name, n]) => `file ${name} with ${n} ${n === 1 ? 'star' : 'stars'}`).join(', ');
  const when = at => new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const same = (a, b) => !!a?.[BIN] && !!b?.[BIN] && a[BIN].length === b[BIN].length && a[BIN].every((v, i) => v === b[BIN][i]);

  function pack(files) {
    const out = {};
    for (const n of FILES) if (files[n]) out[n] = btoa(Array.from(files[n], b => String.fromCharCode(b)).join(''));
    return out;
  }
  function unpack(packed) {
    const out = {};
    for (const n of FILES) if (typeof packed?.[n] === 'string') out[n] = Uint8Array.from(atob(packed[n]), c => c.charCodeAt(0));
    return out;
  }
  const toFile = backup => JSON.stringify({ kind: KIND, at: backup.at, saves: pack(backup.files) });
  function fromFile(text) {
    let data;
    try { data = JSON.parse(text); data = data.kind === KIND && { at: +data.at || Date.now(), files: unpack(data.saves) }; } catch { return null; }
    return data && good(data.files) ? data : null;
  }
  // The list with one more, the newest first. Whatever it has already does not come twice
  function add(list, backup) {
    if (!good(backup.files) || list.some(b => same(b.files, backup.files))) return list;
    return [backup, ...list].sort((a, b) => b.at - a.at).slice(0, MOST);
  }

  return { FILES, good, stars, describe, when, pack, unpack, toFile, fromFile, add };
})();
if (typeof module !== 'undefined') module.exports = Saves; // tests/couch/saves.js
