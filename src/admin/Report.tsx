import { useState } from 'react';
import type { L10n, Photo, Program } from '../../shared/types';
import { call } from '../api';
import { Alert, PrintButton, photoSrc, useAction, useLoad } from '../components/ui';
import { fmtDate } from '../i18n';

interface Report {
  from: string; to: string;
  rows: { programId: string; title: L10n; sessions: number; participants: number; visits: number; perSession: { date: string; track: string; title: string; present: number }[]; photos: Photo[] }[];
  totals: { sessions: number; participants: number; visits: number };
}

export default function AdminReport() {
  const programs = useLoad<Program[]>('adminPrograms').data ?? [];
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [rep, setRep] = useState<Report | null>(null);
  const { run, busy, error } = useAction();
  const make = async () => {
    const r = await run(() => call<Report>('report', { from, to, programIds: sel }));
    if (r) setRep(r);
  };
  return (
    <div>
      <section className="panel no-print">
        <div className="filters">
          <label>시작 <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>끝 <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        <fieldset className="tags">
          <legend>프로그램 (선택하지 않으면 전체)</legend>
          {programs.map((p) => (
            <label key={p.id} className={`chip-check ${sel.includes(p.id) ? 'on' : ''}`}>
              <input type="checkbox" checked={sel.includes(p.id)} onChange={() => setSel(sel.includes(p.id) ? sel.filter((x) => x !== p.id) : [...sel, p.id])} />{p.title.ko}
            </label>
          ))}
        </fieldset>
        <button className="btn" disabled={busy} onClick={make}>보고서 만들기</button>
        <p className="muted small">운영 횟수는 기간 안의 회차 수, 실제 참여 인원은 한 번 이상 출석한 사람을 한 번만 센 수, 연인원은 회차별 출석 인원을 모두 더한 수예요. 자녀는 자녀 한 명을 한 사람으로 셉니다.</p>
        <Alert kind="error">{error}</Alert>
      </section>
      {rep && (
        <div className="report printable">
          <h2 className="h2">다문화행복센터 사업실적 보고서</h2>
          <p>기간: {rep.from ? fmtDate(rep.from) : '처음'} ~ {rep.to ? fmtDate(rep.to) : '현재'}</p>
          <table className="list">
            <thead><tr><th>프로그램</th><th className="num">운영 횟수</th><th className="num">실제 참여 인원</th><th className="num">연인원</th></tr></thead>
            <tbody>
              {rep.rows.map((r) => <tr key={r.programId}><td>{r.title.ko}</td><td className="num">{r.sessions}회</td><td className="num">{r.participants}명</td><td className="num">{r.visits}명</td></tr>)}
            </tbody>
            <tfoot><tr><th>합계</th><th className="num">{rep.totals.sessions}회</th><th className="num">{rep.totals.participants}명</th><th className="num">{rep.totals.visits}명</th></tr></tfoot>
          </table>
          <p className="muted small">합계의 실제 참여 인원은 여러 프로그램에 참여한 사람도 한 번만 셉니다.</p>
          {rep.rows.filter((r) => r.sessions > 0 || r.photos.length > 0).map((r) => (
            <section key={r.programId} className="rep-sec">
              <h3 className="h3">{r.title.ko}</h3>
              {r.perSession.length > 0 && (
                <table className="list">
                  <thead><tr><th>날짜</th><th>반</th><th>메모</th><th className="num">출석</th></tr></thead>
                  <tbody>{r.perSession.map((s, i) => <tr key={i}><td className="nowrap">{fmtDate(s.date)}</td><td>{s.track}</td><td>{s.title}</td><td className="num">{s.present}명</td></tr>)}</tbody>
                </table>
              )}
              {r.photos.length > 0 && (
                <div className="rep-photos">
                  {r.photos.map((ph) => (
                    <figure key={ph.id}><img src={photoSrc(ph.src!)} alt={ph.caption.ko} /><figcaption>{ph.caption.ko}{ph.date ? ` · ${fmtDate(ph.date)}` : ''}</figcaption></figure>
                  ))}
                </div>
              )}
            </section>
          ))}
          <p className="muted small no-print">활동사진은 사진 관리에서 프로그램과 촬영일을 지정한 사진이 기간에 맞으면 자동으로 들어가요.</p>
          <PrintButton />
        </div>
      )}
    </div>
  );
}
