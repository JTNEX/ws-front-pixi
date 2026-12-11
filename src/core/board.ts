import type { Card } from './card';
import { err, ok, type Result } from './result';

export type Seat = 0 | 1;
export const SEATS: readonly Seat[] = [0, 1];

/** 順序付きの山（何枚でも置ける）。resolution は旧実装の "public"（解決領域）。 */
export const PILE_ZONES = ['deck', 'hand', 'waitingRoom', 'clock', 'level', 'stock', 'memory', 'resolution'] as const;
export type PileZone = (typeof PILE_ZONES)[number];

/** 固定スロット */
export const SLOT_ZONES = ['stage', 'climax'] as const;
export type SlotZone = (typeof SLOT_ZONES)[number];

export type ZoneId = PileZone | SlotZone;
export const ZONE_IDS: readonly ZoneId[] = [...PILE_ZONES, ...SLOT_ZONES];

export const STAGE_SLOTS = 5;
/** 基本のアンコールのコスト（ストック 3 枚） */
export const ENCORE_COST = 3;

/** 舞台のキャラの向き: スタンド / レスト / リバース */
export const ORIENTATIONS = ['stand', 'rest', 'reverse'] as const;
export type Orientation = (typeof ORIENTATIONS)[number];

export interface StageCard {
  readonly card: Card;
  readonly orientation: Orientation;
}

export interface PlayerBoard {
  readonly piles: Readonly<Record<PileZone, readonly Card[]>>;
  /** 長さは常に STAGE_SLOTS。空きは null。 */
  readonly stage: readonly (StageCard | null)[];
  readonly climax: Card | null;
  /**
   * 舞台から控え室に置かれ、まだアンコールできるキャラ: instanceId → もといた枠。
   * 控え室から出たとき、アンコールしたときに消える。
   * タイミング（誘発した直後だけ使える）は、他の操作と同じくプレイヤーの手動管理に任せる。
   */
  readonly encoreSlots: Readonly<Record<string, number>>;
}

export type Board = Readonly<Record<Seat, PlayerBoard>>;

/**
 * 位置の規約:
 * - pile は **index 0 が一番上**（山札なら次に引くカード、控室なら最後に置かれたカード）。
 * - 移動先の pile index は「移動元から取り除いた後の配列」に対する挿入位置（0〜length）。
 * - stage はスロット番号（0〜4。0〜2 が前列、3〜4 が後列）、climax は 0 のみ。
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

/** プレイヤーが盤面に対して行う操作。サーバ（権威側）とクライアントが同じ applyAction で適用する。 */
export type Action =
  | { readonly type: 'move'; readonly move: Move }
  | { readonly type: 'encore'; readonly seat: Seat; readonly instanceId: string }
  | { readonly type: 'orient'; readonly seat: Seat; readonly slot: number; readonly orientation: Orientation };

export const actionSeat = (a: Action): Seat => (a.type === 'move' ? a.move.seat : a.seat);

export type ActionError =
  | { readonly kind: 'empty-source'; readonly ref: ZoneRef }
  | { readonly kind: 'index-out-of-range'; readonly ref: ZoneRef }
  | { readonly kind: 'slot-occupied'; readonly ref: ZoneRef }
  | { readonly kind: 'not-encorable'; readonly instanceId: string }
  | { readonly kind: 'insufficient-stock'; readonly required: number; readonly actual: number };

/** 後方互換の別名 */
export type MoveError = ActionError;

export const isSeat = (v: unknown): v is Seat => v === 0 || v === 1;
export const isZoneId = (v: unknown): v is ZoneId => typeof v === 'string' && (ZONE_IDS as readonly string[]).includes(v);
export const isPileZone = (z: ZoneId): z is PileZone => (PILE_ZONES as readonly string[]).includes(z);
export const isOrientation = (v: unknown): v is Orientation =>
  typeof v === 'string' && (ORIENTATIONS as readonly string[]).includes(v);

const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export function emptyPlayerBoard(): PlayerBoard {
  const piles = Object.fromEntries(PILE_ZONES.map((z) => [z, []])) as unknown as Record<PileZone, Card[]>;
  return { piles, stage: Array<StageCard | null>(STAGE_SLOTS).fill(null), climax: null, encoreSlots: {} };
}

export function emptyBoard(): Board {
  return { 0: emptyPlayerBoard(), 1: emptyPlayerBoard() };
}

// ---- 小さな不変更新ヘルパ ----

const withPile = (pb: PlayerBoard, zone: PileZone, cards: readonly Card[]): PlayerBoard => ({
  ...pb,
  piles: { ...pb.piles, [zone]: cards },
});

