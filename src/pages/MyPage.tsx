import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import type { Certificate, Child, L10n, Notice, PublicMember } from '../../shared/types';
import { RegionFields, regionValue } from '../components/RegionFields';
import PushToggle from '../components/PushToggle';
import { PayBox } from './Apply';
import { useApp } from '../App';
import { call } from '../api';
import { Alert, AppStatusBadge, CodeBox, Empty, Field, QrBox, useAction, useLoad } from '../components/ui';
import { fmtDate, pick } from '../i18n';

interface AppRow {
  accessInfo?: L10n;
  wechatQr?: string;
  id: string; programId: string; status: string; statusNote?: string; createdAt: string;
  programTitle: L10n; trackNames: L10n[]; participantName: string; participant: { kind: string };
  attended: number; sessionsHeld: number; certificateId?: string;
  party?: { adults: number; kids: number; kidsNote: string }; amount?: number; payInfo?: L10n; paidAt?: string;
  ride?: L10n;
  people?: { name: string; birth: string; idMask?: string; idNone?: boolean; hasId?: boolean }[];
}
interface MyData {
  member: PublicMember; applications: AppRow[]; history: { date: string; programTitle?: L10n; participantName: string }[];
  certificates: Certificate[]; notices: Notice[]; children: Child[];
}

