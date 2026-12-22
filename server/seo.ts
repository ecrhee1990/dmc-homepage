// Search engines: per-page title, description, language links and a small static copy of the
// page text inside #root (React replaces it on load), plus robots.txt and sitemap.xml.
import type { DB, L10n, Lang } from '../shared/types';

const NAME: L10n = { ko: '다문화행복센터', zh: '多文化幸福中心' };
const PAGE: Record<string, L10n> = {
  about: { ko: '센터 소개', zh: '中心介绍' },
  programs: { ko: '프로그램', zh: '项目课程' },
  news: { ko: '센터 소식', zh: '中心新闻' },
  life: { ko: '생활정보', zh: '生活信息' },
  gallery: { ko: '갤러리', zh: '活动相册' },
  contact: { ko: '오시는 길·문의', zh: '交通·联系' },
  counsel: { ko: '상담 (비자·법률·심리·부동산)', zh: '咨询（签证·法律·心理·房产）' },
  donate: { ko: '사랑의 후원', zh: '爱心捐助' },
};
const DESC: L10n = {
  ko: '안산 원곡동 다문화행복센터. 외국인 주민과 다문화가정을 위한 무료 한국어 수업, 한국 생활 상담, 생활정보, 가족·어르신·교류 프로그램을 한국어와 중국어로 안내합니다.',
  zh: '安山元谷洞多文化幸福中心。为外国居民和多文化家庭提供免费韩语课程、韩国生活咨询、生活信息，以及家庭、长者和交流项目，提供韩语和中文服务。',
};
const KEYWORDS: L10n = {
  ko: '다문화행복센터, 안산 다문화, 원곡동, 외국인 한국어 수업, 무료 한국어, 중국인 한국어, 다문화가정, 한국 생활 상담',
  zh: '多文化幸福中心, 安山, 元谷洞, 免费韩语, 线上韩语班, 在韩中国人, 多文化家庭, 韩国生活咨询',
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pick = (v: L10n | undefined, lang: Lang) => (v ? v[lang] || v.ko : '');
const cut = (s: string, n: number) => { const t = s.replace(/\[\[(?:photo|program):[a-z0-9-]+\]\]/g, ' ').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

interface PageInfo { title: string; desc: string; body: string; image?: string; noindex?: boolean }

function pageInfo(db: DB, lang: Lang, rest: string[]): PageInfo | null {
  const [sec, id] = rest;
  const name = NAME[lang];
  const nav = Object.entries(PAGE).map(([k, v]) => `<a href="/${lang}/${k}">${esc(v[lang])}</a>`).join(' · ');
  const wrap = (h1: string, text: string, extra = '') => `<header><a href="/${lang}">${esc(name)}</a> <nav>${nav}</nav></header><main><h1>${esc(h1)}</h1><p>${esc(text)}</p>${extra}</main>`;
  const progs = db.programs.filter((p) => p.status !== 'hidden');
  const posts = (type: string[]) => db.posts.filter((p) => p.published && type.includes(p.type)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const list = (items: { href: string; title: string; text?: string }[]) => `<ul>${items.map((i) => `<li><a href="${i.href}">${esc(i.title)}</a>${i.text ? ` ${esc(cut(i.text, 120))}` : ''}</li>`).join('')}</ul>`;
  if (!sec) {
    const extra = list(progs.map((p) => ({ href: `/${lang}/programs/${p.id}`, title: pick(p.title, lang), text: pick(p.summary, lang) })));
    return { title: `${name} · ${NAME[lang === 'ko' ? 'zh' : 'ko']}`, desc: DESC[lang], body: wrap(name, DESC[lang], extra) };
  }
  if (!PAGE[sec]) return null;
  if (sec === 'programs' && id) {
    const p = progs.find((x) => x.id === id);
    if (!p) return null;
    const text = [pick(p.summary, lang), pick(p.description, lang), pick(p.target, lang), pick(p.schedule, lang)].filter(Boolean).join(' ');
    return { title: `${pick(p.title, lang)} | ${name}`, desc: cut(text, 160), body: wrap(pick(p.title, lang), cut(text, 1200)), image: (lang === 'zh' && p.posterZh) || p.poster };
  }
  if ((sec === 'news' || sec === 'life') && id) {
    const p = db.posts.find((x) => x.id === id && x.published);
    if (!p) return null;
    const firstPhoto = p.photoIds.map((pid) => db.photos.find((ph) => ph.id === pid && ph.public && ph.src)).find(Boolean);
    return { title: `${pick(p.title, lang)} | ${name}`, desc: cut(pick(p.body, lang), 160), body: wrap(pick(p.title, lang), cut(pick(p.body, lang), 3000)), image: firstPhoto?.src };
  }
  const label = PAGE[sec][lang];
  let extra = '';
  if (sec === 'programs') extra = list(progs.map((p) => ({ href: `/${lang}/programs/${p.id}`, title: pick(p.title, lang), text: pick(p.summary, lang) })));
  if (sec === 'news') extra = list(posts(['notice', 'review', 'blog']).slice(0, 30).map((p) => ({ href: `/${lang}/news/${p.id}`, title: pick(p.title, lang) })));
  if (sec === 'life') extra = list(posts(['life']).slice(0, 30).map((p) => ({ href: `/${lang}/life/${p.id}`, title: pick(p.title, lang), text: pick(p.body, lang) })));
  if (sec === 'about') extra = `<p>${esc(cut(pick(db.settings.story, lang), 1500))}</p><p>${esc(OUTREACH[lang])}</p>`;
  if (sec === 'contact') extra = `<p>${esc(pick(db.settings.address, lang))}</p>`;
  return { title: `${label} | ${name}`, desc: DESC[lang], body: wrap(label, DESC[lang], extra) };
}

const OUTREACH = {
  ko: '찾아가는 인성교육: 센터 강사가 기업·학교, 다문화 아이들이 모인 곳으로 직접 찾아가 인성교육을 해요.',
  zh: '走进现场的心灵教育：中心讲师走进企业、学校和多文化儿童聚集的地方，开展心灵（人性）教育。',
};

/** Fill index.html for one URL. Returns null for paths that are not public pages (they get the plain app). */
export function renderPage(html: string, db: DB, pathname: string, origin: string, verify: { google?: string; naver?: string }): { html: string; status: number } {
  // Pages that are not public (login, My Page, admin) get no description and a noindex tag.
  const parts = pathname.split('/').filter(Boolean);
  const lang: Lang = parts[0] === 'zh' ? 'zh' : 'ko';
  const hasLang = parts[0] === 'ko' || parts[0] === 'zh';
  const rest = hasLang ? parts.slice(1) : parts;
  const info = hasLang ? pageInfo(db, lang, rest) : null;
  const privatePage = hasLang && (['login', 'signup', 'find', 'mypage', 'admin', 'certificate'].includes(rest[0] ?? '') || rest[2] === 'apply');
  const tail = rest.join('/');
  const url = (l: Lang) => `${origin}/${l}${tail ? `/${tail}` : ''}`;
  const head: string[] = [];
  if (info) {
    head.push(`<title>${esc(info.title)}</title>`);
    head.push(`<meta name="description" content="${esc(info.desc)}" />`);
    head.push(`<meta name="keywords" content="${esc(KEYWORDS[lang])}" />`);
    head.push(`<link rel="canonical" href="${url(lang)}" />`);
    head.push(`<link rel="alternate" hreflang="ko" href="${url('ko')}" />`, `<link rel="alternate" hreflang="zh-Hans" href="${url('zh')}" />`, `<link rel="alternate" hreflang="x-default" href="${url('ko')}" />`);
    head.push(`<meta property="og:type" content="website" />`, `<meta property="og:site_name" content="${esc(NAME[lang])}" />`, `<meta property="og:title" content="${esc(info.title)}" />`, `<meta property="og:description" content="${esc(info.desc)}" />`, `<meta property="og:url" content="${url(lang)}" />`, `<meta property="og:locale" content="${lang === 'zh' ? 'zh_CN' : 'ko_KR'}" />`);
    const img = info.image ?? db.photos.find((p) => p.featured && p.public && p.src)?.src;
    if (img) head.push(`<meta property="og:image" content="${origin}${img.startsWith('/') ? img : `/${img}`}" />`);
    if (!rest.length) {
      const ld = { '@context': 'https://schema.org', '@type': 'Organization', name: NAME.ko, alternateName: [NAME.zh, 'Multicultural Happy Center'], url: `${origin}/ko`, address: { '@type': 'PostalAddress', streetAddress: '원선로 11, 4층', addressLocality: '안산시 단원구', addressRegion: '경기도', addressCountry: 'KR' }, sameAs: db.settings.blogId ? [`https://blog.naver.com/${db.settings.blogId}`] : [] };
      head.push(`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`);
    }
  } else if (privatePage) head.push('<meta name="robots" content="noindex" />');
  for (const c of (verify.google ?? '').split(' ').filter(Boolean)) head.push(`<meta name="google-site-verification" content="${esc(c)}" />`);
  for (const c of (verify.naver ?? '').split(' ').filter(Boolean)) head.push(`<meta name="naver-site-verification" content="${esc(c)}" />`);
  let out = html.replace('<html lang="ko">', `<html lang="${lang === 'zh' ? 'zh-Hans' : 'ko'}">`);
  // Installed app: Chinese pages install the Chinese-named app that opens in Chinese.
  if (lang === 'zh') out = out.replace('/manifest-ko.webmanifest', '/manifest-zh.webmanifest').replace('content="다문화행복센터" />', 'content="多文化幸福中心" />');
  if (info) out = out.replace(/<title>[\s\S]*?<\/title>/, '').replace(/<meta name="description"[^>]*>/, '');
  out = out.replace('</head>', `${head.join('\n    ')}\n  </head>`);
  if (info) out = out.replace('<div id="root"></div>', `<div id="root">${info.body}</div>`);
  return { html: out, status: 200 };
}

export function robotsTxt(origin: string) {
  return `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /ko/admin\nDisallow: /zh/admin\nDisallow: /ko/mypage\nDisallow: /zh/mypage\n\nSitemap: ${origin}/sitemap.xml\n`;
}

export function sitemapXml(db: DB, origin: string) {
  const paths: { p: string; d?: string }[] = [{ p: '' }, ...Object.keys(PAGE).map((k) => ({ p: `/${k}` }))];
  for (const p of db.programs.filter((x) => x.status !== 'hidden')) paths.push({ p: `/programs/${p.id}` });
  for (const p of db.posts.filter((x) => x.published && x.type !== 'blog')) paths.push({ p: `/${p.type === 'life' ? 'life' : 'news'}/${p.id}`, d: p.updatedAt || p.createdAt });
  const urls = paths.flatMap(({ p, d }) => (['ko', 'zh'] as const).map((l) =>
    `<url><loc>${origin}/${l}${p}</loc>${d ? `<lastmod>${d.slice(0, 10)}</lastmod>` : ''}<xhtml:link rel="alternate" hreflang="ko" href="${origin}/ko${p}"/><xhtml:link rel="alternate" hreflang="zh-Hans" href="${origin}/zh${p}"/></url>`));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
}
