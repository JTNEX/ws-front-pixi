/**
 * プレイヤーが行う操作（Action）と、唯一の更新ロジック applyAction。
 * applyAction を実行するのは権威側（サーバ）だけ。クライアントは結果のビュー（core/view）を受け取って表示する。
 */
import { err, ok, type Result } from './result';
import {
  ENCORE_COST,
  encore,
  moveCard,
  orient,
  SEATS,
  type ActionError,
  type Move,
  PILE_ZONES,
  type Orientation,
  type PileZone,
  type PlayerBoard,
  type Seat,
  type ZoneRef,
} from './board';
import { nextPhase, PHASE_LABEL, withPlayer, type Game } from './game';
import type { Random } from './rng';
import { VISIBILITY } from './view';
import {
  clockFromHand,
  damage,
  draw,
  levelUp,
  mulligan,
  payStock,
  settle,
  shuffleDeck,
  triggerCheck,
  type SeatCtx,
} from './procedures';

export type Action =
  | { readonly type: 'move'; readonly move: Move }
  | { readonly type: 'encore'; readonly seat: Seat; readonly instanceId: string }
  | { readonly type: 'orient'; readonly seat: Seat; readonly slot: number; readonly orientation: Orientation }
  | { readonly type: 'draw'; readonly seat: Seat; readonly count: number }
  | { readonly type: 'shuffleDeck'; readonly seat: Seat }
  | { readonly type: 'mulligan'; readonly seat: Seat; readonly instanceIds: readonly string[] }
  | { readonly type: 'clockFromHand'; readonly seat: Seat; readonly instanceId: string }
  | { readonly type: 'payStock'; readonly seat: Seat; readonly count: number }
  | { readonly type: 'triggerCheck'; readonly seat: Seat }
  /** 防御側が自分の席に対して送る */
  | { readonly type: 'damage'; readonly seat: Seat; readonly amount: number }
  | { readonly type: 'levelUp'; readonly seat: Seat; readonly instanceId: string }
  | { readonly type: 'nextPhase'; readonly seat: Seat };

export type ActionType = Action['type'];

/** その Action を送れる席（権威側はこの席の接続からしか受け付けない） */
export const actionSeat = (a: Action): Seat => (a.type === 'move' ? a.move.seat : a.seat);

export interface Applied {
  readonly game: Game;
  /** ログに出す補足（トリガー、キャンセル、リフレッシュ、敗北条件など） */
  readonly notes: readonly string[];
}

/** 1 席ぶんの操作を適用する */
function applyToSeat(pb: PlayerBoard, a: Exclude<Action, { type: 'nextPhase' }>, c: SeatCtx): Result<PlayerBoard, ActionError> {
  switch (a.type) {
    case 'move':
      return moveCard(pb, a.move.from, a.move.to);
    case 'encore':
      return encore(pb, a.instanceId);
    case 'orient':
      return orient(pb, a.slot, a.orientation);
    case 'draw':
      return draw(pb, a.count, c);
    case 'shuffleDeck':
      return ok(shuffleDeck(pb, c));
    case 'mulligan':
      return mulligan(pb, a.instanceIds, c);
    case 'clockFromHand':
      return clockFromHand(pb, a.instanceId, c);
    case 'payStock':
      return payStock(pb, a.count);
    case 'triggerCheck':
      return ok(triggerCheck(pb, c));
    case 'damage':
      return damage(pb, a.amount, c);
    case 'levelUp':
      return levelUp(pb, a.instanceId, c);
  }
}

/**
 * 唯一の更新ロジック。乱数は呼び出し側が注入する（本番は暗号論的乱数、テストは mulberry32）。
 * 処理の後、両席にルール処理（リフレッシュとリフレッシュポイント）を行う。
 */
