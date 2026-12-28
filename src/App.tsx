import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BrowserRouter, MemoryRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams, Link } from 'react-router-dom';
import type { L10n, Lang, PublicMember, SiteInfo } from '../shared/types';
import { syncPush } from './push';
import { call, IS_ARTIFACT } from './api';
import { pick, t } from './i18n';
import Home from './pages/Home';
import About from './pages/About';
import Programs from './pages/Programs';
import ProgramDetail from './pages/ProgramDetail';
import Apply from './pages/Apply';
import { LifeRedirect, PostList, PostView } from './pages/Posts';
import Contact from './pages/Contact';
import Gallery from './pages/Gallery';
import Counsel from './pages/Counsel';
import Donate from './pages/Donate';
import { Login, Signup, FindAccount } from './pages/Auth';
import MyPage from './pages/MyPage';
import CertificateView from './pages/Certificate';
import InstallApp, { isStandalone, showInstallCard } from './components/InstallApp';
import AlertPrompt from './components/AlertPrompt';
import Admin from './admin/Admin';
import emblemUrl from './assets/logo-emblem.webp';
import fullLogoUrl from './assets/logo-full.webp';
export { fullLogoUrl };

interface AppState {
  lang: Lang;
  site: SiteInfo | null;
  me: PublicMember | null;
  meLoaded: boolean;
  setMe(m: PublicMember | null): void;
  refreshSite(): Promise<void>;
  t(key: string, vars?: Record<string, string | number>): string;
  path(p: string): string;
}
const Ctx = createContext<AppState>(null as unknown as AppState);
export const useApp = () => useContext(Ctx);

function readPref(): Lang {
  try {
    const s = localStorage.getItem('dmc-lang');
    if (s === 'ko' || s === 'zh') return s;
  } catch { /* ignore */ }
  return /^zh/i.test(navigator.language) ? 'zh' : 'ko';
}

function Shell({ site, me, meLoaded, setMe, refreshSite }: Omit<AppState, 'lang' | 't' | 'path'>) {
  const params = useParams();
  const lang: Lang = params.lang === 'zh' ? 'zh' : 'ko';
  const value = useMemo<AppState>(
    () => ({
      lang, site, me, meLoaded, setMe, refreshSite,
      t: (k, v) => t(lang, k, v),
      path: (p) => `/${lang}${p.startsWith('/') ? p : `/${p}`}`.replace(/\/$/, '') || `/${lang}`,
    }),
    [lang, site, me, meLoaded, setMe, refreshSite],
  );
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'ko';
    try { localStorage.setItem('dmc-lang', lang); } catch { /* ignore */ }
    // Installing from a Chinese page gives the Chinese-named app that opens in Chinese.
    document.querySelector('link[rel="manifest"]')?.setAttribute('href', `/manifest-${lang}.webmanifest`);
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', lang === 'zh' ? '多文化幸福中心' : '다문화행복센터');
  }, [lang]);
  const loc = useLocation();
  useEffect(() => {
    // Tab title per page (the server sets the same for search engines).
    const sec = loc.pathname.split('/')[2] ?? '';
    const key = ['about', 'programs', 'news', 'life', 'gallery', 'contact'].includes(sec) ? `nav.${sec}` : sec === 'counsel' ? 'counsel.title' : sec === 'donate' ? 'donate.title' : '';
    const name = lang === 'zh' ? '多文化幸福中心' : '다문화행복센터';
    document.title = key ? `${t(lang, key)} | ${name}` : `${name} · ${lang === 'zh' ? '다문화행복센터' : '多文化幸福中心'}`;
  }, [loc.pathname, lang]);
  if (params.lang !== 'ko' && params.lang !== 'zh') return <Navigate to={`/${readPref()}`} replace />;
  return (
    <Ctx.Provider value={value}>
      <Layout>
        <Routes>
          <Route index element={<Home />} />
          <Route path="about" element={<About />} />
          <Route path="programs" element={<Programs />} />
          <Route path="programs/:id" element={<ProgramDetail />} />
          <Route path="programs/:id/apply" element={<Apply />} />
          <Route path="news" element={<PostList kind="news" />} />
          <Route path="news/:id" element={<PostView kind="news" />} />
          <Route path="life" element={<LifeRedirect />} />
          <Route path="life/:id" element={<LifeRedirect />} />
          <Route path="gallery" element={<Gallery />} />
          <Route path="contact" element={<Contact />} />
          <Route path="counsel" element={<Counsel />} />
          <Route path="donate" element={<Donate />} />
          <Route path="login" element={<Login />} />
          <Route path="signup" element={<Signup />} />
          <Route path="find" element={<FindAccount />} />
          <Route path="mypage" element={<MyPage />} />
          <Route path="certificate/:id" element={<CertificateView />} />
          <Route path="admin/*" element={<Admin />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Layout>
    </Ctx.Provider>
  );
}

