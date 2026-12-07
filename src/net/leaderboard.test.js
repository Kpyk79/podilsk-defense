import { describe, it, expect, vi } from 'vitest';
import { cleanName, enabled, submitScore, topScores } from './leaderboard.js';

const B = { url: 'https://x.supabase.co', key: 'sb_publishable_test' };

describe('leaderboard client', () => {
  it('cleans names like the server does', () => {
    expect(cleanName('  Олег  ')).toBe('Олег');
    expect(cleanName('a\u0007b')).toBe('ab');
    expect(cleanName('   ')).toBeNull();
    expect(cleanName('x'.repeat(30))).toHaveLength(20);
  });
  it('is off without a backend', () => {
    expect(enabled({ url: '', key: '' })).toBe(false);
    expect(enabled(B)).toBe(true);
  });
  it('calls the submit function and the table over REST', async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => [] }));
    vi.stubGlobal('fetch', fetch);
    await submitScore({ run: 'r1', name: 'Оля', score: 10, wave: 2, kills: 3 }, B);
    await topScores(5, B);
    expect(fetch.mock.calls[0][0]).toBe('https://x.supabase.co/rest/v1/rpc/submit_score');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ p_run: 'r1', p_name: 'Оля', p_score: 10, p_wave: 2, p_kills: 3 });
    expect(fetch.mock.calls[1][0]).toContain('order=score.desc');
    expect(fetch.mock.calls[0][1].headers.apikey).toBe(B.key);
    vi.unstubAllGlobals();
  });
});
