import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import type { Child } from '../../shared/types';
import { useApp } from '../App';
import { call } from '../api';
import { Alert, Consent, Field, QrBox, useAction } from '../components/ui';
import { pick } from '../i18n';
import { REGIONS, REGION_WRITE_IN } from '../../shared/regions';

export default function Apply() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const loc = useLocation();
  const { site, lang, t, path, me, meLoaded } = useApp();
  const p = site!.programs.find((x) => x.id === id);
  const [tracks, setTracks] = useState<string[]>((sp.get('tracks') ?? '').split(',').filter(Boolean));
  const [who, setWho] = useState<'self' | 'child'>(p?.guardianRequired ? 'child' : 'self');
  const [children, setChildren] = useState<Child[]>([]);
  const [childId, setChildId] = useState('new');
  const [child, setChild] = useState({ name: '', birthYear: '', relation: '' });
  const [memo, setMemo] = useState('');
  const [region, setRegion] = useState({ code: '', detail: '' });
  useEffect(() => { if (me?.region && !region.code) setRegion({ code: me.region.code, detail: me.region.detail ?? '' }); }, [me]);
  const [cPrivacy, setCPrivacy] = useState(false);
  const [cPhoto, setCPhoto] = useState(false);
  const [cGuardian, setCGuardian] = useState(false);
  const [done, setDone] = useState(false);
  const { run, busy, error } = useAction();

  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    if (me && id) call<{ wechatQr: string | null }>('programJoin', { id }).then((r) => setQr(r.wechatQr)).catch(() => undefined);
  }, [me, id]);
  useEffect(() => {
    if (me) call<Child[]>('myChildren').then((c) => { setChildren(c); if (c.length) setChildId(c[0].id); }).catch(() => undefined);
  }, [me]);

  if (!meLoaded) return <p className="band">{t('loading')}</p>;
  if (!me) return <Navigate to={`${path('/login')}?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (!p) return <section className="band"><p>{t('err.not_found')}</p></section>;
  const preview = site!.mode === 'preview';

  if (done)
    return (
      <section className="band narrow">
        <h1 className="h2">{pick(p.title, lang)}</h1>
        <Alert kind={preview ? 'preview' : 'ok'}>{t(preview ? 'apply.donePreview' : 'apply.doneLive')}</Alert>
        {p.id === 'online-korean' && <p>{t('apply.nextTrial')}</p>}
        {p.mode === 'online' && <p className="note">{t('apply.accessOnMy')}</p>}
        <QrBox src={qr} />
        <Link className="btn big" to={path('/mypage')}>{t('apply.toMy')}</Link>
      </section>
    );

  if (p.status !== 'recruiting')
    return (
      <section className="band narrow">
        <h1 className="h2">{pick(p.title, lang)}</h1>
        <Alert>{t('err.not_recruiting')}</Alert>
        <Link to={path(`/programs/${p.id}`)}>← {t('prog.back')}</Link>
      </section>
    );

  const toggle = (tid: string) => setTracks((cur) => (cur.includes(tid) ? cur.filter((x) => x !== tid) : [...cur, tid]));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const participant =
      who === 'self' ? { kind: 'self' } : childId === 'new' ? { kind: 'newChild', ...child } : { kind: 'child', childId };
    const r = await run(() =>
      call('apply', { programId: p.id, trackIds: tracks, participant, region, memo, consentPrivacy: cPrivacy, consentPhoto: cPhoto, consentGuardian: cGuardian }),
    );
    if (r) setDone(true);
  };
  const year = new Date().getFullYear();
  return (
    <section className="band narrow">
      <Link to={path(`/programs/${p.id}`)} className="back">← {pick(p.title, lang)}</Link>
      <h1 className="h2">{t('apply.title')} · {pick(p.title, lang)}</h1>
      <QrBox src={qr} />
      <form className="form" onSubmit={submit} noValidate>
        {p.tracks.length > 0 && (
          <fieldset>
            <legend>{t('prog.chooseClass')}</legend>
            {p.tracks.map((tr) => (
              <label key={tr.id} className="check card-check">
                <input type="checkbox" checked={tracks.includes(tr.id)} onChange={() => toggle(tr.id)} />
                <span><b>{pick(tr.name, lang)}</b><br /><small>{pick(tr.schedule, lang)}</small></span>
              </label>
            ))}
          </fieldset>
        )}

        <fieldset>
          <legend>{t('apply.who')}</legend>
          {!p.guardianRequired && (
            <label className="check">
              <input type="radio" name="who" checked={who === 'self'} onChange={() => setWho('self')} />
              <span>{t('apply.self')} · {me.name}</span>
            </label>
          )}
          <label className="check">
            <input type="radio" name="who" checked={who === 'child'} onChange={() => setWho('child')} />
            <span>{t('apply.child')}</span>
          </label>
          {who === 'child' && (
            <div className="sub">
              {children.length > 0 && (
                <Field label={t('apply.pickChild')}>
                  <select value={childId} onChange={(e) => setChildId(e.target.value)}>
                    {children.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.birthYear})</option>)}
                    <option value="new">{t('apply.newChild')}</option>
                  </select>
                </Field>
              )}
              {childId === 'new' && (
                <>
                  <Field label={t('apply.childName')}>
                    <input value={child.name} onChange={(e) => setChild({ ...child, name: e.target.value })} required />
                  </Field>
                  <Field label={t('apply.birthYear')} hint={p.minAge ? `${year - (p.maxAge ?? 99)}~${year - p.minAge}` : undefined}>
                    <input inputMode="numeric" maxLength={4} value={child.birthYear} onChange={(e) => setChild({ ...child, birthYear: e.target.value.replace(/\D/g, '') })} />
                  </Field>
                  <Field label={t('apply.relation')}>
                    <input value={child.relation} onChange={(e) => setChild({ ...child, relation: e.target.value })} />
                  </Field>
                </>
              )}
              <Consent checked={cGuardian} onChange={setCGuardian} label={t('consent.guardian')} />
            </div>
          )}
        </fieldset>

        <Field label={`${t('apply.region')} *`}>
          <select value={region.code} onChange={(e) => setRegion({ code: e.target.value, detail: REGION_WRITE_IN.includes(e.target.value) === REGION_WRITE_IN.includes(region.code) ? region.detail : '' })} required>
            <option value="">{t('apply.regionPick')}</option>
            <optgroup label={t('apply.regionKr')}>
              {REGIONS.filter((r) => !REGION_WRITE_IN.includes(r.code)).map((r) => <option key={r.code} value={r.code}>{pick(r.name, lang)}</option>)}
            </optgroup>
            <optgroup label={t('apply.regionOut')}>
              {REGIONS.filter((r) => REGION_WRITE_IN.includes(r.code)).map((r) => <option key={r.code} value={r.code}>{pick(r.name, lang)}</option>)}
            </optgroup>
          </select>
        </Field>
        {region.code && (
          <Field label={region.code === 'cn' ? `${t('apply.regionDetailCn')} *` : region.code === 'abroad' ? `${t('apply.regionDetailAbroad')} *` : t('apply.regionDetailKr')}>
            <input
              value={region.detail}
              maxLength={60}
              required={REGION_WRITE_IN.includes(region.code)}
              placeholder={t(region.code === 'cn' ? 'apply.regionDetailCnPh' : region.code === 'abroad' ? 'apply.regionDetailAbroadPh' : 'apply.regionDetailKrPh')}
              onChange={(e) => setRegion({ ...region, detail: e.target.value })}
            />
          </Field>
        )}

        <Field label={t('apply.memo')}>
          <textarea rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} />
        </Field>

        <Consent checked={cPrivacy} onChange={setCPrivacy} label={t('consent.privacy')} details={t('consent.applyText')} />
        <Consent checked={cPhoto} onChange={setCPhoto} label={t('consent.photo')} details={t('consent.photoText')} />

        <Alert kind="error">{error}</Alert>
        <button className="btn big full" disabled={busy}>{pick(p.applyLabel, lang) || t('prog.apply')}</button>
        {preview && <p className="muted small">{t('preview')}</p>}
      </form>
    </section>
  );
}
