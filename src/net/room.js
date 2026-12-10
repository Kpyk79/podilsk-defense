// A two-player room over Supabase Realtime broadcast (the Phoenix websocket protocol, spoken directly: a join,
// a heartbeat, broadcast messages). Nothing is stored on the server; the room lives while both pages are open.
import { BACKEND } from './leaderboard.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no look-alikes (0/O, 1/I)
export const newCode = () => Array.from({ length: 5 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
export const cleanCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

/**
 * Join room `code`. on(event, payload) gets every message the other player sends.
 * Returns { send(event, payload), close(), ready: Promise } — ready settles once the server confirms the join.
 */
export function joinRoom(code, on, { onClose = () => {}, backend = BACKEND } = {}) {
  const host = new URL(backend.url).host;
  const ws = new WebSocket(`wss://${host}/realtime/v1/websocket?apikey=${encodeURIComponent(backend.key)}&vsn=1.0.0`);
  const topic = `realtime:podilsk-pvp-${cleanCode(code)}`;
  let ref = 0, beat = 0, closed = false;
  const raw = (msg) => { if (ws.readyState === 1) ws.send(JSON.stringify({ ...msg, ref: String(++ref) })); };
  const ready = new Promise((resolve, reject) => {
    ws.onopen = () => {
      raw({ topic, event: 'phx_join', payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } } });
      beat = setInterval(() => raw({ topic: 'phoenix', event: 'heartbeat', payload: {} }), 25000);
    };
    ws.onmessage = (m) => {
      let d;
      try { d = JSON.parse(m.data); } catch { return; }
      if (d.topic !== topic) return;
      if (d.event === 'phx_reply' && d.ref === '1') return d.payload?.status === 'ok' ? resolve() : reject(new Error('Сервер не пустив у кімнату'));
      if (d.event === 'broadcast' && d.payload?.event) on(d.payload.event, d.payload.payload ?? {});
    };
    ws.onerror = () => reject(new Error('Немає зв’язку з сервером'));
    ws.onclose = () => { clearInterval(beat); reject(new Error('Немає зв’язку з сервером')); if (!closed) onClose(); };
  });
  return {
    ready,
    send: (event, payload = {}) => raw({ topic, event: 'broadcast', payload: { type: 'broadcast', event, payload } }),
    close() { closed = true; clearInterval(beat); ws.close(); },
  };
}
