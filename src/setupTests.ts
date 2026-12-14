// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';

// jsdom には Web Crypto がない。アプリと同じく暗号論的乱数で動かすため Node の実装を入れる
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { webcrypto } = require('crypto');
if (!(globalThis as { crypto?: unknown }).crypto) Object.defineProperty(globalThis, 'crypto', { value: webcrypto });
