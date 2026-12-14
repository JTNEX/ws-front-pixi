import { CLIMAX_TYPE, type Card } from '../../core/card';
import { emptyBoard, type Board, type Seat } from '../../core/board';
import { newGame, type Game } from '../../core/game';

const IMAGES = [
  'gf_w33_t03', 'gf_w33_t04', 'gf_w33_t05', 'gf_w33_t06', 'gf_w33_t07',
  'gf_w33_t08', 'gf_w33_t09', 'gf_w33_t10', 'gf_w33_t11', 'gf_w33_t12',
  'gf_w33_p01',
];

/** WS の構築ルールに合わせた 50 枚（うちクライマックス 8 枚）。並びはシャッフル前の固定順 */
export const DECK_SIZE = 50;
export const CLIMAX_COUNT = 8;

export function sampleDeck(seat: Seat, size = DECK_SIZE, climaxes = CLIMAX_COUNT): Card[] {
  // クライマックスはデッキ全体に均等に散らす
  const step = Math.floor(size / Math.max(1, climaxes));
  return Array.from({ length: size }, (_, i) => {
    const image = IMAGES[i % IMAGES.length];
    const isCx = climaxes > 0 && i % step === step - 1 && Math.floor(i / step) < climaxes;
    return {
      instanceId: `s${seat}-${i}`,
      cardNo: image,
      name: isCx ? `サンプルCX ${Math.floor(i / step) + 1}` : `サンプルカード ${i + 1}`,
      cardType: isCx ? CLIMAX_TYPE : 'Character',
      level: isCx ? 0 : i % 4,
      cost: isCx ? 0 : i % 3,
      power: isCx ? 0 : 1000 * ((i % 9) + 1),
      soul: isCx ? 0 : (i % 2) + 1,
      color: 'Yellow',
      trigger: isCx ? 'ソウル+2' : i % 5 === 0 ? 'ソウル' : '',
      features: [],
      title: '',
      flavor: '',
      text: isCx ? 'ローカル動作確認用のクライマックスです' : 'ローカル動作確認用のカードです',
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

/** 準備フェイズから始まるゲーム。シャッフル・ドロー・マリガンはプレイヤーが行う */
export const sampleGame = (): Game => newGame(sampleBoard());
