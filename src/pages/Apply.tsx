import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import type { Child } from '../../shared/types';
import { useApp } from '../App';
import { call } from '../api';
import { Alert, Consent, Field, QrBox, useAction } from '../components/ui';
import { errText, pick } from '../i18n';
import { ID_KEEP_DAYS, cleanNameInput, idProblem, nameProblem, rideChoices } from '../../shared/ids';
import { RegionFields, regionValue } from '../components/RegionFields';

export default function Apply() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const loc = useLocation();
  const { site, lang, t, path, me, meLoaded, refreshSite } = useApp();
  useEffect(() => { refreshSite().catch(() => {}); }, [id, refreshSite]); // fresh seats-left count
  const p = site!.programs.find((x) => x.id === id);
  const [tracks, setTracks] = useState<string[]>((sp.get('tracks') ?? '').split(',').filter(Boolean));
  const [who, setWho] = useState<'self' | 'child'>(p?.guardianRequired ? 'child' : 'self');
  const [children, setChildren] = useState<Child[]>([]);
  const [childId, setChildId] = useState('new');
  const [child, setChild] = useState({ name: '', birthYear: '', relation: '' });
  const [memo, setMemo] = useState('');
  const [party, setParty] = useState({ adults: '1', kids: '0', kidsNote: '' });
  const [people, setPeople] = useState<PersonIn[]>([emptyPerson()]);
  const [cPeople, setCPeople] = useState(false);
  const [cIds, setCIds] = useState(false);
  const [showErr, setShowErr] = useState(false);
  const [ride, setRide] = useState('');
  const count = Number(party.adults) + Number(party.kids);
  useEffect(() => { setPeople((cur) => Array.from({ length: count }, (_, i) => cur[i] ?? emptyPerson())); }, [count]);
  const [result, setResult] = useState<{ status: string; amount: number; payInfo?: { ko: string; zh: string } } | null>(null);
  const [region, setRegion] = useState(regionValue());
  useEffect(() => { if (me?.region && !region.code) setRegion(regionValue(me.region)); }, [me]);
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
        {result?.status === 'waitlist' && <Alert>{t('party.waitlisted')}</Alert>}
        {result?.status !== 'waitlist' && result?.payInfo && <PayBox amount={result.amount} info={pick(result.payInfo, lang)} />}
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
  const rowErrors = people.map((x) => personProblem(x));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (p.peopleInfo && rowErrors.some(Boolean)) { setShowErr(true); document.querySelector('.person-card .alert.error, .person-card [aria-invalid="true"]')?.scrollIntoView({ block: 'center' }); return; }
    const participant =
      who === 'self' ? { kind: 'self' } : childId === 'new' ? { kind: 'newChild', ...child } : { kind: 'child', childId };
    const r = await run(() =>
      call('apply', { programId: p.id, trackIds: tracks, participant, region, memo, consentPrivacy: cPrivacy, consentPhoto: cPhoto, consentGuardian: cGuardian, consentPeople: cPeople, consentIds: cIds, ride: ride === '' ? undefined : Number(ride), people: p.peopleInfo ? people.map((x) => ({ ...x, id: x.id.replace(/\D/g, '') })) : undefined, party: p.groupApply ? { adults: Number(party.adults), kids: Number(party.kids), kidsNote: party.kidsNote } : undefined }),
    );
    if (r) { setResult(r as never); setDone(true); refreshSite().catch(() => {}); }
  };
  const year = new Date().getFullYear();
  return (
    <section className="band narrow">
      <Link to={path(`/programs/${p.id}`)} className="back">← {pick(p.title, lang)}</Link>
      <h1 className="h2">{t('apply.title')} · {pick(p.title, lang)}</h1>
      <QrBox src={qr} />
      {pick(p.applyNote, lang) && <div className="apply-note pre">{pick(p.applyNote, lang)}</div>}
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

        {p.groupApply && (
          <fieldset>
            <legend>{t('party.title')}</legend>
            {p.seatsLeft !== undefined && (Number(party.adults) + Number(party.kids) > p.seatsLeft ? <Alert>{t('party.full')}</Alert> : <p className="muted small">{t('party.seatsLeft', { n: p.seatsLeft })}</p>)}
            <div className="party-row">
              <Field label={t('party.adults')}>
                <select value={party.adults} onChange={(e) => setParty({ ...party, adults: e.target.value })}>{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{t('party.people', { n })}</option>)}</select>
              </Field>
              <Field label={t('party.kids')}>
                <select value={party.kids} onChange={(e) => setParty({ ...party, kids: e.target.value })}>{Array.from({ length: 11 }, (_, i) => i).map((n) => <option key={n} value={n}>{t('party.people', { n })}</option>)}</select>
              </Field>
            </div>
            {!p.peopleInfo && Number(party.kids) > 0 && (
              <Field label={t('party.kidsNote')}>
                <input value={party.kidsNote} onChange={(e) => setParty({ ...party, kidsNote: e.target.value })} />
              </Field>
            )}
            {!!p.feePerPerson && p.payInfo && <div className="paybox small-box"><b>{t('pay.account')}</b><PayLines info={pick(p.payInfo, lang)} /><p className="small">{t('pay.afterApply')}</p></div>}
            {!!p.feePerPerson && <p className="party-total">{t('party.total')}: <b>{t('party.won', { n: ((Number(party.adults) + Number(party.kids)) * p.feePerPerson).toLocaleString() })}</b> <small className="muted">({t('party.people', { n: Number(party.adults) + Number(party.kids) })} × {t('party.won', { n: p.feePerPerson.toLocaleString() })})</small></p>}
          </fieldset>
        )}

        {rideChoices(p).length > 0 && (
          <fieldset className="ride">
            <legend>{t('ride.title')} *</legend>
            <p className="muted small">{t('ride.lead')}</p>
            {rideChoices(p).map((r, i) => (
              <label key={i} className={`choice ${ride === String(i) ? 'on' : ''}`}>
                <input type="radio" name="ride" checked={ride === String(i)} onChange={() => setRide(String(i))} />
                <span>{pick(r, lang)}</span>
              </label>
            ))}
          </fieldset>
        )}

        {p.groupApply && p.peopleInfo && (
          <fieldset className="people">
            <legend>{t('people.title')}</legend>
            <p className="muted small">{t('people.lead')}</p>
            {people.map((x, i) => {
              const set = (v: Partial<PersonIn>) => setPeople(people.map((y, j) => (j === i ? { ...y, ...v } : y)));
              const err = showErr ? rowErrors[i] : null;
              return (
                <div key={i} className="person-card">
                  <h3 className="h4">{t('people.n', { n: i + 1 })}</h3>
                  <Field label={`${t('people.name')} *`} hint={t('people.nameHint')}><input value={x.name} autoComplete="off" lang="en" placeholder={t('people.namePh')}
                    onChange={(e) => set({ name: (e.nativeEvent as InputEvent).isComposing ? e.target.value : cleanNameInput(e.target.value) })}
                    onCompositionEnd={(e) => set({ name: cleanNameInput((e.target as HTMLInputElement).value) })}
                    onBlur={(e) => set({ name: cleanNameInput(e.target.value).trim() })} /></Field>
                  <div className="person-row">
                    <Field label={`${t('people.birth')} *`}><input type="date" value={x.birth} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set({ birth: e.target.value })} /></Field>
                    <fieldset className="choices two">
                      <legend>{t('people.sex')} *</legend>
                      {(['M', 'F'] as const).map((s) => (
                        <label key={s} className={`choice ${x.sex === s ? 'on' : ''}`}><input type="radio" name={`sex${i}`} checked={x.sex === s} onChange={() => set({ sex: s })} /><span>{t(`people.${s}`)}</span></label>
                      ))}
                    </fieldset>
                  </div>
                  <fieldset className="choices two">
                    <legend>{t('people.nat')} *</legend>
                    {(['kr', 'foreign'] as const).map((s) => (
                      <label key={s} className={`choice ${x.nat === s ? 'on' : ''}`}><input type="radio" name={`nat${i}`} checked={x.nat === s} onChange={() => set({ nat: s, idNone: false })} /><span>{t(`people.${s}`)}</span></label>
                    ))}
                  </fieldset>
                  {x.nat && !x.idNone && (
                    <Field label={`${t(x.nat === 'kr' ? 'people.idKr' : 'people.idForeign')} *`}>
                      <input inputMode="numeric" autoComplete="off" placeholder="000000-0000000" maxLength={14} value={x.id} aria-invalid={!!err}
                        onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 13); set({ id: d.length > 6 ? `${d.slice(0, 6)}-${d.slice(6)}` : d }); }} />
                    </Field>
                  )}
                  {x.nat === 'foreign' && (
                    <label className="check"><input type="checkbox" checked={x.idNone} onChange={(e) => set({ idNone: e.target.checked, id: '' })} /><span>{t('people.idNone')}</span></label>
                  )}
                  {x.idNone && <p className="muted small">{t('people.idNoneHint')}</p>}
                  {err && <Alert kind="error">{errText(lang, err)}</Alert>}
                </div>
              );
            })}
            <p className="small">{t('people.phone')}: <b>{me.phone || '-'}</b> <Link to={path('/mypage')} className="muted">({t('people.phoneChange')})</Link></p>
            <Alert kind="info">{t('people.secure', { d: ID_KEEP_DAYS })}</Alert>
            <Consent checked={cPeople} onChange={setCPeople} label={t('consent.people')} details={t('consent.peopleText', { to: pick(p.peopleRecipients, lang) || t('consent.defaultTo') })} />
            <Consent checked={cIds} onChange={setCIds} label={t('consent.ids')} details={t('consent.idsText', { d: ID_KEEP_DAYS })} />
          </fieldset>
        )}

        {!p.groupApply && (<fieldset>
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
        </fieldset>)}

        <RegionFields value={region} onChange={setRegion} />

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

