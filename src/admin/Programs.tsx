import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Attendance, Certificate, ClassSession, L10n, Photo, Program } from '../../shared/types';
import { useApp } from '../App';
import { call } from '../api';
import { Alert, Empty, photoSrc, useAction, useLoad } from '../components/ui';

// Same rule as effectiveStatus in shared/core.ts: what visitors see today when dates override the chosen status.
const shownAs = (p: Program) => {
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  if (p.status === 'hidden') return '';
  if (p.runEnd && today > p.runEnd) return '운영 종료';
  if (p.status === 'recruiting' && p.recruitStart && today < p.recruitStart) return '모집 예정';
  if (p.status === 'recruiting' && p.recruitEnd && today > p.recruitEnd) return '모집 마감';
  return '';
};
type AdminProgram = Program & { counts: { pending: number; approved: number; waitlist: number; completed: number; live: number; tracks: Record<string, number> } };

/** 출석 and 수료·수료증 are separate tabs. Pick a program, then sessions and attendance, or completion and certificates. */
export function AdminAttendance({ part = 'attendance', version = 0, onChanged }: { part?: 'attendance' | 'completion'; version?: number; onChanged?(): void }) {
  const [sp, setSp] = useSearchParams();
  const programId = sp.get('program') ?? '';
  const { data } = useLoad<AdminProgram[]>('adminPrograms');
  const list = (data ?? []).filter((p) => p.status !== 'hidden' || p.counts.approved || p.counts.completed);
  return (
    <div>
      <div className="filters">
        <select value={programId} onChange={(e) => setSp(e.target.value ? { program: e.target.value } : {})} aria-label="프로그램">
          <option value="">프로그램 고르기</option>
          {list.map((p) => <option key={p.id} value={p.id}>{p.title.ko} (승인 {p.counts.approved}명{p.counts.completed ? ` · 수료 ${p.counts.completed}명` : ''})</option>)}
        </select>
      </div>
      {programId ? <Roster key={`${programId}${part}${version}`} programId={programId} part={part} onChanged={onChanged} /> : <Empty>{part === 'attendance' ? '프로그램을 고르면 회차를 만들고 출석을 체크할 수 있어요. 승인된 신청자만 나와요.' : '프로그램을 고르면 참여자별 출석 횟수를 보면서 수료 처리하고 수료증을 발급할 수 있어요.'}</Empty>}
    </div>
  );
}

const PS: Record<string, string> = { recruiting: '모집 중', ongoing: '진행 중 (신청은 센터 문의)', intro: '소개만 (일정 준비 중)', closed: '모집 마감', hidden: '비공개' };
export const CAT: Record<string, string> = { korean: '한국어교육', family: '어린이·가족', senior: '어르신', exchange: '유학생·문화교류', benefit: '회원 혜택' };

