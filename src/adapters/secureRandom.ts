import type { Random } from '../core/rng';

type GetRandomValues = (array: Uint32Array) => Uint32Array;

/**
 * 暗号論的乱数から [0, 1) を作る（53bit）。シャッフルの結果を、公開されたカードから逆算されないようにする。
 * 呼んだ時点で乱数源がなければ例外にする（予測できる乱数に黙って落とさない）。
 */
export function makeSecureRandom(getRandomValues: GetRandomValues | undefined): Random {
  return () => {
    if (!getRandomValues) throw new Error('暗号論的乱数（crypto.getRandomValues）が使えません');
    const v = getRandomValues(new Uint32Array(2));
    return (v[0] * 2 ** 21 + (v[1] >>> 11)) / 2 ** 53;
  };
}

const webCrypto = (globalThis as { crypto?: { getRandomValues?: GetRandomValues } }).crypto;

export const secureRandom: Random = makeSecureRandom(webCrypto?.getRandomValues?.bind(webCrypto));
