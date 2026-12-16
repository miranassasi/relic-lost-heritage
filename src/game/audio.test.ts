import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, parsePrefs } from './audioPrefs';

describe('audio prefs', () => {
  it('uses defaults when nothing is saved', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
  });
  it('falls back to defaults for corrupt saves', () => {
    expect(parsePrefs('{not json')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('42')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('null')).toEqual(DEFAULT_PREFS);
  });
  it('keeps valid values and clamps volumes to 0..1', () => {
    expect(parsePrefs(JSON.stringify({ muted: true, music: 2, sfx: -1 }))).toEqual({ muted: true, music: 1, sfx: 0 });
    expect(parsePrefs(JSON.stringify({ music: 0.2 }))).toEqual({ ...DEFAULT_PREFS, music: 0.2 });
    expect(parsePrefs(JSON.stringify({ muted: 'yes', sfx: 'loud' }))).toEqual(DEFAULT_PREFS);
  });
});
