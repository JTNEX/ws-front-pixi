import { TextStyle } from 'pixi.js';

// 旧実装は描画のたびに TextStyle を生成していた。共有して使い回す。
export const countStyle = new TextStyle({
  align: 'center',
  fontFamily: '"Source Sans Pro", Helvetica, sans-serif',
  fontSize: 40,
  fill: ['#ffffff'],
  stroke: '#000000',
  strokeThickness: 5,
});

export const detailStyle = new TextStyle({
  align: 'center',
  fontFamily: '"Source Sans Pro", Helvetica, sans-serif',
  fontSize: 24,
  wordWrap: true,
  wordWrapWidth: 300,
  breakWords: true,
});
