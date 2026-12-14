import { ArrowUpRight, Eye, MessageSquare, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Composer } from '../../components/Composer';
import { Showcase } from '../../components/made/Showcase';
import { WantItem, dayText } from '../../components/WantItem';
import { Tabs, WORK } from '../../components/Work';
import { useCopy, useLocale } from '../../hooks/useCopy';
import { useMe } from '../../hooks/useMe';
import { usePageData } from '../../hooks/usePageData';
import { Shelf } from './LandingPage';
import { eventsOf, type WantEvent } from '../../lib/events';
import { fetchOwnWants, type OwnWant } from '../../lib/want';

const HUB_WANTS = 3;
const HUB_EVENTS = 5;
const EVENT_ICON = { sent: Send, status: Eye, reply: MessageSquare } as const;

/** 本人の記録は、載った後にだけ取得する。初めての人には、空の履歴や仮の工程を描かない。 */
export function HubPage() {
  const copy = useCopy();
  const locale = useLocale();
  const text = copy.site.hub;
  const page = usePageData();
  const products = page?.kind === 'hub' ? page.products : [];
  const { user } = useMe();
  const [wants, setWants] = useState<OwnWant[] | null | 'failed'>(null);
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);
  useEffect(() => {
    let current = true;
    fetchOwnWants()
      .then((list) => current && setWants(list ?? 'failed'))
      .catch(() => current && setWants('failed'));
    return () => {
      current = false;
    };
  }, []);

  const list = Array.isArray(wants) ? wants : [];
  const [tab, setTab] = useState<'wants' | 'feed'>('wants');
  const tabs = [{ key: 'wants', label: copy.site.nav.requests }, { key: 'feed', label: copy.site.studio.activity }] as const;
  const events = useMemo(() => eventsOf(Array.isArray(wants) ? wants : []), [wants]);
  const say = (event: WantEvent) => (event.kind === 'sent' ? text.feed.sent(event.want) : event.kind === 'reply' ? text.feed.reply(event.want) : text.feed.status(event.want, text.wants.status[event.status]));

  return (
    <div data-hub data-work data-loading={wants === null ? '' : undefined} className={`${WORK} home`}>
      <section data-hub-top>
        <p data-hello className="truncate text-body font-semibold text-site-fg-3">
          {text.hello(user ? (user.display_name ?? user.handle) : null)}
        </p>
        <h1 className="home-question">{copy.site.studio.begin}</h1>
        <Composer className="studio-composer" />
        <p className="studio-hint">{copy.site.studio.accepting}</p>
      </section>

      <div className="home-records" aria-busy={wants === null}>
        {wants === 'failed' ? (
          <p role="alert" className="py-3 text-body text-site-fg-2">{text.wants.failed}</p>
        ) : list.length > 0 ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <Tabs id="home" label={text.pageTitle} tabs={tabs} value={tab} onChange={setTab} />
              <Link to="/requests" reloadDocument data-wants-all className="studio-more">
                {text.allShort}<span className="sr-only">（{text.wants.title}）</span><ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <div role="tabpanel" id="home-panel" aria-labelledby={`home-tab-${tab}`}>
              {tab === 'wants' ? (
                <div data-wants>
                  <ul>
                    {list.slice(0, HUB_WANTS).map((item) => (
                      <WantItem key={item.id} item={item} />
                    ))}
                  </ul>
                </div>
              ) : (
                <ol data-hub-feed>
                  {events.slice(0, HUB_EVENTS).map((event) => {
                    const Icon = EVENT_ICON[event.kind];
                    return (
                      <li key={event.key} data-event={event.kind} className="border-b border-site-line-2 last:border-b-0">
                        <Link to={`/requests/${event.id}`} reloadDocument className="group flex min-h-14 items-start gap-3 py-3">
                          <span aria-hidden="true" className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-site-key text-site-fg">
                            <Icon size={16} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 text-body wrap-anywhere text-site-fg group-hover:underline">{say(event)}</span>
                            <span className="mt-0.5 block text-small text-site-fg-2">{dayText(event.day, locale)}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </>
        ) : null}
      </div>

      <Showcase />

      <div className="home-notes">
        <Shelf products={products} />
        <div data-home-status className="text-body text-site-fg-3">
          <Link to="/welcome" reloadDocument className="studio-more">{text.welcome}<ArrowUpRight aria-hidden="true" size={16} /></Link>
        </div>
      </div>
    </div>
  );
}
