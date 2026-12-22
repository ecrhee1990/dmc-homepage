import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../App';
import { call } from '../api';
import { Alert, Consent, Field, useAction } from '../components/ui';

export const COUNSEL_TOPICS = ['visa', 'legal', 'mind', 'realty', 'life', 'other'] as const;
const CARD_TOPICS = ['visa', 'legal', 'mind', 'realty', 'life'] as const;

function TopicIcon({ k }: { k: string }) {
  const p = { width: 30, height: 30, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (k) {
    case 'visa': return <svg {...p}><rect x="5" y="3" width="14" height="18" rx="2" /><circle cx="12" cy="10" r="3" /><path d="M9 17h6" /></svg>;
    case 'legal': return <svg {...p}><path d="M12 4v16M7 20h10M5 8h14" /><path d="M5 8l-2.5 6a2.5 2.5 0 0 0 5 0L5 8zM19 8l-2.5 6a2.5 2.5 0 0 0 5 0L19 8z" /></svg>;
    case 'mind': return <svg {...p}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>;
    case 'realty': return <svg {...p}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></svg>;
    default: return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01" /></svg>;
  }
}
export const CONTACT_METHODS = ['phone', 'wechat', 'kakao', 'email'] as const;

export default function Counsel() {
  const { site, lang, t, me } = useApp();
  const [params] = useSearchParams();
  const q = params.get('topic') ?? '';
  const [f, setF] = useState({
    name: me?.name ?? '', topic: (COUNSEL_TOPICS as readonly string[]).includes(q) ? q : '', lang, contactMethod: 'phone', contact: me?.phone ?? '', preferredTime: '', message: '',
  });
  const [consent, setConsent] = useState(false);
  const [done, setDone] = useState(false);
  const { run, busy, error } = useAction();
  const preview = site!.mode === 'preview';
  return (
    <>
      <section className="band page-head">
        <h1 className="h1">{t('counsel.title')}</h1>
        <p className="lead">{t('counsel.lead')}</p>
      </section>
      <section className="band">
        <h2 className="h2">{t('counsel.topics')}</h2>
        <div className="counsel-list">
          {CARD_TOPICS.map((k) => (
            <article key={k} className="counsel-item">
              <span className="counsel-ic" aria-hidden><TopicIcon k={k} /></span>
              <div>
                <h3>{t(`counsel.t.${k}`)}</h3>
                <p>{t(`counsel.t.${k}.d`)}</p>
                <button type="button" className="btn ghost small" onClick={() => {
                  setF((x) => ({ ...x, topic: k }));
                  document.getElementById('counsel-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}>{t('counsel.apply')} →</button>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="band">
        <div className="contact-grid">
          <div className="panel">
            <h2 className="h3">{t('counsel.steps')}</h2>
            <ol className="steps">
              {[1, 2, 3, 4].map((i) => <li key={i}>{t(`counsel.s${i}`)}</li>)}
            </ol>
            <Alert kind="info">{t('counsel.urgent')}</Alert>
          </div>
          <div className="panel" id="counsel-form">
            <h2 className="h3">{t('counsel.form')}</h2>
            {done ? (
              <Alert kind={preview ? 'preview' : 'ok'}>{t(preview ? 'counsel.donePreview' : 'counsel.doneLive')}</Alert>
            ) : (
              <form className="form" onSubmit={async (e) => {
                e.preventDefault();
                if (await run(() => call('submitCounsel', { ...f, consentPrivacy: consent }))) setDone(true);
              }}>
                <Field label={`${t('contact.name')} *`}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
                <Field label={`${t('counsel.topic')} *`}>
                  <select value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })}>
                    <option value="">—</option>
                    {COUNSEL_TOPICS.map((k) => <option key={k} value={k}>{t(`counsel.t.${k}`)}</option>)}
                  </select>
                </Field>
                <fieldset className="choices two">
                  <legend>{t('counsel.lang')}</legend>
                  {(['ko', 'zh'] as const).map((l) => (
                    <label key={l} className={`choice ${f.lang === l ? 'on' : ''}`}>
                      <input type="radio" name="clang" checked={f.lang === l} onChange={() => setF({ ...f, lang: l })} />
                      <span lang={l}>{l === 'ko' ? '한국어' : '中文'}</span>
                    </label>
                  ))}
                </fieldset>
                <Field label={`${t('counsel.method')} *`}>
                  <select value={f.contactMethod} onChange={(e) => setF({ ...f, contactMethod: e.target.value })}>
                    {CONTACT_METHODS.map((k) => <option key={k} value={k}>{t(`counsel.m.${k}`)}</option>)}
                  </select>
                </Field>
                <Field label={`${t('counsel.contact')} *`}><input value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></Field>
                <Field label={t('counsel.time')}><input value={f.preferredTime} onChange={(e) => setF({ ...f, preferredTime: e.target.value })} /></Field>
                <Field label={`${t('counsel.message')} *`} hint={t('counsel.messageHint')}>
                  <textarea rows={5} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
                </Field>
                <Consent checked={consent} onChange={setConsent} label={t('counsel.consent')} details={t('consent.counselText')} />
                <Alert kind="error">{error}</Alert>
                <button className="btn big full" disabled={busy}>{t('counsel.send')}</button>
              </form>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