export default function MyPage() {
  const { t, lang, path, me, meLoaded, setMe, site, refreshSite } = useApp();
  const { data, error, reload } = useLoad<MyData>('myPage', undefined, [me?.id]);
  const { run, busy, error: actErr } = useAction();
  useEffect(() => {
    if (data?.notices.some((n) => !n.read)) call('markNoticesRead').catch(() => undefined);
  }, [data]);
  if (!meLoaded) return <p className="band">{t('loading')}</p>;
  if (!me) return <Navigate to={`${path('/login')}?returnTo=${encodeURIComponent(path('/mypage'))}`} replace />;
  if (!data) return <p className="band">{error || t('loading')}</p>;
  const m = data.member;
  const cancel = async (id: string) => {
    if (await run(() => call('cancelApplication', { id }))) { reload(); refreshSite().catch(() => {}); }
  };
  return (
    <section className="band mypage">
      <h1 className="h1">{t('my.title')}</h1>
      <p className="lead">{t('my.hello', { name: m.name })}</p>

      <div className="my-grid">
        <section className="panel">
          <h2 className="h3">{t('my.apps')}</h2>
          <Alert kind="error">{actErr}</Alert>
          {data.applications.length === 0 ? (
            <Empty>{t('my.noApps')} <Link to={path('/programs')}>{t('home.btnPrograms')} →</Link></Empty>
          ) : (
            <ul className="applist">
              {data.applications.map((a) => (
                <li key={a.id}>
                  <div className="applist-top">
                    <Link to={path(`/programs/${a.programId}`)}><b>{pick(a.programTitle, lang)}</b></Link>
                    <AppStatusBadge status={a.status} />
                  </div>
                  <dl className="meta">
                    {a.trackNames.length > 0 && (<><dt>{t('my.class')}</dt><dd>{a.trackNames.map((n) => pick(n, lang)).join(', ')}</dd></>)}
                    <dt>{t('my.participant')}</dt><dd>{a.participantName}{a.participant.kind === 'child' ? ` (${t('apply.child')})` : ''}</dd>
                    {a.ride && (<><dt>{t('ride.title')}</dt><dd>{pick(a.ride, lang)}</dd></>)}
                    {a.people && a.people.length > 0 && (<><dt>{t('people.title')}</dt><dd>{a.people.map((x) => `${x.name} (${x.birth})`).join(', ')}</dd></>)}
                    {a.party && (<><dt>{t('party.title')}</dt><dd>{t('party.adults')} {t('party.people', { n: a.party.adults })} · {t('party.kids')} {t('party.people', { n: a.party.kids })}{a.party.kidsNote ? ` (${a.party.kidsNote})` : ''}</dd></>)}
                    <dt>{t('my.appliedAt')}</dt><dd>{fmtDate(a.createdAt)}</dd>
                    {a.sessionsHeld > 0 && (<><dt>{t('my.history')}</dt><dd>{t('my.attended', { a: a.attended, b: a.sessionsHeld })}</dd></>)}
                  </dl>
                  {a.statusNote && <p className="note"><b>{t('my.note')}:</b> {a.statusNote}</p>}
                  {a.accessInfo && pick(a.accessInfo, lang) && (
                    <div className="access-info"><b>{t('my.access')}</b><p className="pre">{pick(a.accessInfo, lang)}</p></div>
                  )}
                  {a.payInfo && <PayBox amount={a.amount ?? 0} info={pick(a.payInfo, lang)} paid={!!a.paidAt} />}
                  <QrBox src={a.wechatQr} />
                  {a.programId === 'online-korean' && ['pending', 'approved'].includes(a.status) && <p className="note">{t('apply.nextTrial')}</p>}
                  <div className="row">
                    {a.certificateId && <Link className="btn ghost" to={path(`/certificate/${a.certificateId}`)}>{t('cert.title')}</Link>}
                    {['pending', 'waitlist', 'approved'].includes(a.status) && (
                      <button className="btn ghost danger" disabled={busy} onClick={() => cancel(a.id)}>{t('my.cancel')}</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel" id="alerts">
          <h2 className="h3">{t('my.notices')}</h2>
          <PushToggle kind="news" label={t('push.news')} hint={me.role !== 'member' ? '새 공지·프로그램과 함께, 관리자 알림(새 가입·신청)도 이 기기로 와요.' : t('push.newsHint')} />
          {data.notices.length === 0 ? <Empty>{t('my.noNotices')}</Empty> : (
            <ul className="notices">
              {data.notices.map((n) => (
                <li key={n.id} className={n.read ? '' : 'unread'}>
                  <time>{fmtDate(n.createdAt)}</time> {n.url ? <Link to={path(n.url)}>{pick(n.message, lang)}</Link> : pick(n.message, lang)}
                </li>
              ))}
            </ul>
          )}
          {!site?.smsConfigured && <p className="muted small">{t('my.smsOff')}</p>}
        </section>

        <section className="panel">
          <h2 className="h3">{t('my.history')}</h2>
          {data.history.length === 0 ? <Empty>{t('my.noHistory')}</Empty> : (
            <ul className="plain">
              {data.history.map((h, i) => (
                <li key={i}><time>{fmtDate(h.date)}</time> {pick(h.programTitle, lang)} · {h.participantName}</li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <h2 className="h3">{t('my.certs')}</h2>
          {data.certificates.length === 0 ? <Empty>{t('my.noCerts')}</Empty> : (
            <ul className="plain">
              {data.certificates.map((c) => (
                <li key={c.id}>
                  <Link to={path(`/certificate/${c.id}`)}>{pick(c.programTitle, lang)} · {c.participantName} · {fmtDate(c.issuedAt)}</Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Profile member={m} childList={data.children} onChange={(nm) => { setMe(nm); reload(); }} />
      </div>
    </section>
  );
}

function Profile({ member, childList, onChange }: { member: PublicMember; childList: Child[]; onChange(m: PublicMember): void }) {
  const { t, site } = useApp();
  const live = site?.mode !== 'preview';
  const [f, setF] = useState({ nameZh: member.nameZh ?? '', email: member.email ?? '', wechatId: member.wechatId ?? '', koreanLevel: member.koreanLevel ?? '', lang: member.preferredLang, consentPhoto: member.consents.photo, consentSms: !!member.consents.sms });
  const [region, setRegion] = useState(regionValue(member.region));
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [ok, setOk] = useState('');
  const { run, busy, error } = useAction();
  const save = async (args: object) => {
    setOk('');
    const r = await run(() => call<PublicMember>('updateProfile', args));
    if (r) { onChange(r); setOk(t('saved')); }
  };
  const vs = (s: string) => <span className={`vs vs-${s}`}>{t(`vs.${s}`)}</span>;
  return (
    <section className="panel profile">
      <h2 className="h3">{t('my.profile')}</h2>
      <dl className="meta">
        <dt>{t('username')}</dt><dd>{member.username}</dd>
        <dt>{t('signup.name')}</dt><dd>{member.name}</dd>
        {member.nameZh && (<><dt>{t('signup.nameZh')}</dt><dd lang="zh-Hans">{member.nameZh}</dd></>)}
        <dt>{t('my.phone')}</dt><dd>{member.phone.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3')} {vs(member.phoneVerified)}</dd>
        {member.email && (<><dt>{t('my.email')}</dt><dd>{member.email} {vs(member.emailVerified)}</dd></>)}
      </dl>
      {member.phoneVerified === 'none' && (!live || site?.smsConfigured) && (
        <CodeBox send={() => call('sendMyPhoneCode')} verify={(code) => call<PublicMember>('verifyMyPhone', { code }).then(onChange)} onVerified={() => undefined} />
      )}
      {member.email && member.emailVerified === 'none' && (!live || site?.emailConfigured) && (
        <>
          <p className="small">{t('my.email')}</p>
          <CodeBox send={() => call('sendEmailCode')} verify={(code) => call<PublicMember>('verifyEmail', { code }).then(onChange)} onVerified={() => undefined} />
        </>
      )}
      <form className="form" onSubmit={(e) => { e.preventDefault(); save({ ...f, region }); }}>
        <Field label={t('signup.email')}><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={t('signup.nameZh')} hint={t('signup.nameZhHint')}><input lang="zh-Hans" value={f.nameZh} onChange={(e) => setF({ ...f, nameZh: e.target.value })} /></Field>
        <Field label={t('signup.wechat')}><input value={f.wechatId} onChange={(e) => setF({ ...f, wechatId: e.target.value })} /></Field>
        <Field label={t('signup.level')}>
          <select value={f.koreanLevel} onChange={(e) => setF({ ...f, koreanLevel: e.target.value as typeof f.koreanLevel })}>
            {['', 'none', 'beginner', 'intermediate', 'advanced'].map((l) => <option key={l} value={l}>{t(`lvl.${l}`)}</option>)}
          </select>
        </Field>
        <RegionFields value={region} onChange={setRegion} />
        <Field label={t('signup.lang')}>
          <select value={f.lang} onChange={(e) => setF({ ...f, lang: e.target.value as 'ko' | 'zh' })}>
            <option value="ko">한국어</option><option value="zh">中文</option>
          </select>
        </Field>
        <label className="check"><input type="checkbox" checked={f.consentPhoto} onChange={(e) => setF({ ...f, consentPhoto: e.target.checked })} /><span>{t('consent.photo')}</span></label>
        <label className="check"><input type="checkbox" checked={f.consentSms} onChange={(e) => setF({ ...f, consentSms: e.target.checked })} /><span>{t('consent.sms')}</span></label>
        <button className="btn" disabled={busy}>{t('save')}</button>
      </form>
      {childList.length > 0 && (
        <>
          <h3 className="h4">{t('my.children')}</h3>
          <ul className="plain">{childList.map((c) => <li key={c.id}>{c.name} · {c.birthYear} {c.relation && `· ${c.relation}`}</li>)}</ul>
        </>
      )}
      <details className="pwbox">
        <summary>{t('my.changePw')}</summary>
        <form className="form" onSubmit={(e) => { e.preventDefault(); save(pw).then(() => setPw({ currentPassword: '', newPassword: '' })); }}>
          <Field label={t('my.currentPw')}><input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
          <Field label={t('find.newPw')} hint={t('signup.passwordHint')}><input type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
          <button className="btn" disabled={busy}>{t('my.changePw')}</button>
        </form>
      </details>
      <Alert kind="error">{error}</Alert>
      <Alert kind="ok">{ok}</Alert>
    </section>
  );
}
