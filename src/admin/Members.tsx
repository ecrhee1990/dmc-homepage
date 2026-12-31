import { useState } from 'react';
import type { Child, L10n, PublicMember, VolunteerLog } from '../../shared/types';
import { REGION_FILTERS, REGIONS, regionText } from '../../shared/regions';
import { RegionFields, regionValue } from '../components/RegionFields';
import { Field } from '../components/ui';
import { useApp } from '../App';
import { call } from '../api';
import { Alert, AppStatusBadge, Empty, useAction, useLoad } from '../components/ui';
import { fmtDate } from '../i18n';
import { phoneFmt } from './Admin';
import { downloadCsv } from './csv';
import { CAT } from './Programs';
import type { Program } from '../../shared/types';

export const TAGS: Record<string, string> = {
  korean_student: '한국어 수강생', parent: '학부모', volunteer: '자원봉사자', senior: '어르신',
  intl_student: '유학생', partner: '협력기관', staff_note: '특이사항',
};
const ROLE: Record<string, string> = { member: '일반 회원', staff: '담당자', super: '최고관리자' };
const VS: Record<string, string> = { none: '미인증', preview: '미리보기 확인', real: '인증' };

type Row = PublicMember & { applications: number; joined: { id: string; title: string }[] };

const LVL: Record<string, string> = { none: '처음', beginner: '초급', intermediate: '중급', advanced: '고급' };
/** 회원 명부: the list as filtered on screen. */
function downloadRoster(rows: Row[]) {
  const head = ['이름', '중국어 이름', '아이디', '휴대전화', '이메일', '위챗 ID', '사는 지역', '한국어 수준', '분류', '권한', '문자 수신 동의', '사진 게시 동의', '신청 수', '참여 프로그램 수', '참여 프로그램', '가입일'];
  downloadCsv('회원명부', [head, ...rows.map((m) => [
    m.name, m.nameZh, m.username, phoneFmt(m.phone), m.email, m.wechatId, regionText(m.region), m.koreanLevel ? LVL[m.koreanLevel] : '',
    m.tags.map((t) => TAGS[t] ?? t).join(' '), ROLE[m.role], m.consents.sms ? '동의' : '', m.consents.photo ? '동의' : '', m.applications, m.joined.length, m.joined.map((j) => j.title).join(', '), fmtDate(m.createdAt),
  ])]);
}

