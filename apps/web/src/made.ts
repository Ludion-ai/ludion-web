// 作られた物の一覧（DESIGN003）。Worker（道、共有の題と絵）と画面が、同じ一覧を読む。
// 載せるのは、設計の道具が出した絵だけ（public/site。scripts/make-design-images.mjs）。大きさ、値段、作った数、話は書かない。
// 名前と説明の文は copy.ts の site.made.items。ここには、名前と絵の並びだけを置く。

/** 絵の出し方。melt：ふちを設計の面に溶かす。photo：角の丸い写真の形（地に濃淡がある絵）。dark：暗い舞台の上（明かりを点けた絵）。 */
export type MadeLook = 'melt' | 'photo' | 'dark';

/** 絵の向き。読み上げの文（copy の site.made.views）と対になる。 */
export type MadeView = 'closed' | 'exploded' | 'top' | 'lit' | 'board' | 'assembly';

export interface MadePicture {
  /** public/site/<name>-<幅>.webp */
  name: 'macropad4' | 'macropad4-exploded' | 'macropad4-top' | 'knob' | 'knob-exploded' | 'knob-top' | 'lamp' | 'lamp-lit' | 'lamp-exploded' | 'board' | 'assembly' | 'light3' | 'light3-lit';
  view: MadeView;
  look: MadeLook;
}

export const MADE_SLUGS = ['keypad-4', 'keypad-knob', 'lamp', 'light-3'] as const;
export type MadeSlug = (typeof MADE_SLUGS)[number];

export interface MadeItem {
  slug: MadeSlug;
  /** 一覧と、共有の絵に使う1枚 */
  cover: MadePicture['name'];
  pictures: MadePicture[];
  /** 絵が、ひとつ前の設計の物（絵を出した後に、設計が変わった）。形、基板、部品は今の設計なので、1件のページで断る（DESIGN004） */
  behind?: boolean;
}

export const MADE: readonly MadeItem[] = [
  {
    slug: 'keypad-4',
    cover: 'macropad4',
    behind: true,
    pictures: [
      { name: 'macropad4', view: 'closed', look: 'melt' },
      { name: 'macropad4-exploded', view: 'exploded', look: 'melt' },
      { name: 'macropad4-top', view: 'top', look: 'melt' },
    ],
  },
  {
    slug: 'keypad-knob',
    cover: 'knob',
    pictures: [
      { name: 'knob', view: 'closed', look: 'melt' },
      { name: 'knob-exploded', view: 'exploded', look: 'melt' },
      { name: 'knob-top', view: 'top', look: 'melt' },
    ],
  },
  {
    slug: 'lamp',
    cover: 'lamp',
    behind: true,
    pictures: [
      { name: 'lamp', view: 'closed', look: 'photo' },
      { name: 'lamp-lit', view: 'lit', look: 'dark' },
      { name: 'lamp-exploded', view: 'exploded', look: 'photo' },
      { name: 'board', view: 'board', look: 'photo' },
      { name: 'assembly', view: 'assembly', look: 'photo' },
    ],
  },
  {
    slug: 'light-3',
    cover: 'light3',
    behind: true,
    pictures: [
      { name: 'light3', view: 'closed', look: 'photo' },
      { name: 'light3-lit', view: 'lit', look: 'dark' },
    ],
  },
];

export const madeOf = (slug: string): MadeItem | undefined => MADE.find((item) => item.slug === slug);
