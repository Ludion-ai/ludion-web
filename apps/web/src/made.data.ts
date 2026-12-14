// 作られた物の数（基板の大きさ、層、部品の数）。scripts/make-made-data.mjs が、設計の道具のビルドの出力から作る。手で書き換えない。
// 中身の全部（基板の図、部品の一覧）は public/site/made/<slug>.json、立体の形は public/site/made/<slug>.glb。

import type { MadeSlug } from './made';

export interface MadeFacts {
  /** 組み立てた立体の幅、奥行き、高さ（mm、キーやつまみを含む） */
  outer: [number, number, number];
  /** 基板の幅、奥行き、厚さ（mm）と、銅の層の数 */
  board: { w: number; h: number; t: number; layers: number };
  /** 基板に載る部品の数 */
  parts: number;
  /** 部品の一覧の行の数（同じ種類、同じ値をまとめた数） */
  groups: number;
  /** キーの頭（ふたと一緒に動く物）があるか */
  caps: boolean;
}

export const MADE_FACTS: Record<MadeSlug, MadeFacts> = {
  'keypad-4': {
    outer: [
      62.05,
      44.45,
      27.03
    ],
    board: {
      w: 58.1,
      h: 40.1,
      t: 1.6,
      layers: 2
    },
    parts: 33,
    groups: 14,
    caps: true
  },
  'keypad-knob': {
    outer: [
      70.05,
      63.5,
      30.8
    ],
    board: {
      w: 66.1,
      h: 59.15,
      t: 1.6,
      layers: 2
    },
    parts: 34,
    groups: 15,
    caps: true
  },
  lamp: {
    outer: [
      33.95,
      24.35,
      11.93
    ],
    board: {
      w: 30,
      h: 20,
      t: 1.6,
      layers: 2
    },
    parts: 5,
    groups: 4,
    caps: false
  },
  'light-3': {
    outer: [
      47.95,
      24.35,
      11.93
    ],
    board: {
      w: 44,
      h: 20,
      t: 1.6,
      layers: 2
    },
    parts: 9,
    groups: 4,
    caps: false
  }
};
