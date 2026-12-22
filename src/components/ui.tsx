import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Photo, Program, SiteInfo } from '../../shared/types';
import { useApp } from '../App';
import emblemUrl from '../assets/logo-emblem.webp';
import { ApiError, call, IS_ARTIFACT } from '../api';
import { errText, periodText, pick } from '../i18n';

/** Bundled photos live in photos/; on the server they are served from the site root. */
export const photoSrc = (src: string) => (!IS_ARTIFACT && src.startsWith('photos/') ? `/${src}` : src);

export function PhotoFigure({ photo, wide, showCredit }: { photo?: Photo; wide?: boolean; showCredit?: boolean }) {
  const { lang, t } = useApp();
  if (!photo) return null;
  const caption = pick(photo.caption, lang);
  return (
    <figure className={`photo ${wide ? 'wide' : ''}`}>
      {photo.src ? (
        // Shown whole at its own aspect ratio so faces and banners are never cropped.
        <img src={photoSrc(photo.src)} alt={caption || t('photo.group')} loading="lazy" />
      ) : (
        <div className="photo-ph" role="img" aria-label={`${caption} · ${t('photo.placeholder')}`}>
          <PhotoGlyph />
          <span>{t('photo.placeholder')}</span>
          {photo.slot && <small>#{photo.slot}</small>}
        </div>
      )}
      {(caption || (showCredit && photo.credit)) && (
        <figcaption>
          {caption}
          {showCredit && photo.credit && (pick(photo.credit, lang)) && (
            <span className="credit">{t('about.credit')}: {pick(photo.credit, lang)}</span>
          )}
        </figcaption>
      )}
    </figure>
  );
}

function PhotoGlyph() {
  return (
    <svg viewBox="0 0 64 48" width="64" height="48" aria-hidden>
      <rect x="2" y="2" width="60" height="44" rx="6" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="20" cy="17" r="5" fill="currentColor" />
      <path d="M6 42l16-16 10 10 8-8 18 14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

export function StatusBadge({ status }: { status: Program['status'] }) {
  const { t } = useApp();
  return <span className={`badge ps-${status}`}>{t(`ps.${status}`)}</span>;
}

export function AppStatusBadge({ status }: { status: string }) {
  const { t } = useApp();
  return <span className={`badge st-${status}`}>{t(`st.${status}`)}</span>;
}

/** Picture for a program card: the chosen photo, else the poster, else a photo of this program,
 *  else the first photo of the newest post whose title names the program. */
export function programImage(p: Program, site: SiteInfo | null, lang?: 'ko' | 'zh'): { src: string; poster: boolean } | null {
  if (!site) return null;
  const photo = (id?: string) => site.photos.find((ph) => ph.id === id && ph.src);
  const chosen = photo(p.cardPhotoId);
  if (chosen) return { src: chosen.src!, poster: false };
  if (lang === 'zh' && p.posterZh) return { src: p.posterZh, poster: true };
  if (p.poster) return { src: p.poster, poster: true };
  const own = site.photos.filter((ph) => ph.programId === p.id && ph.src).sort((a, b) => a.order - b.order)[0];
  if (own) return { src: own.src!, poster: false };
  const name = p.title.ko.trim();
  for (const post of site.posts) {
    if (!name || !post.title.ko.includes(name)) continue;
    const id = post.body.ko.match(/\[\[photo:([a-z0-9-]+)\]\]/)?.[1] ?? post.photoIds[0];
    const ph = photo(id);
    if (ph) return { src: ph.src!, poster: false };
  }
  return null;
}

export function ProgramCard({ p }: { p: Program }) {
  const { lang, t, path, site } = useApp();
  const img = programImage(p, site, lang);
  return (
    <article className="pcard has-img">
      {!img && <Link to={path(`/programs/${p.id}`)} className="pcard-img ph" tabIndex={-1} aria-hidden><img src={emblemUrl} alt="" /></Link>}
      {img && (
        <Link to={path(`/programs/${p.id}`)} className={`pcard-img ${img.poster ? 'is-poster' : ''}`} tabIndex={-1} aria-hidden>
          <img className="bg" src={photoSrc(img.src)} alt="" loading="lazy" />
          <img className="fg" src={photoSrc(img.src)} alt="" loading="lazy" />
        </Link>
      )}
      <div className="pcard-top">
        <span className="pcard-cat">{t(`cat.${p.category}`)}</span>
        <StatusBadge status={p.status} />
      </div>
      <h3>
        <Link to={path(`/programs/${p.id}`)}>{pick(p.title, lang)}</Link>
      </h3>
      <p className="pcard-sum">{pick(p.summary, lang)}</p>
      <dl className="meta">
        <dt>{t('f.target')}</dt>
        <dd>{pick(p.target, lang)}</dd>
        <dt>{t('f.schedule')}</dt>
        <dd>
          {p.tracks.length ? (
            <ul className="tracks">
              {p.tracks.map((tr) => (
                <li key={tr.id}><b>{pick(tr.name, lang)}</b> {pick(tr.schedule, lang)}</li>
              ))}
            </ul>
          ) : (
            pick(p.schedule, lang)
          )}
        </dd>
        <dt>{t('f.mode')}</dt>
        <dd><span className={`mode ${p.mode}`}>{t(p.mode)}</span></dd>
        {['recruiting', 'soon'].includes(p.status) && (p.recruitAlways || p.recruitStart || p.recruitEnd) && (<><dt>{t('f.recruit')}</dt><dd>{periodText(t, p.recruitStart, p.recruitEnd, 'recruit.always')}</dd></>)}
      </dl>
      <Link className="pcard-more" to={path(`/programs/${p.id}`)}>
        {p.status === 'recruiting' ? pick(p.applyLabel, lang) || t('prog.apply') : t('view')} →
      </Link>
    </article>
  );
}

export function Field({ label, hint, children, error }: { label: string; hint?: string; children: ReactNode; error?: string }) {
  return (
    <label className="field">
      <span className="field-l">{label}</span>
      {children}
      {hint && <span className="field-h">{hint}</span>}
      {error && <span className="field-e">{error}</span>}
    </label>
  );
}

export function Alert({ kind = 'info', children }: { kind?: 'info' | 'error' | 'ok' | 'preview'; children: ReactNode }) {
  if (!children) return null;
  return <div className={`alert ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function Consent({ checked, onChange, label, details }: { checked: boolean; onChange(v: boolean): void; label: string; details?: string }) {
  const { t } = useApp();
  return (
    <div className="consent">
      <label className="check">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span>{label}</span>
      </label>
      {details && (
        <details>
          <summary>{t('consent.details')}</summary>
          <p className="pre">{details}</p>
        </details>
      )}
    </div>
  );
}

/** Wrap an API call: returns [run, busy, error text]. */
export function useAction() {
  const { lang } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setError('');
    try {
      return await fn();
    } catch (e) {
      setError(errText(lang, e instanceof ApiError ? e.code : 'server_error'));
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return { run, busy, error, setError };
}

export function useLoad<T>(method: string, args?: unknown, deps: unknown[] = []) {
  const { lang } = useApp();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!method) { setData(null); return; } // nothing to load yet
    let alive = true;
    call<T>(method, args)
      .then((d) => alive && (setData(d), setError('')))
      .catch((e) => alive && setError(errText(lang, e instanceof ApiError ? e.code : 'server_error')));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method, n, ...deps]);
  return { data, error, reload: () => setN((x) => x + 1), setData };
}

export function PrintButton() {
  const { t } = useApp();
  return (
    <div className="print-row no-print">
      <button
        className="btn"
        onClick={() => {
          try { window.print(); } catch { /* sandboxed preview */ }
        }}
      >
        {t('print')}
      </button>
      {IS_ARTIFACT && <span className="muted">{t('print.blocked')}</span>}
    </div>
  );
}

/** A Korean phone verification box used by sign-up and My Page. */
export function CodeBox({ send, verify, onVerified }: { send(): Promise<{ sent: boolean; previewCode?: string }>; verify(code: string): Promise<unknown>; onVerified(preview: boolean): void }) {
  const { t } = useApp();
  const { run, busy, error } = useAction();
  const [info, setInfo] = useState<{ sent: boolean; previewCode?: string } | null>(null);
  const [code, setCode] = useState('');
  return (
    <div className="codebox">
      <button type="button" className="btn ghost" disabled={busy} onClick={() => run(send).then((r) => r && setInfo(r))}>
        {info ? t('code.resend') : t('code.send')}
      </button>
      {info && (
        <>
          <Alert kind={info.sent ? 'info' : 'preview'}>{info.sent ? t('code.sent') : t('code.preview', { code: info.previewCode ?? '' })}</Alert>
          <div className="row">
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label={t('code.label')} placeholder={t('code.label')} />
            <button type="button" className="btn" disabled={busy || code.length !== 6} onClick={() => run(() => verify(code)).then((r) => r !== undefined && onVerified(!info.sent))}>
              {t('code.verify')}
            </button>
          </div>
        </>
      )}
      <Alert kind="error">{error}</Alert>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

/** WeChat group QR, shown only to signed-in members and applicants. */
export function QrBox({ src }: { src?: string | null }) {
  const { t } = useApp();
  if (!src) return null;
  return (
    <div className="qr-box">
      <img src={photoSrc(src)} alt={t('qr.title')} />
      <div>
        <b>{t('qr.title')}</b>
        <p>{t('qr.lead')}</p>
        <p className="muted small">{t('qr.save')}</p>
      </div>
    </div>
  );
}
