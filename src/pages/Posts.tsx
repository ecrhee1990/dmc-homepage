import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../App';
import { Empty, PhotoFigure, photoSrc } from '../components/ui';
import { fmtDate, pick } from '../i18n';

/** Old /life/:id addresses: 생활정보 is now a tab of 센터 소식. */
export function LifeRedirect() {
  const { id } = useParams();
  const { path } = useApp();
  return <Navigate to={path(id ? `/news/${id}` : '/news?type=life')} replace />;
}

export function PostList({ kind }: { kind: 'news' | 'life' }) {
  const { site, lang, t, path } = useApp();
  const [sp] = useSearchParams();
  const want = sp.get('type');
  const tab = kind === 'news' ? (want === 'review' || want === 'blog' || want === 'life' ? want : 'notice') : 'life';
  const blogId = site!.settings.blogId;
  const posts = site!.posts.filter((p) => p.type === tab);
  return (
    <section className="band">
      <h1 className="h1">{t(kind === 'news' ? 'news.title' : 'life.title')}</h1>
      {kind === 'life' && <p className="lead">{t('life.lead')}</p>}
      {kind === 'news' && (
        <nav className="chips tabs">
          <Link to={path('/news')} className={tab === 'notice' ? 'on' : ''}>{t('news.notice')}</Link>
          <Link to={path('/news?type=review')} className={tab === 'review' ? 'on' : ''}>{t('news.review')}</Link>
          {blogId && <Link to={path('/news?type=blog')} className={tab === 'blog' ? 'on' : ''}>{t('news.blog')}</Link>}
          <Link to={path('/news?type=life')} className={tab === 'life' ? 'on' : ''}>{t('life.title')}</Link>
        </nav>
      )}
      {tab === 'life' && <p className="muted">{t('life.lead')}</p>}
      {tab === 'blog' && blogId && (
        <p className="muted">{t('news.blogLead')} <a href={`https://blog.naver.com/${blogId}`} target="_blank" rel="noopener noreferrer">{t('news.blogAll')} ↗</a></p>
      )}
      {posts.length === 0 ? <Empty>{t('news.empty')}</Empty> : (
        <ul className="postlist">
          {posts.map((p) => {
            const firstId = p.thumbId ?? p.body.ko.match(PHOTO_SPLIT)?.[1] ?? p.photoIds[0];
            const thumb = site!.photos.find((ph) => ph.id === firstId && ph.src);
            return (
            <li key={p.id} className={thumb ? 'has-thumb' : ''}>
              <Link to={path(`/news/${p.id}`)}>
                {thumb && <img className="thumb" src={photoSrc(thumb.src!)} alt="" loading="lazy" />}
                <b>{pick(p.title, lang)}</b>
                <span className="excerpt">{stripMarks(pick(p.body, lang)).slice(0, 80)}</span>
                <time>{fmtDate(p.createdAt)}</time>
              </Link>
            </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// [[photo:ID]] lines mark where a picture copied from a blog post stood.
const PHOTO_MARK = /\[\[photo:([a-z0-9-]+)\]\]/g;
const PHOTO_SPLIT = /\[\[photo:([a-z0-9-]+)\]\]/;
// [[program:ID]] lines show a button to that program's page (e.g. apply from a notice).
const PROGRAM_SPLIT = /\[\[program:([a-z0-9-]+)\]\]/;
export const stripMarks = (s: string) => s.replace(PHOTO_MARK, ' ').replace(/\[\[program:[a-z0-9-]+\]\]/g, ' ').replace(/\s+/g, ' ');

export function PostView({ kind }: { kind: 'news' | 'life' }) {
  const { id } = useParams();
  const { site, lang, t, path } = useApp();
  const p = site!.posts.find((x) => x.id === id);
  if (!p) return <section className="band"><p>{t('err.not_found')}</p></section>;
  const body = pick(p.body, lang);
  const inline = new Set([...body.matchAll(PHOTO_MARK)].map((m) => m[1]));
  const photos = p.photoIds.filter((pid) => !inline.has(pid)).map((pid) => site!.photos.find((ph) => ph.id === pid)).filter(Boolean);
  const missingZh = lang === 'zh' && !p.body.zh;
  return (
    <article className="band narrow">
      <Link to={path(`/news${p.type === 'blog' ? '?type=blog' : p.type === 'review' ? '?type=review' : p.type === 'life' ? '?type=life' : ''}`)} className="back">← {t('post.back')}</Link>
      <h1 className="h2">{pick(p.title, lang)}</h1>
      <time className="muted">{fmtDate(p.createdAt)}</time>
      {missingZh && <p className="muted">{t('post.noZh')}</p>}
      {body.split(PHOTO_SPLIT).map((part, i) =>
        i % 2 === 1
          ? <PhotoFigure key={i} photo={site!.photos.find((ph) => ph.id === part)} wide />
          : part.split(PROGRAM_SPLIT).map((txt, j) => {
              if (j % 2 === 1) {
                const pg = site!.programs.find((x) => x.id === txt);
                return pg && <p key={`${i}-${j}`} className="post-cta"><Link className="btn big" to={path(`/programs/${pg.id}`)}>{pick(pg.title, lang)} · {t('post.goProgram')} →</Link></p>;
              }
              return txt.trim() && <div key={`${i}-${j}`} className="pre prose">{txt.trim()}</div>;
            }),
      )}
      {p.externalUrl && /^https:\/\/blog\.naver\.com\//.test(p.externalUrl) && (
        <p><a className="btn" href={p.externalUrl} target="_blank" rel="noopener noreferrer">{t('news.blogOpen')} ↗</a></p>
      )}
      {photos.length > 0 && <div className="gallery">{photos.map((ph) => <PhotoFigure key={ph!.id} photo={ph!} />)}</div>}
    </article>
  );
}
