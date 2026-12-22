import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../App';
import { Empty, ProgramCard, photoSrc, programImage } from '../components/ui';
import { pick } from '../i18n';
import type { Program } from '../../shared/types';

const CATS = ['all', 'korean', 'family', 'senior', 'exchange', 'benefit'] as const;

export default function Programs() {
  const { site, t, path } = useApp();
  const [sp] = useSearchParams();
  const cat = (CATS as readonly string[]).includes(sp.get('cat') ?? '') ? sp.get('cat')! : 'all';
  const all = site!.programs.filter((p) => cat === 'all' || p.category === cat);
  // Programs whose deadline or last day has passed move to 지난 프로그램 (just so people know they happened).
  const list = all.filter((p) => !p.past);
  const past = all.filter((p) => p.past);
  // Open programs first; within each group the newest registered first (the server's order).
  const rank = (s: string) => (s === 'recruiting' ? 3 : s === 'soon' ? 2 : s === 'ongoing' ? 1 : s === 'ended' ? -1 : 0);
  const pos = new Map(site!.programs.map((p, i) => [p.id, i]));
  list.sort((a, b) => rank(b.status) - rank(a.status) || pos.get(a.id)! - pos.get(b.id)!);
  past.sort((a, b) => (b.runEnd ?? b.recruitEnd ?? '').localeCompare(a.runEnd ?? a.recruitEnd ?? ''));
  return (
    <section className="band">
      <h1 className="h1">{t('prog.title')}</h1>
      <p className="lead">{t('prog.lead')}</p>
      <nav className="scroll chips tabs" aria-label={t('prog.title')}>
        {CATS.map((c) => (
          <Link key={c} to={path(c === 'all' ? '/programs' : `/programs?cat=${c}`)} className={cat === c ? 'on' : ''} aria-current={cat === c ? 'page' : undefined}>
            {t(`cat.${c}`)}
          </Link>
        ))}
      </nav>
      {list.length ? <div className="grid cards">{list.map((p) => <ProgramCard key={p.id} p={p} />)}</div> : <Empty>{t('prog.empty')}</Empty>}
      {past.length > 0 && (
        <section className="past-progs" aria-labelledby="past-h">
          <h2 id="past-h" className="h3">{t('prog.past')}</h2>
          <p className="muted">{t('prog.pastLead')}</p>
          <ul className="past-list">{past.map((p) => <PastItem key={p.id} p={p} />)}</ul>
        </section>
      )}
    </section>
  );
}

function PastItem({ p }: { p: Program }) {
  const { site, lang, path, t } = useApp();
  const img = programImage(p, site, lang);
  const day = p.runEnd ?? p.recruitEnd ?? '';
  const when = p.runStart && p.runEnd && p.runStart !== p.runEnd ? `${p.runStart.replace(/-/g, '.')} ~ ${p.runEnd.replace(/-/g, '.')}` : day.replace(/-/g, '.');
  return (
    <li>
      <Link to={path(`/programs/${p.id}`)}>
        {img ? <img src={photoSrc(img.src)} alt="" loading="lazy" /> : <span className="past-ph" aria-hidden />}
        <span><b>{pick(p.title, lang)}</b><small>{t(`cat.${p.category}`)}{when && ` · ${when}`}</small></span>
      </Link>
    </li>
  );
}
