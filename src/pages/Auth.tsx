import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { PublicMember } from '../../shared/types';
import { RegionFields, regionValue } from '../components/RegionFields';
import { useApp } from '../App';
import { call } from '../api';
import { Alert, Consent, Field, useAction } from '../components/ui';
import { errText, pick } from '../i18n';

function useReturnTo() {
  const [sp] = useSearchParams();
  const { path } = useApp();
  const r = sp.get('returnTo') ?? '';
  // Only same-site paths, so a link cannot send people elsewhere after sign-in.
  return { returnTo: /^\/(ko|zh)\//.test(r) && !r.startsWith('//') ? r : '', fallback: path('/mypage'), raw: r };
}

export function Login() {
  const { t, path, setMe } = useApp();
  const nav = useNavigate();
  const { returnTo, fallback } = useReturnTo();
  const [u, setU] = useState('');
  const [pw, setPw] = useState('');
  const { run, busy, error } = useAction();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await run(() => call<{ member: PublicMember }>('login', { username: u, password: pw }));
    if (r) {
      setMe(r.member);
      nav(returnTo || fallback, { replace: true });
    }
  };
  const q = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : '';
  return (
    <section className="band narrow auth">
      <h1 className="h2">{t('login.title')}</h1>
      {returnTo && <Alert>{t('login.toContinue')}</Alert>}
      <form className="form" onSubmit={submit}>
        <Field label={t('username')}>
          <input autoComplete="username" autoCapitalize="none" value={u} onChange={(e) => setU(e.target.value)} />
        </Field>
        <Field label={t('password')}>
          <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <Alert kind="error">{error}</Alert>
        <button className="btn big full" disabled={busy}>{t('login.title')}</button>
      </form>
      <div className="auth-links">
        <span>{t('login.noAccount')}</span>
        <Link className="btn ghost" to={path(`/signup${q}`)}>{t('signup.title')}</Link>
        <Link to={path('/find')}>{t('login.find')}</Link>
      </div>
    </section>
  );
}

export function Signup() {
  const { lang, t, path, setMe, site } = useApp();
  const smsReady = !!site && (site.smsConfigured || site.mode === 'preview');
  const nav = useNavigate();
  const { returnTo, fallback } = useReturnTo();
  const forProgram = site?.programs.find((p) => returnTo.includes(`/programs/${p.id}/apply`));
  const [f, setF] = useState({ username: '', password: '', password2: '', name: '', nameZh: '', phone: '', email: '', wechatId: '', koreanLevel: '', lang });
  const [region, setRegion] = useState(regionValue());
  const [code, setCode] = useState('');
  const [codeInfo, setCodeInfo] = useState<{ sent: boolean; previewCode?: string } | null>(null);
  const [avail, setAvail] = useState<boolean | null>(null);
  const [cPrivacy, setCPrivacy] = useState(false);
  const [cPhoto, setCPhoto] = useState(false);
  const [cSms, setCSms] = useState(false);
  const [over14, setOver14] = useState(false);
  const { run, busy, error, setError } = useAction();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setF({ ...f, [k]: e.target.value });
    if (k === 'username') setAvail(null);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.password !== f.password2) return setError(errText(lang, 'password_mismatch'));
    const r = await run(() =>
      call<{ member: PublicMember }>('register', { ...f, region, phoneCode: code || undefined, consentPrivacy: cPrivacy, consentPhoto: cPhoto, consentSms: cSms, over14 }),
    );
    if (r) {
      setMe(r.member);
      nav(returnTo || fallback, { replace: true });
    }
  };
  return (
    <section className="band narrow auth">
      <h1 className="h2">{t('signup.title')}</h1>
      {forProgram && <Alert kind="info">{t('reg.forProgram', { p: pick(forProgram.title, lang) })}</Alert>}
      <div className="perks">
        <b>{t('signup.perksTitle')}</b>
        <ul>{['perk1', 'perk2', 'perk3', 'perk4'].map((k) => <li key={k}>{t(`signup.${k}`)}</li>)}</ul>
      </div>
      <p className="muted">{t('signup.lead')}</p>
      <form className="form" onSubmit={submit} noValidate>
        <Field label={`${t('username')} *`} hint={avail ? t('signup.available') : t('signup.usernameHint')} error={avail === false ? errText(lang, 'username_taken') : undefined}>
          <div className="row">
            <input autoComplete="username" autoCapitalize="none" value={f.username} onChange={set('username')} />
            <button type="button" className="btn ghost" onClick={() => run(() => call<{ available: boolean }>('checkUsername', { username: f.username })).then((r) => r && setAvail(r.available))}>
              {t('signup.check')}
            </button>
          </div>
        </Field>
        <Field label={`${t('password')} *`} hint={t('signup.passwordHint')}>
          <input type="password" autoComplete="new-password" value={f.password} onChange={set('password')} />
        </Field>
        <Field label={`${t('signup.password2')} *`}>
          <input type="password" autoComplete="new-password" value={f.password2} onChange={set('password2')} />
        </Field>
        <Field label={`${t('signup.name')} *`} hint={t('signup.nameHint')}>
          <input autoComplete="name" lang="ko" value={f.name} onChange={set('name')} />
        </Field>
        <Field label={t('signup.nameZh')} hint={t('signup.nameZhHint')}>
          <input lang="zh-Hans" value={f.nameZh} onChange={set('nameZh')} />
        </Field>
        <Field label={`${t('signup.phone')} *`} hint={t('signup.phoneHint')}>
          <div className="row">
            <input type="tel" inputMode="tel" autoComplete="tel-national" placeholder="010-0000-0000" value={f.phone} onChange={(e) => { set('phone')(e); setCodeInfo(null); setCode(''); }} />
            {smsReady && (
              <button type="button" className="btn ghost" disabled={busy} onClick={() => run(() => call('sendPhoneCode', { phone: f.phone })).then((r) => r && setCodeInfo(r))}>
                {codeInfo ? t('code.resend') : t('code.send')}
              </button>
            )}
          </div>
        </Field>
        {codeInfo && (
          <>
            <Alert kind={codeInfo.sent ? 'info' : 'preview'}>{codeInfo.sent ? t('code.sent') : t('code.preview', { code: codeInfo.previewCode ?? '' })}</Alert>
            <Field label={t('code.label')}>
              <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            </Field>
          </>
        )}
        {!codeInfo && <p className="muted small">{smsReady ? t('code.optional') : t('code.later')}</p>}
        <Field label={t('signup.email')} hint={site && !site.emailConfigured && site.mode !== 'preview' ? t('signup.emailHintOff') : t('signup.emailHint')}>
          <input type="email" autoComplete="email" value={f.email} onChange={set('email')} />
        </Field>
        <Field label={t('signup.wechat')} hint={t('signup.wechatHint')}>
          <input autoCapitalize="none" value={f.wechatId} onChange={set('wechatId')} />
        </Field>
        <Field label={t('signup.level')}>
          <select value={f.koreanLevel} onChange={set('koreanLevel')}>
            {['', 'none', 'beginner', 'intermediate', 'advanced'].map((l) => <option key={l} value={l}>{t(`lvl.${l}`)}</option>)}
          </select>
        </Field>
        <RegionFields value={region} onChange={setRegion} />
        <Field label={t('signup.lang')}>
          <select value={f.lang} onChange={set('lang')}>
            <option value="ko">한국어</option>
            <option value="zh">中文</option>
          </select>
        </Field>
        <Consent checked={cPrivacy} onChange={setCPrivacy} label={t('consent.privacy')} details={t('consent.signupText')} />
        <Consent checked={over14} onChange={setOver14} label={t('consent.over14')} />
        <Consent checked={cPhoto} onChange={setCPhoto} label={t('consent.photo')} details={t('consent.photoText')} />
        <Consent checked={cSms} onChange={setCSms} label={t('consent.sms')} details={t('consent.smsText')} />
        <Alert kind="error">{error}</Alert>
        <button className="btn big full" disabled={busy}>{t('signup.submit')}</button>
      </form>
      <p className="auth-links"><Link to={path('/login')}>{t('login.title')}</Link></p>
    </section>
  );
}

