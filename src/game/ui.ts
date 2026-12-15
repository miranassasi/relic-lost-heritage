/** Small Phaser drawing helpers shared by scenes. Warm earth palette to match the map art. */
import Phaser from 'phaser';

export const C = {
  parchment: 0xf3e3c3, parchmentDark: 0xe2cc9f, wood: 0x3b2716, woodLight: 0x5a3a1e,
  border: 0x8a5a2b, accent: 0xc0582b, gold: 0xe2a63b, green: 0x5a7d3a, ink: '#2b1d12', cream: '#f3e3c3',
};
export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

export function text(scene: Phaser.Scene, x: number, y: number, s: string, size = 22, color = C.ink, style: Phaser.Types.GameObjects.Text.TextStyle = {}) {
  return scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, ...style });
}

export function button(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, w = 220, h = 52, fill = C.accent) {
  const c = scene.add.container(x, y);
  const bg = scene.add.rectangle(0, 0, w, h, fill).setStrokeStyle(3, C.wood);
  const shadow = scene.add.rectangle(4, 5, w, h, 0x000000, 0.35);
  const t = text(scene, 0, 0, label, 22, C.cream).setOrigin(0.5);
  c.add([shadow, bg, t]);
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true })
    .on('pointerover', () => bg.setFillStyle(Phaser.Display.Color.IntegerToColor(fill).brighten(12).color))
    .on('pointerout', () => bg.setFillStyle(fill))
    .on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => { ev.stopPropagation(); onClick(); });
  return c;
}

/** Explorer sheet: 4x4 frames, rows = down, left, right, up; 4 walk frames each (col 1 = standing). */
export const EXPLORER = {
  path: '/assets/characters/explorer-sheet.png', frameW: 224, frameH: 336, baselinePad: 4,
  dirs: ['down', 'left', 'right', 'up'] as const, idleCol: 1, scale: 0.3,
};
export type Facing = (typeof EXPLORER.dirs)[number];
export const idleFrame = (dir: Facing) => EXPLORER.dirs.indexOf(dir) * 4 + EXPLORER.idleCol;

/** Frame index in the 5x4 tool sheet: rows pickaxe, drill, shovel, brush (== ToolId), cols T1..T5. */
export const toolFrame = (toolId: number, tier: number) => toolId * 5 + Math.max(0, Math.min(4, tier - 1));
