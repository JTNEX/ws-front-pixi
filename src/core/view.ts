/**
 * 席ごとのビュー（GameView）。権威側だけが Game（全情報）を持ち、各接続にはその席から見える情報だけを送る。
 * 見えるかどうかの規則はここ（VISIBILITY）だけで決める。
 */
import { PILE_ZONES, SEATS, type PileZone, type PlayerBoard, type Seat, type StageCard } from './board';
import type { Card } from './card';
import type { Game, Turn } from './game';
import type { SeatChoice } from './ports';

/** 'all' = 全員、'owner' = 持ち主だけ（観戦者には見えない）、'none' = 誰にも見えない（枚数だけ） */
export type Visibility = 'all' | 'owner' | 'none';

/** ヴァイスシュヴァルツで非公開のゾーン: 山札とストックは誰にも、手札は持ち主だけに見える */
export const VISIBILITY: Readonly<Record<PileZone, Visibility>> = {
  deck: 'none',
  stock: 'none',
  hand: 'owner',
  waitingRoom: 'all',
  clock: 'all',
  level: 'all',
  memory: 'all',
  resolution: 'all',
};

/**
 * cards が null のゾーンは裏向き（枚数だけ分かる）。
 * 隠したカードは instanceId も含めない（ID からシャッフル前後の対応やリフレッシュ後の並びを追跡できてしまうため）。
 */
export interface PileView {
  readonly count: number;
  readonly cards: readonly Card[] | null;
}

export interface PlayerView {
  readonly piles: Readonly<Record<PileZone, PileView>>;
  readonly stage: readonly (StageCard | null)[];
  readonly climax: Card | null;
  readonly encoreSlots: Readonly<Record<string, number>>;
}

export interface GameView {
  /** このビューを見ている席（観戦者は 'observer'） */
  readonly viewer: SeatChoice;
  readonly players: Readonly<Record<Seat, PlayerView>>;
  readonly turn: Turn;
  readonly mulliganDone: Readonly<Record<Seat, boolean>>;
}

export const canSee = (zone: PileZone, owner: Seat, viewer: SeatChoice): boolean => {
  const v = VISIBILITY[zone];
  return v === 'all' || (v === 'owner' && viewer === owner);
};

function playerView(pb: PlayerBoard, owner: Seat, viewer: SeatChoice): PlayerView {
  const piles = Object.fromEntries(
    PILE_ZONES.map((z) => {
      const cards = pb.piles[z];
      return [z, { count: cards.length, cards: canSee(z, owner, viewer) ? cards : null }];
    }),
  ) as Record<PileZone, PileView>;
  return { piles, stage: pb.stage, climax: pb.climax, encoreSlots: pb.encoreSlots };
}

export function viewFor(game: Game, viewer: SeatChoice): GameView {
  return {
    viewer,
    players: { 0: playerView(game.players[0], 0, viewer), 1: playerView(game.players[1], 1, viewer) },
    turn: game.turn,
    mulliganDone: game.mulliganDone,
  };
}

/** 見えているカード（裏向きなら空） */
export const visibleCards = (p: PileView): readonly Card[] => p.cards ?? [];

/** ビューに含まれるすべての公開カード（一意性の検査用） */
export function viewCards(v: GameView): Card[] {
  return SEATS.flatMap((s) => {
    const pv = v.players[s];
    const slots = [...pv.stage.map((sc) => sc?.card ?? null), pv.climax].filter((c): c is Card => c !== null);
    return [...PILE_ZONES.flatMap((z) => visibleCards(pv.piles[z])), ...slots];
  });
}
