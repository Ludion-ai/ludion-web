import { WANT_LIMITS_TEXT } from './want';

/**
 * 入口やハブの欄に書いた物を、「作る」の最初の段へ持っていく（DESIGN002）。
 * URL には入れない（URL は GA4 に届くため）。このタブの sessionStorage に置き、読んだら消す。
 */
const CARRY_KEY = 'ld-want-carry';
export function carryWant(text: string): void {
  try {
    if (text.trim() === '') sessionStorage.removeItem(CARRY_KEY);
    else sessionStorage.setItem(CARRY_KEY, text.slice(0, WANT_LIMITS_TEXT.want));
  } catch {
    // 置けないときは、何も持っていかない
  }
}
export function takeCarriedWant(): string {
  try {
    const text = sessionStorage.getItem(CARRY_KEY) ?? '';
    sessionStorage.removeItem(CARRY_KEY);
    return text;
  } catch {
    return '';
  }
}
