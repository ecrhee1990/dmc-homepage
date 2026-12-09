import { Navigate, useParams } from 'react-router-dom';
import type { Certificate, L10n } from '../../shared/types';
import { useApp } from '../App';
import { PrintButton, useLoad } from '../components/ui';
import { fmtDate } from '../i18n';

export default function CertificateView() {
  const { id } = useParams();
  const { t, path, me, meLoaded } = useApp();
  const { data, error } = useLoad<{ certificate: Certificate; directorName: string; directorTitle: L10n; sealImage?: string }>('getCertificate', { id }, [id, me?.id]);
  if (meLoaded && !me) return <Navigate to={`${path('/login')}?returnTo=${encodeURIComponent(path(`/certificate/${id}`))}`} replace />;
  if (!data) return <p className="band">{error || t('loading')}</p>;
  const c = data.certificate;
  return (
    <section className="band">
      <PrintButton />
      <div className="cert">
        <p className="cert-no">제 {c.number} 호 · 第 {c.number} 号</p>
        <h1>수 료 증<small>结业证书</small></h1>
        <dl>
          <dt>성명 <small>姓名</small></dt><dd>{c.participantName}</dd>
          <dt>과정명 <small>课程名称</small></dt><dd>{c.programTitle.ko}<small>{c.programTitle.zh}</small></dd>
          {c.period && (<><dt>교육 기간 <small>学习期间</small></dt><dd>{c.period}</dd></>)}
        </dl>
        <p className="cert-body">위 사람은 다문화행복센터에서 운영한 위 과정을 성실히 이수하였기에 이 증서를 드립니다.</p>
        <p className="cert-body zh">兹证明上述人员已在多文化幸福中心认真完成上述课程，特发此证。</p>
        <p className="cert-date">{fmtDate(c.issuedAt)}</p>
        <div className="cert-sign">
          <span className="cert-org">다문화행복센터 <small>多文化幸福中心</small></span>
          <span className="cert-dir">
            {data.directorTitle.ko || '센터장'} <b className={data.directorName ? '' : 'blank'}>{data.directorName || ' '}</b>
          </span>
          <span className="seal">{data.sealImage ? <img src={data.sealImage} alt="직인" /> : <span className="seal-blank">(직인)</span>}</span>
        </div>
      </div>
    </section>
  );
}
