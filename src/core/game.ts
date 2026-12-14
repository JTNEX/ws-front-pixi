/** ゲーム全体（両席の盤面 + ターン）とフェイズ遷移 */
import { err, ok, type Result } from './result';
import {
  emptyBoard,
  SEATS,
  stageToWaitingRoom,
  withSlot,
  type ActionError,
  type Board,
  type PlayerBoard,
  type Seat,
} from './board';
import { draw, type SeatCtx } from './procedures';

/** setup はゲーム開始前の準備（シャッフル・ドロー・マリガン） */
export const PHASES = ['setup', 'stand', 'draw', 'clock', 'main', 'climax', 'attack', 'encore', 'end'] as const;
export type Phase = (typeof PHASES)[number];

export const PHASE_LABEL: Record<Phase, string> = {
  setup: '準備',
  stand: 'スタンドフェイズ',
  draw: 'ドローフェイズ',
  clock: 'クロックフェイズ',
  main: 'メインフェイズ',
  climax: 'クライマックスフェイズ',
  attack: 'アタックフェイズ',
  encore: 'アンコールステップ',
  end: 'エンドフェイズ',
};

export interface Turn {
  readonly number: number;
  /** ターンプレイヤー */
  readonly active: Seat;
  readonly phase: Phase;
}

export interface Game {
  readonly players: Board;
  readonly turn: Turn;
  /** 準備でマリガンの決定（0 枚 = マリガンしない を含む）を済ませた席。両席が済むまでゲームを始めない */
  readonly mulliganDone: Readonly<Record<Seat, boolean>>;
}

export const isPhase = (v: unknown): v is Phase => typeof v === 'string' && (PHASES as readonly string[]).includes(v);
export const other = (s: Seat): Seat => (s === 0 ? 1 : 0);

/** 先攻は P0 */
export function newGame(players: Board = emptyBoard()): Game {
  return { players, turn: { number: 1, active: 0, phase: 'setup' }, mulliganDone: { 0: false, 1: false } };
}

export const withPlayer = (g: Game, seat: Seat, pb: PlayerBoard): Game => ({ ...g, players: { ...g.players, [seat]: pb } as Board });

/** スタンドフェイズ: レストのキャラをスタンドする（リバースはそのまま） */
function standAll(pb: PlayerBoard): PlayerBoard {
  return pb.stage.reduce<PlayerBoard>((cur, sc, i) => (sc?.orientation === 'rest' ? withSlot(cur, i, { ...sc, orientation: 'stand' }) : cur), pb);
}

/** アンコールステップ: リバースのキャラを控え室へ（それぞれアンコール候補になる） */
function reversedToWaitingRoom(pb: PlayerBoard): PlayerBoard {
  return pb.stage.reduce<PlayerBoard>((cur, sc, i) => (sc?.orientation === 'reverse' ? stageToWaitingRoom(cur, i) : cur), pb);
}

const HAND_LIMIT = 7;

/**
 * 次のフェイズへ進める。ターンプレイヤーだけが実行できる。
 * 入るときの自動処理: スタンド / ドロー / アンコール。エンドは出るときに処理してターンを交代する。
 */
export function nextPhase(game: Game, seat: Seat, ctx: Record<Seat, SeatCtx>): Result<Game, ActionError> {
  const { active, phase, number } = game.turn;
  if (seat !== active) return err({ kind: 'not-your-turn', active });
  if (phase === 'setup') {
    const waiting = SEATS.find((s) => !game.mulliganDone[s]);
    if (waiting !== undefined) return err({ kind: 'opponent-not-ready', waiting });
  }

  if (phase === 'end') {
    const me = game.players[active];
    let g = withPlayer(game, active, me.climax ? { ...me, climax: null, piles: { ...me.piles, waitingRoom: [me.climax, ...me.piles.waitingRoom] } } : me);
    // アンコールできる期間はここで終わる
    g = withPlayer(withPlayer(g, 0, { ...g.players[0], encoreSlots: {} }), 1, { ...g.players[1], encoreSlots: {} });
    if (g.players[active].piles.hand.length > HAND_LIMIT) {
      ctx[active].notes.push(`${ctx[active].label}: 手札が ${HAND_LIMIT} 枚を超えています（手動で控え室へ）`);
    }
    const next = other(active);
    g = { ...g, turn: { number: number + 1, active: next, phase: 'stand' } };
    return ok(withPlayer(g, next, standAll(g.players[next])));
  }

  const to = PHASES[PHASES.indexOf(phase) + 1];
  let g: Game = { ...game, turn: { ...game.turn, phase: to } };
  switch (to) {
    case 'stand':
      g = withPlayer(g, active, standAll(g.players[active]));
      break;
    case 'draw': {
      const r = draw(g.players[active], 1, ctx[active]);
      if (!r.ok) return r;
      g = withPlayer(g, active, r.value);
      break;
    }
    case 'encore':
      g = withPlayer(g, active, reversedToWaitingRoom(g.players[active]));
      g = withPlayer(g, other(active), reversedToWaitingRoom(g.players[other(active)]));
      break;
    default:
      break;
  }
  return ok(g);
}