export default function AdminPrograms() {
  const { refreshSite, path } = useApp();
  const { data, reload } = useLoad<AdminProgram[]>('adminPrograms');
  const [edit, setEdit] = useState<Program | 'new' | null>(null);
  const { run, error } = useAction();
  if (!data) return <p>불러오는 중…</p>;
  if (edit) return <ProgramEditor program={edit === 'new' ? null : edit} onDone={() => { setEdit(null); reload(); refreshSite(); }} />;
  return (
    <div>
      <div className="row between">
        <p className="muted">‘모집 중’일 때만 신청 버튼이 보여요. 일정이 확정되지 않은 활동은 ‘소개만’으로 두세요.</p>
        <button className="btn" onClick={() => setEdit('new')}>새 프로그램</button>
      </div>
      <Alert kind="error">{error}</Alert>
      <ul className="admin-list">
        {data.map((p) => (
          <li key={p.id} className="admin-item">
            <div className="applist-top">
              <b>{p.title.ko} <small className="muted">{CAT[p.category]} · {p.mode === 'online' ? '온라인' : '현장'}</small></b>
              <select value={p.status} aria-label="모집 상태" onChange={(e) => run(() => call('setProgramStatus', { id: p.id, status: e.target.value })).then(() => { reload(); refreshSite(); })}>
                {Object.entries(PS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <p className="counts">
              신청 <b>{p.counts.live}</b>명 <span className="muted small">(접수 {p.counts.pending} · 승인 {p.counts.approved}{p.counts.waitlist ? ` · 대기 ${p.counts.waitlist}` : ''}{p.counts.completed ? ` · 수료 ${p.counts.completed}` : ''})</span>
              {p.tracks.length > 0 && <span className="muted small"> · {p.tracks.map((t) => `${t.name.ko} ${p.counts.tracks[t.id] ?? 0}`).join(' · ')}</span>}
            </p>
            <p className="muted small">운영 {p.runStart || p.runEnd ? `${p.runStart ?? ''} ~ ${p.runEnd ?? ''}` : p.runAlways ? '상시' : '미정'} · 모집 {p.recruitStart || p.recruitEnd ? `${p.recruitStart ?? ''} ~ ${p.recruitEnd ?? ''}` : p.recruitAlways ? '상시' : '미정'}{shownAs(p) && <b> · 지금 방문자에게는 ‘{shownAs(p)}’로 보여요</b>}</p>
            <div className="row">
              <button className="btn ghost" onClick={() => setEdit(p)}>내용 편집</button>
              <Link className="btn ghost" to={path(`/admin?program=${p.id}`)}>신청자 보기</Link>
              <Link className="btn ghost" to={path(`/admin/attendance?program=${p.id}`)}>출석</Link>
              <Link className="btn ghost" to={path(`/admin/completion?program=${p.id}`)}>수료·수료증</Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function L10nInput({ label, value, onChange, area }: { label: string; value: L10n; onChange(v: L10n): void; area?: boolean }) {
  const El = area ? 'textarea' : 'input';
  return (
    <fieldset className="l10n">
      <legend>{label}</legend>
      <label><span>한국어</span><El rows={area ? 4 : undefined} value={value.ko} onChange={(e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => onChange({ ...value, ko: e.target.value })} /></label>
      <label><span>中文</span><El lang="zh-Hans" rows={area ? 4 : undefined} value={value.zh} onChange={(e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => onChange({ ...value, zh: e.target.value })} /></label>
    </fieldset>
  );
}
export { L10nInput };

const blank = (): L10n => ({ ko: '', zh: '' });

function ProgramEditor({ program, onDone }: { program: Program | null; onDone(): void }) {
  const [p, setP] = useState<Program>(
    program ?? {
      id: '', category: 'korean', title: blank(), summary: blank(), description: blank(), target: blank(), schedule: blank(),
      mode: 'onsite', place: blank(), cost: blank(), howToApply: blank(), status: 'intro', tracks: [], guardianRequired: false, order: 50,
    },
  );
  const { run, busy, error } = useAction();
  const set = <K extends keyof Program>(k: K) => (v: Program[K]) => setP({ ...p, [k]: v });
  const [qrData, setQrData] = useState<string | null>(null);
  const [qrRemove, setQrRemove] = useState(false);
  const [announce, setAnnounce] = useState(false);
  const [cardUploads, setCardUploads] = useState<Photo[]>([]);
  const photos = [...(useLoad<Photo[]>('adminPhotos').data ?? []), ...cardUploads];
  const [pickCard, setPickCard] = useState(false);
  const [posterData, setPosterData] = useState<string | null>(null);
  const [posterRemove, setPosterRemove] = useState(false);
  const posterShown = posterData ?? (posterRemove ? null : p.poster ?? null);
  const save = async () => {
    if (await run(() => call('saveProgram', { ...p, existingId: program?.id, baseUpdatedAt: program?.updatedAt, wechatQrDataUrl: qrData ?? undefined, wechatQrRemove: qrRemove && !qrData, posterDataUrl: posterData ?? undefined, posterRemove: posterRemove && !posterData, announce }))) onDone();
  };
  const qrShown = qrData ?? (qrRemove ? null : p.wechatQr ?? null);
  const qrDays = p.wechatQrAt && !qrData ? Math.floor((Date.now() - new Date(p.wechatQrAt).getTime()) / 86_400_000) : null;
  return (
    <div className="editor">
      <button className="linklike" onClick={onDone}>← 목록</button>
      <h2 className="h3">{program ? '프로그램 편집' : '새 프로그램'}</h2>
      <div className="form two">
        {!program && <label className="field"><span className="field-l">주소에 쓸 영문 ID (예: summer-camp)</span><input value={p.id} onChange={(e) => set('id')(e.target.value)} /></label>}
        <label className="field"><span className="field-l">분야</span>
          <select value={p.category} onChange={(e) => set('category')(e.target.value as Program['category'])}>{Object.entries(CAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <label className="field"><span className="field-l">방식</span>
          <select value={p.mode} onChange={(e) => set('mode')(e.target.value as Program['mode'])}><option value="online">온라인</option><option value="onsite">현장</option></select>
        </label>
        <label className="field"><span className="field-l">모집 상태</span>
          <select value={p.status} onChange={(e) => set('status')(e.target.value as Program['status'])}>{Object.entries(PS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <label className="field"><span className="field-l">표시 순서</span><input type="number" value={p.order} onChange={(e) => set('order')(Number(e.target.value))} /></label>
      </div>
      <L10nInput label="프로그램 이름 *" value={p.title} onChange={set('title')} />
      <L10nInput label="카드 요약" value={p.summary} onChange={set('summary')} />
      <L10nInput label="상세 설명" value={p.description} onChange={set('description')} area />
      <fieldset className="l10n">
        <legend>포스터 (선택)</legend>
        <p className="muted small">프로그램 소개 화면에 자르지 않고 원본 비율 그대로 보여요. 누르면 크게 볼 수 있어요. 회의번호·비밀번호가 적힌 포스터는 올리지 마세요.</p>
        {posterShown && <img src={posterShown.startsWith('data:') ? posterShown : photoSrc(posterShown)} alt="포스터" style={{ width: 200, height: 'auto', borderRadius: 10, display: 'block' }} />}
        <div className="row">
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const r = new FileReader();
            r.onload = () => { setPosterData(String(r.result)); setPosterRemove(false); };
            r.readAsDataURL(f);
          }} />
          {posterShown && <button type="button" className="btn ghost danger" onClick={() => { setPosterData(null); setPosterRemove(true); }}>포스터 빼기</button>}
        </div>
      </fieldset>
      <fieldset className="l10n">
        <legend>목록 카드 사진</legend>
        <p className="muted small">프로그램 목록 카드 위에 보이는 사진이에요. 칸 비율은 4:3이에요 (권장 1200×900 픽셀). ‘자동’이면 포스터, 이 프로그램으로 표시된 사진, 프로그램 이름이 들어간 소식 글의 첫 사진 순서로 골라요. 공개된 사진만 보여요.</p>
        <div className="row">
          {p.cardPhotoId && photos.find((x) => x.id === p.cardPhotoId)?.src && <img src={photoSrc(photos.find((x) => x.id === p.cardPhotoId)!.src!)} alt="" style={{ width: 140, height: 90, objectFit: 'cover', borderRadius: 8 }} />}
          <span>{p.cardPhotoId ? '직접 고른 사진' : '자동'}</span>
          <button type="button" className="btn ghost" onClick={() => setPickCard(!pickCard)}>사진 고르기</button>
          <label className="btn ghost file">카드 이미지 올리기
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const r = new FileReader();
              // Saved as a hidden-from-gallery picture ('blog' category keeps it out of the gallery's activity photos).
              r.onload = () => run(() => call<Photo>('savePhoto', { dataUrl: String(r.result), caption: { ko: '', zh: '' }, categories: ['blog'], public: true, order: 95 })).then((ph) => { if (ph) { setCardUploads((x) => [...x, ph]); setP((cur) => ({ ...cur, cardPhotoId: ph.id })); } });
              r.readAsDataURL(f);
              e.target.value = '';
            }} />
          </label>
          {p.cardPhotoId && <button type="button" className="btn ghost" onClick={() => setP({ ...p, cardPhotoId: undefined })}>자동으로</button>}
        </div>
        {pickCard && (
          <div className="blk-picker">
            {photos.filter((x) => x.src && x.public).map((x) => (
              <button type="button" key={x.id} title={x.caption.ko} onClick={() => { setP({ ...p, cardPhotoId: x.id }); setPickCard(false); }}>
                <img src={photoSrc(x.src!)} alt={x.caption.ko} loading="lazy" />
              </button>
            ))}
          </div>
        )}
      </fieldset>
      <L10nInput label="대상" value={p.target} onChange={set('target')} />
      <div className="period-row">
        <PeriodBox title="운영 기간" alwaysLabel="상시 운영" always={p.runAlways} start={p.runStart} end={p.runEnd} onChange={(al, s, e) => setP({ ...p, runAlways: al, runStart: s, runEnd: e })} />
        <PeriodBox title="모집 기간 (‘모집 중’일 때)" alwaysLabel="상시 모집" always={p.recruitAlways} start={p.recruitStart} end={p.recruitEnd} onChange={(al, s, e) => setP({ ...p, recruitAlways: al, recruitStart: s, recruitEnd: e })} />
      </div>
      <p className="muted small">모집 기간을 정하면 시작일 전에는 ‘모집 예정’, 마감일이 지나면 ‘모집 마감’으로 자동으로 바뀌고 신청이 막혀요. 운영 기간 마지막 날이 지나면 ‘운영 종료’로 보여요. 상태를 따로 바꿀 필요가 없어요.</p>
      <L10nInput label="일정 (요일·시간 등)" value={p.schedule} onChange={set('schedule')} />
      <L10nInput label="장소 (온라인 접속 비밀번호는 적지 마세요)" value={p.place} onChange={set('place')} />
      <L10nInput label="비용" value={p.cost} onChange={set('cost')} />
      <L10nInput label="신청 방법" value={p.howToApply} onChange={set('howToApply')} area />
      <fieldset className="l10n">
        <legend>가족 단위 신청·참가비</legend>
        <label className="check"><input type="checkbox" checked={!!p.groupApply} onChange={(e) => setP({ ...p, groupApply: e.target.checked })} /> 가족 단위로 신청받기 (신청할 때 어른·아이 인원 수를 적게 해요)</label>
        <div className="form two">
          <label className="field"><span className="field-l">1인 참가비 (원, 무료면 비워 두기)</span><input type="number" min={0} value={p.feePerPerson ?? ''} onChange={(e) => setP({ ...p, feePerPerson: e.target.value ? Number(e.target.value) : undefined })} /></label>
          <label className="field"><span className="field-l">정원 (명, 가족 단위면 어른+아이 모두 셈. 넘으면 대기자로 받아요)</span><input type="number" min={0} value={p.capacity ?? ''} onChange={(e) => setP({ ...p, capacity: e.target.value ? Number(e.target.value) : undefined })} /></label>
        </div>
        <L10nInput label="신청서 맨 위 안내 (예: 버스 탑승 시간, 참가비에 포함되지 않는 것. 비우면 안 보여요)" value={p.applyNote ?? { ko: '', zh: '' }} onChange={set('applyNote')} area />
        <L10nInput label="오시는 방법 선택지 (한 줄에 하나, 한국어·중국어 줄 순서를 같게. 예: 안산역 2번 출구 탑승 / 자차로 직접 이동. 비우면 묻지 않아요)" value={p.rideOptions ?? { ko: '', zh: '' }} onChange={set('rideOptions')} area />
        {p.groupApply && (
          <>
            <label className="check"><input type="checkbox" checked={!!p.peopleInfo} onChange={(e) => setP({ ...p, peopleInfo: e.target.checked })} /> 참가자마다 신분증상 이름·생년월일·성별·주민/외국인등록번호 받기 (캠프 시설 명단·여행자보험용)</label>
            {p.peopleInfo && (
              <>
                <L10nInput label="참가자 명단을 받는 곳 (동의서에 보여요. 예: 국립춘천숲체원, ○○화재 여행자보험)" value={p.peopleRecipients ?? { ko: '', zh: '' }} onChange={set('peopleRecipients')} />
                <p className="muted small">등록번호는 암호화해서 저장하고 최고 관리자만 볼 수 있어요. ‘운영 기간’ 끝나는 날에서 7일이 지나면 자동으로 지워져요. {!p.runEnd && <b className="no-photo">운영 끝나는 날을 정해 두어야 자동 삭제가 돼요.</b>}</p>
              </>
            )}
          </>
        )}
      </fieldset>
      <L10nInput label="입금 안내 (은행·계좌번호·예금주 등. 계좌번호 옆에 복사 버튼이 붙어요)" value={p.payInfo ?? { ko: '', zh: '' }} onChange={set('payInfo')} area />
      <label className="check"><input type="checkbox" checked={!!p.payPublic} onChange={(e) => setP({ ...p, payPublic: e.target.checked })} /> 입금 계좌를 신청서 작성 화면에도 보여 주기 (끄면 신청을 마친 사람에게만 보여요)</label>
      <L10nInput label="신청자에게만 보이는 참여 정보 (Zoom 회의번호·비밀번호 등)" value={p.accessInfo ?? { ko: '', zh: '' }} onChange={set('accessInfo')} area />
      <p className="muted small">이 내용은 공개 화면에 나오지 않아요. 신청한 회원(대기 중·승인)의 마이페이지와 신청 완료 화면에만 보여요.</p>
      <fieldset className="l10n">
        <legend>위챗 단톡방 QR</legend>
        <p className="muted small">로그인한 회원의 신청 화면, 신청 완료 화면, 마이페이지에만 보여요(공개 페이지에는 안 나와요). 위챗 단톡방 QR은 7일이 지나면 만료되고, 200명이 넘는 방은 QR로 들어올 수 없어요. 일주일마다 새 QR로 바꾸거나, 담당자 개인 위챗 QR(만료 없음)을 올려 초대하는 방법도 있어요.</p>
        {qrShown && <img src={qrShown} alt="위챗 QR" style={{ width: 160, height: 160, objectFit: 'contain', background: '#fff', borderRadius: 10 }} />}
        {qrDays !== null && qrShown && <p className={`small ${qrDays >= 7 ? 'error-text' : 'muted'}`}>{qrDays >= 7 ? `올린 지 ${qrDays}일 지났어요. 단톡방 QR이면 이미 만료됐을 수 있으니 새 QR로 바꿔 주세요.` : `올린 지 ${qrDays}일 됐어요.`}</p>}
        <div className="row">
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const r = new FileReader();
            r.onload = () => { setQrData(String(r.result)); setQrRemove(false); };
            r.readAsDataURL(f);
          }} />
          {qrShown && <button type="button" className="btn ghost danger" onClick={() => { setQrData(null); setQrRemove(true); }}>QR 빼기</button>}
        </div>
      </fieldset>
      <L10nInput label="신청 버튼 문구 (비우면 ‘신청하기’)" value={p.applyLabel ?? blank()} onChange={set('applyLabel')} />
      <fieldset className="l10n">
        <legend>반 (선택)</legend>
        {p.tracks.map((tr, i) => (
          <div key={i} className="track-edit">
            <input placeholder="반 ID (영문)" value={tr.id} onChange={(e) => set('tracks')(p.tracks.map((x, j) => (j === i ? { ...x, id: e.target.value } : x)))} />
            <input placeholder="반 이름" value={tr.name.ko} onChange={(e) => set('tracks')(p.tracks.map((x, j) => (j === i ? { ...x, name: { ...x.name, ko: e.target.value } } : x)))} />
            <input lang="zh-Hans" placeholder="班级名称" value={tr.name.zh} onChange={(e) => set('tracks')(p.tracks.map((x, j) => (j === i ? { ...x, name: { ...x.name, zh: e.target.value } } : x)))} />
            <input placeholder="일정 (한국어)" value={tr.schedule.ko} onChange={(e) => set('tracks')(p.tracks.map((x, j) => (j === i ? { ...x, schedule: { ...x.schedule, ko: e.target.value } } : x)))} />
            <input lang="zh-Hans" placeholder="日程（中文）" value={tr.schedule.zh} onChange={(e) => set('tracks')(p.tracks.map((x, j) => (j === i ? { ...x, schedule: { ...x.schedule, zh: e.target.value } } : x)))} />
            <input type="date" value={tr.startDate ?? ''} onChange={(e) => set('tracks')(p.tracks.map((x, j) => (j === i ? { ...x, startDate: e.target.value } : x)))} />
            <button className="btn ghost danger" onClick={() => set('tracks')(p.tracks.filter((_, j) => j !== i))}>반 삭제</button>
          </div>
        ))}
        <button className="btn ghost" onClick={() => set('tracks')([...p.tracks, { id: `t${p.tracks.length + 1}`, name: blank(), schedule: blank() }])}>반 추가</button>
      </fieldset>
      <label className="check"><input type="checkbox" checked={p.guardianRequired} onChange={(e) => set('guardianRequired')(e.target.checked)} /><span>어린이 프로그램 (보호자가 자녀로 신청)</span></label>
      {p.guardianRequired && (
        <div className="row">
          <label className="field"><span className="field-l">최소 나이</span><input type="number" value={p.minAge ?? ''} onChange={(e) => set('minAge')(Number(e.target.value) || undefined)} /></label>
          <label className="field"><span className="field-l">최대 나이</span><input type="number" value={p.maxAge ?? ''} onChange={(e) => set('maxAge')(Number(e.target.value) || undefined)} /></label>
        </div>
      )}
      <Alert kind="error">{error}</Alert>
      <label className="check"><input type="checkbox" checked={announce} disabled={p.status === 'hidden'} onChange={(e) => setAnnounce(e.target.checked)} /><span>저장하면서 회원들에게 알림 보내기 <small className="muted">(새 프로그램이나 모집 시작을 알릴 때)</small></span></label>
      <div className="row"><button className="btn" disabled={busy} onClick={save}>저장</button><button className="btn ghost" onClick={onDone}>취소</button></div>
    </div>
  );
}

interface RosterApp { id: string; participantName: string; photoOk?: boolean; trackIds: string[]; status: string; certificateId?: string; participant: { kind: string } }

function Roster({ programId, part, onChanged }: { programId: string; part: 'attendance' | 'completion'; onChanged?(): void }) {
  const { path } = useApp();
  const { data, reload: load } = useLoad<{ program: Program; sessions: ClassSession[]; applications: RosterApp[]; attendance: Attendance[]; certificates: Certificate[] }>('programRoster', { programId }, [programId]);
  const reload = () => { load(); onChanged?.(); };
  const [form, setForm] = useState({ date: '', trackId: '', title: '' });
  const [period, setPeriod] = useState('');
  const { run, busy, error } = useAction();
  if (!data) return <p>불러오는 중…</p>;
  const { program: p, sessions, applications, attendance, certificates } = data;
  const isPresent = (s: string, a: string) => attendance.some((x) => x.sessionId === s && x.applicationId === a && x.present);
  const inSession = (s: ClassSession, a: RosterApp) => !s.trackId || a.trackIds.includes(s.trackId);
  const trackName = (id?: string) => p.tracks.find((t) => t.id === id)?.name.ko ?? '';
  const defaultPeriod = sessions.length ? `${sessions[0].date.replace(/-/g, '.')} ~ ${sessions[sessions.length - 1].date.replace(/-/g, '.')}` : '';
  return (
    <div>
      <h2 className="h3">{p.title.ko} · {part === 'attendance' ? '회차·출석' : '수료·수료증'}</h2>
      {part === 'attendance' && (<>
      <div className="row wrap">
        <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} aria-label="날짜" />
        {p.tracks.length > 0 && (
          <select value={form.trackId} onChange={(e) => setForm({ ...form, trackId: e.target.value })} aria-label="반">
            <option value="">전체</option>
            {p.tracks.map((t) => <option key={t.id} value={t.id}>{t.name.ko}</option>)}
          </select>
        )}
        <input placeholder="회차 메모 (선택)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <button className="btn" disabled={busy || !form.date} onClick={() => run(() => call('addSession', { programId: p.id, ...form })).then((r) => { if (r) { setForm({ ...form, date: '', title: '' }); reload(); } })}>회차 추가</button>
      </div>
      <Alert kind="error">{error}</Alert>
      {applications.some((a) => !a.photoOk) && <p className="muted small"><span className="no-photo">사진 X</span> 표시된 사람은 사진 게시에 동의하지 않았어요. 홈페이지·SNS에 사진을 올릴 때 빼거나 얼굴을 가려 주세요.</p>}
      {applications.length === 0 ? <Empty>승인된 참여자가 없어요. 신청 관리에서 먼저 승인해 주세요.</Empty> : sessions.length === 0 ? <Empty>회차를 추가하면 출석을 체크할 수 있어요.</Empty> : (
        <div className="scroll">
          <table className="att">
            <thead>
              <tr>
                <th>참여자</th>
                {sessions.map((s) => (
                  <th key={s.id}>
                    {s.date.slice(5).replace('-', '/')}{s.trackId && <small>{trackName(s.trackId)}</small>}
                    <button className="x" title="회차 삭제" aria-label="회차 삭제" onClick={() => run(() => call('deleteSession', { id: s.id })).then(reload)}>×</button>
                  </th>
                ))}
                <th>출석</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((a) => (
                <tr key={a.id}>
                  <th scope="row">{a.participantName}{a.participant.kind === 'child' && <small>자녀</small>}{!a.photoOk && <small className="no-photo" title="사진 게시에 동의하지 않았어요. 이 사람이 나온 사진은 올리지 말거나 얼굴을 가려 주세요.">사진 X</small>}</th>
                  {sessions.map((s) => (
                    <td key={s.id}>
                      {inSession(s, a) ? (
                        <input type="checkbox" aria-label={`${a.participantName} ${s.date} 출석`} checked={isPresent(s.id, a.id)} onChange={(e) => run(() => call('setAttendance', { sessionId: s.id, applicationId: a.id, present: e.target.checked })).then(reload)} />
                      ) : <span className="muted">–</span>}
                    </td>
                  ))}
                  <td className="num">{sessions.filter((s) => isPresent(s.id, a.id)).length}/{sessions.filter((s) => inSession(s, a)).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </>)}
      {part === 'completion' && applications.length === 0 && <Empty>승인된 참여자가 없어요. 신청 관리에서 먼저 승인해 주세요.</Empty>}
      {part === 'completion' && applications.length > 0 && (
        <section className="panel">
          <h3 className="h4">수료 처리·수료증 발급</h3>
          <Alert kind="error">{error}</Alert>
          <label className="field"><span className="field-l">수료증에 적을 교육 기간</span><input placeholder={defaultPeriod || '예: 2026.12.15 ~ 2027.02.23'} value={period} onChange={(e) => setPeriod(e.target.value)} /></label>
          <ul className="plain">
            {applications.map((a) => (
              <li key={a.id} className="row between">
                <span>{a.participantName} {a.status === 'completed' && <b className="badge st-completed">수료</b>} {sessions.length > 0 && <small className="muted">출석 {sessions.filter((s) => isPresent(s.id, a.id)).length}/{sessions.filter((s) => inSession(s, a)).length}</small>}</span>
                {a.certificateId ? (
                  <CertTools cert={certificates.find((c) => c.id === a.certificateId)} id={a.certificateId} onDone={reload} />
                ) : (
                  <button className="btn ghost" disabled={busy} onClick={() => run(() => call('issueCertificate', { applicationId: a.id, period: period || defaultPeriod })).then(reload)}>수료 처리·발급</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** View, edit or cancel one issued certificate (cancel = undo a completion done by mistake). */
export function CertTools({ cert, id, onDone }: { cert?: Certificate; id: string; onDone(): void }) {
  const { path } = useApp();
  const { run, busy, error } = useAction();
  const [edit, setEdit] = useState<{ participantName: string; period: string; issuedAt: string } | null>(null);
  if (edit) {
    return (
      <div className="cert-edit">
        <label className="field"><span className="field-l">수료증에 적힌 이름</span><input value={edit.participantName} onChange={(e) => setEdit({ ...edit, participantName: e.target.value })} /></label>
        <label className="field"><span className="field-l">교육 기간</span><input value={edit.period} placeholder="예: 2026.12.15 ~ 2027.02.23" onChange={(e) => setEdit({ ...edit, period: e.target.value })} /></label>
        <label className="field"><span className="field-l">발급일</span><input type="date" value={edit.issuedAt} onChange={(e) => setEdit({ ...edit, issuedAt: e.target.value })} /></label>
        <Alert kind="error">{error}</Alert>
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => run(() => call('updateCertificate', { id, ...edit })).then((r) => { if (r) { setEdit(null); onDone(); } })}>저장</button>
          <button className="btn ghost" disabled={busy} onClick={() => setEdit(null)}>닫기</button>
        </div>
      </div>
    );
  }
  return (
    <span className="row wrap">
      <Link className="btn ghost" to={path(`/certificate/${id}`)}>수료증 보기·인쇄</Link>
      {cert && <button className="btn ghost" disabled={busy} onClick={() => setEdit({ participantName: cert.participantName, period: cert.period, issuedAt: cert.issuedAt })}>수정</button>}
      <button className="btn ghost danger" disabled={busy} onClick={() => confirm(`${cert ? `${cert.participantName}님의 ` : ''}수료증 발급을 취소할까요? 수료증이 지워지고 상태가 ‘승인’으로 돌아가요. 회원에게는 취소 알림이 가요.`) && run(() => call('cancelCertificate', { id })).then((r) => r && onDone())}>발급 취소</button>
      <Alert kind="error">{error}</Alert>
    </span>
  );
}

/** 표시 안 함, 상시, or a date range (start and end may each be left empty). */
function PeriodBox({ title, alwaysLabel, always, start, end, onChange }: { title: string; alwaysLabel: string; always?: boolean; start?: string; end?: string; onChange(always?: boolean, start?: string, end?: string): void }) {
  const [mode, setMode] = useState<'none' | 'always' | 'dated'>(start || end ? 'dated' : always ? 'always' : 'none');
  const pickMode = (m: typeof mode) => { setMode(m); if (m !== 'dated') onChange(m === 'always' || undefined, undefined, undefined); else onChange(undefined, start, end); };
  return (
    <fieldset className="period-box">
      <legend className="field-l">{title}</legend>
      <label className="check"><input type="radio" checked={mode === 'none'} onChange={() => pickMode('none')} /><span>정하지 않음 (표시 안 함)</span></label>
      <label className="check"><input type="radio" checked={mode === 'always'} onChange={() => pickMode('always')} /><span>{alwaysLabel}</span></label>
      <label className="check"><input type="radio" checked={mode === 'dated'} onChange={() => pickMode('dated')} /><span>기간 정하기</span></label>
      {mode === 'dated' && (
        <div className="row">
          <input type="date" aria-label={`${title} 시작일`} value={start ?? ''} onChange={(e) => onChange(undefined, e.target.value || undefined, end)} />
          <span>~</span>
          <input type="date" aria-label={`${title} 마지막 날`} value={end ?? ''} onChange={(e) => onChange(undefined, start, e.target.value || undefined)} />
        </div>
      )}
    </fieldset>
  );
}
