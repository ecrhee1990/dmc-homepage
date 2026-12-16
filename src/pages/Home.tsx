import { Link } from 'react-router-dom';
import { NavIcon, useApp } from '../App';
import { Empty, PhotoFigure, ProgramCard } from '../components/ui';
import { fmtDate, pick } from '../i18n';

const ACTS = [
  ['act.language', '/programs?cat=korean', 'language'],
  ['act.family', '/programs?cat=family', 'family'],
  ['act.exchange', '/programs?cat=exchange', 'exchange'],
  ['act.senior', '/programs?cat=senior', 'senior'],
  ['act.outreach', '/contact', 'outreach'],
  ['act.counsel', '/counsel', 'counsel'],
] as const;

export default function Home() {
  const { site, lang, t, path } = useApp();
  const hero = site!.photos.find((p) => p.featured) ?? site!.photos.find((p) => p.categories.includes('hero'));
  const open = site!.programs.filter((p) => p.status === 'recruiting' && !p.past);
  const posts = site!.posts.filter((p) => p.type !== 'life').slice(0, 3);
  return (
    <>
      <section className="hero">
        <div className="hero-in">
          <div className="hero-text">
            <h1>{t('home.title')}</h1>
            <p className="lead">{t('home.lead')}</p>
            <div className="btns">
              <Link className="btn big" to={path('/programs')}>{t('home.btnPrograms')}</Link>
              <Link className="btn big ghost" to={path('/contact')}>{t('home.btnDirections')}</Link>
            </div>
          </div>
          <div className="hero-photo">
            <PhotoFigure photo={hero} />
          </div>
        </div>
      </section>

      <section className="band" aria-labelledby="open-h">
        <div className="sec-head">
          <h2 id="open-h" className="h2">{t('home.open')}</h2>
          <Link to={path('/programs')} className="more">{t('home.allPrograms')} →</Link>
        </div>
        {open.length ? (
          <div className={`grid cards ${open.length === 1 ? 'single' : ''}`}>{open.map((p) => <ProgramCard key={p.id} p={p} />)}</div>
        ) : (
          <Empty>{t('home.noOpen')}</Empty>
        )}
      </section>

      <section className="band tint" aria-labelledby="what-h">
        <h2 id="what-h" className="h2">{t('home.what')}</h2>
        <ul className="acts">
          {ACTS.map(([k, to, icon]) => (
            <li key={k}>
              <Link to={path(to)}>
                <span className="act-ic" aria-hidden><NavIcon name={icon} /></span>
                <b>{t(k)}</b>
                <span>{t(`${k}.d`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {posts.length > 0 && (
        <section className="band" aria-labelledby="news-h">
          <div className="sec-head">
            <h2 id="news-h" className="h2">{t('nav.news')}</h2>
            <Link to={path('/news')} className="more">{t('more')} →</Link>
          </div>
          <ul className="postlist">
            {posts.map((p) => (
              <li key={p.id}>
                <Link to={path(`/news/${p.id}`)}>
                  <span className="tag">{t(`news.${p.type}`)}</span>
                  <b>{pick(p.title, lang)}</b>
                  <time>{fmtDate(p.createdAt)}</time>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