function NotFound() {
  const { t: tr, path } = useApp();
  return (
    <section className="band narrow">
      <h1 className="h2">{tr('notFound')}</h1>
      <Link className="btn" to={path('/')}>{tr('home')}</Link>
    </section>
  );
}

const NAV = [
  ['/about', 'nav.about'],
  ['/programs', 'nav.programs'],
  ['/news', 'nav.news'],
  ['/gallery', 'nav.gallery'],
  ['/counsel', 'nav.counsel'],
  ['/donate', 'nav.donate'],
  ['/contact', 'nav.contact'],
] as const;

/** Footer: center details in short "label : value" lines; only filled-in items are shown. */
function FootInfo() {
  const { site, lang, t } = useApp();
  const s = site?.settings;
  if (!s) return null;
  const addr = s.address[lang] || s.address.ko || s.location[lang];
  const rows: [string, string][][] = [
    [[t('footer.addr'), addr]],
    [[t('contact.phone'), s.phone], [t('footer.email'), s.email]],
    [[t('footer.regNo'), s.regNo ?? ''], [t('footer.director'), s.directorName]],
  ];
  return (
    <>
      {rows.map((r, i) => {
        const items = r.filter(([, v]) => v);
        return items.length ? (
          <p key={i} className="foot-line">
            {items.map(([k, v]) => <span key={k}>{k} : {k === t('footer.email') ? <a href={`mailto:${v}`}>{v}</a> : k === t('contact.phone') ? <a href={`tel:${v.replace(/[^0-9+]/g, '')}`}>{v}</a> : v}</span>)}
          </p>
        ) : null;
      })}
    </>
  );
}

type Latest = { id: string; message: L10n; url?: string; createdAt: string };

/** Header bell: unread notices (application news, staff alerts, new notices and programs). */
function Bell() {
  const { path, t: tr, me } = useApp();
  const loc = useLocation();
  const { lang } = useApp();
  const nav = useNavigate();
  const [n, setN] = useState(0);
  const [toast, setToast] = useState<Latest | null>(null);
  const seen = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!me || IS_ARTIFACT) return;
    // While the site is open, look for new alerts every 30 seconds and show them as a pop-up card.
    const check = () => call<{ unread: number; latest: Latest | null }>('myAlerts').then((r) => {
      setN(r.unread);
      const id = r.latest?.id ?? null;
      if (seen.current !== undefined && id && id !== seen.current) setToast(r.latest);
      seen.current = id;
    }).catch(() => undefined);
    check();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') check(); }, 30_000);
    return () => clearInterval(timer);
  }, [me, loc.pathname]);
  useEffect(() => { if (toast) { const h = setTimeout(() => setToast(null), 12_000); return () => clearTimeout(h); } }, [toast]);
  return (
    <>
    {toast && (
      <div className="alert-toast" role="status">
        <button type="button" className="alert-toast-body" onClick={() => { setToast(null); nav(toast.url ? (toast.url.startsWith(`/${lang}`) ? toast.url : path(toast.url)) : `${path('/mypage')}#alerts`); }}>
          <img src={emblemUrl} alt="" width={40} height={38} />
          <span><b>{tr('center')}</b><span>{pick(toast.message, lang)}</span></span>
        </button>
        <button type="button" className="alert-toast-x" aria-label="닫기" onClick={() => setToast(null)}>×</button>
      </div>
    )}
    <Link to={`${path('/mypage')}#alerts`} className="bell" aria-label={`${tr('alerts.bell')}${n ? ` ${n}` : ''}`}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
      {n > 0 && <span className="bell-n">{n > 99 ? '99+' : n}</span>}
    </Link>
    </>
  );
}

