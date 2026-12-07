// Arcade leaderboard on Supabase (supabase/leaderboard.sql), spoken to with plain fetch over its REST API.
// The URL and the publishable key are public by design: the table is read-only and writes go through a
// function that checks the numbers.
export const BACKEND = {
  url: 'https://ormzckbfawfokkbmnpnn.supabase.co', // empty: the leaderboard is hidden
  key: 'sb_publishable_1uw8FwkPwYpC2bVFkHDtUQ_Q7gvAuEh', // publishable (public) key
};
export const NAME_KEY = 'podilsk-nick';
// why the server refused a result (supabase/leaderboard.sql), in the player's words
const REASON = {
  'bad run': 'цю гру вже надіслано або вона почалась без зв’язку з сервером',
  'too fast': 'гра тривала надто мало для стількох хвиль',
  'too many': 'забагато спроб під цим ніком, спробуй за 10 хвилин',
  'bad name': 'нік має бути від 1 до 20 символів',
};

export const enabled = (b = BACKEND) => !!(b.url && b.key);
const headers = (b) => ({ apikey: b.key, 'Content-Type': 'application/json' }); // a publishable key goes in apikey only

/** Name as the server will accept it: trimmed, no control characters, 1..20 characters, or null. */
export function cleanName(s) {
  const n = String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20);
  return n || null;
}

async function call(path, init, b) {
  const res = await fetch(`${b.url}/rest/v1/${path}`, { ...init, headers: headers(b), signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(res.status === 400 ? REASON[(await res.json().catch(() => ({}))).message] ?? 'Результат не прийнято' : `Сервер відповів ${res.status}`);
  return res.json();
}

/** Top `limit` results, best first: [{ id, name, score, wave }]. */
export const topScores = (limit = 20, b = BACKEND) =>
  call(`scores?select=id,name,score,wave&order=score.desc,created_at.asc&limit=${limit}`, { method: 'GET' }, b);

/** A ticket for one arcade run, taken when it starts; the run's result is sent with it. */
export const startRun = (b = BACKEND) => call('rpc/start_run', { method: 'POST', body: '{}' }, b);

/** Sends one arcade result with its run ticket; returns its id. */
export const submitScore = ({ run, name, score, wave, kills }, b = BACKEND) =>
  call('rpc/submit_score', { method: 'POST', body: JSON.stringify({ p_run: run, p_name: name, p_score: score, p_wave: wave, p_kills: kills }) }, b);

/** Place of a score among everyone's (1 = best). */
export async function placeOf(score, b = BACKEND) {
  const res = await fetch(`${b.url}/rest/v1/scores?select=id&score=gt.${Math.round(score)}`, { method: 'HEAD', headers: { ...headers(b), Prefer: 'count=exact' }, signal: AbortSignal.timeout(8000) });
  const total = Number(res.headers.get('content-range')?.split('/')[1]);
  return Number.isFinite(total) ? total + 1 : null;
}
