/**
 * 盤面レイアウトのデータ定義（座標は旧 player.tsx から移植）。
 * 描画コードはこのデータを読むだけなので、配置の調整はここだけで済む。
 */
import type { PileZone } from '../../core/board';

export const STAGE_SIZE = { width: 1600, height: 900 } as const;
export const BACKGROUND_SCALE = { x: 1600 / 1728, y: 900 / 1117 } as const;
export const CARD_SCALE = 0.25;

/** 自分側エリアの原点。相手側は OPPONENT_ORIGIN に置き、π 回転させる。 */
export const SELF_ORIGIN = { x: 400, y: 330 } as const;
export const OPPONENT_ORIGIN = { x: 1150, y: 550 } as const;
export const DETAIL_POSITION = { x: 168, y: 390 } as const;

export interface Point {
  readonly x: number;
  readonly y: number;
}

export const STAGE_SLOT_POSITIONS: readonly Point[] = [
  { x: 250, y: 180 },
  { x: 375, y: 180 },
  { x: 500, y: 180 },
  { x: 312, y: 320 },
  { x: 440, y: 320 },
];

export const CLIMAX_POSITION = { x: 125, y: 295, rotation: Math.PI / 2 } as const;

/**
 * top:  一番上の 1 枚だけを表示
 * fan:  ずらして全枚数を表示
 * 裏向きにするかどうか: faceDown は常に裏、hiddenFromOpponent は相手からだけ裏
 */
export interface PileLayout {
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly display: 'top' | 'fan';
  readonly dx: number;
  readonly dy: number;
  readonly faceDown: boolean;
  readonly hiddenFromOpponent: boolean;
  readonly showCount: boolean;
  /** データは index 0 が最新（D8）。クロックとレベルは古いものから並べて表示する */
  readonly oldestFirst: boolean;
}

const pile = (p: Partial<PileLayout> & Pick<PileLayout, 'x' | 'y'>): PileLayout => ({
  rotation: 0,
  display: 'top',
  dx: 0,
  dy: 0,
  faceDown: false,
  hiddenFromOpponent: false,
  showCount: false,
  oldestFirst: false,
  ...p,
});

export const PILE_LAYOUT: Readonly<Record<PileZone, PileLayout>> = {
  deck: pile({ x: 631, y: 180, faceDown: true, showCount: true }),
  waitingRoom: pile({ x: 631, y: 320, showCount: true }),
  resolution: pile({ x: 750, y: 250 }),
  hand: pile({ x: 200, y: 500, display: 'fan', dx: 100, hiddenFromOpponent: true, showCount: true }),
  memory: pile({ x: 80, y: 185, rotation: Math.PI / 2 }),
  stock: pile({ x: -30, y: 310, display: 'fan', dy: 10, rotation: Math.PI / 2, faceDown: true, showCount: true }),
  level: pile({ x: 842, y: 455, display: 'fan', dy: -30, rotation: (3 * Math.PI) / 2, showCount: true, oldestFirst: true }),
  clock: pile({ x: 970, y: 415, display: 'fan', dx: 20, showCount: true, oldestFirst: true }),
};