const withSlot = (pb: PlayerBoard, slot: number, value: StageCard | null): PlayerBoard => ({
  ...pb,
  stage: pb.stage.map((s, i) => (i === slot ? value : s)),
});

function withoutEncore(pb: PlayerBoard, instanceId: string): PlayerBoard {
  if (!hasOwn(pb.encoreSlots, instanceId)) return pb;
  const next: Record<string, number> = {};
  for (const [k, v] of Object.entries(pb.encoreSlots)) if (k !== instanceId) next[k] = v;
  return { ...pb, encoreSlots: next };
}

/** 舞台のキャラを控え室の一番上に置く。基本のアンコールが使えるよう、もといた枠を記録する。 */
function stageToWaitingRoom(pb: PlayerBoard, slot: number): PlayerBoard {
  const sc = pb.stage[slot];
  if (!sc) return pb;
  const moved = withPile(withSlot(pb, slot, null), 'waitingRoom', [sc.card, ...pb.piles.waitingRoom]);
  return { ...moved, encoreSlots: { ...moved.encoreSlots, [sc.card.instanceId]: slot } };
}

/**
 * 舞台の枠にキャラを置く。枠が埋まっていれば、元のキャラは控え室に置かれる（潰して出す）。
 * 潰されたキャラも「舞台から控え室に置かれた」のでアンコールできる。
 */
function placeOnStage(pb: PlayerBoard, slot: number, card: Card, orientation: Orientation): PlayerBoard {
  return withSlot(stageToWaitingRoom(pb, slot), slot, { card, orientation });
}

const slotLength = (zone: SlotZone): number => (zone === 'stage' ? STAGE_SLOTS : 1);
const validIndex = (i: number) => Number.isInteger(i) && i >= 0;

function take(pb: PlayerBoard, ref: ZoneRef): Result<{ card: Card; rest: PlayerBoard }, ActionError> {
  const { zone, index } = ref;
  if (!validIndex(index)) return err({ kind: 'index-out-of-range', ref });
  if (isPileZone(zone)) {
    const pile = pb.piles[zone];
    if (pile.length === 0) return err({ kind: 'empty-source', ref });
    if (index >= pile.length) return err({ kind: 'index-out-of-range', ref });
    return ok({ card: pile[index], rest: withPile(pb, zone, pile.filter((_, i) => i !== index)) });
  }
  if (index >= slotLength(zone)) return err({ kind: 'index-out-of-range', ref });
  if (zone === 'climax') {
    if (!pb.climax) return err({ kind: 'empty-source', ref });
    return ok({ card: pb.climax, rest: { ...pb, climax: null } });
  }
  const sc = pb.stage[index];
  if (!sc) return err({ kind: 'empty-source', ref });
  return ok({ card: sc.card, rest: withSlot(pb, index, null) });
}

function put(pb: PlayerBoard, ref: ZoneRef, card: Card): Result<PlayerBoard, ActionError> {
  const { zone, index } = ref;
  if (!validIndex(index)) return err({ kind: 'index-out-of-range', ref });
  if (isPileZone(zone)) {
    const pile = pb.piles[zone];
    if (index > pile.length) return err({ kind: 'index-out-of-range', ref });
    return ok(withPile(pb, zone, [...pile.slice(0, index), card, ...pile.slice(index)]));
  }
  if (index >= slotLength(zone)) return err({ kind: 'index-out-of-range', ref });
  if (zone === 'climax') {
    // クライマックス置場は 1 枚。前のクライマックスは手番の終わりに控え室へ置くのがルールなので、上書きはしない
    if (pb.climax) return err({ kind: 'slot-occupied', ref });
    return ok({ ...pb, climax: card });
  }
  return ok(placeOnStage(pb, index, card, 'stand'));
}

/** 舞台の枠どうしの移動。移動先にキャラがいれば位置を入れ替える（向きはそれぞれのキャラが保つ）。 */
function moveWithinStage(pb: PlayerBoard, from: ZoneRef, to: ZoneRef): Result<PlayerBoard, ActionError> {
  for (const ref of [from, to]) {
    if (!validIndex(ref.index) || ref.index >= STAGE_SLOTS) return err({ kind: 'index-out-of-range', ref });
  }
  const a = pb.stage[from.index];
  if (!a) return err({ kind: 'empty-source', ref: from });
  const b = pb.stage[to.index];
  return ok({ ...pb, stage: pb.stage.map((s, i) => (i === from.index ? b : i === to.index ? a : s)) });
}

