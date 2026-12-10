import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../App';
import { Empty, ProgramCard } from '../components/ui';

const CATS = ['all', 'korean', 'family', 'senior', 'exchange'] as const;

export default function Programs() {
  const { site, t, path } = useApp();
  const [sp] = useSearchParams();
  const cat = (CATS as readonly string[]).includes(sp.get('cat') ?? '') ? sp.get('cat')! : 'all';
  const list = site!.programs.filter((p) => cat === 'all' || p.category === cat);
  // Open programs first, then the rest in their set order.
  const rank = (s: string) => (s === 'recruiting' ? 3 : s === 'soon' ? 2 : s === 'ongoing' ? 1 : s === 'ended' ? -1 : 0);
  list.sort((a, b) => rank(b.status) - rank(a.status) || a.order - b.order);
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
    </section>
  );
}
