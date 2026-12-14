import { CircleAlert } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useCopy, useLocale } from '../hooks/useCopy';
import { useMe } from '../hooks/useMe';
import { useInside } from '../hooks/useSiteMode';
import { NOW_DOING, WANT_LIMITS_TEXT, postWant, type NowDoing } from '../lib/want';

export const LABEL = 'block text-body font-semibold text-site-fg';
/** 入力の下の小さな1行。 */
export const HINT = 'mt-2 text-small text-site-fg-2';
export const OPTIONAL = 'ml-2 text-small font-normal text-site-fg-2';
/** 入力の地は、白い地の上では site-field。地の色の帯の上では、帯が --field-ground で白に替える。 */
export const FIELD =
  'w-full rounded-control border border-transparent bg-[color:var(--field-ground,var(--color-site-field))] px-4 text-input text-site-fg placeholder:text-site-fg-2 focus-visible:border-site-primary aria-invalid:border-site-primary';
/** 主な動作のボタン（新しいサイトでは、1つの画面に1つだけ置く）。 */
export const PRIMARY_BUTTON = 'press inline-flex h-12 min-w-[200px] items-center justify-center gap-3 rounded-chip bg-site-primary px-10 text-input font-semibold text-site-bg disabled:opacity-60';

/** 字の数（worker/want.ts と同じ数え方）。 */
export const lengthOf = (text: string) => [...text].length;

/** 値段の欄の文字を円の整数にする。全角の数字と区切りの , も受ける。空は null、読めなければ 'invalid'。 */
export function parsePrice(text: string): number | null | 'invalid' {
  const plain = text
    .trim()
    .replace(/[０-９]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0xfee0))
    .replace(/[,，\s]/g, '');
  if (plain === '') return null;
  if (!/^[0-9]{1,7}$/.test(plain)) return 'invalid';
  const value = Number(plain);
  return value <= WANT_LIMITS_TEXT.priceMax ? value : 'invalid';
}

type Problem = 'want' | 'why' | 'price' | 'x' | 'limited' | 'failed';

/**
 * 欲しい物の欄（SOON001）。送る先は POST /api/want。準備中のページと、新しいサイトの「作る」「商品」が同じ欄を使う。
 * 最初に見せるのは、欲しい物と、払ってよい値段と、送るボタンだけ。ほかの任意の項目は「もう少し教える」で開く。
 * 中身は本文だけに入れ、URL にも GA4 にも送らない。
 */
