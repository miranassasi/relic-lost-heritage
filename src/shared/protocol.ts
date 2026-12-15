/** Integration boundary. Both branches use this file unchanged until an agreed revision. */
export type CityId = 1 | 2 | 3;
export type ToolId = 0 | 1 | 2 | 3; // pickaxe, drill, shovel, brush
export type TileId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Mode = 'local' | 'chain';
export type ToolLevels = [number, number, number, number]; // 0 = locked
export interface PlayerSnapshot {
  registered: boolean;
  tutorialDone: boolean;
  coins: number;
  xp: number;
  unlockedCity: 0 | CityId;
  finished: boolean;
  toolLevels: ToolLevels;
  inventory: number[]; // length 17, index 0 unused
  discovered: number[][]; // 3 rows, each length 17, by city then item ID
  mined: number[]; // length 3
  achievementMasks: number[]; // 3 rows, bits 0..3
}
export interface TradeOffer {
  id: string; maker: string; giveItem: number; giveQty: number;
  wantItem: number; wantQty: number; status: 'open' | 'accepted' | 'cancelled';
}
export interface ActionResult { snapshot: PlayerSnapshot; txHash?: string; }
export interface GameAdapter {
  readonly mode: Mode;
  connect(): Promise<{ account: string; chainId?: number }>;
  getPlayer(): Promise<PlayerSnapshot>;
  register(): Promise<ActionResult>;
  completeTutorial(): Promise<ActionResult>;
  excavate(city: CityId, tiles: TileId[]): Promise<ActionResult>;
  sell(itemId: number, quantity: number): Promise<ActionResult>;
  upgrade(tool: ToolId): Promise<ActionResult>;
  restore(city: CityId): Promise<ActionResult>;
  createTrade(giveItem: number, giveQty: number, wantItem: number, wantQty: number): Promise<ActionResult & { offerId: string }>;
  acceptTrade(offerId: string): Promise<ActionResult>;
  cancelTrade(offerId: string): Promise<ActionResult>;
  getTrade(offerId: string): Promise<TradeOffer>;
}
