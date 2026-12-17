import { useEffect, useMemo } from 'react';
import { Link } from 'react-router';
import { Composer } from '../../components/Composer';
import { WantItem, dayText } from '../../components/WantItem';
import { PANEL_TITLE, WORK } from '../../components/Work';
import { useCopy, useLocale } from '../../hooks/useCopy';
import { useOwnWants } from '../../hooks/useOwnWants';
import { eventsOf, type WantEvent } from '../../lib/events';
import { Phrases } from './LandingPage';

/** モバイルのハブに出す、頼んだ物の数（新しい順。残りは「すべて見る」から）。 */
const HUB_WANTS = 3;
/** PC のハブに出す、知らせの数（新しい順）。 */
const HUB_EVENTS = 6;
const HEAD = 'flex items-center justify-between gap-4';
const HEAD_TITLE = PANEL_TITLE;

/**
 * ログインした人の場所（ハブ。DESIGN002。DESIGN005 で、書く欄だけを主役にした）。
 * - いちばん上：問いと書く欄（このページで1つだけの、目立つ物）。あいさつは出さない（DESIGN006。だれかは、左の列と上の帯に出ている）。
 * - PC：本人の頼んだ物は、左の列にいつも出ている。だから、ここには「知らせ」（進み具合が変わった、返事が届いた）だけを出す。
 *   「伝えた」は、左の列と同じことなので出さない（DESIGN005。12/15 の CEO の「情報多過ぎ」）。知らせがなければ、この段は描かない。
 * - モバイル：左の列がないので、頼んだ物の新しい3件を、幅いっぱいの行で出す（進み具合と、返事の有無も行に出る）。
 * - 作られた物と棚は、行き先（左の列、下の帯）にあるので、ここには並べない（DESIGN006。12/15 の CEO の「削れるものは全部削る」）。
 * 頼んだ物は、骨組みが1回だけ読む（hooks/useOwnWants）。読みこむまで、その段は場所だけ取って隠す（届いて伸びても、見えている物が動かない）。
 * 本人の記録だけを出す。まだ何も頼んでいない人には、空の履歴も、仮の工程も描かない。
 */
export function HubPage() {
  const copy = useCopy();
  const locale = useLocale();
  const text = copy.site.hub;
  const wants = useOwnWants();
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);

  const list = Array.isArray(wants) ? wants : [];
  const events = useMemo(() => eventsOf(Array.isArray(wants) ? wants : []), [wants]);
  const say = (event: WantEvent) => (event.kind === 'reply' ? text.feed.reply(event.want) : text.feed.status(event.want, text.wants.status[event.status]));

  return (
    <div data-hub data-work data-loading={wants === null ? '' : undefined} className={`${WORK} home`}>
      <section data-hub-top>
        <h1 className="home-question">
          <Phrases phrases={[copy.site.studio.begin]} rise />
        </h1>
        <Composer className="studio-composer" tone="paper" />
        <p className="studio-hint">{copy.site.studio.accepting}</p>
      </section>

      <div className="home-records">
        {/* 頼んだ物。モバイルでは新しい3件。PC では、左の列が同じ物を出すので、まだない、読めなかったときだけ、ここで言う */}
        <section data-wants aria-labelledby="hub-wants" aria-busy={wants === null} className={list.length > 0 ? 'lg:hidden' : ''}>
          <div className={HEAD}>
            <h2 id="hub-wants" className={HEAD_TITLE}>
              {text.wants.title}
            </h2>
            {list.length > 0 && (
              <Link to="/requests" reloadDocument data-wants-all className="studio-more">
                {text.allShort}
                <span className="sr-only">（{text.wants.title}）</span>
              </Link>
            )}
          </div>
          {wants === 'failed' ? (
            <p role="alert" className="mt-2 text-body text-site-fg-2">
              {text.wants.failed}
            </p>
          ) : list.length === 0 ? (
            wants !== null && (
              <p data-wants-empty className="mt-2 text-body text-site-fg-3">
                {text.wants.empty}
              </p>
            )
          ) : (
            <ul className="home-wants">
              {list.slice(0, HUB_WANTS).map((item) => (
                <WantItem key={item.id} item={item} />
              ))}
            </ul>
          )}
        </section>

        {/* PC：知らせ（進み具合が変わった、返事が届いた）。本人の記録だけ */}
        {events.length > 0 && (
          <section data-hub-feed aria-labelledby="hub-feed" className="hidden lg:block">
            <div className={HEAD}>
              <h2 id="hub-feed" className={HEAD_TITLE}>
                {text.feed.title}
              </h2>
              <Link to="/requests" reloadDocument className="studio-more">
                {text.allShort}
                <span className="sr-only">（{text.wants.title}）</span>
              </Link>
            </div>
            <ol className="mt-1">
              {events.slice(0, HUB_EVENTS).map((event) => (
                <li key={event.key} data-event={event.kind} className="border-t border-site-line-2">
                  <Link to={`/requests/${event.id}`} reloadDocument className="group flex min-h-16 items-baseline gap-6 py-5">
                    <span className="min-w-0 flex-1 truncate text-body text-site-fg group-hover:underline">{say(event)}</span>
                    <span className="shrink-0 text-small text-site-fg-2 tabular-nums">{dayText(event.day, locale)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
}
