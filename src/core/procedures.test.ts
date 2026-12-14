import { mulberry32 } from './rng';
import { makeCard } from '../testing/fixtures';
import { applyAction, type Action } from './actions';
import { emptyBoard, PILE_ZONES, SEATS, type Board, type PlayerBoard, type Seat } from './board';
import { CLIMAX_TYPE, type Card } from './card';
import { newGame, type Game, type Phase } from './game';

const cx = (name = 'CX') => makeCard({ name, cardType: CLIMAX_TYPE, trigger: 'ソウル+2' });
const ch = (name?: string) => makeCard(name ? { name } : {});

function gameWith(p0: Partial<Record<keyof PlayerBoard['piles'], Card[]>> & { stage?: PlayerBoard['stage']; climax?: Card | null }, phase: Phase = 'main'): Game {
  const b = emptyBoard();
  const { stage, climax, ...piles } = p0;
  const pb: PlayerBoard = { ...b[0], piles: { ...b[0].piles, ...piles }, stage: stage ?? b[0].stage, climax: climax ?? null };
  const g = newGame({ ...b, 0: pb, 1: { ...b[1], piles: { ...b[1].piles, deck: [ch(), ch(), ch()] } } } as Board);
  return { ...g, turn: { ...g.turn, phase } };
}

function apply(g: Game, a: Action, seed = 1) {
  const r = applyAction(g, a, mulberry32(seed));
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
}

const ids = (cards: readonly Card[]) => cards.map((c) => c.name);

describe('damage（防御側が自分の席に送る）', () => {
  test('キャンセルされなければ公開したカードをクロックへ（最後に公開したものが最新）', () => {
    const [a, b2, c] = [ch('a'), ch('b'), ch('c')];
    const { game, notes } = apply(gameWith({ deck: [a, b2, c, ch('d')] }), { type: 'damage', seat: 0, amount: 3 });
    expect(ids(game.players[0].piles.clock)).toEqual(['c', 'b', 'a']);
    expect(game.players[0].piles.deck).toHaveLength(1);
    expect(notes[0]).toContain('クロック');
  });

  test('クライマックスでキャンセル: このダメージで公開したカードだけを控え室へ、残りは与えない', () => {
    const other = ch('解決領域にあった別のカード');
    const g = gameWith({ deck: [ch('a'), cx('CX'), ch('c'), ch('d')], resolution: [other], waitingRoom: [ch('wr')] });
    const { game, notes } = apply(g, { type: 'damage', seat: 0, amount: 3 });
    const p = game.players[0].piles;
    expect(p.clock).toEqual([]);
    expect(ids(p.waitingRoom)).toEqual(['CX', 'a', 'wr']);
    expect(ids(p.deck)).toEqual(['c', 'd']); // 3 点目は与えない
    expect(p.resolution).toEqual([other]); // 解決領域のほかのカードには触れない
    expect(notes[0]).toContain('キャンセル');
  });

  test('ダメージの途中で山札が尽きたら即リフレッシュし、続行。リフレッシュポイントは最後', () => {
    const g = gameWith({ deck: [ch('a')], waitingRoom: [ch('w1'), ch('w2'), ch('w3')] });
    const { game, notes } = apply(g, { type: 'damage', seat: 0, amount: 2 });
    const p = game.players[0].piles;
    // a（公開中なのでリフレッシュに含まれない）+ 山札から 1 枚 → クロック、さらにリフレッシュポイントで 1 枚
    expect(p.clock).toHaveLength(3);
    expect(p.clock.map((c) => c.name)).toContain('a');
    expect(p.deck).toHaveLength(1);
    expect(p.waitingRoom).toEqual([]);
    expect(notes.some((n) => n.includes('リフレッシュ（控え室 3 枚'))).toBe(true);
    expect(notes.some((n) => n.includes('リフレッシュポイント'))).toBe(true);
  });

  test('山札も控え室も空ならエラーにせず、処理できた分を適用して敗北条件を知らせる', () => {
    const r = applyAction(gameWith({ deck: [ch('a')] }), { type: 'damage', seat: 0, amount: 3 }, mulberry32(1));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.game.players[0].piles.clock).toHaveLength(1);
    expect(r.value.notes.filter((n) => n.includes('敗北条件'))).toHaveLength(1);
  });

  test('不正な量はエラー', () => {
    expect(applyAction(gameWith({ deck: [ch()] }), { type: 'damage', seat: 0, amount: 0 }, mulberry32(1))).toMatchObject({ ok: false, error: { kind: 'invalid-count' } });
  });
});

