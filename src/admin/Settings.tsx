import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Certificate, Settings } from '../../shared/types';
import { useApp } from '../App';
import { call } from '../api';
import { Alert, Empty, useAction, useLoad } from '../components/ui';
import { fmtDate } from '../i18n';
import { CertTools, L10nInput } from './Programs';

export function AdminSettings() {
  const { refreshSite } = useApp();
  const { data } = useLoad<Settings>('adminSettings');
  const [s, setS] = useState<(Settings & { sealDataUrl?: string; removeSeal?: boolean }) | null>(null);
  const [ok, setOk] = useState('');
  const { run, busy, error } = useAction();
  useEffect(() => { if (data) setS(data); }, [data]);
  if (!s) return <p>불러오는 중…</p>;
  const save = async () => {
    setOk('');
    const r = await run(() => call<Settings>('updateSettings', s));
    if (r) { setS(r); setOk('저장했어요. 비어 있는 항목은 홈페이지에 보이지 않아요.'); refreshSite(); }
  };
  return (
    <div className="editor">
      <p className="muted">확인된 위치: {s.location.ko}. 정확한 주소·전화·이메일·고유번호·운영시간·지도·SNS는 입력한 것만 ‘오시는 길’과 하단에 보여요. 대표자 이름(아래 수료증 칸)도 하단에 보여요.</p>
      <L10nInput label="정확한 주소" value={s.address} onChange={(v) => setS({ ...s, address: v })} />
      <div className="form two">
        <label className="field"><span className="field-l">전화번호</span><input value={s.phone} onChange={(e) => setS({ ...s, phone: e.target.value })} /></label>
        <label className="field"><span className="field-l">이메일</span><input type="email" value={s.email} onChange={(e) => setS({ ...s, email: e.target.value })} /></label>
        <label className="field"><span className="field-l">고유번호 (하단에 표시)</span><input value={s.regNo ?? ''} placeholder="000-00-00000" onChange={(e) => setS({ ...s, regNo: e.target.value })} /></label>
        <label className="field"><span className="field-l">지도 링크 (https://…)</span><input value={s.mapUrl} onChange={(e) => setS({ ...s, mapUrl: e.target.value })} /></label>
      </div>
      <L10nInput label="운영시간" value={s.hours} onChange={(v) => setS({ ...s, hours: v })} area />
      <fieldset className="l10n">
        <legend>공식 SNS</legend>
        {s.sns.map((x, i) => (
          <div key={i} className="row">
            <input placeholder="이름 (예: 샤오홍슈)" value={x.label} onChange={(e) => setS({ ...s, sns: s.sns.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)) })} />
            <input placeholder="https://…" value={x.url} onChange={(e) => setS({ ...s, sns: s.sns.map((y, j) => (j === i ? { ...y, url: e.target.value } : y)) })} />
            <button className="btn ghost danger" onClick={() => setS({ ...s, sns: s.sns.filter((_, j) => j !== i) })}>삭제</button>
          </div>
        ))}
        <button className="btn ghost" onClick={() => setS({ ...s, sns: [...s.sns, { label: '', url: '' }] })}>SNS 추가</button>
      </fieldset>
      <L10nInput label="사랑의 후원 계좌 안내 (후원 페이지에 보여요. 계좌번호 옆에 복사 버튼이 붙어요)" value={s.donateInfo ?? { ko: '', zh: '' }} onChange={(v) => setS({ ...s, donateInfo: v })} area />
      <L10nInput label="인사말" value={s.greeting} onChange={(v) => setS({ ...s, greeting: v })} area />
      <fieldset className="l10n">
        <legend>검색 등록 (구글·네이버)</legend>
        <p className="muted small">Google Search Console과 네이버 서치어드바이저에서 ‘HTML 태그’로 소유 확인을 고르면 나오는 &lt;meta …&gt; 태그를 통째로 붙여 넣고 저장하세요. 저장 뒤 그 사이트에서 ‘확인’을 누르면 돼요.</p>
        <label className="field"><span className="field-l">구글 확인 태그</span><input value={s.googleVerify ?? ''} placeholder='<meta name="google-site-verification" content="…" />' onChange={(e) => setS({ ...s, googleVerify: e.target.value })} /></label>
        <label className="field"><span className="field-l">네이버 확인 태그 (여러 개면 한 칸 띄우고 이어서 붙여넣기)</span><input value={s.naverVerify ?? ''} placeholder='<meta name="naver-site-verification" content="…" />' onChange={(e) => setS({ ...s, naverVerify: e.target.value })} /></label>
      </fieldset>
      <label className="field"><span className="field-l">네이버 블로그 아이디 (비우면 연동 끔)</span><input value={s.blogId ?? ''} placeholder="happy_multiculture" onChange={(e) => setS({ ...s, blogId: e.target.value.trim() })} /></label>
      <L10nInput label="센터가 걸어온 길 (센터 소개)" value={s.story ?? { ko: '', zh: '' }} onChange={(v) => setS({ ...s, story: v })} area />
      <fieldset className="l10n">
        <legend>수료증</legend>
        <L10nInput label="대표자 직함" value={s.directorTitle} onChange={(v) => setS({ ...s, directorTitle: v })} />
        <label className="field"><span className="field-l">대표자 이름 (비우면 수료증에 빈칸)</span><input value={s.directorName} onChange={(e) => setS({ ...s, directorName: e.target.value })} /></label>
        <div className="row">
          {(s.sealDataUrl || (s.sealImage && !s.removeSeal)) ? <img className="seal-prev" src={s.sealDataUrl || s.sealImage} alt="직인" /> : <span className="seal-blank">(직인 없음)</span>}
          <label className="btn ghost file">직인 이미지 올리기
            <input type="file" accept="image/png,image/jpeg" onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const r = new FileReader();
              r.onload = () => setS({ ...s, sealDataUrl: String(r.result), removeSeal: false });
              r.readAsDataURL(f);
            }} />
          </label>
          {(s.sealImage || s.sealDataUrl) && <button className="btn ghost danger" onClick={() => setS({ ...s, sealDataUrl: undefined, removeSeal: true })}>직인 지우기</button>}
        </div>
      </fieldset>
      <Alert kind="error">{error}</Alert>
      <Alert kind="ok">{ok}</Alert>
      <button className="btn" disabled={busy} onClick={save}>저장</button>
    </div>
  );
}

export function AdminCertificates({ onChanged }: { onChanged?(): void } = {}) {
  const { path } = useApp();
  const { data, reload: load } = useLoad<Certificate[]>('adminCertificates');
  const reload = () => { load(); onChanged?.(); };
  if (!data) return <p>불러오는 중…</p>;
  if (!data.length) return <Empty>발급한 수료증이 없어요. 위에서 프로그램을 골라 수료 처리하면 발급돼요.</Empty>;
  return (
    <table className="list stack">
      <thead><tr><th>번호</th><th>이름</th><th>과정</th><th>발급일</th><th></th></tr></thead>
      <tbody>
        {data.map((c) => (
          <tr key={c.id}>
            <td>{c.number}</td><td>{c.participantName}</td><td>{c.programTitle.ko}</td><td>{fmtDate(c.issuedAt)}</td>
            <td><CertTools cert={c} id={c.id} onDone={reload} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

