// Sends the ROM from a phone or computer to the screen that runs the game, straight from one browser to
// the other over WebRTC. The public PeerJS server introduces the two, and never sees the ROM. Before
// anything is sent, both prove that they know the code in the QR code, tied to this very connection.
const Pair = (() => {
  const OPTIONS = { config: { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] } };
  const LETTERS = 'abcdefghjkmnpqrstuvwxyz'; // no lookalikes
  const ROM_SHA1 = '9bef1128717f958171a4afac3ed78ee2bb4e86ce';
  const ROM_SIZE = 8 << 20, CHUNK = 16 << 10;
  const NOBODY = 'No game is waiting with that code. Is its page still open?';
  const UNREACHABLE = 'The devices cannot reach each other. Put both on the same Wi-Fi.';

  const supported = () => !!(window.RTCPeerConnection && window.WebSocket && window.crypto?.subtle);
  const hex = data => [...new Uint8Array(data)].map(b => b.toString(16).padStart(2, '0')).join('');
  const isRom = async data => data.length === ROM_SIZE && hex(await crypto.subtle.digest('SHA-1', data)) === ROM_SHA1;
  const tidy = code => code.toLowerCase().replace(/[^a-z]/g, '');

  function newCode() { // 16 letters, over 70 bits
    let code = '';
    while (code.length < 16) {
      const [byte] = crypto.getRandomValues(new Uint8Array(1));
      if (byte < 253) code += LETTERS[byte % 23]; // 253 is 11 * 23, so every letter is as likely
    }
    return code;
  }

  // The server learns the address. The key cannot be worked out from it
  async function secrets(code) {
    const text = new TextEncoder();
    const base = await crypto.subtle.importKey('raw', text.encode(tidy(code)), 'HKDF', false, ['deriveBits', 'deriveKey']);
    const use = info => ({ name: 'HKDF', hash: 'SHA-256', salt: text.encode('couch-pair-1'), info: text.encode(info) });
    return {
      address: 'couch-' + hex(await crypto.subtle.deriveBits(use('address'), base, 128)),
      key: await crypto.subtle.deriveKey(use('proof'), base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign', 'verify']),
    };
  }

  // What each side signs: who it is, and the certificates of both ends as it sees them. Someone in
  // between would have other certificates, and the proofs would not match
  function claim(conn, role, isSender) {
    const print = d => d.sdp.match(/a=fingerprint:\S+ ([0-9A-F:]+)/i)[1].toUpperCase();
    const pc = conn.peerConnection, mine = print(pc.localDescription), theirs = print(pc.remoteDescription);
    return new TextEncoder().encode([role, ...(isSender ? [mine, theirs] : [theirs, mine])].join('|'));
  }
  const prove = async (key, conn, isSender) =>
    'proof ' + hex(await crypto.subtle.sign('HMAC', key, claim(conn, isSender ? 'sender' : 'screen', isSender)));
  async function proven(key, conn, isSender, message) { // is the other side's proof right?
    const bytes = new Uint8Array((String(message).match(/^proof ([0-9a-f]{64})$/)?.[1].match(/../g) ?? []).map(x => parseInt(x, 16)));
    return crypto.subtle.verify('HMAC', key, bytes, claim(conn, isSender ? 'screen' : 'sender', isSender));
  }

  // Waits for a ROM. onRom gets the bytes, onStatus a line to show. Returns a function that stops it
  function receive(code, onRom, onStatus) {
    let stopped = false, peer = null;
    const stop = () => { stopped = true; peer?.destroy(); };

    function take(conn, key) {
      const rom = new Uint8Array(ROM_SIZE);
      let at = 0, trusted = false;
      const read = async data => {
        if (stopped) return;
        if (!trusted) {
          trusted = await proven(key, conn, false, data);
          return trusted ? conn.send(await prove(key, conn, false)) : conn.close();
        }
        if (!(data instanceof ArrayBuffer) || at + data.byteLength > ROM_SIZE) return conn.close();
        rom.set(new Uint8Array(data), at);
        at += data.byteLength;
        onStatus(`Receiving the ROM: ${Math.floor(at / ROM_SIZE * 100)}%`);
        if (at < ROM_SIZE) return;
        const good = await isRom(rom);
        conn.send(good ? 'ok' : 'bad');
        if (!good) return onStatus('That is not the right ROM. Scan the code to try again.');
        onRom(rom);
        setTimeout(stop, 2000); // lets the answer out first
      };
      let queue = Promise.resolve(); // one at a time, in order
      conn.on('data', data => { queue = queue.then(() => read(data)).catch(e => { console.warn(e); conn.close(); }); });
      conn.on('close', () => { if (!stopped && trusted && at < ROM_SIZE) onStatus('The other device went away. Scan the code to try again.'); });
    }

    (async () => {
      const { address, key } = await secrets(code);
      const join = () => {
        if (stopped) return;
        peer = new Peer(address, OPTIONS);
        peer.on('open', () => onStatus('Waiting for the ROM…'));
        peer.on('connection', conn => take(conn, key));
        peer.on('disconnected', () => { if (!stopped && !peer.destroyed) setTimeout(() => !stopped && !peer.destroyed && peer.reconnect(), 2000); });
        peer.on('error', e => {
          if (stopped || e.type === 'webrtc') return;
          onStatus('The connection service cannot be reached. Trying again…');
          peer.destroy();
          setTimeout(join, 5000);
        });
      };
      join();
    })();
    return stop;
  }

  // Sends the ROM to the screen that shows the code. Resolves when it has arrived whole
  async function send(code, rom, onStatus) {
    const { address, key } = await secrets(code);
    const peer = new Peer(OPTIONS);
    let late;
    try {
      await new Promise((resolve, reject) => {
        const fail = text => reject(new Error(text));
        const wait = (seconds, text) => { clearTimeout(late); late = setTimeout(() => fail(text), seconds * 1000); };
        onStatus('Connecting…');
        wait(15, 'The connection service cannot be reached. Try again.');
        peer.on('error', e => fail(e.type === 'peer-unavailable' ? NOBODY : e.type === 'webrtc' ? UNREACHABLE
          : 'The connection service cannot be reached. Try again.'));
        peer.on('open', () => {
          wait(25, UNREACHABLE);
          const conn = peer.connect(address, { serialization: 'raw', reliable: true });
          let trusted = false;
          conn.on('open', async () => { conn.send(await prove(key, conn, true)); });
          conn.on('data', async message => {
            if (trusted) return message === 'ok' ? resolve() : fail('The ROM arrived damaged. Try again.');
            if (!await proven(key, conn, true, message)) return fail('The other device does not have the same code.');
            trusted = true;
            const channel = conn.dataChannel;
            channel.bufferedAmountLowThreshold = 256 << 10;
            for (let at = 0; at < rom.length; at += CHUNK) {
              if (channel.bufferedAmount > 1 << 20) {
                wait(30, 'The connection got stuck. Try again.');
                await new Promise(next => { channel.onbufferedamountlow = next; });
              }
              if (channel.readyState !== 'open') return;
              channel.send(rom.subarray(at, at + CHUNK));
              onStatus(`Sending: ${Math.floor(Math.min(at + CHUNK, rom.length) / rom.length * 100)}%`);
            }
            wait(30, 'The game did not confirm the ROM. Try again.');
          });
          conn.on('close', () => fail('The connection was lost. Try again.'));
          conn.on('error', () => fail(UNREACHABLE));
        });
      });
    } finally {
      clearTimeout(late);
      peer.destroy();
    }
  }

  function draw(canvas, text) {
    const qr = qrcode(0, 'M'), quiet = 4;
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount(), cell = Math.max(4, Math.floor(320 / (n + quiet * 2)));
    canvas.width = canvas.height = (n + quiet * 2) * cell;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) ctx.fillRect((x + quiet) * cell, (y + quiet) * cell, cell, cell);
  }

  return { supported, newCode, tidy, isRom, receive, send, draw };
})();