export function WantForm({ onSent, initialWant = '', bulk = false }: { onSent: (sent: { want: string; price_yen: number | null }) => void; initialWant?: string; /** まとめて作りたい人への1行を、欲しい物の入力の下に出す */ bulk?: boolean }) {
  const text = useCopy().soon.want;
  const locale = useLocale();
  const id = useId();
  const [want, setWant] = useState(initialWant);
  const [why, setWhy] = useState('');
  const [nowDoing, setNowDoing] = useState<NowDoing | ''>('');
  const [price, setPrice] = useState('');
  const [handle, setHandle] = useState('');
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  // 中に入れる人がログインして送る物は、その人のアカウントに結ぶ（worker/want.ts と同じ決め方）。そのときは、そう言う
  const inside = useInside();
  const { user } = useMe();
  const linked = inside && user !== null;

  const fail = (found: Problem) => {
    // 閉じている項目の誤りは、開いて見せる
    if (found === 'why' || found === 'x') setMore(true);
    setProblem(found);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const wanted = want.trim();
    const priceYen = parsePrice(price);
    const xHandle = handle.trim().replace(/^@/, '');
    if (wanted === '' || lengthOf(wanted) > WANT_LIMITS_TEXT.want) return fail('want');
    if (lengthOf(why.trim()) > WANT_LIMITS_TEXT.why) return fail('why');
    if (priceYen === 'invalid') return fail('price');
    if (xHandle !== '' && !/^[A-Za-z0-9_]{1,15}$/.test(xHandle)) return fail('x');
    setProblem(null);
    setBusy(true);
    try {
      const answer = await postWant({ want: wanted, why: why.trim(), now_doing: nowDoing, price_yen: priceYen, x_handle: xHandle, lang: locale });
      if (answer === 'ok') onSent({ want: wanted, price_yen: priceYen });
      else setProblem(answer === 'limited' ? 'limited' : answer === 'invalid' ? 'want' : 'failed');
    } catch {
      setProblem('failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={busy} className="flex flex-col gap-8 text-left">
      <div>
        <label htmlFor={`${id}-want`} className={LABEL}>
          {text.want}
        </label>
        <textarea
          id={`${id}-want`}
          name="want"
          value={want}
          rows={4}
          required
          aria-invalid={problem === 'want'}
          aria-describedby={bulk ? `${id}-bulk` : undefined}
          onChange={(event) => setWant(event.target.value)}
          className={`${FIELD} mt-2 py-3`}
        />
        {bulk && (
          <p id={`${id}-bulk`} data-bulk className={HINT}>
            {text.bulk}
          </p>
        )}
      </div>

      <div>
        <label htmlFor={`${id}-price`} className={LABEL}>
          {text.price}
          <span className={OPTIONAL}>{text.optional}</span>
        </label>
        <div className="mt-2 flex items-center gap-3">
          <input
            id={`${id}-price`}
            name="price_yen"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={price}
            aria-invalid={problem === 'price'}
            onChange={(event) => setPrice(event.target.value)}
            className={`${FIELD} h-12 max-w-[200px] text-right`}
          />
          <span className="text-input text-site-fg">{text.priceUnit}</span>
        </div>
      </div>

      <div>
        <button
          type="button"
          aria-expanded={more}
          aria-controls={`${id}-more`}
          onClick={() => setMore((open) => !open)}
          className="inline-flex h-11 items-center gap-2 rounded-key text-body font-semibold text-site-fg hover:underline"
        >
          <span aria-hidden="true" className="inline-block w-3 text-center">
            {more ? '−' : '+'}
          </span>
          {text.more}
          <span className="text-small font-normal text-site-fg-2">{text.optional}</span>
        </button>
        <div id={`${id}-more`} hidden={!more} className="mt-6 flex flex-col gap-8">
          <div>
            <label htmlFor={`${id}-why`} className={LABEL}>
              {text.why}
            </label>
            <textarea id={`${id}-why`} name="why" value={why} rows={3} aria-invalid={problem === 'why'} onChange={(event) => setWhy(event.target.value)} className={`${FIELD} mt-2 py-3`} />
          </div>

          <fieldset>
            <legend className={LABEL}>{text.nowDoing}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {NOW_DOING.map((value) => (
                <label key={value} className="relative inline-flex">
                  <input
                    type="radio"
                    name="now_doing"
                    value={value}
                    checked={nowDoing === value}
                    onChange={() => setNowDoing(value)}
                    // 選んだものをもう一度押すと、選ばない形に戻る（任意の項目なので）
                    onClick={() => nowDoing === value && setNowDoing('')}
                    className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-chip"
                  />
                  <span className="pointer-events-none inline-flex h-11 items-center rounded-chip border border-site-line-2 px-4 text-body text-site-fg peer-checked:border-site-primary peer-checked:bg-site-primary peer-checked:font-semibold peer-checked:text-site-bg">
                    {text.nowDoingOptions[value]}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor={`${id}-x`} className={LABEL}>
              {text.x}
            </label>
            <input
              id={`${id}-x`}
              name="x_handle"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={16}
              value={handle}
              placeholder="@"
              aria-invalid={problem === 'x'}
              onChange={(event) => setHandle(event.target.value)}
              className={`${FIELD} mt-2 h-12 max-w-[280px]`}
            />
          </div>
        </div>
      </div>

      <div className="mt-2 flex flex-col items-center gap-4">
        <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
          {/* 送っている間の印 */}
          {busy && <span aria-hidden="true" data-busy className="spin-site size-4 rounded-chip border-2 border-site-bg/40 border-t-site-bg" />}
          {busy ? text.sending : text.submit}
        </button>
        <p role="alert" className="flex min-h-6 items-center justify-center gap-2 text-center text-body font-semibold text-site-fg">
          {problem && (
            <>
              <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
              {text.errors[problem]}
            </>
          )}
        </p>
        <p data-want-privacy={linked ? 'linked' : 'plain'} className="text-center text-small text-site-fg-2">
          {linked ? text.privacyLinked : text.privacy}{' '}
          <Link to="/privacy" className="underline hover:text-site-fg">
            {text.privacyLink}
          </Link>
        </p>
      </div>
    </form>
  );
}
