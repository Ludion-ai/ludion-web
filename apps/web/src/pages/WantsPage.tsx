import { useEffect, useState } from 'react';
import { useCopy } from '../hooks/useCopy';
import { useResetTitle } from '../hooks/useResetTitle';
import { WANTS_CSV_URL, WANT_STATUSES, fetchWants, postWantStatus, type WantRow, type WantStatus } from '../lib/want';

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

  /** 進み具合を変える。置けたときだけ、画面の値を替える */
  const setStatus = async (id: string, status: WantStatus) => {
    if (!(await postWantStatus(id, status).catch(() => false))) return;
    setState((current) => (current.status === 'ready' ? { ...current, wants: current.wants.map((row) => (row.id === id ? { ...row, status } : row)) } : current));
  };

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
                {/* 進み具合（DESIGN002）。変えると、送った本人のハブにそのまま出る。だれが送ったかは、ここには出ない */}
                <label className="mt-3 flex items-center gap-2 text-small text-site-fg-2">
                  {text.columns.status}
                  <select data-want-status value={row.status} onChange={(event) => void setStatus(row.id, event.target.value as WantStatus)} className="h-11 rounded-control border border-site-line-2 bg-site-bg px-3 text-input text-site-fg">
                    {WANT_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {copy.site.hub.wants.status[status]}
                      </option>
                    ))}
                  </select>
                </label>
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
