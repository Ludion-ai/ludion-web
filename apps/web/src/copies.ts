// 両方の言語の画面の文字（SPEC.md 9）。Worker は同時に両方の言語を描くので、両方を持つ。
// ブラウザは、今の言語の分だけを読む（main.tsx。LIGHT001）。だから、ブラウザで動くモジュールは、ここを読まない（useCopy を使う）。

import { copy, type Copy } from './copy';
import { copyEn } from './copy.en';
import type { Locale } from './i18n';

const COPIES: Record<Locale, Copy> = { ja: copy, en: copyEn };

export const copyFor = (locale: Locale): Copy => COPIES[locale];