describe('ドロー・クロック・トリガー・ストック', () => {
  test('clockFromHand: 手札 1 枚をクロックへ置き 2 枚引く', () => {
    const h = ch('h');
    const { game } = apply(gameWith({ hand: [h], deck: [ch('1'), ch('2'), ch('3')] }), { type: 'clockFromHand', seat: 0, instanceId: h.instanceId });
    expect(game.players[0].piles.clock).toEqual([h]);
    expect(ids(game.players[0].piles.hand)).toEqual(['2', '1']);
  });

  test('triggerCheck: 山札の上をストックへ置き、トリガーをログに出す', () => {
    const top = cx('X');
    const { game, notes } = apply(gameWith({ deck: [top, ch()] }), { type: 'triggerCheck', seat: 0 });
    expect(game.players[0].piles.stock[0]).toBe(top);
    expect(notes[0]).toContain('ソウル+2');
  });

  test('payStock: 足りなければ拒否、払ったカードは控え室へ', () => {
    const g = gameWith({ deck: [ch()], stock: [ch('s1'), ch('s2')] });
    expect(applyAction(g, { type: 'payStock', seat: 0, count: 3 }, mulberry32(1))).toMatchObject({ ok: false, error: { kind: 'insufficient-stock' } });
    expect(ids(apply(g, { type: 'payStock', seat: 0, count: 2 }).game.players[0].piles.waitingRoom)).toEqual(['s2', 's1']);
  });

  test('同じ乱数列なら同じ結果（テストで固定できる）', () => {
    const deck = Array.from({ length: 20 }, (_, i) => ch(`${i}`));
    const g = gameWith({ deck });
    const a = apply(g, { type: 'shuffleDeck', seat: 0 }, 99).game.players[0].piles.deck;
    const b = apply(g, { type: 'shuffleDeck', seat: 0 }, 99).game.players[0].piles.deck;
    expect(a).toEqual(b);
    expect(a).not.toEqual(deck);
  });

  test('mulligan は準備フェイズだけ', () => {
    const h = ch('h');
    const g = gameWith({ hand: [h], deck: [ch('n'), ch()] }, 'setup');
    const { game } = apply(g, { type: 'mulligan', seat: 0, instanceIds: [h.instanceId] });
    expect(ids(game.players[0].piles.hand)).toEqual(['n']);
    expect(game.players[0].piles.waitingRoom).toEqual([h]);
    expect(applyAction({ ...g, turn: { ...g.turn, phase: 'main' } }, { type: 'mulligan', seat: 0, instanceIds: [] }, mulberry32(1))).toMatchObject({
      ok: false,
      error: { kind: 'wrong-phase' },
    });
  });
});

describe('levelUp', () => {
  test('クロックの古い 7 枚から選んだ 1 枚をレベルへ、残り 6 枚を控え室へ。新しいカードはクロックに残る', () => {
    // index 0 が最新: n1, n2 が新しく、o1..o7 が古い 7 枚
    const clock = [ch('n1'), ch('n2'), ...Array.from({ length: 7 }, (_, i) => ch(`o${i + 1}`))];
    const g = gameWith({ deck: [ch()], clock });
    expect(applyAction(g, { type: 'levelUp', seat: 0, instanceId: clock[0].instanceId }, mulberry32(1))).toMatchObject({
      ok: false,
      error: { kind: 'not-level-up-candidate' },
    });
    const { game } = apply(g, { type: 'levelUp', seat: 0, instanceId: clock[4].instanceId });
    const p = game.players[0].piles;
    expect(ids(p.level)).toEqual(['o3']);
    expect(ids(p.clock)).toEqual(['n1', 'n2']);
    expect(p.waitingRoom).toHaveLength(6);
  });

  test('7 枚未満はできない', () => {
    expect(applyAction(gameWith({ deck: [ch()], clock: [ch()] }), { type: 'levelUp', seat: 0, instanceId: 'x' }, mulberry32(1))).toMatchObject({
      ok: false,
      error: { kind: 'level-up-unavailable' },
    });
  });
});

