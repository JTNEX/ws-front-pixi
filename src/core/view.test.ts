import { makeCard } from '../testing/fixtures';
import { applyAction, logLines, type Action } from './actions';
import { emptyBoard, PILE_ZONES, SEATS } from './board';
import { CLIMAX_TYPE, type Card } from './card';
import { newGame, type Game } from './game';
import type { SeatChoice } from './ports';
import { mulberry32 } from './rng';
import { handleAction } from './room';
import { canSee, viewFor } from './view';

/** 名前が他の名前の部分文字列にならないよう括弧で囲む（「1」が「12」に含まれる誤検知を避ける） */
let n = 0;
const card = (climax = false): Card => {
  n += 1;
  return makeCard({ name: `«${n}»`, ...(climax ? { cardType: CLIMAX_TYPE, trigger: 'ソウル+2' } : {}) });
};
const cards = (k: number) => Array.from({ length: k }, () => card());

function startGame(): Game {
  const b = emptyBoard();
  const deck = () => [...cards(20), card(true), card(true)];
  return newGame({
    0: { ...b[0], piles: { ...b[0].piles, deck: deck(), hand: cards(5), stock: cards(4) } },
    1: { ...b[1], piles: { ...b[1].piles, deck: deck(), hand: cards(5), stock: cards(4) } },
  });
}

/** viewer から見えないカードと、その場所（席/ゾーン） */
const hiddenWithPlace = (g: Game, viewer: SeatChoice): { card: Card; place: string }[] =>
  SEATS.flatMap((s) =>
    PILE_ZONES.filter((z) => !canSee(z, s, viewer)).flatMap((z) => g.players[s].piles[z].map((card) => ({ card, place: `${s}/${z}` }))),
  );
const hiddenFrom = (g: Game, viewer: SeatChoice): Card[] => hiddenWithPlace(g, viewer).map((h) => h.card);
/** JSON 上の instanceId（引用符込みで探す。「c2」が「c23」に含まれる誤検知を避ける） */
const idInJson = (c: Card) => JSON.stringify(c.instanceId);

const VIEWERS: readonly SeatChoice[] = [0, 1, 'observer'];

describe('viewFor', () => {
  test.each(VIEWERS)('視点 %p: 見えないカードは名前も instanceId も含まない', (viewer) => {
    const g = startGame();
    const json = JSON.stringify(viewFor(g, viewer));
    const hidden = hiddenFrom(g, viewer);
    expect(hidden.length).toBeGreaterThan(0);
    for (const c of hidden) {
      expect(json).not.toContain(idInJson(c));
      expect(json).not.toContain(c.name);
    }
  });

  test('自分の手札だけが見え、山札とストックは自分にも見えない。枚数は全員に見える', () => {
    const g = startGame();
    const v = viewFor(g, 0);
    expect(v.viewer).toBe(0);
    expect(v.players[0].piles.hand.cards).toEqual(g.players[0].piles.hand);
    expect(v.players[1].piles.hand).toEqual({ count: 5, cards: null });
    expect(v.players[0].piles.deck).toEqual({ count: 22, cards: null });
    expect(v.players[0].piles.stock).toEqual({ count: 4, cards: null });
    expect(viewFor(g, 'observer').players[0].piles.hand.cards).toBeNull();
  });
});

describe('handleAction（権威側）', () => {
  test('相手の席・観戦者の操作は拒否', () => {
    const g = startGame();
    expect(handleAction(g, 1, { type: 'draw', seat: 0, count: 1 }, mulberry32(1))).toEqual({ ok: false, error: 'P0 を操作する権限がありません' });
    expect(handleAction(g, 'observer', { type: 'draw', seat: 0, count: 1 }, mulberry32(1)).ok).toBe(false);
  });

  test('適用結果と公開ログを返す', () => {
    const r = handleAction(startGame(), 0, { type: 'draw', seat: 0, count: 2 }, mulberry32(1));
    expect(r.ok && r.value.log).toEqual(['P0: 2 枚ドロー']);
  });
});

describe('ログから隠蔽情報が漏れない（任意の操作列）', () => {
  // 操作で場所が変わったカード（トリガーチェックで山札 → ストックなど）は、ルール上公開されることがあるので対象外
  test('操作の前後で同じ非公開ゾーンにあるカードは、ログにもその席のビューにも出ない', () => {
    let g = startGame();
    g = { ...g, turn: { ...g.turn, phase: 'main' }, mulliganDone: { 0: true, 1: true } };
    let x = 4242;
    const rnd = (k: number) => {
      x = (x * 1103515245 + 12345) % 2147483648;
      return x % k;
    };
    const pick = <T,>(xs: readonly T[]) => xs[rnd(xs.length)];
    let checked = 0;
    for (let step = 0; step < 300; step++) {
      const seat = g.turn.active;
      const p = g.players[seat];
      const candidates: Action[] = [
        { type: 'draw', seat, count: 1 + rnd(2) },
        { type: 'damage', seat, amount: 1 + rnd(3) },
        { type: 'triggerCheck', seat },
        { type: 'shuffleDeck', seat },
        { type: 'payStock', seat, count: 1 },
        { type: 'nextPhase', seat },
        { type: 'move', move: { seat, from: { zone: 'hand', index: rnd(Math.max(1, p.piles.hand.length)) }, to: { zone: 'stage', index: rnd(5) } } },
        { type: 'move', move: { seat, from: { zone: 'deck', index: rnd(3) }, to: { zone: 'hand', index: 0 } } },
        { type: 'move', move: { seat, from: { zone: 'hand', index: 0 }, to: { zone: 'deck', index: rnd(3) } } },
      ];
      if (p.piles.hand.length > 0) candidates.push({ type: 'clockFromHand', seat, instanceId: pick(p.piles.hand).instanceId });
      if (p.piles.clock.length >= 7) candidates.push({ type: 'levelUp', seat, instanceId: p.piles.clock[p.piles.clock.length - 1].instanceId });
      const action = pick(candidates);
      const r = applyAction(g, action, mulberry32(rnd(1000)));
      if (!r.ok) continue;
      const after = r.value.game;
      const log = logLines(action, r.value).join('\n');
      for (const viewer of VIEWERS) {
        const afterPlaces = new Set(hiddenWithPlace(after, viewer).map((h) => `${h.card.instanceId}@${h.place}`));
        const stayedHidden = hiddenWithPlace(g, viewer)
          .filter((h) => afterPlaces.has(`${h.card.instanceId}@${h.place}`))
          .map((h) => h.card);
        const viewJson = JSON.stringify(viewFor(after, viewer));
        for (const c of stayedHidden) {
          expect(log).not.toContain(c.name);
          expect(viewJson).not.toContain(idInJson(c));
          checked += 1;
        }
      }
      g = after;
    }
    expect(checked).toBeGreaterThan(1000);
  });
});
