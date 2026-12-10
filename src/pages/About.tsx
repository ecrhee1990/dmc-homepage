import { Link } from 'react-router-dom';
import { useApp } from '../App';
import { PhotoFigure } from '../components/ui';
import { pick } from '../i18n';
import { fullLogoUrl } from '../App';
import { MILESTONES } from '../../shared/milestones';

export default function About() {
  const { site, lang, t, path } = useApp();
  const s = site!.settings;
  const photos = site!.photos;
  // Newest year first; within a year, later dates first. Photos with no year go last.
  const history = photos
    .filter((p) => p.categories.includes('history'))
    .sort((a, b) => (b.year ?? '').localeCompare(a.year ?? '') || (b.date ?? '').localeCompare(a.date ?? '') || a.order - b.order);
  const years = [...new Set([...history.map((p) => p.year ?? ''), ...MILESTONES.map((m) => m.year)])].sort((a, b) => (b || '0').localeCompare(a || '0'));
  const photoFor = (cat: string) => photos.find((p) => p.src && p.categories.includes(cat));
  const programsBy = (cat: string) => site!.programs.filter((p) => p.category === cat);
  const acts: [string, string, string?][] = [
    ['act.language', 'korean'],
    ['act.family', 'family'],
    ['act.exchange', 'exchange', 'intl-students'],
    ['act.senior', 'senior'],
    ['act.outreach', ''],
    ['act.counsel', ''],
  ];
  return (
    <>
      <section className="band page-head">
        <h1 className="h1">{t('about.title')}</h1>
        <nav className="scroll chips" aria-label={t('about.title')}>
          <a href="#greeting">{t('about.greeting')}</a>
          <a href="#story">{t('about.story')}</a>
          <a href="#activities">{t('about.activities')}</a>
          <a href="#library">{t('act.library')}</a>
          <a href="#history">{t('about.history')}</a>
        </nav>
      </section>

      <section id="greeting" className="band narrow">
        <img src={fullLogoUrl} alt={`${t('center')} 로고`} className="about-logo" width={210} height={268} />
        <h2 className="h2">{t('about.greeting')}</h2>
        <p className="pre prose">{pick(s.greeting, lang)}</p>
        {s.directorName && (
          <p className="sign">{pick(s.directorTitle, lang)} {s.directorName}</p>
        )}
      </section>

      <section id="story" className="band tint">
        <div className="narrow">
          <h2 className="h2">{t('about.story')}</h2>
          <div className="roots" aria-hidden="true">
            <span className="root-old">{t('about.root1')}</span>
            <span className="root-arrow">↓ <small>{t('about.rootsRename')}</small></span>
            <span className="root-now">{t('about.rootsNow')}</span>
          </div>
          <p className="pre prose">{pick(s.story, lang)}</p>
        </div>
      </section>

      <section id="activities" className="band">
        <h2 className="h2">{t('about.activities')}</h2>
        <div className="grid acts-grid">
          {acts.map(([k, cat]) => (
            <article key={k} className="act-card">
              {cat && photoFor(cat) && <PhotoFigure photo={{ ...photoFor(cat)!, caption: { ko: '', zh: '' } }} />}
              <h3>{t(k)}</h3>
              <p>{t(`${k}.d`)}</p>
              {cat && (
                <ul className="links">
                  {programsBy(cat).map((p) => (
                    <li key={p.id}><Link to={path(`/programs/${p.id}`)}>{pick(p.title, lang)}</Link></li>
                  ))}
                </ul>
              )}
              {!cat && (k === 'act.outreach'
                ? <Link className="btn small" to={path('/contact')}>{t('outreach.go')} →</Link>
                : <Link className="btn small" to={path('/counsel')}>{t('counsel.go')} →</Link>)}
            </article>
          ))}
          <article id="library" className="act-card">
            {photoFor('library') && <PhotoFigure photo={photoFor('library')} />}
            <h3>{t('act.library')}</h3>
            <p>{t('act.library.d')}</p>
          </article>
        </div>
      </section>

      <section id="history" className="band">
        <h2 className="h2">{t('about.history')}</h2>
        {years.map((y) => (
          <div key={y || 'none'} className="tl-year">
            {y && <h3 className="year-head">{y}</h3>}
            {MILESTONES.some((m) => m.year === y) && (
              <ul className="milestones">
                {MILESTONES.filter((m) => m.year === y).map((m) => <li key={m.text.ko}>{pick(m.text, lang)}</li>)}
              </ul>
            )}
            {history.some((p) => (p.year ?? '') === y) && <ol className="timeline">
              {history.filter((p) => (p.year ?? '') === y).map((p) => (
                <li key={p.id}>
                  <div className="tl-text">
                    <b>{pick(p.eventName, lang) || pick(p.caption, lang)}</b>
                  </div>
                  <PhotoFigure photo={{ ...p, caption: { ko: '', zh: '' } }} />
                </li>
              ))}
            </ol>}
          </div>
        ))}
      </section>

    </>
  );
}
