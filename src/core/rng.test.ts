import { isSeed, mulberry32, shuffled } from './rng';

test('同じ seed なら同じ並び（クライアント間で再現できる）', () => {
  const items = Array.from({ length: 50 }, (_, i) => i);
  expect(shuffled(items, mulberry32(42))).toEqual(shuffled(items, mulberry32(42)));
  expect(shuffled(items, mulberry32(42))).not.toEqual(shuffled(items, mulberry32(43)));
});

test('シャッフルは要素を失わず、入力を変更しない', () => {
  const items = Object.freeze([1, 2, 3, 4, 5]);
  const out = shuffled(items, mulberry32(7));
  expect([...out].sort()).toEqual([1, 2, 3, 4, 5]);
});

test('おおむね一様（各位置に各要素がほぼ均等に来る）', () => {
  const counts = [0, 0, 0, 0];
  const random = mulberry32(1);
  for (let i = 0; i < 4000; i++) counts[shuffled([0, 1, 2, 3], random)[0]]++;
  for (const c of counts) expect(c).toBeGreaterThan(850);
});

test.each([
  [0, true],
  [0xffffffff, true],
  [-1, false],
  [1.5, false],
  [2 ** 32, false],
  ['1', false],
])('isSeed(%p) = %p', (v, expected) => expect(isSeed(v)).toBe(expected));
