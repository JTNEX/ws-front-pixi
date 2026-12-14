import { Assets, Texture } from 'pixi.js';
import { useEffect, useState } from 'react';

/** 読み込みに失敗した URL と時刻。一時的な失敗で永久にフォールバックし続けないよう、一定時間で再試行する */
const failedAt = new Map<string, number>();
const RETRY_AFTER_MS = 60_000;
const recentlyFailed = (url: string) => {
  const t = failedAt.get(url);
  return t !== undefined && Date.now() - t < RETRY_AFTER_MS;
};
const cached = (url: string): Texture | null => (Assets.cache.has(url) ? (Assets.get<Texture>(url) ?? null) : null);

/**
 * 画像をテクスチャとして読み込む。失敗したら fallback を使う。
 * @pixi/react の `image` prop は読み込み失敗を未処理の Promise 拒否として投げてしまう
 * （開発サーバではエラーオーバーレイになる）ので、カード画像はこのフック経由で読む。
 */
export function useTexture(url: string, fallback: string): Texture | null {
  const [texture, setTexture] = useState<Texture | null>(() => cached(url));

  useEffect(() => {
    let active = true;
    const load = (u: string) => Assets.load<Texture>(u);
    const target = recentlyFailed(url) ? fallback : url;
    // URL が変わったら、読み込み中に前の画像（別のカード）を出し続けない
    setTexture(cached(target));
    load(target).then(
      (t) => active && setTexture(t),
      () => {
        if (url !== fallback) failedAt.set(url, Date.now());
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
