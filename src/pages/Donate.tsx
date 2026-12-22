import { Link } from 'react-router-dom';
import { useApp } from '../App';
import { pick } from '../i18n';
import { PayLines } from './Apply';

const USES = ['korean', 'family', 'counsel', 'outreach'] as const;

/** 사랑의 후원: why give, the donation account (with copy button), what it supports, how to ask. */
export default function Donate() {
  const { site, lang, t, path } = useApp();
  const s = site!.settings;
  const info = pick(s.donateInfo, lang);
  return (
    <>
      <section className="band page-head donate-head">
        <p className="kicker">{t('donate.kicker')}</p>
        <h1 className="h1">{t('donate.title')}</h1>
        <p className="lead">{t('donate.lead')}</p>
      </section>
      <section className="band">
        <div className="donate-grid">
          <div className="donate-card">
            <h2 className="h3">{t('donate.account')}</h2>
            {info ? <PayLines info={info} /> : <p className="muted">{t('donate.pending')}</p>}
            <p className="small muted">{t('donate.nameNote')}</p>
          </div>
          <div className="donate-card soft">
            <h2 className="h3">{t('donate.regular')}</h2>
            <p>{t('donate.regularText')}</p>
            {s.phone && <p><b>{t('contact.phone')}</b> <a href={`tel:${s.phone.replace(/[^0-9+]/g, '')}`}>{s.phone}</a></p>}
            <Link className="btn" to={path('/contact')}>{t('donate.ask')} →</Link>
          </div>
        </div>
      </section>
      <section className="band">
        <h2 className="h2">{t('donate.usesTitle')}</h2>
        <div className="counsel-list">
          {USES.map((k) => (
            <article key={k} className="counsel-item">
              <div>
                <h3>{t(`donate.u.${k}`)}</h3>
                <p>{t(`donate.u.${k}.d`)}</p>
              </div>
            </article>
          ))}
        </div>
        <p className="donate-thanks">{t('donate.thanks')}</p>
      </section>
    </>
  );
}
