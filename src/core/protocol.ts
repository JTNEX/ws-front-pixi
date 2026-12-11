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
  type Action,
  type Board,
  type Move,
  type PlayerBoard,
  type Seat,
  type ZoneRef,
} from './board';
import { err, ok, type Result } from './result';

export type ClientMessage =
  | { readonly type: 'join'; readonly roomId: string; readonly userId: string; readonly seat: Seat | 'observer' }
  | { readonly type: 'action'; readonly roomId: string; readonly action: Action }
  | { readonly type: 'leave'; readonly roomId: string; readonly userId: string };

export type ServerMessage =
  | { readonly type: 'snapshot'; readonly board: Board }
  | { readonly type: 'applied'; readonly action: Action }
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

export function isAction(v: unknown): v is Action {
  if (!isObj(v)) return false;
  switch (v.type) {
    case 'move':
      return isMove(v.move);
    case 'encore':
      return isSeat(v.seat) && typeof v.instanceId === 'string';
    case 'orient':
      return isSeat(v.seat) && typeof v.slot === 'number' && Number.isInteger(v.slot) && isOrientation(v.orientation);
    default:
      return false;
  }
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
      return isBoard(data.board) ? ok({ type: 'snapshot', board: data.board }) : err('snapshot.board が不正です');
    case 'applied':
      return isAction(data.action) ? ok({ type: 'applied', action: data.action }) : err('applied.action が不正です');
    case 'error':
      return typeof data.message === 'string' ? ok({ type: 'error', message: data.message }) : err('error.message が不正です');
    default:
      return err(`未知のメッセージ種別: ${String(data.type)}`);
  }
}
