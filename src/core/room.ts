/**
 * 権威側（ゲームサーバ）の処理。通信手段に依存しない純粋関数で、LocalGameGateway と将来の WebSocket サーバの両方から使う。
 * Game（全情報）と乱数の状態はここより外（クライアント）へ出さない。送るのは viewFor で作った席ごとのビューだけ。
 */
import { actionSeat, applyAction, describeActionError, logLines, type Action } from './actions';
import { PILE_ZONES, SEATS, type PileZone, type PlayerBoard } from './board';
import type { Card } from './card';
import { withPlayer, type Game } from './game';
import type { SeatChoice } from './ports';
import { err, ok, type Result } from './result';
import type { Random } from './rng';
import { VISIBILITY } from './view';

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
  return ok({ game: reissueHiddenIds(game, r.value.game, random), log: logLines(action, r.value) });
}

/** 権威側でゲームを始める。非公開ゾーンのカードの ID を不透明なものに振り直す（デッキリスト上の位置などを ID から読ませない） */
export const startGame = (game: Game, random: Random): Game => reissueHiddenIds(null, game, random);

const HIDDEN_ZONES: readonly PileZone[] = PILE_ZONES.filter((z) => VISIBILITY[z] !== 'all');

/**
 * 非公開ゾーン（手札・山札・ストック）に別の場所から入ったカードに、新しい不透明な ID を振る。
 * ID が変わらないと、公開されていたカードを手札に戻したあと、同名のカードが別 ID で出てきたときに
 * 「前のカードはまだ手札にある」と分かってしまう（実際のゲームでは同名カードは区別できない。P7 実装 grilling #1）。
 * 同じゾーンの中にとどまったカード（シャッフル・並べ替え）の ID は変えない。
 */
export function reissueHiddenIds(before: Game | null, after: Game, random: Random): Game {
  const used = new Set(allIds(after));
  const fresh = (): string => {
    for (;;) {
      const id = `h${Math.floor(random() * 2 ** 53).toString(36)}`;
      if (!used.has(id)) {
        used.add(id);
        return id;
      }
    }
  };
  let g = after;
  for (const s of SEATS) {
    let pb: PlayerBoard = g.players[s];
    for (const z of HIDDEN_ZONES) {
      const prev = new Set((before?.players[s].piles[z] ?? []).map((c) => c.instanceId));
      const cards = pb.piles[z];
      if (cards.every((c) => prev.has(c.instanceId))) continue;
      const renamed = cards.map((c): Card => (prev.has(c.instanceId) ? c : { ...c, instanceId: fresh() }));
      pb = { ...pb, piles: { ...pb.piles, [z]: renamed } };
    }
    if (pb !== g.players[s]) g = withPlayer(g, s, pb);
  }
  return g;
}

function allIds(g: Game): string[] {
  return SEATS.flatMap((s) => {
    const pb = g.players[s];
    return [
      ...PILE_ZONES.flatMap((z) => pb.piles[z].map((c) => c.instanceId)),
      ...pb.stage.flatMap((sc) => (sc ? [sc.card.instanceId] : [])),
      ...(pb.climax ? [pb.climax.instanceId] : []),
    ];
  });
}
