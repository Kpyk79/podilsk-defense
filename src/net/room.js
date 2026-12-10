// A two-player room over Supabase Realtime broadcast (the Phoenix websocket protocol, spoken directly: a join,
// a heartbeat, broadcast messages). Nothing is stored on the server; the room lives while both pages are open.
// Phones drop the socket when the browser goes to the background (sharing the link through a messenger, a locked
// screen), so the room joins again by itself and tells the caller (onJoin) to bring the other side up to date.
import { BACKEND } from './leaderboard.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no look-alikes (0/O, 1/I)
export const newCode = () => Array.from({ length: 5 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
export const cleanCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

/**
 * Join room `code`. on(event, payload) gets every message the other player sends; onJoin() runs after every
 * (re)join; onDrop() when the link is lost (it is retried). Returns { send, close, ready } — ready settles on the
 * first join (or fails if the server cannot be reached at all).
 */
export function joinRoom(code, on, { onJoin = () => {}, onDrop = () => {}, backend = BACKEND } = {}) {
  const host = new URL(backend.url).host;
  const topic = `realtime:podilsk-pvp-${cleanCode(code)}`;
  let ws = null, ref = 0, beat = 0, retry = 0, closed = false, joined = false, first;
  const ready = new Promise((resolve, reject) => { first = { resolve, reject }; });
  const raw = (msg) => { if (ws?.readyState !== 1) return false; ws.send(JSON.stringify({ ...msg, ref: String(++ref) })); return true; };

  function connect() {
    clearTimeout(retry);
    if (closed || (ws && ws.readyState <= 1)) return;
    joined = false;
    const sock = new WebSocket(`wss://${host}/realtime/v1/websocket?apikey=${encodeURIComponent(backend.key)}&vsn=1.0.0`);
    ws = sock;
    let joinRef = '';
    sock.onopen = () => {
      raw({ topic, event: 'phx_join', payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } } });
      joinRef = String(ref);
      clearInterval(beat);
      beat = setInterval(() => raw({ topic: 'phoenix', event: 'heartbeat', payload: {} }), 20000);
    };
    sock.onmessage = (m) => {
      let d;
      try { d = JSON.parse(m.data); } catch { return; }
      if (d.topic !== topic) return;
      if (d.event === 'phx_reply' && d.ref === joinRef) {
        if (d.payload?.status !== 'ok') return first.reject(new Error('Сервер не пустив у кімнату'));
        joined = true;
        first.resolve();
        onJoin();
        return;
      }
      if (d.event === 'phx_error' || d.event === 'phx_close') return sock.close(); // the channel is gone: rejoin
      if (d.event === 'broadcast' && d.payload?.event) on(d.payload.event, d.payload.payload ?? {});
    };
    sock.onclose = () => {
      clearInterval(beat);
      if (ws !== sock || closed) return;
      if (joined) onDrop();
      joined = false;
      retry = setTimeout(connect, 1500); // try again until the page is closed
    };
    sock.onerror = () => { if (!joined) first.reject(new Error('Немає зв’язку з сервером')); };
  }
  // back from the background: the socket may be gone without a close event yet
  const wake = () => { if (document.visibilityState === 'visible' && (!ws || ws.readyState > 1)) connect(); };
  document.addEventListener('visibilitychange', wake);
  addEventListener('online', wake);
  connect();

  return {
    ready,
    get joined() { return joined; },
    send: (event, payload = {}) => joined && raw({ topic, event: 'broadcast', payload: { type: 'broadcast', event, payload } }),
    close() {
      closed = true;
      clearTimeout(retry);
      clearInterval(beat);
      document.removeEventListener('visibilitychange', wake);
      removeEventListener('online', wake);
      ws?.close();
    },
  };
}
