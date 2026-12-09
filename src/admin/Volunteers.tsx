import { useState } from 'react';
import type { PublicMember, VolunteerLog } from '../../shared/types';
import { call } from '../api';
import { Alert, Empty, PrintButton, useAction, useLoad } from '../components/ui';
import { fmtDate } from '../i18n';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());

export default function AdminVolunteers() {
  const [range, setRange] = useState({ from: '', to: '', q: '' });
  const { data, reload } = useLoad<{ logs: VolunteerLog[]; totals: { name: string; days: number; hours: number }[]; totalHours: number }>('volunteerLogs', range, [range.from, range.to, range.q]);
  const members = useLoad<PublicMember[]>('adminMembers', {}).data ?? [];
  const [f, setF] = useState({ memberId: '', name: '', date: today(), content: '', hours: '2' });
  const { run, busy, error } = useAction();
  const add = async () => {
    if (await run(() => call('addVolunteerLog', { ...f, hours: Number(f.hours) }))) {
      setF({ ...f, content: '' });
      reload();
    }
  };
  return (
    <div>
      <section className="panel no-print">
        <h2 className="h4">활동 기록 추가</h2>
        <div className="form two">
          <label className="field"><span className="field-l">회원</span>
            <select value={f.memberId} onChange={(e) => setF({ ...f, memberId: e.target.value })}>
              <option value="">회원 아님 (이름 직접 입력)</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.username})</option>)}
            </select>
          </label>
          {!f.memberId && <label className="field"><span className="field-l">이름</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>}
          <label className="field"><span className="field-l">활동일</span><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label className="field"><span className="field-l">활동 시간 (시간)</span><input type="number" min="0.5" max="24" step="0.5" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} /></label>
        </div>
        <label className="field"><span className="field-l">활동 내용</span><input value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} /></label>
        <Alert kind="error">{error}</Alert>
        <button className="btn" disabled={busy} onClick={add}>기록 추가</button>
      </section>

      <div className="filters no-print">
        <label>시작 <input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></label>
        <label>끝 <input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></label>
        <input type="search" placeholder="이름 검색" value={range.q} onChange={(e) => setRange({ ...range, q: e.target.value })} />
      </div>
      {!data ? <p>불러오는 중…</p> : (
        <div className="printable">
          <h2 className="h3">자원봉사 활동 {range.from || range.to ? `(${range.from ? fmtDate(range.from) : '처음'} ~ ${range.to ? fmtDate(range.to) : '현재'})` : '(전체 기간)'}</h2>
          <p>총 {data.logs.length}건 · {data.totalHours}시간</p>
          {data.totals.length > 0 && (
            <table className="list">
              <thead><tr><th>이름</th><th className="num">활동 횟수</th><th className="num">활동 시간</th></tr></thead>
              <tbody>{data.totals.map((r) => <tr key={r.name}><td>{r.name}</td><td className="num">{r.days}</td><td className="num">{r.hours}</td></tr>)}</tbody>
            </table>
          )}
          {data.logs.length === 0 ? <Empty>기록이 없어요.</Empty> : (
            <table className="list stack">
              <thead><tr><th>활동일</th><th>이름</th><th>활동 내용</th><th className="num">시간</th><th className="no-print"></th></tr></thead>
              <tbody>
                {data.logs.map((v) => (
                  <tr key={v.id}>
                    <td className="nowrap">{fmtDate(v.date)}</td><td>{v.name}</td><td>{v.content}</td><td className="num">{v.hours}</td>
                    <td className="no-print"><button className="linklike danger" onClick={() => run(() => call('deleteVolunteerLog', { id: v.id })).then(reload)}>삭제</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <PrintButton />
        </div>
      )}
    </div>
  );
}
