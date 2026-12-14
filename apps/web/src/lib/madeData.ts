// 作られた物の1件の中身（DESIGN004）。基板の図と部品の一覧。scripts/make-made-data.mjs が、設計の道具の出力から作った物を読む。
// 置き場は public/site/made/<slug>.json（自分のサイト）。値段、メーカーの名前、型番は入っていない。

import type { MadeSlug } from '../made';

export const PART_KINDS = ['resistor', 'capacitor', 'led-white', 'mcu', 'usbc-data', 'usbc-power', 'button', 'keyswitch', 'encoder', 'flash', 'crystal', 'esd', 'regulator'] as const;
export type PartKind = (typeof PART_KINDS)[number];

export interface MadePart {
  /** 基板の上の記号（R1、C3） */
  ref: string;
  kind: PartKind;
  /** 値（220 Ω、100 nF、3.3 V）。ない部品は空 */
  value: string;
  /** 上から見た箱：左上の x、y と、幅、高さ（mm） */
  box: [number, number, number, number];
}

interface Stroke {
  w: number;
  d: string;
}

export interface MadeData {
  slug: MadeSlug;
  board: { w: number; h: number; t: number; layers: number };
  /** 基板の外形の箱：左上の x、y と、幅、高さ（mm） */
  view: [number, number, number, number];
  draw: { outline: string; traces: Stroke[]; pads: string; silk: Stroke[]; holes: number[][] };
  parts: MadePart[];
}

/** 同じ種類、同じ値の部品を、1行にまとめた物。 */
export interface PartGroup {
  key: string;
  kind: PartKind;
  value: string;
  refs: string[];
}

export function groupParts(parts: readonly MadePart[]): PartGroup[] {
  const groups = new Map<string, PartGroup>();
  for (const part of parts) {
    const key = `${part.kind}:${part.value}`;
    const group = groups.get(key);
    if (group) group.refs.push(part.ref);
    else groups.set(key, { key, kind: part.kind, value: part.value, refs: [part.ref] });
  }
  return [...groups.values()];
}

export const madeDataUrl = (slug: MadeSlug): string => `/site/made/${slug}.json`;
export const madeShapeUrl = (slug: MadeSlug): string => `/site/made/${slug}.glb`;

export async function fetchMadeData(slug: MadeSlug): Promise<MadeData | null> {
  const response = await fetch(madeDataUrl(slug));
  if (!response.ok) {
    await response.body?.cancel();
    return null;
  }
  return (await response.json()) as MadeData;
}

/** 基板の大きさ（「58.1 × 40.1 mm」）。単位は文ではないので、ここで付ける。 */
export const boardSize = (board: { w: number; h: number }): string => `${board.w} × ${board.h} mm`;
