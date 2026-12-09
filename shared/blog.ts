// Reads the public RSS feed of a Naver blog. Only titles, short text and links
// are taken: pictures stay on the blog until staff choose to add them here.

export interface BlogItem {
  id: string; // Naver log number
  title: string;
  link: string;
  summary: string;
  date: string; // ISO
}

export const blogFeedUrl = (blogId: string) => `https://rss.blog.naver.com/${encodeURIComponent(blogId)}.xml`;
export const isBlogId = (v: string) => /^[a-z0-9_-]{3,40}$/i.test(v);

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
function decode(s: string) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z#0-9]+);/gi, (m, k) => ENT[k] ?? m);
}
function field(item: string, tag: string) {
  const m = item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  if (!m) return '';
  return m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').trim();
}
const plain = (html: string) =>
  decode(decode(html).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();

export function parseNaverRss(xml: string, blogId: string): BlogItem[] {
  const out: BlogItem[] = [];
  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const it = m[1];
    const rawLink = decode(field(it, 'link') || field(it, 'guid'));
    let url: URL;
    try { url = new URL(rawLink); } catch { continue; }
    if (!/(^|\.)blog\.naver\.com$/.test(url.hostname)) continue;
    const logNo = url.pathname.match(/\/(\d{6,})/)?.[1] ?? url.searchParams.get('logNo');
    if (!logNo) continue;
    const title = plain(field(it, 'title')).slice(0, 200);
    if (!title) continue;
    const d = new Date(field(it, 'pubDate'));
    let summary = plain(field(it, 'description'));
    if (summary.length > 400) summary = `${summary.slice(0, 400).trimEnd()}…`;
    out.push({
      id: logNo,
      title,
      link: `https://blog.naver.com/${blogId}/${logNo}`,
      summary,
      date: Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString(),
    });
  }
  return out;
}