describe('フェイズ遷移', () => {
  test('ターンプレイヤー以外は進められない', () => {
    expect(applyAction(gameWith({ deck: [ch()] }), { type: 'nextPhase', seat: 1 }, mulberry32(1))).toMatchObject({ ok: false, error: { kind: 'not-your-turn', active: 0 } });
  });

  test('準備 → スタンド（レストのキャラをスタンド）→ ドロー（1 枚引く）', () => {
    const rested = { card: ch('r'), orientation: 'rest' as const };
    const reversed = { card: ch('v'), orientation: 'reverse' as const };
    let g = gameWith({ deck: [ch('top'), ch()], stage: [rested, reversed, null, null, null] }, 'setup');
    g = apply(g, { type: 'mulligan', seat: 0, instanceIds: [] }).game;
    g = apply(g, { type: 'mulligan', seat: 1, instanceIds: [] }).game;
    g = apply(g, { type: 'nextPhase', seat: 0 }).game;
    expect(g.turn).toEqual({ number: 1, active: 0, phase: 'stand' });
    expect(g.players[0].stage[0]?.orientation).toBe('stand');
    expect(g.players[0].stage[1]?.orientation).toBe('reverse'); // リバースはスタンドしない
    g = apply(g, { type: 'nextPhase', seat: 0 }).game;
    expect(g.turn.phase).toBe('draw');
    expect(ids(g.players[0].piles.hand)).toEqual(['top']);
  });

  test('アンコールステップ: 両席のリバースのキャラを控え室へ置き、アンコール候補にする', () => {
    const v0 = { card: ch('v0'), orientation: 'reverse' as const };
    const v1 = { card: ch('v1'), orientation: 'reverse' as const };
    let g = gameWith({ deck: [ch()], stage: [null, v0, null, null, null] }, 'attack');
    g = { ...g, players: { ...g.players, 1: { ...g.players[1], stage: [null, null, v1, null, null] } } };
    g = apply(g, { type: 'nextPhase', seat: 0 }).game;
    expect(g.turn.phase).toBe('encore');
    expect(g.players[0].encoreSlots).toEqual({ [v0.card.instanceId]: 1 });
    expect(g.players[1].encoreSlots).toEqual({ [v1.card.instanceId]: 2 });
    expect(g.players[1].piles.waitingRoom).toEqual([v1.card]);
  });

  test('エンドを出るとき: CX を控え室へ、アンコール候補を消し、ターン交代して相手のスタンド', () => {
    const climax = cx('CX');
    let g = gameWith({ deck: [ch()], climax }, 'end');
    g = { ...g, players: { ...g.players, 0: { ...g.players[0], encoreSlots: { x: 0 } }, 1: { ...g.players[1], stage: [{ card: ch('p1'), orientation: 'rest' }, null, null, null, null] } } };
    g = apply(g, { type: 'nextPhase', seat: 0 }).game;
    expect(g.turn).toEqual({ number: 2, active: 1, phase: 'stand' });
    expect(g.players[0].climax).toBeNull();
    expect(g.players[0].piles.waitingRoom[0]).toBe(climax);
    expect(g.players[0].encoreSlots).toEqual({});
    expect(g.players[1].stage[0]?.orientation).toBe('stand');
  });
});

