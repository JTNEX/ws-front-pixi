/**
 * クライアント ⇄ ゲームサーバ間のメッセージ定義。これが唯一の正（元サーバとの互換は目標にしない）。
 * 外部から届いた JSON は必ず parseServerMessage を通してから使う。
 */
import { isCard, type Card } from './card';
import { isOrientation, isSeat, isZoneId, PILE_ZONES, SEATS, STAGE_SLOTS, type Move, type Seat, type ZoneRef } from './board';
import { err, ok, type Result } from './result';
import type { Action } from './actions';
import { isPhase } from './game';
import { canSee, viewCards, type GameView, type PileView, type PlayerView } from './view';

export type ClientMessage =
  | { readonly type: 'join'; readonly roomId: string; readonly userId: string; readonly seat: Seat | 'observer' }
  | { readonly type: 'action'; readonly roomId: string; readonly action: Action }
  | { readonly type: 'leave'; readonly roomId: string; readonly userId: string };

/**
 * サーバは席ごとのビュー（GameView）だけを送る。クライアントは applyAction を再生せず、受け取ったビューを表示する
 * （再生には隠蔽情報と乱数が要るため。P7 の E1）。
 */
export type ServerMessage =
  /** 接続直後の盤面 */
  | { readonly type: 'snapshot'; readonly game: GameView }
  /** 操作が適用された後の盤面と、全員共通の公開ログ */
  | { readonly type: 'update'; readonly game: GameView; readonly log: readonly string[] }
  | { readonly type: 'error'; readonly message: string };

export const serializeClientMessage = (m: ClientMessage): string => JSON.stringify(m);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function isZoneRef(v: unknown): v is ZoneRef {
  return isObj(v) && isZoneId(v.zone) && typeof v.index === 'number' && Number.isInteger(v.index);
}

