import { useState } from 'react';
import type { L10n, Photo, Post, Program } from '../../shared/types';
import { useApp } from '../App';
import { call, IS_ARTIFACT } from '../api';
import { Alert, Empty, PhotoFigure, useAction, useLoad } from '../components/ui';
import { fmtDate } from '../i18n';
import { L10nInput } from './Programs';

const TYPE: Record<string, string> = { notice: '공지사항', review: '활동 후기', life: '생활정보' };
const TYPE_ALL: Record<string, string> = { ...TYPE, blog: '블로그' };
const blank = (): L10n => ({ ko: '', zh: '' });

export function AdminPosts() {
  const { refreshSite } = useApp();
  const { data, reload } = useLoad<Post[]>('adminPosts');
  const photos = useLoad<Photo[]>('adminPhotos').data ?? [];
  const [edit, setEdit] = useState<Partial<Post> | null>(null);
  const { run, busy, error } = useAction();
  const done = () => { setEdit(null); reload(); refreshSite(); };
  if (edit)
    return (
      <div className="editor">
        <button className="linklike" onClick={() => setEdit(null)}>← 목록</button>
        {edit.type === 'blog' ? (
          <Alert kind="info">네이버 블로그에서 가져온 글이에요. 제목·요약을 고치거나 중국어 번역을 넣을 수 있어요. 블로그 원문은 바뀌지 않아요. 삭제하면 다음에 다시 가져오지 않아요.</Alert>
        ) : (
        <label className="field"><span className="field-l">게시판</span>
          <select value={edit.type ?? 'notice'} onChange={(e) => setEdit({ ...edit, type: e.target.value as Post['type'] })}>
            {Object.entries(TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        )}
        <L10nInput label="제목" value={edit.title ?? blank()} onChange={(v) => setEdit({ ...edit, title: v })} />
        <L10nInput label="본문" value={edit.body ?? blank()} onChange={(v) => setEdit({ ...edit, body: v })} area />
        <p className="muted small">중국어를 비워 두면 중국어 화면에는 한국어 원문과 ‘번역 준비 중’ 안내가 보여요.{edit.body?.ko?.includes('[[photo:') ? ' 본문의 [[photo:…]] 줄은 블로그에서 가져온 사진이 들어가는 자리예요. 중국어 본문에도 같은 줄을 넣으면 중국어 화면에서도 그 자리에 사진이 보여요.' : ''}</p>
        <fieldset className="tags">
          <legend>함께 보일 사진</legend>
          {photos.filter((p) => p.src && (!p.categories.includes('blog') || edit.photoIds?.includes(p.id))).map((p) => (
            <label key={p.id} className={`chip-check ${edit.photoIds?.includes(p.id) ? 'on' : ''}`}>
              <input type="checkbox" checked={!!edit.photoIds?.includes(p.id)} onChange={() => setEdit({ ...edit, photoIds: edit.photoIds?.includes(p.id) ? edit.photoIds.filter((x) => x !== p.id) : [...(edit.photoIds ?? []), p.id] })} />
              {p.caption.ko || '(설명 없음)'}
            </label>
          ))}
          {!photos.some((p) => p.src) && <span className="muted small">올린 사진이 없어요.</span>}
        </fieldset>
        <label className="check"><input type="checkbox" checked={!!edit.published} onChange={(e) => setEdit({ ...edit, published: e.target.checked })} /><span>공개</span></label>
        <Alert kind="error">{error}</Alert>
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => run(() => call('savePost', edit)).then((r) => r && done())}>저장</button>
          {edit.id && <button className="btn ghost danger" disabled={busy} onClick={() => run(() => call('deletePost', { id: edit.id })).then(done)}>삭제</button>}
        </div>
      </div>
    );
  return (
    <div>
      <div className="row between">
        <p className="muted">공지사항·활동 후기는 ‘센터 소식’, 생활정보는 ‘생활정보’ 메뉴에 보여요.</p>
        <button className="btn" onClick={() => setEdit({ type: 'notice', title: blank(), body: blank(), photoIds: [], published: true })}>새 글</button>
      </div>
      <BlogSync onDone={() => { reload(); refreshSite(); }} />
      {!data ? <p>불러오는 중…</p> : data.length === 0 ? <Empty>글이 없어요.</Empty> : (
        <ul className="admin-list">
          {data.map((p) => (
            <li key={p.id} className="admin-item row between">
              <span><small className="badge">{TYPE_ALL[p.type]}</small> <b>{p.title.ko || p.title.zh}</b> {!p.published && <small className="muted">비공개</small>} {!p.title.zh && <small className="muted">중국어 없음</small>}<br /><small className="muted">{fmtDate(p.createdAt)}</small></span>
              <button className="btn ghost" onClick={() => setEdit(p)}>편집</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BlogSync({ onDone }: { onDone(): void }) {
  const { site } = useApp();
  const { run, busy, error } = useAction();
  const [msg, setMsg] = useState('');
  const s = site!.settings;
  if (!s.blogId) return <p className="muted small">네이버 블로그 연동이 꺼져 있어요. ‘센터 정보·설정’에서 블로그 아이디를 넣으면 켜져요.</p>;
  return (
    <div className="panel blog-sync">
      <p><b>네이버 블로그 연동</b> · blog.naver.com/{s.blogId}</p>
      <p className="muted small">새 글은 서버가 30분마다 자동으로 가져와 ‘센터 소식 › 블로그 소식’에 올려요. 제목·요약·링크만 가져오고, 사진은 가져오지 않아요. 홈페이지에 쓸 사진은 동의를 확인한 뒤 ‘사진’ 메뉴에서 따로 올려 주세요.{s.blogSyncedAt ? ` 마지막 확인: ${fmtDate(s.blogSyncedAt)}` : ''}</p>
      <button className="btn ghost" disabled={busy} onClick={() => run(() => call<{ added: number; seen: number }>('syncBlog')).then((r) => { if (r) { setMsg(`블로그 글 ${r.seen}개 확인, 새 글 ${r.added}개를 가져왔어요.`); onDone(); } })}>지금 가져오기</button>
      <Alert kind="ok">{msg}</Alert>
      <Alert kind="error">{error}</Alert>
      <BlogCopy onDone={onDone} />
    </div>
  );
}

// Copy one whole blog post (text and pictures) into a homepage post.
function BlogCopy({ onDone }: { onDone(): void }) {
  const { run, busy, error } = useAction();
  const [url, setUrl] = useState('');
  const [type, setType] = useState<'life' | 'notice' | 'review'>('life');
  const [msg, setMsg] = useState('');
  return (
    <div className="blog-copy">
      <p><b>블로그 글 통째로 옮기기</b></p>
      <p className="muted small">센터 블로그 글 주소를 넣으면 제목, 본문, 사진을 그대로 복사해 홈페이지 글로 만들어요. 중국어 칸은 비어 있으니 필요하면 편집에서 넣어 주세요.</p>
      <div className="row">
        <input type="url" placeholder="https://blog.naver.com/…/글번호" value={url} onChange={(e) => setUrl(e.target.value)} />
        <select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
          <option value="life">생활정보</option>
          <option value="notice">센터 소식 (공지)</option>
          <option value="review">활동 후기</option>
        </select>
        <button className="btn" disabled={busy || !url} onClick={() => run(() => call<{ title: string; chars: number; images: number; failed: number }>('importBlogPost', { url, type })).then((r) => {
          if (r) { setMsg(`옮겼어요: “${r.title}” · 글 ${r.chars}자 · 사진 ${r.images}장${r.failed ? ` (사진 ${r.failed}장은 못 가져왔어요)` : ''}`); setUrl(''); onDone(); }
        })}>{busy ? '옮기는 중…' : '옮기기'}</button>
      </div>
      <Alert kind="ok">{msg}</Alert>
      <Alert kind="error">{error}</Alert>
    </div>
  );
}

const CATS: Record<string, string> = { hero: '첫 화면 후보', korean: '한국어교육', children: '어린이 교육', family: '가족 활동', exchange: '유학생 교류', senior: '어르신', library: '작은도서관', history: '활동 이력', gallery: '갤러리' };

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const url = String(r.result);
      // The real server keeps the original file. The browser preview stores a smaller copy (whole picture, no cropping).
      if (!IS_ARTIFACT) return resolve(url);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject;
      img.src = url;
    };
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

export function AdminPhotos() {
  const { refreshSite } = useApp();
  const { data, reload } = useLoad<Photo[]>('adminPhotos');
  const programs = useLoad<Program[]>('adminPrograms').data ?? [];
  const [edit, setEdit] = useState<(Partial<Photo> & { dataUrl?: string }) | null>(null);
  const { run, busy, error, setError } = useAction();
  const done = () => { setEdit(null); reload(); refreshSite(); };
  if (edit)
    return (
      <div className="editor">
        <button className="linklike" onClick={() => setEdit(null)}>← 사진 목록</button>
        <div className="photo-edit">
          <div>
            {edit.dataUrl ? <figure className="photo"><img src={edit.dataUrl} alt="" /></figure> : <PhotoFigure photo={{ ...(edit as Photo), caption: blank() }} />}
            <label className="btn ghost file">
              {edit.src || edit.dataUrl ? '사진 바꾸기' : '사진 올리기'}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try { setEdit({ ...edit, dataUrl: await readImage(file) }); } catch { setError('사진을 읽지 못했어요.'); }
              }} />
            </label>
            <p className="muted small">사진은 자르지 않고 원본 비율 그대로 보여요.</p>
          </div>
          <div>
            <L10nInput label="사진 설명 (사진 아래 표시)" value={edit.caption ?? blank()} onChange={(v) => setEdit({ ...edit, caption: v })} />
            <L10nInput label="행사명 (현수막에서 확인된 것만)" value={edit.eventName ?? blank()} onChange={(v) => setEdit({ ...edit, eventName: v })} />
            <L10nInput label="당시 주최·주관 표기 (현수막 그대로)" value={edit.credit ?? blank()} onChange={(v) => setEdit({ ...edit, credit: v })} />
            <div className="form two">
              <label className="field"><span className="field-l">연도 (확인된 경우만)</span><input value={edit.year ?? ''} onChange={(e) => setEdit({ ...edit, year: e.target.value })} /></label>
              <label className="field"><span className="field-l">촬영일 (보고서용)</span><input type="date" value={edit.date ?? ''} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></label>
              <label className="field"><span className="field-l">관련 프로그램</span>
                <select value={edit.programId ?? ''} onChange={(e) => setEdit({ ...edit, programId: e.target.value })}>
                  <option value="">없음</option>
                  {programs.map((p) => <option key={p.id} value={p.id}>{p.title.ko}</option>)}
                </select>
              </label>
              <label className="field"><span className="field-l">첨부 순서 번호</span><input type="number" value={edit.slot ?? ''} onChange={(e) => setEdit({ ...edit, slot: Number(e.target.value) || undefined })} /></label>
              <label className="field"><span className="field-l">표시 순서</span><input type="number" value={edit.order ?? 50} onChange={(e) => setEdit({ ...edit, order: Number(e.target.value) })} /></label>
            </div>
            <fieldset className="tags">
              <legend>보일 곳</legend>
              {Object.entries(CATS).map(([k, v]) => (
                <label key={k} className={`chip-check ${edit.categories?.includes(k) ? 'on' : ''}`}>
                  <input type="checkbox" checked={!!edit.categories?.includes(k)} onChange={() => setEdit({ ...edit, categories: edit.categories?.includes(k) ? edit.categories.filter((x) => x !== k) : [...(edit.categories ?? []), k] })} />{v}
                </label>
              ))}
            </fieldset>
            <label className="check"><input type="checkbox" checked={!!edit.featured} onChange={(e) => setEdit({ ...edit, featured: e.target.checked })} /><span>첫 화면 대표사진으로 쓰기 (한 장만)</span></label>
            <label className="check"><input type="checkbox" checked={!!edit.public} onChange={(e) => setEdit({ ...edit, public: e.target.checked })} /><span>홈페이지에 공개 (사진 속 분들의 게시 동의를 확인한 뒤 켜 주세요)</span></label>
          </div>
        </div>
        <Alert kind="error">{error}</Alert>
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => run(() => call('savePhoto', edit)).then((r) => r && done())}>저장</button>
          {edit.id && <button className="btn ghost danger" disabled={busy} onClick={() => run(() => call('deletePhoto', { id: edit.id })).then(done)}>삭제</button>}
        </div>
      </div>
    );
  return (
    <div>
      <div className="row between">
        <p className="muted">회색 칸은 아직 사진이 없는 자리예요. 눌러서 원본 사진을 올려 주세요.</p>
        <button className="btn" onClick={() => setEdit({ caption: blank(), categories: ['gallery'], public: false, featured: false, order: 50 })}>사진 추가</button>
      </div>
      {!data ? <p>불러오는 중…</p> : (
        <div className="gallery admin-gallery">
          {data.filter((p) => !p.categories.includes('blog')).map((p) => (
            <button key={p.id} className="photo-btn" onClick={() => setEdit(p)}>
              <PhotoFigure photo={p} />
              <span className="photo-flags">
                {p.featured && <b className="badge ps-recruiting">대표</b>}
                {!p.public && <b className="badge">비공개</b>}
                {p.slot && <b className="badge">#{p.slot}</b>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
