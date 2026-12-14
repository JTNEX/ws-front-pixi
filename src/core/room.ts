/**
 * 権威側（ゲームサーバ）の処理。通信手段に依存しない純粋関数で、LocalGameGateway と将来の WebSocket サーバの両方から使う。
 * Game（全情報）と乱数の状態はここより外（クライアント）へ出さない。送るのは viewFor で作った席ごとのビューだけ。
 */
import { actionSeat, applyAction, describeActionError, logLines, type Action } from './actions';
import type { Game } from './game';
import type { SeatChoice } from './ports';
import { err, ok, type Result } from './result';
import type { Random } from './rng';

export interface Handled {
  readonly game: Game;
  /** 全員に送る公開ログ */
  readonly log: readonly string[];
}

/**
 * 接続の席（観戦者を含む）から送られた操作を検証して適用する。
 * 失敗理由は送った本人にだけ返すこと（エラーの内容は公開情報だけから作られる）。
 */
export function handleAction(game: Game, from: SeatChoice, action: Action, random: Random): Result<Handled, string> {
  const target = actionSeat(action);
  if (from !== target) return err(`P${target} を操作する権限がありません`);
  const r = applyAction(game, action, random);
  if (!r.ok) return err(describeActionError(r.error));
  return ok({ game: r.value.game, log: logLines(action, r.value) });
}
