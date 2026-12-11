/**
 * クライアント ⇄ ゲームサーバ間のメッセージ定義。これが唯一の正（元サーバとの互換は目標にしない）。
 * 外部から届いた JSON は必ず parseServerMessage を通してから使う。
 */
import { isCard, type Card } from './card';
import {
  isSeat,
  isZoneId,
  PILE_ZONES,
  STAGE_SLOTS,
  type Board,
  type Move,
  type PlayerBoard,
  type ZoneRef,
} from './board';
import { err, ok, type Result } from './result';

export type ClientMessage =
  | { readonly type: 'join'; readonly roomId: string; readonly userId: string }
  | { readonly type: 'move'; readonly roomId: string; readonly move: Move }
  | { readonly type: 'leave'; readonly roomId: string; readonly userId: string };

export type ServerMessage =
  | { readonly type: 'snapshot'; readonly board: Board }
  | { readonly type: 'moved'; readonly move: Move }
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

const isCardList = (v: unknown): v is Card[] => Array.isArray(v) && v.every(isCard);

function isPlayerBoard(v: unknown): v is PlayerBoard {
  if (!isObj(v) || !isObj(v.piles)) return false;
  const piles = v.piles;
  return (
    PILE_ZONES.every((z) => isCardList(piles[z])) &&
    Array.isArray(v.stage) &&
    v.stage.length === STAGE_SLOTS &&
    v.stage.every((c) => c === null || isCard(c)) &&
    (v.climax === null || isCard(v.climax))
  );
}

function isBoard(v: unknown): v is Board {
  return isObj(v) && isPlayerBoard(v[0]) && isPlayerBoard(v[1]);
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
    case 'moved':
      return isMove(data.move) ? ok({ type: 'moved', move: data.move }) : err('moved.move が不正です');
    case 'error':
      return typeof data.message === 'string' ? ok({ type: 'error', message: data.message }) : err('error.message が不正です');
    default:
      return err(`未知のメッセージ種別: ${String(data.type)}`);
  }
}
