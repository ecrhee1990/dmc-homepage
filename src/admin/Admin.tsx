import { useState } from 'react';
import PushToggle from '../components/PushToggle';
import { Navigate, NavLink, Route, Routes, useSearchParams } from 'react-router-dom';
import type { Inquiry, L10n, Program } from '../../shared/types';
import { REGION_FILTERS, regionText } from '../../shared/regions';
import { downloadCsv } from './csv';
import { useApp } from '../App';
import { call } from '../api';
import { Alert, AppStatusBadge, Empty, useAction, useLoad } from '../components/ui';
import { fmtDate } from '../i18n';
import AdminPrograms, { AdminAttendance } from './Programs';
import AdminMembers from './Members';
import AdminVolunteers from './Volunteers';
import AdminReport from './Report';
import { AdminPosts, AdminPhotos } from './Content';
import { AdminSettings, AdminCertificates } from './Settings';
import AdminAccounting from './Accounting';
import AdminSms from './Sms';

const TABS: [string, string, boolean?][] = [
  ['', '신청 관리'],
  ['programs', '프로그램'],
  ['attendance', '출석'],
  ['completion', '수료·수료증'],
  ['members', '회원'],
  ['volunteers', '자원봉사'],
  ['report', '사업실적 보고서'],
  ['posts', '게시글'],
  ['photos', '사진'],
  ['inquiries', '상담·문의'],
  ['sms', '단체 문자', true],
  ['accounting', '회계', true],
  ['settings', '센터 정보·설정', true],
];