export function NavIcon({ name }: { name: string }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    case '/about': return <svg {...common}><path d="M3 10.5 12 4l9 6.5" /><path d="M5 9.5V20h14V9.5" /><path d="M10 20v-5h4v5" /></svg>;
    case '/programs': return <svg {...common}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" /><path d="M8 8h8M8 11.5h6" /></svg>;
    case '/news': return <svg {...common}><path d="M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1z" /><path d="M16 9a4 4 0 0 1 0 6" /><path d="M18.5 6.5a7.5 7.5 0 0 1 0 11" /></svg>;
    case '/life': return <svg {...common}><path d="M9 18h6" /><path d="M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" /></svg>;
    case '/gallery': return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.8" /><path d="M21 16l-5-5-8 8" /></svg>;
    case 'language': return <svg {...common}><path d="M4 5h11v9H9l-4 3v-3H4z" /><path d="M15 9h5v8h-1v3l-3.5-3H11v-3" /></svg>;
    case 'family': return <svg {...common}><circle cx="8" cy="7" r="3" /><circle cx="17" cy="9" r="2.3" /><path d="M2.5 20a5.5 5.5 0 0 1 11 0" /><path d="M13.5 20a4 4 0 0 1 8 0" /></svg>;
    case 'exchange': return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z" /></svg>;
    case 'senior': return <svg {...common}><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.5 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" /></svg>;
    case 'outreach': return <svg {...common}><rect x="3" y="4" width="18" height="11" rx="1.5" /><path d="M8 20l4-5 4 5" /><path d="M7 8h6M7 11h4" /></svg>;
    case '/donate': return <svg {...common}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /><path d="M9.5 11.5h5M12 9v5" /></svg>;
    case '/counsel':
    case 'counsel': return <svg {...common}><path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.1A8 8 0 1 1 20 12z" /><path d="M8.5 11h.01M12 11h.01M15.5 11h.01" /></svg>;
    default: return <svg {...common}><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></svg>;
  }
}