export function FindAccount() {
  const { t, path, site } = useApp();
  const [phone, setPhone] = useState('');
  const [info, setInfo] = useState<{ sent: boolean; previewCode?: string } | null>(null);
  const [code, setCode] = useState('');
  const [found, setFound] = useState<{ usernames: string[]; ticket: string } | null>(null);
  const [user, setUser] = useState('');
  const [pw, setPw] = useState('');
  const [done, setDone] = useState(false);
  const { run, busy, error } = useAction();
  return (
    <section className="band narrow auth">
      <h1 className="h2">{t('find.title')}</h1>
      {site && !site.smsConfigured && site.mode !== 'preview' ? (
        <div className="form">
          <Alert kind="info">{t('find.smsOff')}</Alert>
          <Link className="btn full" to={path('/contact')}>{t('find.contact')}</Link>
        </div>
      ) : !found && (
        <div className="form">
          <Field label={t('find.phone')}>
            <div className="row">
              <input type="tel" inputMode="tel" placeholder="010-0000-0000" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <button type="button" className="btn ghost" disabled={busy} onClick={() => run(() => call('sendRecoveryCode', { phone })).then((r) => r && setInfo(r))}>
                {info ? t('code.resend') : t('code.send')}
              </button>
            </div>
          </Field>
          {info && (
            <>
              <Alert kind={info.sent ? 'info' : 'preview'}>{info.sent ? t('code.sent') : t('code.preview', { code: info.previewCode ?? '' })}</Alert>
              <Field label={t('code.label')}>
                <input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
              </Field>
              <button className="btn full" disabled={busy || code.length !== 6} onClick={() => run(() => call('findUsername', { phone, code })).then((r) => { if (r) { setFound(r); setUser(r.usernames[0] ?? ''); } })}>
                {t('code.verify')}
              </button>
            </>
          )}
        </div>
      )}
      {found && !done && (
        <div className="form">
          {found.usernames.length ? (
            <>
              <h2 className="h3">{t('find.usernames')}</h2>
              <ul className="plain">{found.usernames.map((u) => <li key={u}><b>{u}</b></li>)}</ul>
              <Field label={t('find.forUser')}>
                <select value={user} onChange={(e) => setUser(e.target.value)}>
                  {found.usernames.map((u) => <option key={u}>{u}</option>)}
                </select>
              </Field>
              <Field label={t('find.newPw')} hint={t('signup.passwordHint')}>
                <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
              </Field>
              <button className="btn full" disabled={busy} onClick={() => run(() => call('resetPassword', { phone, ticket: found.ticket, username: user, newPassword: pw })).then((r) => r && setDone(true))}>
                {t('find.reset')}
              </button>
            </>
          ) : (
            <Alert>{t('find.none')}</Alert>
          )}
        </div>
      )}
      {done && (
        <>
          <Alert kind="ok">{t('find.done')}</Alert>
          <Link className="btn big" to={path('/login')}>{t('login.title')}</Link>
        </>
      )}
      <Alert kind="error">{error}</Alert>
    </section>
  );
}
