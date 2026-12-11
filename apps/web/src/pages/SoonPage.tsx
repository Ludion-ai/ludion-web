import { useEffect, useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useCopy, useLocale } from '../hooks/useCopy';
import { NOW_DOING, WANT_LIMITS_TEXT, postWant, type NowDoing } from '../lib/want';

const LABEL = 'block text-body font-semibold text-site-fg';
const OPTIONAL = 'ml-2 text-small font-normal text-site-fg-2';
const FIELD = 'w-full rounded-control border border-transparent bg-site-field px-4 text-input text-site-fg placeholder:text-site-fg-2 focus-visible:border-site-primary';

/** 字の数（worker/want.ts と同じ数え方）。 */
const lengthOf = (text: string) => [...text].length;

/** 値段の欄の文字を円の整数にする。全角の数字と区切りの , も受ける。空は null、読めなければ 'invalid'。 */
function parsePrice(text: string): number | null | 'invalid' {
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

/** 欲しい物の欄（SOON001）。送る先は POST /api/want。送った後は、お礼だけを出す。 */
function WantForm({ onSent }: { onSent: () => void }) {
  const text = useCopy().soon.want;
  const locale = useLocale();
  const id = useId();
  const [want, setWant] = useState('');
  const [why, setWhy] = useState('');
  const [nowDoing, setNowDoing] = useState<NowDoing | ''>('');
  const [price, setPrice] = useState('');
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const wanted = want.trim();
    const priceYen = parsePrice(price);
    const xHandle = handle.trim().replace(/^@/, '');
    if (wanted === '' || lengthOf(wanted) > WANT_LIMITS_TEXT.want) return setProblem('want');
    if (lengthOf(why.trim()) > WANT_LIMITS_TEXT.why) return setProblem('why');
    if (priceYen === 'invalid') return setProblem('price');
    if (xHandle !== '' && !/^[A-Za-z0-9_]{1,15}$/.test(xHandle)) return setProblem('x');
    setProblem(null);
    setBusy(true);
    try {
      const answer = await postWant({ want: wanted, why: why.trim(), now_doing: nowDoing, price_yen: priceYen, x_handle: xHandle, lang: locale });
      if (answer === 'ok') onSent();
      else setProblem(answer === 'limited' ? 'limited' : answer === 'invalid' ? 'want' : 'failed');
    } catch {
      setProblem('failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="mt-10 flex flex-col gap-8 text-left md:mt-12">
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
          onChange={(event) => setWant(event.target.value)}
          className={`${FIELD} mt-2 py-3`}
        />
      </div>

      <div>
        <label htmlFor={`${id}-why`} className={LABEL}>
          {text.why}
          <span className={OPTIONAL}>{text.optional}</span>
        </label>
        <textarea id={`${id}-why`} name="why" value={why} rows={3} aria-invalid={problem === 'why'} onChange={(event) => setWhy(event.target.value)} className={`${FIELD} mt-2 py-3`} />
      </div>

      <fieldset>
        <legend className={LABEL}>
          {text.nowDoing}
          <span className={OPTIONAL}>{text.optional}</span>
        </legend>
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
        <label htmlFor={`${id}-x`} className={LABEL}>
          {text.x}
          <span className={OPTIONAL}>{text.optional}</span>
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

      <div className="mt-2 flex flex-col items-center gap-4">
        <button type="submit" disabled={busy} className="inline-flex h-12 min-w-[200px] items-center justify-center rounded-chip bg-site-primary px-10 text-input font-semibold text-site-bg disabled:opacity-60">
          {busy ? text.sending : text.submit}
        </button>
        <p role="alert" className="min-h-5 text-center text-body font-semibold text-site-fg">
          {problem && text.errors[problem]}
        </p>
        <p className="text-center text-small text-site-fg-2">
          {text.privacy}{' '}
          <Link to="/privacy" className="underline hover:text-site-fg">
            {text.privacyLink}
          </Link>
        </p>
      </div>
    </form>
  );
}

/**
 * 準備中のページ（SOON001）。SITE_MODE が soon のときの /。文と欄だけで、絵は使わない。
 * 上から、題、説明、欲しい物の欄（主な動作はこの1つ）、小さなお知らせ。
 */
export function SoonPage() {
  const copy = useCopy();
  const text = copy.soon;
  const [sent, setSent] = useState(false);
  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);

  return (
    <div className="mx-auto max-w-[980px]">
      <section className="flex flex-col items-center pt-14 text-center md:pt-28">
        <h1 className="text-hero-sm font-bold text-site-fg md:text-hero">
          {text.title.map((phrase) => (
            <span key={phrase} className="inline-block">
              {phrase}
            </span>
          ))}
        </h1>
        <p className="mt-6 max-w-[620px] text-subhead text-site-fg-2 md:mt-8 md:text-lead">{text.lead}</p>
        <p className="mt-4 max-w-[620px] text-subhead font-semibold text-site-fg md:text-lead">{text.freedom}</p>
      </section>

      <section data-want className="mx-auto mt-24 max-w-[560px] text-center md:mt-40">
        {sent ? (
          <p role="status" className="py-10 text-title font-bold text-site-fg">
            {text.want.thanks}
          </p>
        ) : (
          <>
            <h2 className="text-title font-bold text-site-fg">{text.want.heading}</h2>
            <WantForm onSent={() => setSent(true)} />
          </>
        )}
      </section>

      <p data-soon-notice className="mx-auto mt-24 max-w-[560px] text-center text-small text-site-fg-2 md:mt-32">
        {text.notice}{' '}
        <Link to="/account" className="underline hover:text-site-fg">
          {text.accountLink}
        </Link>
      </p>
    </div>
  );
}