export default function AdminMembers() {
  const { me } = useApp();
  const [f, setF] = useState({ q: '', tag: '', role: '', region: '', programId: '' });
  const { data, reload } = useLoad<Row[]>('adminMembers', f, [f.q, f.tag, f.role, f.region, f.programId]);
  const programs = useLoad<Program[]>('adminPrograms').data ?? [];
  const [open, setOpen] = useState<string | null>(null);
  if (open) return <MemberDetail id={open} onBack={() => { setOpen(null); reload(); }} />;
  return (
    <div>
      <div className="filters">
        <input type="search" placeholder="이름(한글·중국어)·아이디·전화·위챗·이메일" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <select value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value })} aria-label="분류">
          <option value="">모든 분류</option>
          {Object.entries(TAGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })} aria-label="사는 지역">
          {REGION_FILTERS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          <optgroup label="시·도별">
            {REGIONS.filter((r) => !['cn', 'abroad'].includes(r.code)).map((r) => <option key={r.code} value={r.code}>{r.name.ko}</option>)}
          </optgroup>
        </select>
        <select value={f.programId} onChange={(e) => setF({ ...f, programId: e.target.value })} aria-label="신청한 프로그램">
          <option value="">모든 프로그램</option>
          {programs.map((p) => <option key={p.id} value={p.id}>{p.title.ko} 신청자</option>)}
        </select>
        <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} aria-label="권한">
          <option value="">모든 권한</option>
          {Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {!data ? <p>불러오는 중…</p> : data.length === 0 ? <Empty>해당하는 회원이 없어요.</Empty> : (
        <>
          <div className="row between">
            <p className="muted small">{data.length}명</p>
            {me?.role === 'super' && <button className="btn ghost" onClick={() => downloadRoster(data)}>회원 명부 내려받기 (엑셀)</button>}
          </div>
          {me?.role === 'super' && <p className="muted small">지금 화면에 걸러진 회원만 내려받아요. 개인정보가 담긴 파일이니 공유하지 말고, 다 쓰면 지워 주세요.</p>}
          <table className="stack list">
            <thead><tr><th>이름</th><th>사는 지역</th><th>아이디</th><th>전화</th><th>분류</th><th>참여한 프로그램</th><th>가입일</th></tr></thead>
            <tbody>
              {data.map((m) => (
                <tr key={m.id} onClick={() => setOpen(m.id)} className="clickable">
                  <td><button className="linklike" onClick={() => setOpen(m.id)}>{m.name}{m.nameZh ? ` (${m.nameZh})` : ''}</button>{m.role !== 'member' && <small className="badge">{ROLE[m.role]}</small>}</td>
                  <td className={m.region && ['cn', 'abroad'].includes(m.region.code) ? 'region-out' : ''}>{regionText(m.region) || <span className="muted">미입력</span>}</td>
                  <td>{m.username}</td>
                  <td className="nowrap">{phoneFmt(m.phone)}</td>
                  <td>{m.tags.map((t) => TAGS[t] ?? t).join(', ')}</td>
                  <td className="joined">{m.joined.length === 0 ? <span className="muted">{m.applications ? `신청 ${m.applications}건` : '-'}</span> : <>{m.joined.slice(0, 3).map((j) => <span key={j.id} className="jchip">{j.title}</span>)}{m.joined.length > 3 && <span className="muted small"> 외 {m.joined.length - 3}개</span>}</>}</td>
                  <td className="nowrap">{fmtDate(m.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

interface Detail {
  member: PublicMember; children: Child[]; volunteers: VolunteerLog[];
  applications: {
    id: string; programId: string; programTitle: L10n; status: string; participantName: string; createdAt: string; category?: string; runStart?: string; runEnd?: string;
    trackNames: L10n[]; attended: number; sessionsHeld: number; certificateId?: string; party?: { adults: number; kids: number }; amount?: number; paidAt?: string; ride?: L10n;
  }[];
}

function MemberDetail({ id, onBack }: { id: string; onBack(): void }) {
  const { me } = useApp();
  const { data, reload } = useLoad<Detail>('adminMember', { id }, [id]);
  const [memo, setMemo] = useState<string | null>(null);
  const [temp, setTemp] = useState('');
  const [editing, setEditing] = useState(false);
  const { run, busy, error } = useAction();
  if (!data) return <p>불러오는 중…</p>;
  const m = data.member;
  const toggle = (tag: string) => {
    const tags = m.tags.includes(tag) ? m.tags.filter((x) => x !== tag) : [...m.tags, tag];
    run(() => call('setMemberTags', { id, tags })).then(reload);
  };
  return (
    <div>
      <button className="linklike" onClick={onBack}>← 회원 목록</button>
      <h2 className="h3">{m.name}{m.nameZh ? ` (${m.nameZh})` : ''} <small className="muted">{m.username}</small></h2>
      {me?.role === 'super' && !editing && <button className="btn ghost" onClick={() => setEditing(true)}>회원 정보 수정</button>}
      {editing && <MemberEdit m={m} onDone={(saved) => { setEditing(false); if (saved) reload(); }} />}
      {!editing && <dl className="meta">
        <dt>휴대전화</dt><dd>{phoneFmt(m.phone)} · {VS[m.phoneVerified]}</dd>
        <dt>이메일</dt><dd>{m.email ? `${m.email} · ${VS[m.emailVerified]}` : '없음'}</dd>
        <dt>위챗 ID</dt><dd>{m.wechatId || '없음'}</dd>
        <dt>사는 지역</dt><dd>{regionText(m.region) || '미입력'}</dd>
        <dt>한국어 수준</dt><dd>{m.koreanLevel ?? '미입력'}</dd>
        <dt>안내 언어</dt><dd>{m.preferredLang === 'zh' ? '中文' : '한국어'}</dd>
        <dt>동의</dt><dd>개인정보 {fmtDate(m.consents.privacyAt)} · 사진 게시 {m.consents.photo ? '동의' : '비동의'} · 문자 수신 {m.consents.sms ? '동의' : '비동의'}</dd>
        <dt>가입일</dt><dd>{fmtDate(m.createdAt)}</dd>
      </dl>}
      <fieldset className="tags">
        <legend>분류 (여러 개 선택 가능)</legend>
        {Object.entries(TAGS).map(([k, v]) => (
          <label key={k} className={`chip-check ${m.tags.includes(k) ? 'on' : ''}`}>
            <input type="checkbox" checked={m.tags.includes(k)} onChange={() => toggle(k)} disabled={busy} />{v}
          </label>
        ))}
      </fieldset>
      <label className="field"><span className="field-l">관리자 메모 (회원에게 보이지 않아요)</span>
        <textarea rows={2} value={memo ?? m.adminMemo ?? ''} onChange={(e) => setMemo(e.target.value)} />
      </label>
      {memo !== null && <button className="btn ghost" onClick={() => run(() => call('setMemberTags', { id, tags: m.tags, adminMemo: memo })).then(() => { setMemo(null); reload(); })}>메모 저장</button>}

      {data.children.length > 0 && (<><h3 className="h4">자녀</h3><ul className="plain">{data.children.map((c) => <li key={c.id}>{c.name} · {c.birthYear}년생 · {c.relation}</li>)}</ul></>)}
      <h3 className="h4">프로그램 참여 이력</h3>
      {(() => {
        const joined = data.applications.filter((a) => ['approved', 'completed'].includes(a.status));
        const titles = [...new Set(joined.map((a) => a.programTitle.ko))];
        const done = data.applications.filter((a) => a.status === 'completed').length;
        return titles.length > 0 && <p className="joined-sum">참여 {titles.length}개 프로그램{done ? ` · 수료 ${done}건` : ''}: {titles.map((t) => <span key={t} className="jchip">{t}</span>)}</p>;
      })()}
      {data.applications.length === 0 ? <Empty>신청 내역이 없어요.</Empty> : (
        <table className="stack list history">
          <thead><tr><th>프로그램</th><th>분야</th><th>운영 기간</th><th>참여자</th><th>상태</th><th>출석·수료</th><th>신청일</th></tr></thead>
          <tbody>
            {data.applications.map((a) => (
              <tr key={a.id}>
                <td><b>{a.programTitle.ko}</b>{a.trackNames.length > 0 && <small className="muted"> · {a.trackNames.map((n) => n.ko).join(', ')}</small>}</td>
                <td>{a.category ? CAT[a.category] ?? a.category : ''}</td>
                <td className="nowrap">{a.runStart || a.runEnd ? `${a.runStart ? fmtDate(a.runStart) : ''} ~ ${a.runEnd ? fmtDate(a.runEnd) : ''}` : <span className="muted">-</span>}</td>
                <td>{a.party ? `가족 ${a.party.adults + a.party.kids}명 (어른 ${a.party.adults}·아이 ${a.party.kids})` : a.participantName}{a.ride && <><br /><small className="muted">{a.ride.ko}</small></>}{!!a.amount && <><br /><small className={a.paidAt ? 'paid' : 'no-photo'}>{a.amount.toLocaleString()}원 · {a.paidAt ? '입금 확인' : '입금 전'}</small></>}</td>
                <td><AppStatusBadge status={a.status} /></td>
                <td className="nowrap">{a.sessionsHeld > 0 ? `출석 ${a.attended}/${a.sessionsHeld}회` : <span className="muted">-</span>}{a.certificateId && <><br /><small className="paid">수료증 발급</small></>}</td>
                <td className="nowrap">{fmtDate(a.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {data.volunteers.length > 0 && (<><h3 className="h4">자원봉사</h3><ul className="plain">{data.volunteers.map((v) => <li key={v.id}>{fmtDate(v.date)} · {v.content} · {v.hours}시간</li>)}</ul></>)}

      {me?.role === 'super' && (
        <section className="panel">
          <h3 className="h4">최고관리자 전용</h3>
          <label className="field"><span className="field-l">권한</span>
            <select value={m.role} onChange={(e) => run(() => call('setRole', { id, role: e.target.value })).then(reload)}>
              {Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <p className="muted small">담당자: 신청 승인, 출석·수료, 회원 분류, 자원봉사, 보고서, 게시글·사진 관리. 최고관리자: 여기에 더해 권한 변경, 비밀번호 초기화, 센터 연락처·수료증 설정.</p>
          <button className="btn ghost" disabled={busy} onClick={() => run(() => call<{ tempPassword: string }>('adminResetPassword', { id })).then((r) => r && setTemp(r.tempPassword))}>임시 비밀번호 발급</button>
          {temp && <Alert kind="ok">임시 비밀번호: <b>{temp}</b> · 회원에게 직접 전달하고 로그인 후 바꾸도록 안내해 주세요.</Alert>}
        </section>
      )}
      <Alert kind="error">{error}</Alert>
    </div>
  );
}

/** 최고관리자: 회원 정보 직접 수정. 전화·이메일을 바꾸면 인증 표시는 지워져요. */
function MemberEdit({ m, onDone }: { m: PublicMember; onDone(saved: boolean): void }) {
  const [f, setF] = useState({ name: m.name, nameZh: m.nameZh ?? '', phone: m.phone, email: m.email ?? '', wechatId: m.wechatId ?? '', koreanLevel: m.koreanLevel ?? '', lang: m.preferredLang });
  const [region, setRegion] = useState(regionValue(m.region));
  const { run, busy, error } = useAction();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="form panel" onSubmit={(e) => { e.preventDefault(); run(() => call('adminUpdateMember', { id: m.id, ...f, region })).then((r) => r && onDone(true)); }}>
      <Field label="한글 이름 *"><input value={f.name} onChange={set('name')} required /></Field>
      <Field label="중국어 이름"><input value={f.nameZh} onChange={set('nameZh')} lang="zh-Hans" /></Field>
      <Field label="휴대전화" hint="한국 010… 또는 외국 번호(국가번호부터). 비워 둘 수도 있어요. 바꾸면 ‘인증’ 표시가 지워져요."><input type="tel" value={f.phone} onChange={set('phone')} /></Field>
      <Field label="이메일"><input type="email" value={f.email} onChange={set('email')} /></Field>
      <Field label="위챗 ID"><input value={f.wechatId} onChange={set('wechatId')} /></Field>
      <Field label="한국어 수준">
        <select value={f.koreanLevel} onChange={set('koreanLevel')}>
          <option value="">미입력</option><option value="none">처음</option><option value="beginner">초급</option><option value="intermediate">중급</option><option value="advanced">고급</option>
        </select>
      </Field>
      <RegionFields value={region} onChange={setRegion} />
      <Field label="안내 언어">
        <select value={f.lang} onChange={set('lang')}><option value="ko">한국어</option><option value="zh">中文</option></select>
      </Field>
      <Alert kind="error">{error}</Alert>
      <div className="row">
        <button className="btn" disabled={busy}>저장</button>
        <button type="button" className="btn ghost" onClick={() => onDone(false)}>취소</button>
      </div>
    </form>
  );
}
