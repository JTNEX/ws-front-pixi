import type { Card } from '../../core/card';
import { emptyBoard, type Board, type Seat } from '../../core/board';

const IMAGES = [
  'gf_w33_t03', 'gf_w33_t04', 'gf_w33_t05', 'gf_w33_t06', 'gf_w33_t07',
  'gf_w33_t08', 'gf_w33_t09', 'gf_w33_t10', 'gf_w33_t11', 'gf_w33_t12',
  'gf_w33_p01', 'gf_w31_p01',
];

export function sampleDeck(seat: Seat, size = 20): Card[] {
  return Array.from({ length: size }, (_, i) => {
    const image = IMAGES[i % IMAGES.length];
    return {
      instanceId: `s${seat}-${i}`,
      cardNo: image,
      name: `サンプルカード ${i + 1}`,
      cardType: 'Character',
      level: i % 4,
      cost: i % 3,
      power: 1000 * ((i % 9) + 1),
      soul: (i % 2) + 1,
      color: 'Yellow',
      trigger: '',
      features: [],
      title: '',
      flavor: '',
      text: 'ローカル動作確認用のカードです',
      imageURL: `/images/${image}.png`,
    };
  });
}

export function sampleBoard(): Board {
  const b = emptyBoard();
  return {
    0: { ...b[0], piles: { ...b[0].piles, deck: sampleDeck(0) } },
    1: { ...b[1], piles: { ...b[1].piles, deck: sampleDeck(1) } },
  };
}
