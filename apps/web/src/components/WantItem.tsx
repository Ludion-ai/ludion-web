import { useState } from 'react';
import { Link } from 'react-router';
import { useCopy, useLocale } from '../hooks/useCopy';
import { WANT_STATUSES, cancelOwnWant, type OwnWant } from '../lib/want';

export const TEXT_BUTTON = 'inline-flex h-11 items-center rounded-key text-body text-site-fg-2 hover:text-site-fg hover:underline';

/** 送った日（UTC の日。YYYY-MM-DD）を、その言語の日付にする。 */
export function dayText(day: string, locale: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat(locale === 'ja' ? 'ja-JP' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(date);
}

/** 頼んだ物の1つ（ハブと「頼んだ物」の一覧）。箱で囲まず、線で区切った行。進み具合は、起きた所までを塗る。 */
export function WantItem({ item, onCancelled }: { item: OwnWant; onCancelled: () => void }) {
  const copy = useCopy();
  const locale = useLocale();
  const text = copy.site.hub.wants;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const at = Math.max(0, WANT_STATUSES.indexOf(item.status));
  const label = text.status[WANT_STATUSES[at]];

  const cancel = async () => {
    setBusy(true);
    const done = await cancelOwnWant(item.id).catch(() => false);
    setBusy(false);
    if (done) onCancelled();
    else setAsking(false);
  };

  return (
    <li data-want-item className="grid gap-4 border-b border-site-line-2 py-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-10 md:py-8">
      <div className="min-w-0">
        {/* 文を押すと、1件のページへ（DESIGN003）。番号は道に入るが、文は入らない */}
        <Link to={`/requests/${item.id}`} reloadDocument data-want-open className="block rounded-key hover:underline">
          <span className="line-clamp-3 text-subhead font-bold whitespace-pre-wrap wrap-anywhere text-site-fg md:text-title">{item.want}</span>
        </Link>
        <p className="mt-2 text-small text-site-fg-2">{text.sent(dayText(item.created_day, locale))}</p>
      </div>
      <div className="flex flex-col gap-2 md:items-end">
        <div data-want-status={item.status} className="flex items-center gap-3">
          <span role="img" aria-label={`${text.statusLabel}：${label}（${at + 1} / ${WANT_STATUSES.length}）`} className="flex items-center gap-1">
            {WANT_STATUSES.map((status, index) => (
              <span key={status} className={`h-1.5 w-6 rounded-chip ${index <= at ? 'bg-site-fg' : 'bg-site-key'}`} />
            ))}
          </span>
          <span aria-hidden="true" className="text-body font-semibold text-site-fg">
            {label}
          </span>
        </div>
        {asking ? (
          <p className="flex flex-wrap items-center gap-x-4 text-body text-site-fg-2 md:justify-end">
            <span role="status">{text.cancelAsk}</span>
            <button type="button" disabled={busy} onClick={() => void cancel()} className={`${TEXT_BUTTON} font-semibold text-site-fg underline disabled:opacity-60`}>
              {text.cancelYes}
            </button>
            <button type="button" disabled={busy} onClick={() => setAsking(false)} className={TEXT_BUTTON}>
              {text.cancelNo}
            </button>
          </p>
        ) : (
          <button type="button" aria-label={text.cancelLabel(item.want.slice(0, 24))} onClick={() => setAsking(true)} className={TEXT_BUTTON}>
            {text.cancel}
          </button>
        )}
      </div>
    </li>
  );
}
