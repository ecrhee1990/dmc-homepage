// Reads one post of the center's own Naver blog (mobile page HTML) into plain text and image links,
// so staff can turn it into a homepage post. Only blog.naver.com posts and pstatic.net images are used.

export interface BlogPostParsed {
  title: string;
  text: string;
  images: string[];
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
const decode = (s: string) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z#0-9]+);/gi, (m, k) => ENT[k] ?? m);

/** blog.naver.com/{id}/{logNo}, m.blog.naver.com/{id}/{logNo} or PostView.naver?blogId=&logNo= */
export function parseBlogUrl(raw: string): { blogId: string; logNo: string } | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (!/^(m\.)?blog\.naver\.com$/.test(u.hostname)) return null;
  const qBlog = u.searchParams.get('blogId');
  const qLog = u.searchParams.get('logNo');
  if (qBlog && qLog && /^\d{6,}$/.test(qLog)) return { blogId: qBlog, logNo: qLog };
  const m = u.pathname.match(/^\/([A-Za-z0-9_-]{3,40})\/(\d{6,})/);
  return m ? { blogId: m[1], logNo: m[2] } : null;
}

export const blogPostViewUrl = (blogId: string, logNo: string) =>
  `https://m.blog.naver.com/PostView.naver?blogId=${encodeURIComponent(blogId)}&logNo=${encodeURIComponent(logNo)}`;

/** Take the element that starts at `start` and return its inner HTML, balancing <div> tags. */
function innerDiv(html: string, start: number): string {
  const open = html.indexOf('>', start) + 1;
  let depth = 1;
  const re = /<\/?div\b[^>]*>/gi;
  re.lastIndex = open;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    depth += m[0][1] === '/' ? -1 : 1;
    if (depth === 0) return html.slice(open, m.index);
  }
  return html.slice(open);
}

function toText(html: string): string {
  return decode(
    html
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[​﻿]/g, '')
    .replace(/[ \t ]+/g, ' ')
    .split('\n').map((l) => l.trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function imageUrl(src: string): string | null {
  let u: URL;
  try { u = new URL(decode(src)); } catch { return null; }
  if (!/(^|\.)pstatic\.net$/.test(u.hostname)) return null;
  if (/\/(sticker|editor|static)\b/.test(u.pathname) || u.hostname.startsWith('storep-phinf')) return null;
  u.search = '?type=w966';
  return u.toString();
}

export function parseBlogPostHtml(html: string): BlogPostParsed {
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i)?.[1];
  const seTitle = html.match(/class=["'][^"']*se-title-text[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1];
  const title = toText(seTitle ?? og ?? '').replace(/\s+/g, ' ').slice(0, 200);
  let body = '';
  const se = html.search(/<div[^>]+class=["'][^"']*\bse-main-container\b/i);
  if (se >= 0) body = innerDiv(html, se);
  else {
    const old = html.search(/<div[^>]+id=["']postViewArea["']/i);
    if (old >= 0) body = innerDiv(html, old);
  }
  // Drop the title block inside the container so it is not repeated in the text.
  body = body.replace(/<div[^>]+class=["'][^"']*se-documentTitle[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/i, '');
  // Each picture becomes a [[img:N]] line where it stood in the post, so it can be shown in place.
  const images: string[] = [];
  body = body.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = tag.match(/data-lazy-src=["']([^"']+)["']/i)?.[1] ?? tag.match(/\ssrc=["']([^"']+)["']/i)?.[1];
    const url = src && imageUrl(src);
    if (!url) return '';
    let n = images.indexOf(url);
    if (n < 0) { if (images.length >= 30) return ''; images.push(url); n = images.length - 1; }
    return `<p>[[img:${n}]]</p>`;
  });
  const text = toText(body).replace(/\*\*/g, '').slice(0, 20000);
  return { title, text, images };
}
