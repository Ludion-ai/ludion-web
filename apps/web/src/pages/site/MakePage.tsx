import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { FIELD, HINT, LABEL, OPTIONAL, PRIMARY_BUTTON, lengthOf, parsePrice } from '../../components/WantForm';
import { useCopy, useLocale } from '../../hooks/useCopy';
import { useMe } from '../../hooks/useMe';
import { addSent, clearSent, readSent, type SentWant } from '../../lib/sentWants';
import { takeCarriedWant } from '../../lib/carryWant';
import { NOW_DOING, WANT_LIMITS_TEXT, postWant, type NowDoing } from '../../lib/want';
import { Phrases } from './LandingPage';

/** 聞く順。1つの画面で聞くのは1つ。 */
const STEPS = ['want', 'now', 'price', 'confirm'] as const;
type Step = (typeof STEPS)[number];
type Problem = 'want' | 'why' | 'price' | 'x' | 'limited' | 'failed';

const TEXT_LINK = 'inline-flex h-11 items-center rounded-key text-body text-site-fg-2 hover:text-site-fg hover:underline';

/**
 * 作る場所（SOON001）。欲しい物を、1つずつ聞いて受け取る：欲しい物 → 今はどうしているか → 値段 → 確かめて送る。
 * AI の設計と製造はまだないので、送っても注文にはならないと書く。送る先は準備中のページの欄と同じ POST /api/want で、だれが送ったかは結ばない。
 * 1つの画面の主な動作は1つ（「次へ」か「送る」）。送った物の控えは、この端末にだけ残す（lib/sentWants.ts）。
 */
