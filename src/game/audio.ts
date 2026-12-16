/**
 * Game audio: original synthesized sound effects + a cozy background loop (built by tools/build_audio.py).
 * Uses Phaser's global sound manager so music keeps playing across scene changes.
 * Preferences are saved in localStorage and shared with the React HUD through a tiny listener set.
 */
import Phaser from 'phaser';
import { useSyncExternalStore } from 'react';
import { DEFAULT_PREFS, parsePrefs, type AudioPrefs } from './audioPrefs';

export const SFX = ['dig_shovel', 'dig_pickaxe', 'dig_brush', 'dig_drill', 'tile_break', 'find', 'wrong_tool', 'map_open', 'footstep_a', 'footstep_b'] as const;
export type SfxKey = (typeof SFX)[number];
const MUSIC = 'music_cozy';
const PREFS_KEY = 'relic.audio.v1';

export type { AudioPrefs };

function readPrefs(): AudioPrefs {
  try { return parsePrefs(globalThis.localStorage?.getItem(PREFS_KEY) ?? null); } catch { return { ...DEFAULT_PREFS }; }
}

let prefs = readPrefs();
let manager: Phaser.Sound.BaseSoundManager | null = null;
let music: Phaser.Sound.BaseSound | null = null;
const listeners = new Set<() => void>();

const url = (name: string) => [`${import.meta.env.BASE_URL}assets/audio/${name}.ogg`, `${import.meta.env.BASE_URL}assets/audio/${name}.mp3`];

/** Queue every audio file on a scene's loader (call from BootScene.preload). */
export function preloadAudio(scene: Phaser.Scene) {
  for (const k of SFX) scene.load.audio(k, url(k));
  scene.load.audio(MUSIC, url(MUSIC));
}

/** Start the background loop once. Browsers keep audio locked until the first click/tap; Phaser resumes it then. */
export function startMusic(scene: Phaser.Scene) {
  manager = scene.sound;
  manager.mute = prefs.muted;
  if (music || !scene.cache.audio.exists(MUSIC)) return;
  music = manager.add(MUSIC, { loop: true, volume: prefs.music });
  const play = () => { if (music && !music.isPlaying) music.play(); };
  if (manager.locked) manager.once(Phaser.Sound.Events.UNLOCKED, play); else play();
}

/** Play a one-shot effect with a little pitch variation so repeated digs don't sound robotic. */
export function sfx(key: SfxKey, opts: { volume?: number; vary?: boolean } = {}) {
  if (!manager || prefs.muted || manager.locked || prefs.sfx <= 0) return;
  if (!manager.game.cache.audio.exists(key)) return;
  manager.play(key, { volume: prefs.sfx * (opts.volume ?? 1), detune: opts.vary === false ? 0 : (Math.random() - 0.5) * 200 });
}

export function getAudioPrefs(): AudioPrefs { return prefs; }

export function setAudioPrefs(patch: Partial<AudioPrefs>) {
  prefs = parsePrefs(JSON.stringify({ ...prefs, ...patch }));
  try { globalThis.localStorage?.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* private mode: keep in memory */ }
  if (manager) manager.mute = prefs.muted;
  if (music && 'setVolume' in music) (music as Phaser.Sound.WebAudioSound).setVolume(prefs.music);
  listeners.forEach((l) => l());
}

export const toggleMute = () => setAudioPrefs({ muted: !prefs.muted });

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** React hook for the HUD/Settings controls. */
export const useAudioPrefs = () => useSyncExternalStore(subscribe, getAudioPrefs);