describe('不変条件', () => {
  const allIds = (g: Game) =>
    SEATS.flatMap((s: Seat) => {
      const pb = g.players[s];
      return [
        ...PILE_ZONES.flatMap((z) => pb.piles[z].map((c) => c.instanceId)),
        ...pb.stage.flatMap((sc) => (sc ? [sc.card.instanceId] : [])),
        ...(pb.climax ? [pb.climax.instanceId] : []),
      ];
    }).sort();

  test('任意の操作列の後も、カードの総数と instanceId の集合が保存される', () => {
    const deck0 = [...Array.from({ length: 22 }, () => ch()), cx(), cx(), cx()];
    let g = gameWith({ deck: deck0, stock: [ch(), ch(), ch(), ch()] }, 'setup');
    const before = allIds(g);
    // 決定的な疑似乱数で操作を選ぶ（テストの seed は固定）
    let x = 12345;
    const rnd = (n: number) => {
      x = (x * 1103515245 + 12345) % 2147483648;
      return x % n;
    };
    for (let step = 0; step < 400; step++) {
      const p = g.players[0];
      const pick = <T,>(xs: readonly T[]) => xs[rnd(xs.length)];
      const candidates: Action[] = [
        { type: 'draw', seat: 0, count: 1 + rnd(3) },
        { type: 'damage', seat: 0, amount: 1 + rnd(4) },
        { type: 'triggerCheck', seat: 0 },
        { type: 'shuffleDeck', seat: 0 },
        { type: 'payStock', seat: 0, count: 1 + rnd(2) },
        { type: 'nextPhase', seat: g.turn.active },
        { type: 'move', move: { seat: 0, from: { zone: 'hand', index: 0 }, to: { zone: 'stage', index: rnd(5) } } },
        { type: 'orient', seat: 0, slot: rnd(5), orientation: pick(['stand', 'rest', 'reverse'] as const) },
      ];
      if (p.piles.hand.length > 0) candidates.push({ type: 'clockFromHand', seat: 0, instanceId: pick(p.piles.hand).instanceId });
      if (p.piles.clock.length >= 7) candidates.push({ type: 'levelUp', seat: 0, instanceId: p.piles.clock[p.piles.clock.length - 1].instanceId });
      const enc = Object.keys(p.encoreSlots);
      if (enc.length > 0) candidates.push({ type: 'encore', seat: 0, instanceId: pick(enc) });
      const r = applyAction(g, pick(candidates), mulberry32(rnd(1000)));
      if (r.ok) g = r.value.game;
      expect(allIds(g)).toEqual(before);
    }
  });
});

describe('準備フェイズのマリガン', () => {
  test('両者のマリガン（0 枚でも可）が済むまで準備から進めない', () => {
    let g = gameWith({ deck: [ch(), ch()] }, 'setup');
    expect(applyAction(g, { type: 'nextPhase', seat: 0 }, mulberry32(1))).toEqual({ ok: false, error: { kind: 'opponent-not-ready', waiting: 0 } });
    g = apply(g, { type: 'mulligan', seat: 0, instanceIds: [] }).game;
    expect(applyAction(g, { type: 'nextPhase', seat: 0 }, mulberry32(1))).toEqual({ ok: false, error: { kind: 'opponent-not-ready', waiting: 1 } });
    g = apply(g, { type: 'mulligan', seat: 1, instanceIds: [] }).game;
    expect(applyAction(g, { type: 'nextPhase', seat: 0 }, mulberry32(1)).ok).toBe(true);
  });

  test('マリガンは 1 人 1 回、準備フェイズのみ', () => {
    let g = gameWith({ deck: [ch(), ch()], hand: [ch('h1')] }, 'setup');
    g = apply(g, { type: 'mulligan', seat: 0, instanceIds: [] }).game;
    expect(applyAction(g, { type: 'mulligan', seat: 0, instanceIds: ['h1'] }, mulberry32(1))).toMatchObject({ ok: false, error: { kind: 'already-mulliganed' } });
    const main = gameWith({ deck: [ch()], hand: [ch('h1')] }, 'main');
    expect(applyAction(main, { type: 'mulligan', seat: 0, instanceIds: [] }, mulberry32(1))).toMatchObject({ ok: false, error: { kind: 'wrong-phase' } });
  });

  test('同じカードを 2 回指定したら duplicate-ids（手札にないとは言わない）', () => {
    const g = gameWith({ deck: [ch(), ch()], hand: [ch('h1')] }, 'setup');
    expect(applyAction(g, { type: 'mulligan', seat: 0, instanceIds: ['h1', 'h1'] }, mulberry32(1))).toMatchObject({ ok: false, error: { kind: 'duplicate-ids' } });
  });
});
