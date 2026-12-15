/** Display names/icons. In-game objects are fictional collectibles, not real antiquities. */
import { item, type Rarity } from './config';

const NAMES: Record<string, [string, string]> = {
  soil: ['Soil', '🟫'], stone: ['Stone', '🪨'], clay: ['Clay', '🧱'], iron: ['Iron Ore', '🔩'],
  ancient_coin: ['Ancient Coin', '🪙'], fossil_fragment: ['Fossil Fragment', '🦴'], dinosaur_tooth: ['Dinosaur Tooth', '🦷'],
  ancient_pottery: ['Ancient Pottery', '🏺'], crystal: ['Crystal', '💎'], dinosaur_skull: ['Dinosaur Skull', '💀'],
  golden_ornament: ['Golden Ornament', '📿'], relic_core: ['Relic Core', '🔮'], royal_artifact: ['Royal Artifact', '👑'],
  mysterious_letter: ['Mysterious Letter', '✉️'], fossil_certificate: ['Fossil Certificate', '📜'], heritage_seal: ['Heritage Seal', '🏵️'],
};

export function itemName(id: number): string { return NAMES[item(id).key]?.[0] ?? item(id).key; }
export function itemIcon(id: number): string { return NAMES[item(id).key]?.[1] ?? '❔'; }

export const RARITY_COLORS: Record<Rarity, string> = {
  common: '#9c8f7a', uncommon: '#5f9a4a', rare: '#3f7fbf', epic: '#9a4fc0', legendary: '#e0a526', quest: '#c0582b',
};
