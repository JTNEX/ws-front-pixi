import * as fs from 'fs';
import * as path from 'path';
import { isClimax } from '../../core/card';
import { CLIMAX_COUNT, DECK_SIZE, sampleDeck } from './sampleDeck';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('WS の構築ルール: 50 枚、うちクライマックス 8 枚、instanceId は一意', () => {
  const deck = sampleDeck(0);
  expect(deck).toHaveLength(DECK_SIZE);
  expect(deck.filter(isClimax)).toHaveLength(CLIMAX_COUNT);
  expect(new Set(deck.map((c) => c.instanceId)).size).toBe(DECK_SIZE);
});

test('参照する画像はすべて public/ に実在する本物の PNG（中身がエラー XML の画像が混入していた）', () => {
  const urls = new Set(sampleDeck(0).map((c) => c.imageURL));
  for (const url of Array.from(urls)) {
    const file = path.join(__dirname, '../../../public', url);
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.readFileSync(file).subarray(0, 8).equals(PNG_MAGIC)).toBe(true);
  }
});