export function isMove(v: unknown): v is Move {
  return isObj(v) && isSeat(v.seat) && isZoneRef(v.from) && isZoneRef(v.to);
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

/** Action の種別ごとの検証。Record にしているので、種別を足して検証を書き忘れると型エラーになる */
const ACTION_VALIDATORS: Record<Action['type'], (v: Obj) => boolean> = {
  move: (v) => isMove(v.move),
  encore: (v) => isSeat(v.seat) && isStr(v.instanceId),
  orient: (v) => isSeat(v.seat) && isInt(v.slot) && isOrientation(v.orientation),
  draw: (v) => isSeat(v.seat) && isInt(v.count),
  shuffleDeck: (v) => isSeat(v.seat),
  mulligan: (v) => isSeat(v.seat) && Array.isArray(v.instanceIds) && v.instanceIds.every(isStr),
  clockFromHand: (v) => isSeat(v.seat) && isStr(v.instanceId),
  payStock: (v) => isSeat(v.seat) && isInt(v.count),
  triggerCheck: (v) => isSeat(v.seat),
  damage: (v) => isSeat(v.seat) && isInt(v.amount),
  levelUp: (v) => isSeat(v.seat) && isStr(v.instanceId),
  nextPhase: (v) => isSeat(v.seat),
};

export function isAction(v: unknown): v is Action {
  if (!isObj(v) || !isStr(v.type) || !Object.prototype.hasOwnProperty.call(ACTION_VALIDATORS, v.type)) return false;
  return ACTION_VALIDATORS[v.type as Action['type']](v);
}

const isStageCard = (v: unknown): boolean => isObj(v) && isCard(v.card) && isOrientation(v.orientation);

const isEncoreSlots = (v: unknown): boolean =>
  isObj(v) && Object.values(v).every((s) => typeof s === 'number' && Number.isInteger(s) && s >= 0 && s < STAGE_SLOTS);

const isCardList = (v: unknown): v is Card[] => Array.isArray(v) && v.every(isCard);

/** 裏向き（cards: null）なら枚数だけ。表向きなら枚数と中身が一致する */
const isPileView = (v: unknown): v is PileView =>
  isObj(v) && isInt(v.count) && v.count >= 0 && (v.cards === null || (isCardList(v.cards) && v.cards.length === v.count));

function isPlayerView(v: unknown): v is PlayerView {
  if (!isObj(v) || !isObj(v.piles)) return false;
  const piles = v.piles;
  return (
    PILE_ZONES.every((z) => isPileView(piles[z])) &&
    Array.isArray(v.stage) &&
    v.stage.length === STAGE_SLOTS &&
    v.stage.every((c) => c === null || isStageCard(c)) &&
    (v.climax === null || isCard(v.climax)) &&
    isEncoreSlots(v.encoreSlots)
  );
}

/**
 * 盤面の整合性: アンコール候補は控え室（公開）のカードを指す。
 * 山札 0 枚で控え室にカードが残っていない（リフレッシュ済み）。
 */
function isConsistent(pv: PlayerView): boolean {
  const wr = new Set((pv.piles.waitingRoom.cards ?? []).map((c) => c.instanceId));
  const encoreOk = Object.keys(pv.encoreSlots).every((id) => wr.has(id));
  const refreshed = !(pv.piles.deck.count === 0 && pv.piles.waitingRoom.count > 0);
  return encoreOk && refreshed;
}

const isViewer = (v: unknown): v is Seat | 'observer' => v === 'observer' || isSeat(v);

function isGameView(v: unknown): v is GameView {
  if (!isObj(v) || !isViewer(v.viewer) || !isObj(v.players) || !isObj(v.turn) || !isObj(v.mulliganDone)) return false;
  const players = v.players;
  if (!SEATS.every((s) => isPlayerView(players[s]))) return false;
  const t = v.turn;
  const done = v.mulliganDone;
  const view = v as unknown as GameView;
  // instanceId は見えている範囲で一意（描画の key と移動の追跡に使うため）
  const ids = viewCards(view).map((c) => c.instanceId);
  // 見えるゾーンと裏向きのゾーンが VISIBILITY と一致する（サーバのバグの検知用。秘匿そのものはサーバの責任）
  const visibilityOk = SEATS.every((s) =>
    PILE_ZONES.every((z) => (view.players[s].piles[z].cards === null) === !canSee(z, s, view.viewer)),
  );
  return (
    isInt(t.number) && t.number >= 1 && isSeat(t.active) && isPhase(t.phase) &&
    SEATS.every((s) => typeof done[s] === 'boolean' && isConsistent(view.players[s])) &&
    visibilityOk &&
    new Set(ids).size === ids.length
  );
}

const isStrList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);

export function parseServerMessage(raw: string): Result<ServerMessage, string> {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return err('JSON として解釈できません');
  }
  if (!isObj(data)) return err('オブジェクトではありません');
  switch (data.type) {
    case 'snapshot':
      return isGameView(data.game) ? ok({ type: 'snapshot', game: data.game }) : err('snapshot.game が不正です');
    case 'update':
      if (!isGameView(data.game)) return err('update.game が不正です');
      if (!isStrList(data.log)) return err('update.log が不正です');
      return ok({ type: 'update', game: data.game, log: data.log });
    case 'error':
      return typeof data.message === 'string' ? ok({ type: 'error', message: data.message }) : err('error.message が不正です');
    default:
      return err(`未知のメッセージ種別: ${String(data.type)}`);
  }
}

/** 権威側（サーバ）がクライアントからのメッセージを検証する。クライアントから届いた Action は必ずここを通す */
export function parseClientMessage(raw: string): Result<ClientMessage, string> {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return err('JSON として解釈できません');
  }
  if (!isObj(data) || !isStr(data.roomId)) return err('roomId がありません');
  switch (data.type) {
    case 'join':
      if (!isStr(data.userId) || !isViewer(data.seat)) return err('join が不正です');
      return ok({ type: 'join', roomId: data.roomId, userId: data.userId, seat: data.seat });
    case 'action':
      return isAction(data.action) ? ok({ type: 'action', roomId: data.roomId, action: data.action }) : err('action が不正です');
    case 'leave':
      return isStr(data.userId) ? ok({ type: 'leave', roomId: data.roomId, userId: data.userId }) : err('leave が不正です');
    default:
      return err(`未知のメッセージ種別: ${String(data.type)}`);
  }
}