export function applyAction(game: Game, action: Action, random: Random): Result<Applied, ActionError> {
  const notes: string[] = [];
  const ctx: Record<Seat, SeatCtx> = {
    0: { label: 'P0', random, notes, points: 0, lossNoted: false },
    1: { label: 'P1', random, notes, points: 0, lossNoted: false },
  };

  let g: Game;
  if (action.type === 'nextPhase') {
    const r = nextPhase(game, action.seat, ctx);
    if (!r.ok) return r;
    g = r.value;
  } else {
    const seat = actionSeat(action);
    if (action.type === 'mulligan') {
      // マリガンは準備中に各席 1 回だけ（0 枚 = マリガンしない、も 1 回の決定として数える）
      if (game.turn.phase !== 'setup') return err({ kind: 'wrong-phase', phase: game.turn.phase });
      if (game.mulliganDone[seat]) return err({ kind: 'already-mulliganed' });
    }
    const r = applyToSeat(game.players[seat], action, ctx[seat]);
    if (!r.ok) return r;
    g = withPlayer(game, seat, r.value);
    if (action.type === 'mulligan') g = { ...g, mulliganDone: { ...g.mulliganDone, [seat]: true } };
  }

  // ルール処理は、この操作で盤面が変わった席だけに行う（変わっていない席の山札が新たに尽きることはない。
  // 全席に行うと、すでに敗北条件にある席の通知が操作のたびに繰り返される）
  for (const s of SEATS) {
    if (g.players[s] === game.players[s]) continue;
    const settled = settle(g.players[s], ctx[s]);
    if (settled !== g.players[s]) g = withPlayer(g, s, settled);
  }
  return ok({ game: g, notes });
}

/**
 * 処理の中で必ず詳細な補足（notes）を出す操作。ログが重複しないよう、説明の行は出さない
 * （山札が尽きて何もできなかった場合も、敗北条件の補足が出る）。
 */
const SELF_DESCRIBED: ReadonlySet<ActionType> = new Set<ActionType>(['mulligan', 'clockFromHand', 'triggerCheck', 'damage', 'levelUp']);

/** ログに出す行（操作の説明 + 補足） */
export function logLines(a: Action, applied: Applied): string[] {
  return SELF_DESCRIBED.has(a.type) ? [...applied.notes] : [describeAction(a, applied.game), ...applied.notes];
}

const ORIENTATION_LABEL: Record<Orientation, string> = { stand: 'スタンド', rest: 'レスト', reverse: 'リバース' };

/**
 * ログは全員に送るので、持ち主だけに見えるゾーン（手札）の位置は出さない
 * （手札の位置から、そのカードをいつ引いたかが分かってしまう。P7 grilling #2）。
 * 山札・ストックの位置（上か下か）は公開の情報なので出す。
 */
const refLabel = (r: ZoneRef): string =>
  (PILE_ZONES as readonly string[]).includes(r.zone) && VISIBILITY[r.zone as PileZone] === 'owner' ? r.zone : `${r.zone}[${r.index}]`;

/** ログ用の説明。nextPhase は適用後の Game を見て説明する */
export function describeAction(a: Action, after?: Game): string {
  const p = `P${actionSeat(a)}`;
  switch (a.type) {
    case 'move': {
      const { from, to } = a.move;
      return `${p}: ${refLabel(from)} → ${refLabel(to)}`;
    }
    case 'encore':
      return `${p}: アンコール（ストック ${ENCORE_COST} 枚）`;
    case 'orient':
      return `${p}: stage[${a.slot}] を${ORIENTATION_LABEL[a.orientation]}`;
    case 'draw':
      return `${p}: ${a.count} 枚ドロー`;
    case 'shuffleDeck':
      return `${p}: 山札をシャッフル`;
    case 'mulligan':
      return `${p}: マリガン`;
    case 'clockFromHand':
      return `${p}: クロックフェイズの処理（1 枚クロック、2 枚ドロー）`;
    case 'payStock':
      return `${p}: ストックを ${a.count} 枚払う`;
    case 'triggerCheck':
      return `${p}: トリガーチェック`;
    case 'damage':
      return `${p}: ${a.amount} ダメージを受ける`;
    case 'levelUp':
      return `${p}: レベルアップ`;
    case 'nextPhase':
      return after ? `ターン ${after.turn.number} P${after.turn.active}: ${PHASE_LABEL[after.turn.phase]}` : `${p}: 次のフェイズへ`;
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
    case 'invalid-count':
      return `枚数が不正です（${e.count}）`;
    case 'not-in-hand':
      return 'そのカードは手札にありません';
    case 'level-up-unavailable':
      return `クロックが 7 枚未満です（${e.clock} 枚）`;
    case 'not-level-up-candidate':
      return 'そのカードはクロックの古い 7 枚に含まれていません';
    case 'not-your-turn':
      return `P${e.active} のターンです`;
    case 'wrong-phase':
      return `このフェイズ（${e.phase}）では行えません`;
    case 'duplicate-ids':
      return '同じカードが重複して指定されています';
    case 'already-mulliganed':
      return 'マリガンはすでに済んでいます';
    case 'opponent-not-ready':
      return `P${e.waiting} のマリガンが済んでいません`;
  }
}