export default function Admin() {
  const { me, meLoaded, path } = useApp();
  if (!meLoaded) return <p className="band">불러오는 중…</p>;
  if (!me) return <Navigate to={`${path('/login')}?returnTo=${encodeURIComponent(path('/admin'))}`} replace />;
  if (me.role === 'member') return <section className="band"><Alert kind="error">관리자 권한이 없어요.</Alert></section>;
  const isSuper = me.role === 'super';
  return (
    <section className="band admin" lang="ko">
      <div className="admin-head">
        <h1 className="h2">관리자</h1>
        <span className="muted">{me.name} · {isSuper ? '최고관리자' : '담당자'}</span>
      </div>
      <details className="panel staff-push">
        <summary><b>알림 설정</b> <span className="muted small">새 회원 가입·프로그램 신청이 들어오면 알려 드려요</span></summary>
        <PushToggle kind="staff" label="이 휴대폰·컴퓨터에서 관리자 알림 받기" hint="새 가입자, 새 신청이 생기면 바로 알림이 와요." />
        <PushCheck />
        <p className="muted small">알림은 위쪽 종 모양(🔔)과 마이페이지 ‘알림’에도 쌓여요. 휴대폰마다, 컴퓨터마다 따로 켜야 해요. 아이폰은 홈페이지를 홈 화면에 추가한 앱에서 켜 주세요.</p>
      </details>
      <nav className="scroll chips tabs admin-tabs">
        {TABS.filter(([, , sup]) => !sup || isSuper).map(([p, label]) => (
          <NavLink key={p} end to={path(`/admin${p ? `/${p}` : ''}`)}>{label}</NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<Applications />} />
        <Route path="programs" element={<AdminPrograms />} />
        <Route path="attendance" element={<AdminAttendance />} />
        <Route path="members" element={<AdminMembers />} />
        <Route path="volunteers" element={<AdminVolunteers />} />
        <Route path="report" element={<AdminReport />} />
        <Route path="completion" element={<Completion />} />
        <Route path="certificates" element={<Navigate to={path('/admin/completion')} replace />} />
        <Route path="posts" element={<AdminPosts />} />
        <Route path="photos" element={<AdminPhotos />} />
        <Route path="inquiries" element={<Inquiries />} />
        {isSuper && <Route path="accounting" element={<AdminAccounting />} />}
        {isSuper && <Route path="sms" element={<AdminSms />} />}
        {isSuper && <Route path="settings" element={<AdminSettings />} />}
      </Routes>
    </section>
  );
}

interface AdminApp {
  id: string; programId: string; status: string; statusNote?: string; createdAt: string; memo: string;
  programTitle: L10n; trackNames: L10n[]; participantName: string; participant: { kind: string };
  child?: { name: string; birthYear: number; relation: string };
  consents: { photo: boolean; guardianAt?: string };
  photoOk?: boolean;
  region?: { code: string; detail?: string };
  trackIds: string[];
  party?: { adults: number; kids: number; kidsNote: string }; amount?: number; paidAt?: string; paidBy?: 'bank' | 'staff';
  member: { id: string; name: string; nameZh?: string; username: string; phone: string; email?: string; wechatId?: string; koreanLevel?: string } | null;
}

const STATUSES = ['pending', 'approved', 'waitlist', 'rejected', 'cancelled', 'completed'];
const ST_KO: Record<string, string> = { pending: '승인 대기', approved: '승인', waitlist: '대기자', rejected: '반려', cancelled: '신청 취소', completed: '수료' };
const LVL: Record<string, string> = { none: '처음', beginner: '초급', intermediate: '중급', advanced: '고급' };

export const phoneFmt = (p: string) => p.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');

function Applications() {
  const { site } = useApp();
  const [sp] = useSearchParams();
  const [filter, setFilter] = useState({ programId: sp.get('program') ?? '', trackId: '', status: sp.get('program') ? '' : 'pending', q: '', region: '' });
  const { data, reload } = useLoad<AdminApp[]>('adminApplications', filter, [filter.programId, filter.trackId, filter.status, filter.q, filter.region]);
  const programs = useLoad<Program[]>('adminPrograms').data ?? site!.programs;
  const prog = programs.find((p) => p.id === filter.programId);
  const download = () => {
    const head = ['프로그램', '반', '참여자', '신청인', '중국어 이름', '아이디', '휴대전화', '이메일', '위챗 ID', '사는 지역', '한국어 수준', '상태', '신청일', '사진 게시', '남긴 말', '어른', '아이', '아이 나이', '금액(원)', '입금'];
    const name = ['신청자', prog?.title.ko, prog?.tracks.find((t) => t.id === filter.trackId)?.name.ko, filter.status && ST_KO[filter.status]].filter(Boolean).join('_').replace(/[\\/:*?"<>|\s]+/g, '');
    downloadCsv(name, [head, ...(data ?? []).map((a) => [
      a.programTitle.ko, a.trackNames.map((n) => n.ko).join(', '), a.participantName, a.member?.name, a.member?.nameZh, a.member?.username,
      a.member ? phoneFmt(a.member.phone) : '', a.member?.email, a.member?.wechatId, regionText(a.region), a.member?.koreanLevel ? LVL[a.member.koreanLevel] : '',
      ST_KO[a.status] ?? a.status, fmtDate(a.createdAt), a.photoOk ? '동의' : '비동의', a.memo,
      a.party?.adults ?? '', a.party?.kids ?? '', a.party?.kidsNote ?? '', a.amount || '', a.party ? (a.paidAt ? '확인' : '미확인') : '',
    ])]);
  };
  const { run, busy, error } = useAction();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const setStatus = async (id: string, status: string) => {
    if (await run(() => call('setApplicationStatus', { id, status, note: notes[id] ?? '' }))) reload();
  };
  const setPaid = async (id: string, paid: boolean) => {
    if (await run(() => call('setPaid', { id, paid }))) reload();
  };
  const groups = (data ?? []).filter((a) => a.party && !['cancelled', 'rejected', 'waitlist'].includes(a.status));
  const sum = groups.reduce((s, a) => ({ fam: s.fam + 1, ad: s.ad + a.party!.adults, kid: s.kid + a.party!.kids, won: s.won + (a.amount ?? 0), paid: s.paid + (a.paidAt ? 1 : 0) }), { fam: 0, ad: 0, kid: 0, won: 0, paid: 0 });
  return (
    <div>
      <div className="filters">
        <select value={filter.programId} onChange={(e) => setFilter({ ...filter, programId: e.target.value, trackId: '' })} aria-label="프로그램">
          <option value="">모든 프로그램</option>
          {programs.map((p) => <option key={p.id} value={p.id}>{p.title.ko}</option>)}
        </select>
        {prog && prog.tracks.length > 0 && (
          <select value={filter.trackId} onChange={(e) => setFilter({ ...filter, trackId: e.target.value })} aria-label="반">
            <option value="">모든 반</option>
            {prog.tracks.map((t) => <option key={t.id} value={t.id}>{t.name.ko}</option>)}
          </select>
        )}
        <select value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })} aria-label="상태">
          <option value="">모든 상태</option>
          {STATUSES.map((s) => <option key={s} value={s}>{ST_KO[s]}</option>)}
        </select>
        <select value={filter.region} onChange={(e) => setFilter({ ...filter, region: e.target.value })} aria-label="사는 지역">
          {REGION_FILTERS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input type="search" placeholder="이름·아이디·전화 검색" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
      </div>
      <Alert kind="error">{error}</Alert>
      {data && data.length > 0 && (
        <div className="row between">
          <p><b>{data.length}건</b> <span className="muted small">지금 고른 조건의 신청</span></p>
          <button className="btn ghost" onClick={download}>이 명단 내려받기 (엑셀)</button>
        </div>
      )}
      {sum.fam > 0 && <BankPanel apps={data ?? []} onChange={reload} />}
      {sum.fam > 0 && <p className="party-sum">가족 신청 {sum.fam}가정 · 어른 {sum.ad}명 · 아이 {sum.kid}명 (모두 {sum.ad + sum.kid}명){sum.won > 0 && <> · 참가비 합계 {sum.won.toLocaleString()}원 · 입금 확인 {sum.paid}/{sum.fam}</>} <span className="muted small">(대기자·취소·반려 제외)</span></p>}
      {!data ? <p>불러오는 중…</p> : data.length === 0 ? <Empty>해당하는 신청이 없어요.</Empty> : (
        <ul className="admin-list">
          {data.map((a) => (
            <li key={a.id} className="admin-item">
              <div className="applist-top">
                <b>{a.programTitle.ko}{a.trackNames.length ? ` · ${a.trackNames.map((n) => n.ko).join(', ')}` : ''}</b>
                <AppStatusBadge status={a.status} />
              </div>
              <dl className="meta">
                <dt>신청인</dt><dd>{a.member ? `${a.member.name} (${a.member.username})` : '-'}</dd>
                {a.participant.kind === 'child' && a.child && (<><dt>참여 자녀</dt><dd>{a.child.name} · {a.child.birthYear}년생 · {a.child.relation || '관계 미입력'} · 보호자 동의 {a.consents.guardianAt ? '있음' : '없음'}</dd></>)}
                {a.region && (<><dt>사는 지역</dt><dd>{regionText(a.region)}</dd></>)}
                <dt>연락처</dt><dd>{a.member ? phoneFmt(a.member.phone) : ''}{a.member?.wechatId ? ` · 위챗 ${a.member.wechatId}` : ''}</dd>
                {a.member?.koreanLevel && (<><dt>한국어</dt><dd>{LVL[a.member.koreanLevel]}</dd></>)}
                <dt>신청일</dt><dd>{fmtDate(a.createdAt)} · 사진 게시 {a.photoOk ? '동의' : <b className="no-photo">비동의</b>}</dd>
                {a.party && (<><dt>참석 인원</dt><dd>어른 {a.party.adults}명 · 아이 {a.party.kids}명{a.party.kidsNote ? ` (${a.party.kidsNote})` : ''} · 모두 {a.party.adults + a.party.kids}명</dd></>)}
                {a.party && !!a.amount && (<><dt>참가비</dt><dd>{a.amount.toLocaleString()}원 · {a.paidAt ? <b className="paid">입금 확인 ({fmtDate(a.paidAt)}{a.paidBy === 'bank' ? ' · 통장 자동' : ''})</b> : <b className="no-photo">입금 확인 전</b>} <button className="btn ghost small" disabled={busy} onClick={() => setPaid(a.id, !a.paidAt)}>{a.paidAt ? '입금 확인 취소' : '입금 확인'}</button></dd></>)}
                {a.memo && (<><dt>남긴 말</dt><dd>{a.memo}</dd></>)}
                {a.statusNote && (<><dt>안내</dt><dd>{a.statusNote}</dd></>)}
              </dl>
              {!['cancelled', 'completed'].includes(a.status) && (
                <div className="actions">
                  <input placeholder="회원에게 보일 안내 (선택)" value={notes[a.id] ?? ''} onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })} />
                  <div className="row">
                    {a.status !== 'approved' && <button className="btn" disabled={busy} onClick={() => setStatus(a.id, 'approved')}>승인</button>}
                    {a.status !== 'waitlist' && <button className="btn ghost" disabled={busy} onClick={() => setStatus(a.id, 'waitlist')}>대기자</button>}
                    {a.status !== 'rejected' && <button className="btn ghost danger" disabled={busy} onClick={() => setStatus(a.id, 'rejected')}>반려</button>}
                    {a.status !== 'pending' && <button className="btn ghost" disabled={busy} onClick={() => setStatus(a.id, 'pending')}>승인 대기로</button>}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="muted small">상태를 바꾸면 회원의 마이페이지 알림에 표시돼요. 문자 서비스가 설정되어 있으면 문자도 보내요.</p>
    </div>
  );
}

interface BankTxRow { tid: string; date: string; time?: string; amount: number; name: string }
/** Deposits the automatic account check could not match: link one to a sign-up, or set it aside. */
function BankPanel({ apps, onChange }: { apps: AdminApp[]; onChange: () => void }) {
  const { data, reload } = useLoad<{ sync: { at: string; ok: boolean; error?: string; read: number; matched: number } | null; unmatched: BankTxRow[] }>('bankStatus');
  const { run, busy, error } = useAction();
  const [pick, setPick] = useState<Record<string, string>>({});
  if (!data?.sync) return null;
  const unpaid = apps.filter((a) => a.party && !a.paidAt && ['pending', 'approved', 'waitlist'].includes(a.status));
  const link = async (tid: string, body: object) => { if (await run(() => call('bankLink', { tid, ...body }))) { reload(); onChange(); } };
  return (
    <details className="bank-panel" open={data.unmatched.length > 0}>
      <summary><b>통장 입금 자동 확인</b> <span className="muted small">마지막 확인 {new Date(data.sync.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}{data.sync.ok ? '' : ' · 실패'}{data.unmatched.length ? ` · 자동으로 못 맞춘 입금 ${data.unmatched.length}건` : ''}</span></summary>
      {!data.sync.ok && <Alert kind="error">통장 조회가 안 됐어요: {data.sync.error}</Alert>}
      <Alert kind="error">{error}</Alert>
      <p className="muted small">입금자명과 금액이 신청자 한 명과 딱 맞으면 자동으로 ‘입금 확인’이 되고 회원에게 알림이 가요. 이름이 다르거나 금액이 다른 입금은 아래에 남아요. 최근 30일 것만 보여요.</p>
      {data.unmatched.length === 0 ? <p className="small">확인이 필요한 입금이 없어요.</p> : (
        <ul className="bank-list">
          {data.unmatched.map((t) => (
            <li key={t.tid}>
              <span>{t.date.slice(5).replace('-', '/')} {t.time ?? ''} · <b>{t.name || '(이름 없음)'}</b> · {t.amount.toLocaleString()}원</span>
              <select value={pick[t.tid] ?? ''} onChange={(e) => setPick({ ...pick, [t.tid]: e.target.value })} aria-label="연결할 신청">
                <option value="">어느 신청의 입금인가요?</option>
                {[...unpaid].sort((x, y) => Number(y.amount === t.amount) - Number(x.amount === t.amount)).map((a) => <option key={a.id} value={a.id}>{a.member?.name} · {a.programTitle.ko} · {(a.amount ?? 0).toLocaleString()}원{a.amount === t.amount ? ' ✓금액 같음' : ''}</option>)}
              </select>
              <button className="btn small" disabled={busy || !pick[t.tid]} onClick={() => link(t.tid, { appId: pick[t.tid] })}>입금 확인으로 연결</button>
              <button className="btn ghost small" disabled={busy} onClick={() => link(t.tid, { ignore: true })}>신청과 관계없음</button>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

const TOPIC_KO: Record<string, string> = { visa: '비자', legal: '법률', mind: '심리', realty: '부동산', life: '생활', stay: '체류·비자 서류', daily: '생활·행정', school: '자녀 교육·학교', work: '일·직장', family: '가족·마음', other: '그 밖의 고민' };
const METHOD_KO: Record<string, string> = { phone: '전화·문자', wechat: '위챗', kakao: '카카오톡', email: '이메일' };

function Inquiries() {
  const { data, reload } = useLoad<Inquiry[]>('adminInquiries');
  const { run } = useAction();
  const [kind, setKind] = useState<'all' | 'counsel' | 'inquiry'>('all');
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (!data) return <p>불러오는 중…</p>;
  const list = data.filter((q) => kind === 'all' || (q.kind ?? 'inquiry') === kind);
  const open = (k: string) => data.filter((q) => !q.handled && (k === 'all' || (q.kind ?? 'inquiry') === k)).length;
  return (
    <>
      <nav className="scroll chips" aria-label="문의 종류">
        {([['all', '전체'], ['counsel', '상담'], ['inquiry', '일반 문의']] as const).map(([k, label]) => (
          <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{label} ({open(k)})</button>
        ))}
      </nav>
      <p className="muted small">괄호 안 숫자는 아직 처리하지 않은 건수예요. 상담 내용은 상담 목적으로만 보고, 외부로 옮기지 마세요.</p>
      {!list.length ? <Empty>받은 내역이 없어요.</Empty> : (
        <ul className="admin-list">
          {list.map((q) => (
            <li key={q.id} className={`admin-item ${q.handled ? 'done' : ''}`}>
              <div className="applist-top">
                <b>{q.kind === 'counsel' ? <span className="tag">상담 · {TOPIC_KO[q.topic ?? ''] ?? '-'}</span> : <span className="tag">문의</span>} {q.name}{q.organization ? ` · ${q.organization}` : ''}</b>
                <span className="muted">{fmtDate(q.createdAt)}</span>
              </div>
              {q.kind === 'counsel' ? (
                <p>연락: {METHOD_KO[q.contactMethod ?? ''] ?? ''} {q.contact} · 편한 언어: {q.lang === 'zh' ? '중국어' : '한국어'}{q.preferredTime ? ` · 편한 시간: ${q.preferredTime}` : ''}</p>
              ) : <p>연락처: {q.contact}</p>}
              <p className="pre">{q.message}</p>
              <label className="field"><span className="field-l">담당자 메모 (신청자에게는 보이지 않아요)</span>
                <textarea rows={2} value={notes[q.id] ?? q.staffNote ?? ''} onChange={(e) => setNotes({ ...notes, [q.id]: e.target.value })} />
              </label>
              <div className="row">
                {notes[q.id] !== undefined && notes[q.id] !== (q.staffNote ?? '') && (
                  <button className="btn ghost" onClick={() => run(() => call('setInquiryHandled', { id: q.id, staffNote: notes[q.id] })).then(reload)}>메모 저장</button>
                )}
                <label className="check"><input type="checkbox" checked={q.handled} onChange={(e) => run(() => call('setInquiryHandled', { id: q.id, handled: e.target.checked })).then(reload)} /><span>{q.kind === 'counsel' ? '상담 완료' : '답변 완료'}</span></label>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** 수료·수료증: completion for one program, then every certificate issued so far. Changes on either side refresh the other. */
function Completion() {
  const [v, setV] = useState(0);
  const [w, setW] = useState(0);
  return (
    <>
      <AdminAttendance part="completion" version={w} onChanged={() => setV((x) => x + 1)} />
      <h2 className="h3" style={{ marginTop: 32 }}>발급한 수료증 전체</h2>
      <AdminCertificates key={v} onChanged={() => setW((x) => x + 1)} />
    </>
  );
}

/** Shows how many devices get staff alerts and sends a test alert to this admin's devices. */
function PushCheck() {
  const { data, reload } = useLoad<{ ready: boolean; mine: number; staff: number; news: number }>('pushDiag');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  if (!data) return null;
  const test = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await call<{ devices: number; ok: number; failed: string[] }>('pushTest');
      setMsg(!r.devices ? '이 계정으로 관리자 알림을 켠 기기가 아직 없어요. 위 체크를 먼저 켜 주세요.' : `기기 ${r.devices}대 중 ${r.ok}대로 보냈어요.${r.failed.length ? ` 실패: ${r.failed.join(' / ')}` : ' 몇 초 안에 알림이 오는지 확인해 주세요.'}`);
    } catch { setMsg('보내지 못했어요. 잠시 후 다시 눌러 주세요.'); }
    setBusy(false); reload();
  };
  return (
    <div className="row wrap" style={{ alignItems: 'center' }}>
      <span className="muted small">관리자 알림을 켠 기기: 내 계정 {data.mine}대 · 관리자 전체 {data.staff}대 · 소식 알림 회원 기기 {data.news}대{!data.ready && ' · 서버 알림 준비 안 됨'}</span>
      <button type="button" className="btn ghost" disabled={busy} onClick={test}>테스트 알림 보내기</button>
      {msg && <p className="small" style={{ flexBasis: '100%' }}>{msg}</p>}
    </div>
  );
}
