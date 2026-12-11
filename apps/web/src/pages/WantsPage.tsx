import { useEffect, useState } from 'react';
import { useCopy } from '../hooks/useCopy';
import { useResetTitle } from '../hooks/useResetTitle';
import { WANTS_CSV_URL, fetchWants, type WantRow } from '../lib/want';

const WHITE_BUTTON = 'inline-flex h-11 items-center justify-center rounded-control border border-site-line-2 bg-site-bg px-4 text-body font-semibold text-site-fg hover:bg-site-hover';

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; wants: WantRow[]; total: number };

/**
 * 欲しい物の一覧（SOON001）。運営だけ（Worker が、ほかの人には 404 を返す）。新しい順。
 * 中身は欄に書かれた文字のまま。React が文字として出すので、タグは動かない。
 */
export function WantsPage() {
  const copy = useCopy();
  const text = copy.wants;
  const [state, setState] = useState<State>({ status: 'loading' });
  useResetTitle();

  useEffect(() => {
    document.title = text.pageTitle;
    let current = true;
    fetchWants().then(
      (answer) => current && setState(answer ? { status: 'ready', ...answer } : { status: 'error' }),
      () => current && setState({ status: 'error' }),
    );
    return () => {
      current = false;
    };
  }, [text.pageTitle]);

  const more = async () => {
    if (state.status !== 'ready') return;
    const answer = await fetchWants(state.wants.length).catch(() => null);
    if (answer) setState({ status: 'ready', wants: [...state.wants, ...answer.wants], total: answer.total });
  };

  return (
    <div className="pb-8 text-body text-site-fg">
      <h1 className="text-title font-bold">{text.heading}</h1>
      {state.status === 'error' && <p className="py-20 text-center text-site-fg-2">{text.loadError}</p>}
      {state.status === 'ready' && (
        <>
          <div className="mt-4 flex items-center justify-between gap-3">
            <p data-wants-total className="text-site-fg-2">
              {text.total(state.total)}
            </p>
            <a href={WANTS_CSV_URL} download className={WHITE_BUTTON}>
              {text.csv}
            </a>
          </div>
          {state.wants.length === 0 && <p className="py-20 text-center text-site-fg-2">{text.empty}</p>}
          <ul className="mt-4 flex flex-col gap-3">
            {state.wants.map((row) => (
              <li key={row.id} data-want-row className="rounded-control border border-site-line p-4">
                <p className="font-semibold wrap-anywhere whitespace-pre-wrap">{row.want}</p>
                {row.why && <p className="mt-2 wrap-anywhere whitespace-pre-wrap text-site-fg-3">{row.why}</p>}
                <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-small text-site-fg-2">
                  <div className="flex gap-1.5">
                    <dt>{text.columns.day}</dt>
                    <dd>{row.created_day}</dd>
                  </div>
                  {row.price_yen !== null && (
                    <div className="flex gap-1.5">
                      <dt>{text.columns.price}</dt>
                      <dd>{text.yen(row.price_yen)}</dd>
                    </div>
                  )}
                  {row.now_doing && (
                    <div className="flex gap-1.5">
                      <dt>{text.columns.nowDoing}</dt>
                      <dd>{copy.soon.want.nowDoingOptions[row.now_doing as keyof typeof copy.soon.want.nowDoingOptions] ?? row.now_doing}</dd>
                    </div>
                  )}
                  {row.x_handle && (
                    <div className="flex gap-1.5">
                      <dt>{text.columns.x}</dt>
                      <dd>@{row.x_handle}</dd>
                    </div>
                  )}
                  <div className="flex gap-1.5">
                    <dt>{text.columns.lang}</dt>
                    <dd>{row.lang}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          {state.wants.length < state.total && (
            <button type="button" onClick={more} className={`${WHITE_BUTTON} mt-4 w-full`}>
              {text.more}
            </button>
          )}
        </>
      )}
    </div>
  );
}
