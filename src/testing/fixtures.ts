import type { Card } from '../core/card';

let seq = 0;
export function makeCard(overrides: Partial<Card> = {}): Card {
  seq += 1;
  return {
    instanceId: `c${seq}`,
    cardNo: 'TEST/001',
    name: `テストカード${seq}`,
    cardType: 'Character',
    level: 0,
    cost: 0,
    power: 1000,
    soul: 1,
    color: 'Yellow',
    trigger: '',
    features: [],
    title: '',
    flavor: '',
    text: '',
    imageURL: '/images/empty.png',
    ...overrides,
  };
}
