import { useRef, useState } from 'react';
import type { Photo, Post } from '../../shared/types';
import { call } from '../api';
import { Alert, PhotoFigure, photoSrc } from '../components/ui';

// Blog-style writing: the post is a list of text and photo blocks, stored in the body
// as text with [[photo:ID]] lines between paragraphs (the same format blog copies use).
export type Block = { key: string; kind: 'text'; ko: string; zh: string } | { key: string; kind: 'photo'; id: string };

const SPLIT = /\[\[photo:([a-z0-9-]+)\]\]/;
let seq = 0;
const k = () => `b${++seq}`;
const text = (ko = '', zh = ''): Block => ({ key: k(), kind: 'text', ko, zh });

function parts(s: string) {
  const p = (s ?? '').split(SPLIT);
  return { texts: p.filter((_, i) => i % 2 === 0).map((x) => x.trim()), ids: p.filter((_, i) => i % 2 === 1) };
}

export function toBlocks(post: Partial<Post>): Block[] {
  const ko = parts(post.body?.ko ?? '');
  const zh = parts(post.body?.zh ?? '');
  const aligned = zh.ids.join() === ko.ids.join();
  const out: Block[] = [];
  ko.texts.forEach((t, i) => {
    const z = aligned ? zh.texts[i] ?? '' : '';
    if (t || z) out.push(text(t, z));
    if (i < ko.ids.length) out.push({ key: k(), kind: 'photo', id: ko.ids[i] });
  });
  // Chinese text that does not follow the Korean photo order goes into the first text block.
  if (!aligned && post.body?.zh) {
    const z = zh.texts.filter(Boolean).join('\n\n');
    const first = out.find((b) => b.kind === 'text');
    if (first && first.kind === 'text') first.zh = z;
    else out.unshift(text('', z));
  }
  // Photos picked the old way (shown under the post) become photo blocks at the end.
  for (const id of post.photoIds ?? []) if (!ko.ids.includes(id)) out.push({ key: k(), kind: 'photo', id });
  if (!out.some((b) => b.kind === 'text')) out.unshift(text());
  return out;
}

export function fromBlocks(blocks: Block[]) {
  const join = (lang: 'ko' | 'zh') => blocks.map((b) => (b.kind === 'photo' ? `[[photo:${b.id}]]` : b[lang].trim())).filter(Boolean).join('\n\n');
  const hasZh = blocks.some((b) => b.kind === 'text' && b.zh.trim());
  return { body: { ko: join('ko'), zh: hasZh ? join('zh') : '' }, photoIds: [...new Set(blocks.flatMap((b) => (b.kind === 'photo' ? [b.id] : [])))] };
}

// Phone photos are large; a 1600px copy keeps pages quick and is plenty for the screen.
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        const g = c.getContext('2d')!;
        g.fillStyle = '#fff';
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = reject;
      img.src = String(r.result);
    };
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

export function BlockEditor({ blocks, onChange, photos, onUploaded }: { blocks: Block[]; onChange(b: Block[]): void; photos: Photo[]; onUploaded(p: Photo): void }) {
  const [uploading, setUploading] = useState('');
  const [error, setError] = useState('');
  const [picker, setPicker] = useState<number | null>(null);
  const latest = useRef(blocks);
  latest.current = blocks;
  const set = (i: number, b: Block) => onChange(blocks.map((x, j) => (j === i ? b : x)));
  const insert = (at: number, add: Block[]) => { const cur = latest.current; onChange([...cur.slice(0, at), ...add, ...cur.slice(at)]); };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= blocks.length) return;
    const n = blocks.slice();
    [n[i], n[j]] = [n[j], n[i]];
    onChange(n);
  };
  const remove = (i: number) => onChange(blocks.filter((_, j) => j !== i));
  const upload = async (at: number, files: FileList | null) => {
    if (!files?.length) return;
    setError('');
    const list = [...files];
    let pos = at;
    for (const [n, f] of list.entries()) {
      setUploading(`사진 올리는 중… (${n + 1}/${list.length})`);
      try {
        const dataUrl = await shrink(f);
        const ph = await call<Photo>('savePhoto', { dataUrl, caption: { ko: '', zh: '' }, categories: ['blog'], public: true, order: 90 });
        onUploaded(ph);
        insert(pos, [{ key: k(), kind: 'photo', id: ph.id }]);
        pos += 1;
      } catch {
        setError(`“${f.name}” 사진을 올리지 못했어요.`);
      }
    }
    setUploading('');
  };
  const byId = (id: string) => photos.find((p) => p.id === id);
  const Adder = ({ at }: { at: number }) => (
    <div className="blk-add">
      <button type="button" className="btn ghost sm" onClick={() => insert(at, [text()])}>＋ 글</button>
      <label className="btn ghost sm file">＋ 사진 올리기
        <input type="file" accept="image/*" multiple onChange={(e) => { upload(at, e.target.files); e.target.value = ''; }} />
      </label>
      <button type="button" className="btn ghost sm" onClick={() => setPicker(picker === at ? null : at)}>＋ 올린 사진에서 고르기</button>
      {picker === at && (
        <div className="blk-picker">
          {photos.filter((p) => p.src && !p.categories.includes('blog')).map((p) => (
            <button type="button" key={p.id} title={p.caption.ko} onClick={() => { insert(at, [{ key: k(), kind: 'photo', id: p.id }]); setPicker(null); }}>
              <img src={photoSrc(p.src!)} alt={p.caption.ko} loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
  return (
    <div className="blocks">
      <p className="field-l">본문 <span className="muted small">글과 사진을 원하는 순서로 쌓아 주세요. 중국어 칸을 비워 두면 중국어 화면에는 한국어 글이 보여요.</span></p>
      <Adder at={0} />
      {blocks.map((b, i) => (
        <div key={b.key}>
          <div className={`blk blk-${b.kind}`}>
            {b.kind === 'text' ? (
              <div className="blk-text">
                <label><span className="muted small">한국어</span><textarea rows={Math.min(14, Math.max(3, b.ko.split('\n').length + 1))} value={b.ko} onChange={(e) => set(i, { ...b, ko: e.target.value })} /></label>
                <label><span className="muted small">中文</span><textarea rows={Math.min(14, Math.max(3, b.zh.split('\n').length + 1))} value={b.zh} onChange={(e) => set(i, { ...b, zh: e.target.value })} /></label>
              </div>
            ) : byId(b.id) ? (
              <PhotoFigure photo={byId(b.id)} />
            ) : (
              <p className="muted">사진을 찾을 수 없어요 (지워진 사진).</p>
            )}
            <div className="blk-tools">
              <button type="button" className="btn ghost sm" aria-label="위로" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="btn ghost sm" aria-label="아래로" disabled={i === blocks.length - 1} onClick={() => move(i, 1)}>↓</button>
              <button type="button" className="btn ghost sm danger" onClick={() => remove(i)}>빼기</button>
            </div>
          </div>
          <Adder at={i + 1} />
        </div>
      ))}
      {uploading && <p className="muted">{uploading}</p>}
      <Alert kind="error">{error}</Alert>
      <p className="muted small">사진은 자르지 않고 원본 비율 그대로 보여요. 사람이 나온 사진은 게시 동의를 확인한 뒤 올려 주세요.</p>
    </div>
  );
}
