import type { Card } from './card';
import { err, ok, type Result } from './result';

export type Seat = 0 | 1;
export const SEATS: readonly Seat[] = [0, 1];

/** 順序付きの山（何枚でも置ける）。resolution は旧実装の "public"（解決領域）。 */
export const PILE_ZONES = ['deck', 'hand', 'waitingRoom', 'clock', 'level', 'stock', 'memory', 'resolution'] as const;
export type PileZone = (typeof PILE_ZONES)[number];

/** 固定スロット（埋まっていたら置けない）。 */
export const SLOT_ZONES = ['stage', 'climax'] as const;
export type SlotZone = (typeof SLOT_ZONES)[number];

export type ZoneId = PileZone | SlotZone;
export const ZONE_IDS: readonly ZoneId[] = [...PILE_ZONES, ...SLOT_ZONES];

export const STAGE_SLOTS = 5;

export interface PlayerBoard {
  readonly piles: Readonly<Record<PileZone, readonly Card[]>>;
  /** 長さは常に STAGE_SLOTS。空きは null。 */
  readonly stage: readonly (Card | null)[];
  readonly climax: Card | null;
}

export type Board = Readonly<Record<Seat, PlayerBoard>>;

/**
 * 位置の規約:
 * - pile は **index 0 が一番上**（山札なら次に引くカード、控室なら最後に置かれたカード）。
 * - 移動先の pile index は「移動元から取り除いた後の配列」に対する挿入位置（0〜length）。
 *   例: 20 枚の山で deck[0] → deck[19] は一番上を一番下へ送る。
 * - stage はスロット番号（0〜4）、climax は 0 のみ。
 */
export interface ZoneRef {
  readonly zone: ZoneId;
  readonly index: number;
}

export interface Move {
  readonly seat: Seat;
  readonly from: ZoneRef;
  readonly to: ZoneRef;
}

export type MoveError =
  | { readonly kind: 'empty-source'; readonly ref: ZoneRef }
  | { readonly kind: 'index-out-of-range'; readonly ref: ZoneRef }
  | { readonly kind: 'slot-occupied'; readonly ref: ZoneRef };

export const isSeat = (v: unknown): v is Seat => v === 0 || v === 1;
export const isZoneId = (v: unknown): v is ZoneId => typeof v === 'string' && (ZONE_IDS as readonly string[]).includes(v);
export const isPileZone = (z: ZoneId): z is PileZone => (PILE_ZONES as readonly string[]).includes(z);

export function emptyPlayerBoard(): PlayerBoard {
  const piles = Object.fromEntries(PILE_ZONES.map((z) => [z, []])) as unknown as Record<PileZone, Card[]>;
  return { piles, stage: Array<Card | null>(STAGE_SLOTS).fill(null), climax: null };
}

export function emptyBoard(): Board {
  return { 0: emptyPlayerBoard(), 1: emptyPlayerBoard() };
}

function slotLength(zone: SlotZone): number {
  return zone === 'stage' ? STAGE_SLOTS : 1;
}

function take(pb: PlayerBoard, ref: ZoneRef): Result<{ card: Card; rest: PlayerBoard }, MoveError> {
  const { zone, index } = ref;
  if (!Number.isInteger(index) || index < 0) return err({ kind: 'index-out-of-range', ref });
  if (isPileZone(zone)) {
    const pile = pb.piles[zone];
    if (pile.length === 0) return err({ kind: 'empty-source', ref });
    if (index >= pile.length) return err({ kind: 'index-out-of-range', ref });
    const rest = pile.filter((_, i) => i !== index);
    return ok({ card: pile[index], rest: { ...pb, piles: { ...pb.piles, [zone]: rest } } });
  }
  if (index >= slotLength(zone)) return err({ kind: 'index-out-of-range', ref });
  if (zone === 'climax') {
    if (!pb.climax) return err({ kind: 'empty-source', ref });
    return ok({ card: pb.climax, rest: { ...pb, climax: null } });
  }
  const card = pb.stage[index];
  if (!card) return err({ kind: 'empty-source', ref });
  return ok({ card, rest: { ...pb, stage: pb.stage.map((c, i) => (i === index ? null : c)) } });
}

function put(pb: PlayerBoard, ref: ZoneRef, card: Card): Result<PlayerBoard, MoveError> {
  const { zone, index } = ref;
  if (!Number.isInteger(index) || index < 0) return err({ kind: 'index-out-of-range', ref });
  if (isPileZone(zone)) {
    const pile = pb.piles[zone];
    if (index > pile.length) return err({ kind: 'index-out-of-range', ref });
    const next = [...pile.slice(0, index), card, ...pile.slice(index)];
    return ok({ ...pb, piles: { ...pb.piles, [zone]: next } });
  }
  if (index >= slotLength(zone)) return err({ kind: 'index-out-of-range', ref });
  if (zone === 'climax') {
    if (pb.climax) return err({ kind: 'slot-occupied', ref });
    return ok({ ...pb, climax: card });
  }
  if (pb.stage[index]) return err({ kind: 'slot-occupied', ref });
  return ok({ ...pb, stage: pb.stage.map((c, i) => (i === index ? card : c)) });
}

/**
 * 唯一の移動ロジック。純粋関数で、入力の board は変更しない。
 * 失敗した場合は Result.error を返す（黙って空振りしない）。
 */
export function applyMove(board: Board, move: Move): Result<Board, MoveError> {
  const taken = take(board[move.seat], move.from);
  if (!taken.ok) return taken;
  const placed = put(taken.value.rest, move.to, taken.value.card);
  if (!placed.ok) return placed;
  return ok({ ...board, [move.seat]: placed.value } as Board);
}

export function describeMoveError(e: MoveError): string {
  const at = `${e.ref.zone}[${e.ref.index}]`;
  switch (e.kind) {
    case 'empty-source':
      return `${at} にカードがありません`;
    case 'index-out-of-range':
      return `${at} は範囲外です`;
    case 'slot-occupied':
      return `${at} は埋まっています`;
  }
}
