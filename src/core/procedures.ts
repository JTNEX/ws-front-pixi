/**
 * ヴァイスシュヴァルツの定型処理（ドロー・ダメージ・レベルアップなど）と、ルール処理としてのリフレッシュ。
 * すべて PlayerBoard 単位の関数で、乱数は SeatCtx の random（権威側が注入する）だけを使う。
 */
import { err, ok, type Result } from './result';
import { isClimax, type Card } from './card';
import { withPile, type ActionError, type PlayerBoard } from './board';
import { shuffled } from './rng';

/** 1 Action の処理中に 1 席ぶん持ち回る文脈 */
export interface SeatCtx {
  readonly label: string;
  readonly random: () => number;
  /** ログに出す補足（トリガー、キャンセル、リフレッシュなど）。全席で共有 */
  readonly notes: string[];
  /** 未処理のリフレッシュポイント */
  points: number;
  lossNoted: boolean;
}

export const MAX_COUNT = 50;
export const LEVEL_UP_THRESHOLD = 7;
export const CLOCK_DRAW = 2;

const validCount = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAX_COUNT;
const names = (cards: readonly Card[]) => cards.map((c) => c.name).join('、');

function noteLoss(c: SeatCtx): void {
  if (c.lossNoted) return;
  c.lossNoted = true;
  c.notes.push(`${c.label}: 敗北条件（山札と控え室が空で、リフレッシュできません）`);
}

/** 山札が 0 枚なら、控え室をシャッフルして山札にする（解決中・公開中のカードは控え室にないので対象外） */
function refreshIfNeeded(pb: PlayerBoard, c: SeatCtx): PlayerBoard {
  if (pb.piles.deck.length > 0 || pb.piles.waitingRoom.length === 0) return pb;
  const deck = shuffled(pb.piles.waitingRoom, c.random);
  c.points += 1;
  c.notes.push(`${c.label}: リフレッシュ（控え室 ${deck.length} 枚を山札へ）`);
  // 控え室のカードがすべて出たので、アンコール候補も消える
  return { ...withPile(withPile(pb, 'waitingRoom', []), 'deck', deck), encoreSlots: {} };
}

/** 山札の上から 1 枚取る。尽きたら即座にリフレッシュする。引けなければ card は null */
export function takeTop(pb: PlayerBoard, c: SeatCtx): { pb: PlayerBoard; card: Card | null } {
  let cur = refreshIfNeeded(pb, c);
  const [card, ...rest] = cur.piles.deck;
  if (!card) {
    noteLoss(c);
    return { pb: cur, card: null };
  }
  cur = refreshIfNeeded(withPile(cur, 'deck', rest), c);
  return { pb: cur, card };
}

/**
 * Action の最後に行うルール処理: 山札 0 枚のリフレッシュと、溜まったリフレッシュポイント
 * （山札の上 1 枚をクロックへ。キャンセルなし）。処理中に再び尽きれば再リフレッシュする。
 */
export function settle(pb: PlayerBoard, c: SeatCtx): PlayerBoard {
  let cur = refreshIfNeeded(pb, c);
  // 1 回のリフレッシュで控え室は空になるので必ず停止するが、念のため上限を置く
  for (let guard = 0; c.points > 0 && guard < 100; guard++) {
    c.points -= 1;
    const r = takeTop(cur, c);
    cur = r.pb;
    if (!r.card) break;
    cur = withPile(cur, 'clock', [r.card, ...cur.piles.clock]);
    c.notes.push(`${c.label}: リフレッシュポイント → クロック（${r.card.name}）`);
  }
  if (cur.piles.deck.length === 0 && cur.piles.waitingRoom.length === 0) noteLoss(c);
  return cur;
}

export function draw(pb: PlayerBoard, count: number, c: SeatCtx): Result<PlayerBoard, ActionError> {
  if (!validCount(count)) return err({ kind: 'invalid-count', count });
  let cur = pb;
  for (let i = 0; i < count; i++) {
    const r = takeTop(cur, c);
    cur = r.pb;
    if (!r.card) break;
    cur = withPile(cur, 'hand', [r.card, ...cur.piles.hand]);
  }
  return ok(cur);
}

export function shuffleDeck(pb: PlayerBoard, c: SeatCtx): PlayerBoard {
  return withPile(pb, 'deck', shuffled(pb.piles.deck, c.random));
}

/** 手札から選んだカードを控え室へ置き、同じ枚数を引く */
export function mulligan(pb: PlayerBoard, ids: readonly string[], c: SeatCtx): Result<PlayerBoard, ActionError> {
  if (new Set(ids).size !== ids.length) return err({ kind: 'duplicate-ids' });
  for (const id of ids) if (!pb.piles.hand.some((h) => h.instanceId === id)) return err({ kind: 'not-in-hand', instanceId: id });
  c.notes.push(`${c.label}: マリガン ${ids.length} 枚`);
  if (ids.length === 0) return ok(pb);
  const out = pb.piles.hand.filter((h) => ids.includes(h.instanceId));
  let cur = withPile(pb, 'hand', pb.piles.hand.filter((h) => !ids.includes(h.instanceId)));
  cur = withPile(cur, 'waitingRoom', [...out, ...cur.piles.waitingRoom]);
  return draw(cur, ids.length, c);
}

