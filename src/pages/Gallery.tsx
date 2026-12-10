import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Photo, Post, SiteInfo } from '../../shared/types';
import { useApp } from '../App';
import { Empty, photoSrc } from '../components/ui';
import { fmtDate, pick } from '../i18n';

interface Item { photo: Photo; post?: Post }

const MARK = /\[\[photo:([a-z0-9-]+)\]\]/g;

// Activity photos (not copied from posts) plus every photo shown in a published 센터 소식 post.
export function galleryItems(site: SiteInfo) {
  const byId = new Map(site.photos.filter((p) => p.src).map((p) => [p.id, p]));
  const news: Item[] = [];
  const seen = new Set<string>();
  for (const post of site.posts.filter((p) => p.type !== 'life')) {
    const ids = [...new Set([...[...post.body.ko.matchAll(MARK)].map((m) => m[1]), ...post.photoIds])];
    for (const id of ids) {
      const photo = byId.get(id);
      if (photo && !seen.has(id)) { seen.add(id); news.push({ photo, post }); }
    }
  }
  const act: Item[] = site.photos.filter((p) => p.src && !p.categories.includes('blog')).map((photo) => ({ photo, post: news.find((n) => n.photo.id === photo.id)?.post }));
  const all = [...news, ...act.filter((a) => !seen.has(a.photo.id))];
  return { all, act, news };
}

export default function Gallery() {
  const { site, lang, t, path } = useApp();
  const [sp] = useSearchParams();
  const tab = (['act', 'news'].includes(sp.get('type') ?? '') ? sp.get('type') : 'all') as 'all' | 'act' | 'news';
  const items = galleryItems(site!)[tab];
  const [open, setOpen] = useState<number | null>(null);
  const cur = open === null ? null : items[open];
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      if (e.key === 'ArrowRight') setOpen((i) => (i === null ? i : (i + 1) % items.length));
      if (e.key === 'ArrowLeft') setOpen((i) => (i === null ? i : (i - 1 + items.length) % items.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items.length]);
  const cap = (it: Item) => pick(it.photo.caption, lang) || (it.photo.eventName && pick(it.photo.eventName, lang)) || (it.post ? pick(it.post.title, lang) : '');
  const postLink = (p: Post) => path(`/news/${p.id}`);
  return (
    <section className="band">
      <h1 className="h1">{t('gallery.title')}</h1>
      <p className="lead">{t('gallery.lead')}</p>
      <nav className="chips tabs">
        {(['all', 'act', 'news'] as const).map((k) => (
          <Link key={k} to={path(k === 'all' ? '/gallery' : `/gallery?type=${k}`)} className={tab === k ? 'on' : ''} onClick={() => setOpen(null)}>{t(`gallery.${k}`)}</Link>
        ))}
      </nav>
      {items.length === 0 ? <Empty>{t('gallery.empty')}</Empty> : (
        <div className="masonry">
          {items.map((it, i) => (
            <button type="button" key={it.photo.id} className="mitem" onClick={() => setOpen(i)}>
              <img src={photoSrc(it.photo.src!)} alt={cap(it) || t('photo.group')} loading="lazy" />
              {cap(it) && <span className="mcap">{cap(it)}</span>}
            </button>
          ))}
        </div>
      )}
      {cur && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={t('gallery.title')} onClick={(e) => { if (e.target === e.currentTarget) setOpen(null); }}>
          <button type="button" className="lb-close" aria-label={t('nav.close')} onClick={() => setOpen(null)}>×</button>
          {items.length > 1 && <button type="button" className="lb-nav prev" aria-label={t('gallery.prev')} onClick={() => setOpen((open! - 1 + items.length) % items.length)}>‹</button>}
          <figure>
            <img src={photoSrc(cur.photo.src!)} alt={cap(cur) || t('photo.group')} />
            <figcaption>
              {cap(cur) && <span>{cap(cur)}</span>}
              {cur.post && <Link to={postLink(cur.post)} className="lb-post">{t('gallery.openPost')} · {fmtDate(cur.post.createdAt)} →</Link>}
              <small>{open! + 1} / {items.length}</small>
            </figcaption>
          </figure>
          {items.length > 1 && <button type="button" className="lb-nav next" aria-label={t('gallery.next')} onClick={() => setOpen((open! + 1) % items.length)}>›</button>}
        </div>
      )}
    </section>
  );
}
