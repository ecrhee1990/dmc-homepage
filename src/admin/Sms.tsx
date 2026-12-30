import { useState } from 'react';
import type { Program, SmsCampaign } from '../../shared/types';
import { REGIONS } from '../../shared/regions';
import { call } from '../api';
import { Alert, Empty, useAction, useLoad } from '../components/ui';
import { TAGS } from './Members';

// Korean SMS is 90 bytes (Hangul counts 2); longer texts go as LMS (up to 2,000 bytes).
const bytes = (s: string) => [...s].reduce((n, ch) => n + (ch.charCodeAt(0) > 127 ? 2 : 1), 0);

/** 단체 문자: 소식·홍보 (문자 수신 동의 회원만) or 프로그램 신청자 안내. */
export default function AdminSms() {
  const [kind, setKind] = useState<'news' | 'program'>('program');
  const [f, setF] = useState({ programId: '', includePending: true, tag: '', region: '' });
  const [text, setText] = useState('');
  const [result, setResult] = useState<SmsCampaign | null>(null);
  const { data: programs } = useLoad<Program[]>('adminPrograms');
  // null = everyone who applied; a list = only the people ticked below.
  const [picked, setPicked] = useState<string[] | null>(null);
  const base = kind === 'program' ? { kind, programId: f.programId, includePending: f.includePending } : { kind, tag: f.tag, region: f.region };
  const ready = kind === 'news' || !!f.programId;
  const { data: all } = useLoad<{ people?: { id: string; name: string; phone: string }[] }>(ready && kind === 'program' ? 'smsRecipients' : '', base, [kind, f.programId, f.includePending]);
  const people = all?.people ?? [];
  const args = kind === 'program' && picked ? { ...base, memberIds: picked } : base;
  const { data: rc } = useLoad<{ count: number; target: string; configured: boolean; names: string[] }>(ready ? 'smsRecipients' : '', args, [kind, f.programId, f.includePending, f.tag, f.region, picked?.join(',')]);
  const isOn = (id: string) => !picked || picked.includes(id);
  const flip = (id: string) => {
    const cur = picked ?? people.map((p) => p.id);
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    setPicked(next.length === people.length ? null : next);
  };
  const { data: history, reload } = useLoad<SmsCampaign[]>('smsHistory');
  const { run, busy, error } = useAction();
  const full = kind === 'news' ? `(광고)[다문화행복센터]\n${text}\n수신거부: 마이페이지에서 문자 수신 해제` : `[다문화행복센터]\n${text}`;
  const b = bytes(full);
  const send = () => {
    if (!rc || !confirm(`${rc.count}명에게 문자를 보낼까요? 보낸 문자는 취소할 수 없어요.`)) return;
    run(() => call<SmsCampaign>('smsSend', { ...args, text })).then((r) => { if (r) { setResult(r); setText(''); reload(); } });
  };
  return (
    <div className="sms">
      {rc && !rc.configured && (
        <Alert>문자 발송 서비스(알리고)가 아직 연결되지 않아서, 받는 사람 확인과 문구 작성까지만 할 수 있어요. 연결하면 바로 보낼 수 있어요.</Alert>
      )}
      <fieldset className="choices">
        <legend className="field-l">어떤 문자인가요?</legend>
        <label className={`choice ${kind === 'program' ? 'on' : ''}`}><input type="radio" checked={kind === 'program'} onChange={() => setKind('program')} /><span><b>프로그램 신청자 안내</b><br /><small>일정·장소 변경, 준비물 같은 안내. 신청자 전체에게 보내거나 몇 사람만 골라서 보낼 수 있어요.</small></span></label>
        <label className={`choice ${kind === 'news' ? 'on' : ''}`}><input type="radio" checked={kind === 'news'} onChange={() => setKind('news')} /><span><b>센터 소식·모집 홍보</b><br /><small>문자 수신에 동의한 회원에게만 가요. 앞에 (광고), 끝에 수신거부 안내가 자동으로 붙고, 밤 9시~아침 8시에는 못 보내요.</small></span></label>
      </fieldset>
      {kind === 'program' ? (
        <div className="row wrap">
          <select value={f.programId} onChange={(e) => { setF({ ...f, programId: e.target.value }); setPicked(null); }} aria-label="프로그램">
            <option value="">프로그램 고르기</option>
            {(programs ?? []).filter((p) => p.status !== 'hidden').map((p) => <option key={p.id} value={p.id}>{p.title.ko}</option>)}
          </select>
          <label className="check"><input type="checkbox" checked={f.includePending} onChange={(e) => { setF({ ...f, includePending: e.target.checked }); setPicked(null); }} /><span>승인 전(접수) 신청자도 포함</span></label>
        </div>
      ) : (
        <div className="row wrap">
          <select value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value })} aria-label="분류">
            <option value="">모든 분류</option>
            {Object.entries(TAGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })} aria-label="사는 지역">
            <option value="">모든 지역 (한국 + 중국 + 해외)</option>
            <option value="kr">한국 전체 (한국에 사는 회원 모두)</option>
            {REGIONS.map((r) => <option key={r.code} value={r.code}>{r.name.ko}</option>)}
          </select>
        </div>
      )}
      {kind === 'program' && people.length > 0 && (
        <fieldset className="sms-pick">
          <legend className="field-l">받는 사람 고르기 <span className="muted small">체크를 끄면 그 사람은 빠져요</span></legend>
          <div className="row wrap" style={{ marginBottom: 6 }}>
            <button type="button" className="btn ghost small" onClick={() => setPicked(null)}>전체 선택</button>
            <button type="button" className="btn ghost small" onClick={() => setPicked([])}>전체 해제</button>
          </div>
          <div className="sms-pick-list">
            {people.map((p) => (
              <label key={p.id} className="check"><input type="checkbox" checked={isOn(p.id)} onChange={() => flip(p.id)} /><span>{p.name} <small className="muted">{p.phone}</small></span></label>
            ))}
          </div>
        </fieldset>
      )}
      {rc && <p><b>받는 사람 {rc.count}명</b> <span className="muted small">{rc.target}{rc.names.length ? ` · ${rc.names.join(', ')}${rc.count > rc.names.length ? ' 외' : ''}` : ''}</span></p>}
      <label className="field"><span className="field-l">보낼 내용</span><textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="예: 이번 주 목요일 수업은 오전 11시로 바뀌었어요. 本周四的课改为上午11点。" /></label>
      {text && (
        <div className="sms-preview">
          <p className="muted small">미리보기 · {b}바이트 · {b <= 90 ? '단문(SMS)' : b <= 2000 ? '장문(LMS)' : '너무 길어요 (2,000바이트까지)'}</p>
          <pre>{full}</pre>
        </div>
      )}
      <Alert kind="error">{error}</Alert>
      {result && <Alert kind="ok">{result.total}명에게 보냈어요. 성공 {result.sent}, 실패 {result.failed}.</Alert>}
      <button className="btn big" disabled={busy || !rc?.configured || !rc?.count || !text.trim() || b > 2000} onClick={send}>{busy ? '보내는 중…' : `${rc?.count ?? 0}명에게 보내기`}</button>

      <h3 className="h4">보낸 기록</h3>
      {!history ? <p>불러오는 중…</p> : history.length === 0 ? <Empty>아직 보낸 단체 문자가 없어요.</Empty> : (
        <table className="list stack">
          <thead><tr><th>보낸 때</th><th>받는 사람</th><th>결과</th><th>내용</th></tr></thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.id}>
                <td className="nowrap">{new Date(h.at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' })} · {h.by}</td>
                <td>{h.target}</td>
                <td className="nowrap">{h.sent}/{h.total}{h.failed ? ` (실패 ${h.failed})` : ''}</td>
                <td><small className="pre">{h.text}</small></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
