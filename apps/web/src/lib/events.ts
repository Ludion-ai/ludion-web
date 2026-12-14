// ハブの「知らせ」（DESIGN004。DESIGN005 で「起きたこと」から改めた）。本人の頼んだ物の記録からだけ作る：進み具合が変わった日、返事が届いた日。
// 伝えたこと（本人がしたこと）は、知らせにしない。頼んだ物の一覧（PC は左の列）に、もうあるため。
// ほかの人の物、まだ起きていないこと、見こみは作らない。日が残っていない物（進み具合が変わった日がない）は、出さない。

import type { OwnWant, WantStatus } from './want';

export type WantEvent = {
  key: string;
  id: string;
  want: string;
  day: string;
} & ({ kind: 'reply' } | { kind: 'status'; status: WantStatus });

/** 同じ日の中の順：返事、進み具合。 */
const WEIGHT = { reply: 0, status: 1 } as const;

export function eventsOf(wants: readonly OwnWant[]): WantEvent[] {
  const events: WantEvent[] = [];
  for (const { id, want, status, status_day, reply_day } of wants) {
    if (status !== 'received' && status_day)
      events.push({
        key: `${id}:status`,
        kind: 'status',
        status,
        id,
        want,
        day: status_day,
      });
    if (reply_day)
      events.push({
        key: `${id}:reply`,
        kind: 'reply',
        id,
        want,
        day: reply_day,
      });
  }
  // 新しい日が上。同じ日は、返事、進み具合、の順。その中は、一覧の順（新しく頼んだ物が上）
  return events
    .map((event, index) => ({ event, index }))
    .sort((a, b) => b.event.day.localeCompare(a.event.day) || WEIGHT[a.event.kind] - WEIGHT[b.event.kind] || a.index - b.index)
    .map(({ event }) => event);
}