/** クロックフェイズ: 手札 1 枚をクロックへ置き、2 枚引く */
export function clockFromHand(pb: PlayerBoard, id: string, c: SeatCtx): Result<PlayerBoard, ActionError> {
  const card = pb.piles.hand.find((h) => h.instanceId === id);
  if (!card) return err({ kind: 'not-in-hand', instanceId: id });
  let cur = withPile(pb, 'hand', pb.piles.hand.filter((h) => h !== card));
  cur = withPile(cur, 'clock', [card, ...cur.piles.clock]);
  c.notes.push(`${c.label}: クロック（${card.name}）、2 枚ドロー`);
  return draw(cur, CLOCK_DRAW, c);
}

/** コストの支払い: ストックの上から count 枚を控え室へ */
export function payStock(pb: PlayerBoard, count: number): Result<PlayerBoard, ActionError> {
  if (!validCount(count)) return err({ kind: 'invalid-count', count });
  const stock = pb.piles.stock;
  if (stock.length < count) return err({ kind: 'insufficient-stock', required: count, actual: stock.length });
  // 1 枚ずつ控え室の上に置くので、最後に払ったカードが一番上
  const paid = stock.slice(0, count).reverse();
  return ok(withPile(withPile(pb, 'stock', stock.slice(count)), 'waitingRoom', [...paid, ...pb.piles.waitingRoom]));
}

/** トリガーチェック: 山札の上を 1 枚公開してストックへ（トリガーの効果は手動） */
export function triggerCheck(pb: PlayerBoard, c: SeatCtx): PlayerBoard {
  const r = takeTop(pb, c);
  if (!r.card) return r.pb;
  c.notes.push(`${c.label}: トリガーチェック（${r.card.name}／トリガー: ${r.card.trigger || 'なし'}）`);
  return withPile(r.pb, 'stock', [r.card, ...r.pb.piles.stock]);
}

/**
 * ダメージ: 1 点ずつ山札の上を公開する。クライマックスが出たらキャンセルし、
 * このダメージで公開したカード（CX を含む）だけを控え室へ置く。出なければ公開したカードをクロックへ置く。
 */
export function damage(pb: PlayerBoard, amount: number, c: SeatCtx): Result<PlayerBoard, ActionError> {
  if (!validCount(amount)) return err({ kind: 'invalid-count', count: amount });
  let cur = pb;
  const revealed: Card[] = [];
  for (let i = 0; i < amount; i++) {
    const r = takeTop(cur, c);
    cur = r.pb;
    if (!r.card) break;
    revealed.push(r.card);
    if (isClimax(r.card)) {
      c.notes.push(`${c.label}: ダメージ ${amount} → キャンセル（${names(revealed)}）→ 控え室`);
      return ok(withPile(cur, 'waitingRoom', [...[...revealed].reverse(), ...cur.piles.waitingRoom]));
    }
  }
  if (revealed.length > 0) c.notes.push(`${c.label}: ダメージ ${amount} → クロック（${names(revealed)}）`);
  return ok(withPile(cur, 'clock', [...[...revealed].reverse(), ...cur.piles.clock]));
}

/** レベルアップ: クロックの古い 7 枚から 1 枚をレベル置場へ、残り 6 枚を控え室へ */
export function levelUp(pb: PlayerBoard, id: string, c: SeatCtx): Result<PlayerBoard, ActionError> {
  const clock = pb.piles.clock;
  if (clock.length < LEVEL_UP_THRESHOLD) return err({ kind: 'level-up-unavailable', clock: clock.length });
  const oldest = clock.slice(-LEVEL_UP_THRESHOLD);
  const chosen = oldest.find((x) => x.instanceId === id);
  if (!chosen) return err({ kind: 'not-level-up-candidate', instanceId: id });
  const others = oldest.filter((x) => x !== chosen);
  let cur = withPile(pb, 'clock', clock.slice(0, -LEVEL_UP_THRESHOLD));
  cur = withPile(cur, 'level', [chosen, ...cur.piles.level]);
  cur = withPile(cur, 'waitingRoom', [...others, ...cur.piles.waitingRoom]);
  c.notes.push(`${c.label}: レベルアップ（${chosen.name}）→ レベル ${cur.piles.level.length}`);
  if (cur.piles.level.length >= 4) c.notes.push(`${c.label}: 敗北条件（レベル 4）`);
  return ok(cur);
}

/** レベルアップ待ちか（UI 表示用。クロックは公開情報なので、ビューからも呼べるようクロックだけを受け取る） */
export const needsLevelUp = (clock: readonly Card[]): boolean => clock.length >= LEVEL_UP_THRESHOLD;
export const levelUpCandidates = (clock: readonly Card[]): readonly Card[] => clock.slice(-LEVEL_UP_THRESHOLD);