export function MakePage() {
  const copy = useCopy();
  const locale = useLocale();
  const text = copy.site.make;
  const form = copy.soon.want;
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState<Step | 'done'>('want');
  const [want, setWant] = useState('');
  const [why, setWhy] = useState('');
  const [nowDoing, setNowDoing] = useState<NowDoing | ''>('');
  const [price, setPrice] = useState('');
  const [handle, setHandle] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<SentWant[]>([]);
  const moved = useRef(false);
  const { user } = useMe();

  useEffect(() => {
    document.title = text.pageTitle;
  }, [text.pageTitle]);
  // 控えは端末にあるので、ブラウザで読む（Worker の HTML には入れない）
  useEffect(() => setSent(readSent()), []);
  // 入口やハブの欄に書いた物を、最初の段に入れる（lib/want.ts の carryWant。読んだら消える）
  useEffect(() => {
    const carried = takeCarriedWant();
    if (carried !== '') setWant(carried);
  }, []);
  // 画面が替わったら、題へフォーカスを移す（読み上げが、次に聞くことから始まるように）
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  const go = (next: Step | 'done') => {
    moved.current = true;
    setProblem(null);
    setStep(next);
  };

  const wanted = want.trim();
  const reason = why.trim();
  const priceYen = parsePrice(price);
  const xHandle = handle.trim().replace(/^@/, '');

  const send = async () => {
    setBusy(true);
    try {
      const answer = await postWant({ want: wanted, why: reason, now_doing: nowDoing, price_yen: priceYen === 'invalid' ? null : priceYen, x_handle: xHandle, lang: locale });
      if (answer === 'ok') {
        setSent(addSent({ want: wanted, price_yen: priceYen === 'invalid' ? null : priceYen }));
        setWant('');
        setWhy('');
        setNowDoing('');
        setPrice('');
        setHandle('');
        go('done');
      } else setProblem(answer === 'limited' ? 'limited' : 'failed');
    } catch {
      setProblem('failed');
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (busy || step === 'done') return;
    if (step === 'want') {
      if (wanted === '' || lengthOf(wanted) > WANT_LIMITS_TEXT.want) return setProblem('want');
      return go('now');
    }
    if (step === 'now') {
      if (lengthOf(reason) > WANT_LIMITS_TEXT.why) return setProblem('why');
      return go('price');
    }
    if (step === 'price') {
      if (priceYen === 'invalid') return setProblem('price');
      if (xHandle !== '' && !/^[A-Za-z0-9_]{1,15}$/.test(xHandle)) return setProblem('x');
      return go('confirm');
    }
    void send();
  };

  const record = sent.length > 0 && (step === 'want' || step === 'done') && (
    <section data-sent className="mx-auto mt-24 max-w-[560px] border-t border-site-line pt-10 text-left md:mt-32">
      <h2 className="text-subhead font-bold text-site-fg">{text.sent.heading}</h2>
      <p className="mt-2 text-small text-site-fg-2">{text.sent.note}</p>
      <ul className="mt-6 flex flex-col gap-6">
        {sent.map((item, index) => (
          <li key={`${item.day}-${index}`} data-sent-item>
            <p className="text-small text-site-fg-2">
              {item.day}
              {item.price_yen !== null && ` · ${copy.wants.yen(item.price_yen)}`}
            </p>
            <p className="mt-1 text-body whitespace-pre-wrap wrap-anywhere text-site-fg">{item.want}</p>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => {
          clearSent();
          setSent([]);
        }}
        className={`${TEXT_LINK} mt-6 underline`}
      >
        {text.sent.clear}
      </button>
    </section>
  );

  if (step === 'done') {
    return (
      <div data-make data-step="done" className="mx-auto max-w-[980px]">
        <section className="flex flex-col items-center pt-16 text-center md:pt-32">
          <h1 ref={heading} tabIndex={-1} className="text-display-sm font-bold text-site-fg outline-none md:text-hero xl:text-display">
            <span role="status">{form.thanks}</span>
          </h1>
          <p className="mt-6 max-w-[620px] text-subhead text-site-fg-2 md:mt-10 md:text-lead">{text.done.lead}</p>
          <Link to="/products" reloadDocument className={`${PRIMARY_BUTTON} mt-10 md:mt-14`}>
            {text.done.seeProducts}
          </Link>
          <button type="button" onClick={() => go('want')} className={`${TEXT_LINK} mt-3`}>
            {text.again}
          </button>
        </section>
        {record}
      </div>
    );
  }

  const index = STEPS.indexOf(step);
  const summary: [string, string][] = [
    [form.want, wanted],
    [form.nowDoing, nowDoing === '' ? text.none : form.nowDoingOptions[nowDoing]],
    [form.why, reason === '' ? text.none : reason],
    [form.price, priceYen === null || priceYen === 'invalid' ? text.none : copy.wants.yen(priceYen)],
    [form.x, xHandle === '' ? text.none : `@${xHandle}`],
  ];

  return (
    <div data-make data-step={step} className="mx-auto max-w-[980px]">
      <form onSubmit={onSubmit} noValidate className="flex flex-col items-center pt-12 text-center md:pt-24">
        <p data-progress className="text-body font-semibold text-site-fg-2">
          {text.progress(index + 1, STEPS.length)}
        </p>
        <h1 ref={heading} tabIndex={-1} className="mt-4 text-display-sm font-bold text-site-fg outline-none md:mt-6 md:text-hero xl:text-display">
          <Phrases phrases={text.steps[step].title} />
        </h1>
        <p className="mt-6 max-w-[620px] text-subhead text-site-fg-2 md:mt-10 md:text-lead">{text.steps[step].lead}</p>

        <div className="mt-10 flex w-full max-w-[560px] flex-col gap-8 text-left md:mt-16">
          {step === 'want' && (
            <div>
              <label htmlFor={`${id}-want`} className={LABEL}>
                {form.want}
              </label>
              <textarea id={`${id}-want`} name="want" value={want} rows={5} required aria-invalid={problem === 'want'} aria-describedby={`${id}-bulk`} onChange={(event) => setWant(event.target.value)} className={`${FIELD} mt-2 py-3`} />
              <p id={`${id}-bulk`} data-bulk className={HINT}>
                {form.bulk}
              </p>
            </div>
          )}

          {step === 'now' && (
            <>
              <fieldset>
                <legend className="sr-only">{form.nowDoing}</legend>
                <div className="flex flex-wrap justify-center gap-2">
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
                        {form.nowDoingOptions[value]}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div>
                <label htmlFor={`${id}-why`} className={LABEL}>
                  {form.why}
                  <span className={OPTIONAL}>{form.optional}</span>
                </label>
                <textarea id={`${id}-why`} name="why" value={why} rows={4} aria-invalid={problem === 'why'} onChange={(event) => setWhy(event.target.value)} className={`${FIELD} mt-2 py-3`} />
              </div>
            </>
          )}

          {step === 'price' && (
            <>
              <div>
                <label htmlFor={`${id}-price`} className={LABEL}>
                  {form.price}
                  <span className={OPTIONAL}>{form.optional}</span>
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
                  <span className="text-input text-site-fg">{form.priceUnit}</span>
                </div>
              </div>
              <div>
                <label htmlFor={`${id}-x`} className={LABEL}>
                  {form.x}
                  <span className={OPTIONAL}>{form.optional}</span>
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
            </>
          )}

          {step === 'confirm' && (
            <dl data-summary className="flex flex-col gap-6 border-y border-site-line py-8">
              {summary.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-small font-semibold text-site-fg-2">{label}</dt>
                  <dd className="mt-1 text-input whitespace-pre-wrap wrap-anywhere text-site-fg">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <p role="alert" className="mt-6 min-h-5 text-center text-body font-semibold text-site-fg">
          {problem && form.errors[problem]}
        </p>
        <button type="submit" disabled={busy} className={`${PRIMARY_BUTTON} mt-4`}>
          {step === 'confirm' ? (busy ? form.sending : form.submit) : text.next}
        </button>
        {index > 0 && (
          <button type="button" disabled={busy} onClick={() => go(STEPS[index - 1])} className={`${TEXT_LINK} mt-3`}>
            {text.back}
          </button>
        )}
        {(step === 'want' || step === 'confirm') && (
          <p data-make-note className="mt-8 max-w-[560px] text-center text-small text-site-fg-2">
            {text.note}{' '}
            {step === 'confirm' && (
              <>
                {user ? form.privacyLinked : form.privacy}{' '}
                <Link to="/privacy" className="underline hover:text-site-fg">
                  {form.privacyLink}
                </Link>
              </>
            )}
          </p>
        )}
        {/* ログインしている人の物は、その人のアカウントに結ぶ（DESIGN002）。送る前に言う */}
        {user && (
          <p data-kept className="mt-3 max-w-[560px] text-center text-small text-site-fg-2">
            {text.kept}
          </p>
        )}
      </form>
      {record}
    </div>
  );
}
