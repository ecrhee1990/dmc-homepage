import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../App';
import { call } from '../api';
import { Alert, Consent, Field, useAction } from '../components/ui';
import { pick } from '../i18n';

export default function Contact() {
  const { site, lang, t, me, path } = useApp();
  const s = site!.settings;
  const [f, setF] = useState({ name: me?.name ?? '', contact: '', organization: '', message: '' });
  const [consent, setConsent] = useState(false);
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const { run, busy, error } = useAction();
  const preview = site!.mode === 'preview';
  const address = pick(s.address, lang);
  const hours = pick(s.hours, lang);
  return (
    <section className="band">
      <h1 className="h1">{t('contact.title')}</h1>
      <div className="counsel-cta">
        <div><b>{t('counsel.banner')}</b><span>{t('act.counsel.d')}</span></div>
        <Link className="btn" to={path('/counsel')}>{t('counsel.title')} →</Link>
      </div>
      <div className="contact-grid">
        <div className="panel">
          <dl className="facts">
            {address ? (
              <>
                <dt>{t('contact.address')}</dt>
                <dd>
                  {address}
                  {lang === 'zh' && s.address.ko && <><br /><small className="muted">{t('contact.addrKo')}</small><br /><span lang="ko">{s.address.ko}</span></>}
                </dd>
              </>
            ) : (<><dt>{t('contact.location')}</dt><dd>{pick(s.location, lang)}</dd></>)}
            {s.phone && (<><dt>{t('contact.phone')}</dt><dd><a href={`tel:${s.phone.replace(/[^\d+]/g, '')}`}>{s.phone}</a></dd></>)}
            {s.email && (<><dt>{t('contact.email')}</dt><dd>{s.email}</dd></>)}
            {hours && (<><dt>{t('contact.hours')}</dt><dd className="pre">{hours}</dd></>)}
          </dl>
          <div className="row wrap">
            {s.mapUrl && <a className="btn" href={s.mapUrl} target="_blank" rel="noopener noreferrer">{t('contact.map')} ↗</a>}
            {s.address.ko && <a className="btn ghost" href={`https://map.naver.com/p/search/${encodeURIComponent(s.address.ko.split(',')[0])}`} target="_blank" rel="noopener noreferrer">{t('contact.mapAddr')} ↗</a>}
            {s.address.ko && <button type="button" className="btn ghost" onClick={() => navigator.clipboard?.writeText(s.address.ko).then(() => setCopied(true), () => {})}>{t('contact.copy')}</button>}
          </div>
          {copied && <p className="muted small" role="status">{t('contact.copied')}</p>}
          {s.sns.length > 0 && (
            <>
              <h2 className="h4">{t('contact.sns')}</h2>
              <ul className="plain">{s.sns.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.label}</a></li>)}</ul>
            </>
          )}
          {!address ? <p className="muted">{t('contact.pending')}</p> : !s.phone && <p className="muted">{t('contact.pendingPhone')}</p>}
        </div>
        <div className="panel">
          <h2 className="h3">{t('contact.form')}</h2>
          <p className="muted">{t('contact.formLead')}</p>
          {done ? (
            <Alert kind={preview ? 'preview' : 'ok'}>{t(preview ? 'contact.donePreview' : 'contact.doneLive')}</Alert>
          ) : (
            <form className="form" onSubmit={async (e) => { e.preventDefault(); if (await run(() => call('submitInquiry', { ...f, consentPrivacy: consent }))) setDone(true); }}>
              <Field label={`${t('contact.name')} *`}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
              <Field label={`${t('contact.contact')} *`}><input value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></Field>
              <Field label={t('contact.org')}><input value={f.organization} onChange={(e) => setF({ ...f, organization: e.target.value })} /></Field>
              <Field label={`${t('contact.message')} *`}><textarea rows={5} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></Field>
              <Consent checked={consent} onChange={setConsent} label={t('contact.consent')} details={t('consent.inquiryText')} />
              <Alert kind="error">{error}</Alert>
              <button className="btn big full" disabled={busy}>{t('contact.send')}</button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
