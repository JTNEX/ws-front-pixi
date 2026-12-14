/**
 * クライアント ⇄ ゲームサーバ間のメッセージ定義。これが唯一の正（元サーバとの互換は目標にしない）。
 * 外部から届いた JSON は必ず parseServerMessage を通してから使う。
 */
import { isCard, type Card } from './card';
import {
  isOrientation,
  isSeat,
  isZoneId,
  PILE_ZONES,
  SEATS,
  STAGE_SLOTS,
  type Board,
  type Move,
  type PlayerBoard,
  type Seat,
  type ZoneRef,
} from './board';
import { err, ok, type Result } from './result';
import type { Action } from './actions';
import { isPhase, type Game } from './game';
import { isSeed } from './rng';

export type ClientMessage =
  | { readonly type: 'join'; readonly roomId: string; readonly userId: string; readonly seat: Seat | 'observer' }
  | { readonly type: 'action'; readonly roomId: string; readonly action: Action }
  | { readonly type: 'leave'; readonly roomId: string; readonly userId: string };

export type ServerMessage =
  | { readonly type: 'snapshot'; readonly game: Game }
  /** seed は権威側が決める。クライアントは同じ seed で applyAction を再現する */
  | { readonly type: 'applied'; readonly action: Action; readonly seed: number }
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

function isPlayerBoard(v: unknown): v is PlayerBoard {
  if (!isObj(v) || !isObj(v.piles)) return false;
  const piles = v.piles;
  return (
    PILE_ZONES.every((z) => isCardList(piles[z])) &&
    Array.isArray(v.stage) &&
    v.stage.length === STAGE_SLOTS &&
    v.stage.every((c) => c === null || isStageCard(c)) &&
    (v.climax === null || isCard(v.climax)) &&
    isEncoreSlots(v.encoreSlots)
  );
}

function allCards(b: Board): Card[] {
  return SEATS.flatMap((s) => {
    const pb = b[s];
    const slots = [...pb.stage.map((s) => s?.card ?? null), pb.climax].filter((c): c is Card => c !== null);
    return [...PILE_ZONES.flatMap((z) => pb.piles[z]), ...slots];
  });
}

function isBoard(v: unknown): v is Board {
  if (!(isObj(v) && isPlayerBoard(v[0]) && isPlayerBoard(v[1]))) return false;
  // instanceId は盤面全体で一意（描画の key と移動の追跡に使うため）
  const ids = allCards(v as unknown as Board).map((c) => c.instanceId);
  return new Set(ids).size === ids.length;
}

/** 盤面の整合性: アンコール候補は控え室にあるカードを指す。山札 0 枚で控え室にカードが残っていない（リフレッシュ済み） */
function isConsistent(pb: PlayerBoard): boolean {
  const wr = new Set(pb.piles.waitingRoom.map((c) => c.instanceId));
  const encoreOk = Object.keys(pb.encoreSlots).every((id) => wr.has(id));
  const refreshed = !(pb.piles.deck.length === 0 && pb.piles.waitingRoom.length > 0);
  return encoreOk && refreshed;
}

function isGame(v: unknown): v is Game {
  if (!isObj(v) || !isBoard(v.players) || !isObj(v.turn) || !isObj(v.mulliganDone)) return false;
  const t = v.turn;
  const players = v.players as unknown as Board;
  return (
    isInt(t.number) && t.number >= 1 && isSeat(t.active) && isPhase(t.phase) &&
    SEATS.every((s) => typeof (v.mulliganDone as Obj)[s] === 'boolean' && isConsistent(players[s]))
  );
}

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
      return isGame(data.game) ? ok({ type: 'snapshot', game: data.game }) : err('snapshot.game が不正です');
    case 'applied':
      if (!isAction(data.action)) return err('applied.action が不正です');
      if (!isSeed(data.seed)) return err('applied.seed が不正です');
      return ok({ type: 'applied', action: data.action, seed: data.seed });
    case 'error':
      return typeof data.message === 'string' ? ok({ type: 'error', message: data.message }) : err('error.message が不正です');
    default:
      return err(`未知のメッセージ種別: ${String(data.type)}`);
  }
}
