import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import balance from './config/balance.json';
import assets from './config/assets.json';

const publicDir = fileURLToPath(new URL('../public', import.meta.url));

describe('scaffold baseline', () => {
  it('loads canonical balance config via JSON import', () => {
    expect(balance.version).toBe('2.0');
    expect(balance.items).toHaveLength(16);
    expect(balance.maxBatch).toBe(8);
  });

  it('every asset path in assets.json exists under public/', () => {
    const paths = [...Object.values(assets.maps).map((m) => m.path), assets.toolSheet.path];
    for (const p of paths) {
      expect(existsSync(publicDir + p), p).toBe(true);
    }
  });
});
