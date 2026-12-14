import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { useCopy, useLocale } from '../hooks/useCopy';
import { WANT_STATUSES, type OwnWant, type WantStatus } from '../lib/want';

export const TEXT_BUTTON = 'inline-flex h-11 items-center rounded-key text-body text-site-fg-2 hover:text-site-fg hover:underline';

/** 送った日（UTC の日。YYYY-MM-DD）を、その言語の日付にする。 */
export function dayText(day: string, locale: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat(locale === 'ja' ? 'ja-JP' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** 進み具合の小さな印。5つの段のうち、起きた所までを塗る。読み上げには、今の段の名前と、何番目かを出す。 */
export function StatusBar({ status }: { status: WantStatus }) {
  const text = useCopy().site.hub.wants;
  const at = Math.max(0, WANT_STATUSES.indexOf(status));
  const label = text.status[WANT_STATUSES[at]];
  return (
    <span data-want-status={status} className="flex items-center gap-3">
      <span role="img" aria-label={`${text.statusLabel}：${label}（${at + 1} / ${WANT_STATUSES.length}）`} className="flex shrink-0 items-center gap-1">
        {WANT_STATUSES.map((step, index) => (
          <span key={step} className={`h-1.5 w-4 rounded-chip ${index <= at ? 'bg-site-fg' : 'bg-site-fg/15'}`} />
        ))}
      </span>
      <span aria-hidden="true" className="text-body font-semibold text-site-fg">
        {label}
      </span>
    </span>
  );
}

/**
 * 頼んだ物の1行（ハブと「頼んだ物」の一覧。DESIGN004）。行の全部が、1件のページへの入口。取り消しは、1件のページでする。
 * - モバイル：幅いっぱいの行で、右に「進む」の印。card は、横に送るカードの形（ハブ）。
 * - PC：左の柱に詰めて並べる行。今ひらいている物（current）には、地を付ける。
 */
export function WantItem({ item, current = false, card = false }: { item: OwnWant; current?: boolean; card?: boolean }) {
  const copy = useCopy();
  const locale = useLocale();
  const text = copy.site.hub.wants;
  return (
    <li data-want-item className={card ? 'w-[82%] max-w-[340px] shrink-0 snap-start lg:w-auto lg:max-w-none' : 'border-b border-site-line-2 last:border-b-0 lg:border-b-0'}>
      {/* 番号は道に入るが、文は入らない */}
      <Link
        to={`/requests/${item.id}`}
        reloadDocument
        data-want-open
        aria-current={current ? 'true' : undefined}
        className={`press group flex h-full items-center gap-3 lg:rounded-control lg:px-3 lg:py-3 ${card ? 'rounded-card bg-site-bg p-5 shadow-card lg:bg-transparent lg:shadow-none' : 'px-6 py-4 md:px-10'} ${current ? 'lg:bg-site-key' : 'lg:hover:bg-site-hover'}`}
      >
        <span className="min-w-0 flex-1">
          <span data-want-text className="line-clamp-2 text-subhead font-bold whitespace-pre-wrap wrap-anywhere text-site-fg group-hover:underline lg:text-body">{item.want}</span>
          <span className="mt-2 block">
            <StatusBar status={item.status} />
          </span>
          <span className="mt-1 block text-small text-site-fg-3">{text.sent(dayText(item.created_day, locale))}</span>
        </span>
        <ChevronRight aria-hidden="true" size={20} className="shrink-0 text-site-fg-2 lg:hidden" />
      </Link>
    </li>
  );
}
