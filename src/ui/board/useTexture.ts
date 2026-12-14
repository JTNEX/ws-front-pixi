import { Assets, Texture } from 'pixi.js';
import { useEffect, useState } from 'react';

/** 読み込みに失敗した URL（以後は最初からフォールバックを使う） */
const failed = new Set<string>();

/**
 * 画像をテクスチャとして読み込む。失敗したら fallback を使う。
 * @pixi/react の `image` prop は読み込み失敗を未処理の Promise 拒否として投げてしまう
 * （開発サーバではエラーオーバーレイになる）ので、カード画像はこのフック経由で読む。
 */
export function useTexture(url: string, fallback: string): Texture | null {
  const [texture, setTexture] = useState<Texture | null>(null);

  useEffect(() => {
    let active = true;
    const load = (u: string) => Assets.load<Texture>(u);
    const target = failed.has(url) ? fallback : url;
    load(target).then(
      (t) => active && setTexture(t),
      () => {
        failed.add(url);
        load(fallback).then(
          (t) => active && setTexture(t),
          () => active && setTexture(Texture.EMPTY),
        );
      },
    );
    return () => {
      active = false;
    };
  }, [url, fallback]);

  return texture;
}