/** 盤面上のカード移動。入力の board は変更しない。 */
export function applyMove(board: Board, move: Move): Result<Board, ActionError> {
  const pb = board[move.seat];
  const { from, to } = move;

  let next: Result<PlayerBoard, ActionError>;
  if (from.zone === 'stage' && to.zone === 'stage') {
    next = moveWithinStage(pb, from, to);
  } else {
    const taken = take(pb, from);
    if (!taken.ok) return taken;
    const { card } = taken.value;
    let rest = taken.value.rest;
    if (from.zone === 'waitingRoom' && to.zone !== 'waitingRoom') rest = withoutEncore(rest, card.instanceId);
    next = put(rest, to, card);
    // 舞台から直接控え室に置いた場合もアンコールできる
    if (next.ok && from.zone === 'stage' && to.zone === 'waitingRoom') {
      next = ok({ ...next.value, encoreSlots: { ...next.value.encoreSlots, [card.instanceId]: from.index } });
    }
  }
  if (!next.ok) return next;
  return ok({ ...board, [move.seat]: next.value } as Board);
}

/**
 * 基本のアンコール: ストックの上から ENCORE_COST 枚を控え室に置き、
 * そのキャラを控え室からもといた枠に【レスト】して置く。
 * 枠にほかのキャラがいれば、そのキャラは控え室に置かれる（舞台にキャラを置くときの共通ルール）。
 */
function encore(pb: PlayerBoard, instanceId: string): Result<PlayerBoard, ActionError> {
  if (!hasOwn(pb.encoreSlots, instanceId)) return err({ kind: 'not-encorable', instanceId });
  const slot = pb.encoreSlots[instanceId];
  const wr = pb.piles.waitingRoom;
  const idx = wr.findIndex((c) => c.instanceId === instanceId);
  if (idx < 0) return err({ kind: 'not-encorable', instanceId });
  const stock = pb.piles.stock;
  if (stock.length < ENCORE_COST) return err({ kind: 'insufficient-stock', required: ENCORE_COST, actual: stock.length });

  const card = wr[idx];
  // コストを 1 枚ずつ控え室の上に置くので、最後に払ったカードが一番上になる
  const paid = stock.slice(0, ENCORE_COST).reverse();
  let next = withPile(pb, 'stock', stock.slice(ENCORE_COST));
  next = withPile(next, 'waitingRoom', [...paid, ...wr.filter((_, i) => i !== idx)]);
  next = withoutEncore(next, instanceId);
  return ok(placeOnStage(next, slot, card, 'rest'));
}

function orient(pb: PlayerBoard, slot: number, orientation: Orientation): Result<PlayerBoard, ActionError> {
  const ref: ZoneRef = { zone: 'stage', index: slot };
  if (!validIndex(slot) || slot >= STAGE_SLOTS) return err({ kind: 'index-out-of-range', ref });
  const sc = pb.stage[slot];
  if (!sc) return err({ kind: 'empty-source', ref });
  return ok(withSlot(pb, slot, { ...sc, orientation }));
}

/** 唯一の盤面更新ロジック。純粋関数で、失敗は Result.error で返す（黙って空振りしない）。 */
export function applyAction(board: Board, action: Action): Result<Board, ActionError> {
  if (action.type === 'move') return applyMove(board, action.move);
  const pb = board[action.seat];
  const r = action.type === 'encore' ? encore(pb, action.instanceId) : orient(pb, action.slot, action.orientation);
  if (!r.ok) return r;
  return ok({ ...board, [action.seat]: r.value } as Board);
}

const ORIENTATION_LABEL: Record<Orientation, string> = { stand: 'スタンド', rest: 'レスト', reverse: 'リバース' };

export function describeAction(a: Action): string {
  switch (a.type) {
    case 'move': {
      const { seat, from, to } = a.move;
      return `P${seat}: ${from.zone}[${from.index}] → ${to.zone}[${to.index}]`;
    }
    case 'encore':
      return `P${a.seat}: アンコール（ストック ${ENCORE_COST} 枚）`;
    case 'orient':
      return `P${a.seat}: stage[${a.slot}] を${ORIENTATION_LABEL[a.orientation]}`;
  }
}

export function describeActionError(e: ActionError): string {
  switch (e.kind) {
    case 'empty-source':
      return `${e.ref.zone}[${e.ref.index}] にカードがありません`;
    case 'index-out-of-range':
      return `${e.ref.zone}[${e.ref.index}] は範囲外です`;
    case 'slot-occupied':
      return `${e.ref.zone}[${e.ref.index}] は埋まっています`;
    case 'not-encorable':
      return 'そのカードはアンコールできません（舞台から控え室に置かれたカードではありません）';
    case 'insufficient-stock':
      return `ストックが足りません（必要 ${e.required} 枚、現在 ${e.actual} 枚）`;
  }
}

/** 後方互換の別名 */
export const describeMoveError = describeActionError;
