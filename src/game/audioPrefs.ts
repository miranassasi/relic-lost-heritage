/** Audio preference parsing (no Phaser import, so it is unit-testable in Node). */
export interface AudioPrefs { muted: boolean; music: number; sfx: number }
export const DEFAULT_PREFS: AudioPrefs = { muted: false, music: 0.45, sfx: 0.8 };

const clamp01 = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);

/** Parse saved prefs; anything missing or corrupt falls back to defaults. */
export function parsePrefs(raw: string | null): AudioPrefs {
  if (!raw) return { ...DEFAULT_PREFS };
  try {
    const o = JSON.parse(raw) as Partial<AudioPrefs> | null;
    if (!o || typeof o !== 'object') return { ...DEFAULT_PREFS };
    return {
      muted: typeof o.muted === 'boolean' ? o.muted : DEFAULT_PREFS.muted,
      music: clamp01(o.music, DEFAULT_PREFS.music),
      sfx: clamp01(o.sfx, DEFAULT_PREFS.sfx),
    };
  } catch { return { ...DEFAULT_PREFS }; }
}