function Layout({ children }: { children: ReactNode }) {
  const { lang, site, me, setMe, t: tr, path } = useApp();
  const loc = useLocation();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  const switchTo = (l: Lang) => `/${l}${loc.pathname.replace(/^\/(ko|zh)/, '')}${loc.search}`;
  const logout = async () => {
    await call('logout').catch(() => undefined);
    setMe(null);
    nav(path('/'));
  };
  const isStaff = me && me.role !== 'member';
  const isHome = /^\/(ko|zh)\/?$/.test(loc.pathname);
  return (
    <>
      {site?.mode === 'preview' && (
        <div className="preview-bar no-print" role="note">
          <span>{tr('preview')}</span>
          <span className="preview-acc">{tr('preview.accounts')}</span>
          {IS_ARTIFACT && (
            <button
              className="linklike"
              onClick={async () => {
                (await import('./localBackend')).resetPreview();
                location.reload();
              }}
            >
              {tr('preview.reset')}
            </button>
          )}
        </div>
      )}
      <header className="top no-print">
        <div className="top-in">
          <Link to={path('/')} className="logo" aria-label={tr('center')}>
            <LogoMark />
            <span className="logo-text">
              <b>{tr('center')}</b>
              <small>{lang === 'ko' ? '多文化幸福中心' : '다문화행복센터'}</small>
            </span>
          </Link>
          <div className="lang" role="group" aria-label="Language">
            <Link to={switchTo('ko')} className={lang === 'ko' ? 'on' : ''} hrefLang="ko" aria-current={lang === 'ko'}>한국어</Link>
            <span aria-hidden>|</span>
            <Link to={switchTo('zh')} className={lang === 'zh' ? 'on' : ''} hrefLang="zh-Hans" aria-current={lang === 'zh'}>中文</Link>
          </div>
          {me && <Bell />}
          {me ? (
            <details className="acct" key={loc.pathname}>
              <summary className="acct-pill mine" aria-label={tr('nav.mypage')}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
                <span className="pill-t">{me.name}</span>
              </summary>
              <ul className="acct-menu">
                <li><NavLink to={path('/mypage')}>{tr('nav.mypage')}</NavLink></li>
                {isStaff && <li><NavLink to={path('/admin')}>{tr('nav.admin')}</NavLink></li>}
                <li><button className="linklike" onClick={logout}>{tr('nav.logout')}</button></li>
              </ul>
            </details>
          ) : (
            <NavLink to={path('/login')} className="acct-pill">{tr('nav.loginShort')}</NavLink>
          )}
        </div>
        <nav id="mainnav" className="nav" aria-label={tr('nav.menu')}>
          <ul className="nav-main">
            {NAV.map(([p, k]) => (
              <li key={p}><NavLink to={path(p)}><span className="ni" aria-hidden><NavIcon name={p} /></span>{tr(k)}</NavLink></li>
            ))}
          </ul>
        </nav>
      </header>
      <nav className="quicknav no-print" aria-label={tr('nav.menu')}>
        {NAV.map(([p, k]) => (
          <NavLink key={p} to={path(p)}>
            <span className="qi" aria-hidden><NavIcon name={p} /></span>
            <span className="ql">{tr(k)}</span>
          </NavLink>
        ))}
      </nav>
      {!IS_ARTIFACT && <AlertPrompt />}
      {!IS_ARTIFACT && isHome && <InstallApp top />}
      <main id="main">{site ? children : <p className="band">{tr('loading')}</p>}</main>
      {!IS_ARTIFACT && !isHome && <InstallApp />}
      <footer className="foot foot-dark no-print">
        <div className="foot-in">
          <div className="foot-name"><span aria-hidden>⌂</span> {tr('center')}</div>
          <div className="foot-contact">
            <FootInfo />
          </div>
          <p className="foot-sub">{tr('center')} · {lang === 'ko' ? '多文化幸福中心' : '다문화행복센터'} · Multicultural Happy Center</p>
          <p className="foot-links">
            <Link to={path('/contact')}>{tr('nav.contact')}</Link>
            <Link to={path('/donate')}>{tr('nav.donate')}</Link>
            {!IS_ARTIFACT && !isStandalone() && <button className="linklike foot-app" onClick={showInstallCard}>{tr('app.footer')}</button>}
          </p>
        </div>
      </footer>
    </>
  );
}

export function LogoMark() {
  return <img src={emblemUrl} alt="" width={46} height={43} className="logo-mark" />;
}

function Root() {
  const [site, setSite] = useState<SiteInfo | null>(null);
  const [me, setMe] = useState<PublicMember | null>(null);
  const [meLoaded, setMeLoaded] = useState(false);
  const refreshSite = useCallback(async () => setSite(await call<SiteInfo>('getSite')), []);
  useEffect(() => {
    refreshSite().catch(() => setSite(null));
    call<PublicMember | null>('me').then((m) => {
      setMe(m);
      // Re-register this device's alerts if they were turned on here (the push address can change on its own).
      if (!IS_ARTIFACT) syncPush(location.pathname.startsWith('/zh') ? 'zh' : 'ko', !!m && m.role !== 'member').catch(() => undefined);
    }).catch(() => setMe(null)).finally(() => setMeLoaded(true));
    // Seats left and program states change as people apply: fetch them again when the page comes back into view.
    const onShow = () => { if (document.visibilityState === 'visible') refreshSite().catch(() => {}); };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [refreshSite]);
  return (
    <Routes>
      <Route path="/" element={<Navigate to={`/${readPref()}`} replace />} />
      <Route path="/:lang/*" element={<Shell site={site} me={me} meLoaded={meLoaded} setMe={setMe} refreshSite={refreshSite} />} />
    </Routes>
  );
}

export default function App() {
  return IS_ARTIFACT ? (
    <MemoryRouter initialEntries={['/']}>
      <Root />
    </MemoryRouter>
  ) : (
    <BrowserRouter>
      <Root />
    </BrowserRouter>
  );
}
