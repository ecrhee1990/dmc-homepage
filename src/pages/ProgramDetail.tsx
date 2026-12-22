import { PayLines } from './Apply';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../App';
import { Alert, PhotoFigure, StatusBadge, photoSrc } from '../components/ui';
import ShareButtons from '../components/Share';
import { fmtDate, periodText, pick } from '../i18n';

export default function ProgramDetail() {
  const { id } = useParams();
  const { site, lang, t, path, me } = useApp();
  const nav = useNavigate();
  const p = site!.programs.find((x) => x.id === id);
  const [choice, setChoice] = useState<string>('');
  if (!p) return <section className="band"><p>{t('err.not_found')}</p></section>;
  const photos = site!.photos.filter((ph) => ph.programId === p.id);
  const choices = p.tracks.length > 1 ? [...p.tracks.map((tr) => ({ id: tr.id, label: pick(tr.name, lang) })), { id: p.tracks.map((tr) => tr.id).join(','), label: t('prog.both') }] : [];
  const applyLabel = pick(p.applyLabel, lang) || t('prog.apply');
  const poster = (lang === 'zh' && p.posterZh) || p.poster;
  const start = (how: 'login' | 'signup' = 'login') => {
    const tracks = p.tracks.length === 1 ? p.tracks[0].id : choice;
    const target = path(`/programs/${p.id}/apply${tracks ? `?tracks=${tracks}` : ''}`);
    nav(me ? target : `${path(how === 'signup' ? '/signup' : '/login')}?returnTo=${encodeURIComponent(target)}`);
  };
  return (
    <article className="band detail">
      <Link to={path('/programs')} className="back">← {t('prog.back')}</Link>
      <div className="detail-head">
        <div>
          <p className="kicker">{t(`cat.${p.category}`)} · <span className={`mode ${p.mode}`}>{t(p.mode)}</span></p>
          <h1 className="h1">{pick(p.title, lang)}</h1>
          <StatusBadge status={p.status} />
        </div>
      </div>
      <div className="detail-grid">
        <div className="detail-main">
          <p className="lead pre">{pick(p.description, lang)}</p>
          {poster && (
            <a className="poster" href={photoSrc(poster)} target="_blank" rel="noopener noreferrer" aria-label={t('prog.posterOpen')}>
              <img src={photoSrc(poster)} alt={`${pick(p.title, lang)} ${t('prog.poster')}`} />
            </a>
          )}
          <dl className="facts">
            <dt>{t('f.target')}</dt><dd>{pick(p.target, lang)}</dd>
            {(p.runAlways || p.runStart || p.runEnd) && (<><dt>{t('f.run')}</dt><dd>{periodText(t, p.runStart, p.runEnd, 'period.always')}</dd></>)}
            {['recruiting', 'soon', 'closed'].includes(p.status) && (p.recruitAlways || p.recruitStart || p.recruitEnd) && (<><dt>{t('f.recruit')}</dt><dd>{periodText(t, p.recruitStart, p.recruitEnd, 'recruit.always')}</dd></>)}
            <dt>{t('f.schedule')}</dt><dd>{pick(p.schedule, lang)}</dd>
            <dt>{t('f.place')}</dt><dd>{pick(p.place, lang)}</dd>
            <dt>{t('f.cost')}</dt><dd>{pick(p.cost, lang)}</dd>
            <dt>{t('f.status')}</dt><dd>{t(`ps.${p.status}`)}</dd>
          </dl>
          {p.tracks.length > 0 && (
            <>
              <h2 className="h3">{t('prog.classes')}</h2>
              <ul className="classlist">
                {p.tracks.map((tr) => (
                  <li key={tr.id}><b>{pick(tr.name, lang)}</b><span>{pick(tr.schedule, lang)}</span></li>
                ))}
              </ul>
            </>
          )}
          <h2 className="h3">{t('f.how')}</h2>
          <p className="pre">{pick(p.howToApply, lang)}</p>
          {p.mode === 'online' && <Alert>{t('prog.zoomNote')}</Alert>}
          {p.guardianRequired && <Alert>{t('prog.guardianNote')}</Alert>}
        </div>
        <aside className="apply-box">
          {p.status === 'recruiting' ? (
            <>
              {choices.length > 0 && (
                <fieldset className="choices">
                  <legend>{t('prog.chooseClass')}</legend>
                  {choices.map((c) => (
                    <label key={c.id} className={`choice ${choice === c.id ? 'on' : ''}`}>
                      <input type="radio" name="track" value={c.id} checked={choice === c.id} onChange={() => setChoice(c.id)} />
                      <span>{c.label}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              {p.seatsLeft !== undefined && <p className={`seats ${p.seatsLeft === 0 ? 'full' : ''}`}>{p.seatsLeft > 0 ? t('party.seatsLeft', { n: p.seatsLeft }) : t('party.full')}</p>}
              {me ? (
                <button className="btn big full" disabled={choices.length > 0 && !choice} onClick={() => start()}>{applyLabel}</button>
              ) : (
                <>
                  <button className="btn big full" disabled={choices.length > 0 && !choice} onClick={() => start('signup')}>{t('prog.joinApply')}</button>
                  <button className="btn ghost full" disabled={choices.length > 0 && !choice} onClick={() => start('login')}>{t('prog.loginApply')}</button>
                  {p.groupApply && <p className="muted small">{t('prog.familyOne')}</p>}
                </>
              )}
              {p.payInfo && (
                <div className="paybox small-box">
                  <b>{t('pay.account')}</b>
                  <PayLines info={pick(p.payInfo, lang)} />
                  <p className="small">{t('pay.afterApply')}</p>
                </div>
              )}
            </>
          ) : (
            p.status === 'ongoing' ? (
              <>
                <p>{t('prog.ongoingNote')}</p>
                <Link className="btn full" to={path('/contact')}>{t('nav.contact')} →</Link>
              </>
            ) : <p className="muted">{p.status === 'closed' ? t('prog.closedNote') : p.status === 'soon' && p.recruitStart ? t('prog.soonNote').replace('{d}', fmtDate(p.recruitStart)) : p.status === 'ended' ? t('prog.endedNote') : t('prog.noApply')}</p>
          )}
          <ShareButtons title={pick(p.title, lang)} text={pick(p.summary, lang)} />
        </aside>
      </div>
      {photos.length > 0 && (
        <section>
          <h2 className="h3">{t('prog.photos')}</h2>
          <div className="gallery">{photos.map((ph) => <PhotoFigure key={ph.id} photo={ph} />)}</div>
        </section>
      )}
    </article>
  );
}