/** Where and how much to pay for a group sign-up. */
export function PayBox({ amount, info, paid }: { amount: number; info: string; paid?: boolean }) {
  const { t } = useApp();
  return (
    <div className="paybox">
      {amount > 0 && <p className="party-total">{t('party.total')}: <b>{t('party.won', { n: amount.toLocaleString() })}</b>{paid !== undefined && <span className={`badge ${paid ? 'st-approved' : 'st-pending'}`}>{t(paid ? 'party.paid' : 'party.unpaid')}</span>}</p>}
      {!paid && <p className="small">{t('party.payNow')}</p>}
      <PayLines info={info} />
    </div>
  );
}

const ACCOUNT_RE = /\d{2,6}(?:-\d{2,8}){1,4}/;
/** Payment text, line by line; a line with an account number gets a copy button (copies the digits only). */
export function PayLines({ info }: { info: string }) {
  const { t } = useApp();
  const [copied, setCopied] = useState('');
  return (
    <div className="paylines">
      {info.split('\n').map((line, i) => {
        const m = ACCOUNT_RE.exec(line);
        if (!m) return <p key={i}>{line}</p>;
        const digits = m[0].replace(/\D/g, '');
        return (
          <p key={i} className="payline-acct">
            <span>{line.slice(0, m.index)}<b className="acct">{m[0]}</b>{line.slice(m.index + m[0].length)}</span>
            <button type="button" className="btn small" onClick={() => navigator.clipboard?.writeText(digits).then(() => { setCopied(digits); setTimeout(() => setCopied(''), 2500); }, () => {})}>
              {copied === digits ? t('pay.copied') : t('pay.copy')}
            </button>
          </p>
        );
      })}
    </div>
  );
}

type PersonIn = { name: string; birth: string; sex: '' | 'M' | 'F'; nat: '' | 'kr' | 'foreign'; id: string; idNone: boolean };
const emptyPerson = (): PersonIn => ({ name: '', birth: '', sex: '', nat: '', id: '', idNone: false });
/** Same checks as the server, so mistakes show next to the person before sending. */
function personProblem(x: PersonIn): string | null {
  if (!x.name.trim() || !x.birth || !x.sex || !x.nat) return 'people_row';
  const badName = nameProblem(x.name);
  if (badName) return badName;
  if (x.nat === 'foreign' && x.idNone) return null;
  return idProblem(x.id.replace(/\D/g, ''), x.birth, x.sex, x.nat);
}
