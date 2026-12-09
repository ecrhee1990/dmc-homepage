import { useMemo, useState } from 'react';
import type { Accounting, AcctBank, AcctFile, AcctPurchase } from '../../shared/types';
import { call, IS_ARTIFACT } from '../api';
import { Alert, Empty, useAction, useLoad } from '../components/ui';
import { fmtDate } from '../i18n';

// 회계 (최고관리자만). Replaces the separate accounting site: personal prepayments and how they are
// claimed and paid back, the center bank account, monthly totals, checks and a change log.

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`;
const paid = (p: AcctPurchase) => p.payments.reduce((n, x) => n + x.amount, 0);
const left = (p: AcctPurchase) => Math.max(0, p.amount - paid(p));
const CLAIM: Record<AcctPurchase['claimState'], string> = { unclaimed: '미청구', claimed: '청구함', unknown: '청구 여부 확인 필요' };
const fileHref = (f: AcctFile) => (f.url.startsWith('private:') ? `/api/private/${f.url.slice(8)}` : f.url);

function statusOf(p: AcctPurchase) {
  if (left(p) === 0) return { label: '상환 완료', cls: 'st-approved' };
  if (paid(p) > 0) return { label: '일부 상환', cls: 'st-waitlist' };
  if (p.claimState === 'claimed') return { label: '입금 대기', cls: 'st-pending' };
  if (p.claimState === 'unknown') return { label: '확인 필요', cls: 'st-rejected' };
  return { label: '미청구', cls: 'st-pending' };
}

const TABS = [
  ['overview', '한눈에'],
  ['purchases', '개인 선결제'],
  ['bank', '센터 입출금'],
  ['monthly', '월별 보고서'],
  ['checks', '확인사항·기초잔액'],
  ['log', '변경 기록'],
  ['io', '가져오기·내보내기'],
] as const;
type Tab = (typeof TABS)[number][0];

export default function AdminAccounting() {
  const { data, reload, error } = useLoad<Accounting>('acctGet');
  const [tab, setTab] = useState<Tab>('overview');
  const [editP, setEditP] = useState<Partial<AcctPurchase> | null>(null);
  const [editB, setEditB] = useState<Partial<AcctBank> | null>(null);
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!data) return <p>불러오는 중…</p>;
  const done = () => { setEditP(null); setEditB(null); reload(); };
  const newP = () => setEditP({ date: today(), claimState: 'unclaimed', payments: [], attachments: [], method: '개인카드' });
  const newB = () => setEditB({ date: today(), type: '출금', method: '센터 계좌' });
  if (editP) return <PurchaseEditor A={data} p={editP} onClose={() => setEditP(null)} onSaved={done} />;
  if (editB) return <BankEditor A={data} b={editB} onClose={() => setEditB(null)} onSaved={done} />;
  return (
    <div className="acct-ws">
      <nav className="scroll chips" aria-label="회계 메뉴">
        {TABS.map(([k, label]) => (
          <button key={k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>
      {tab === 'overview' && <Overview A={data} onNewP={newP} onNewB={newB} onOpenP={setEditP} onGo={setTab} />}
      {tab === 'purchases' && <Purchases A={data} onNew={newP} onOpen={setEditP} />}
      {tab === 'bank' && <Bank A={data} onNew={newB} onOpen={setEditB} />}
      {tab === 'monthly' && <Monthly A={data} />}
      {tab === 'checks' && <Checks A={data} onSaved={reload} />}
      {tab === 'log' && <Log A={data} />}
      {tab === 'io' && <ImportExport A={data} onDone={reload} />}
    </div>
  );
}

function totals(A: Accounting) {
  const owed = A.purchases.reduce((n, p) => n + left(p), 0);
  const by = (s: AcctPurchase['claimState']) => A.purchases.filter((p) => p.claimState === s && paid(p) === 0).reduce((n, p) => n + left(p), 0);
  const income = A.bank.filter((b) => b.type === '입금').reduce((n, b) => n + b.amount, 0);
  const outflow = A.bank.filter((b) => b.type === '출금').reduce((n, b) => n + b.amount, 0);
  const sinceOpening = A.opening ? A.bank.filter((b) => b.date >= A.opening!.date) : [];
  const balance = A.opening
    ? A.opening.amount + sinceOpening.reduce((n, b) => n + (b.type === '입금' ? b.amount : -b.amount), 0)
    : undefined;
  return { owed, unclaimed: by('unclaimed'), waiting: owed - by('unclaimed') - by('unknown'), unknown: by('unknown'), income, outflow, balance };
}

function Overview({ A, onNewP, onNewB, onOpenP, onGo }: { A: Accounting; onNewP(): void; onNewB(): void; onOpenP(p: AcctPurchase): void; onGo(t: Tab): void }) {
  const t = totals(A);
  const open = A.purchases.filter((p) => left(p) > 0).sort((a, b) => a.date.localeCompare(b.date));
  return (
    <>
      <div className="row">
        <button className="btn" onClick={onNewP}>+ 구매 기록하기</button>
        <button className="btn ghost" onClick={onNewB}>+ 통장 입출금 기록</button>
      </div>
      {!A.purchases.length && !A.bank.length && (
        <Alert>아직 회계 자료가 없어요. ‘가져오기·내보내기’에서 이전 회계 사이트 자료를 한 번에 가져올 수 있어요.</Alert>
      )}
      <h2 className="h4">개인 선결제</h2>
      <div className="stats">
        <Stat label="돌려받을 총금액" value={won(t.owed)} hint="개인 선결제 중 아직 상환되지 않은 금액" strong />
        <Stat label="아직 청구하지 않은 금액" value={won(t.unclaimed)} />
        <Stat label="청구 후 입금 대기" value={won(t.waiting)} />
        <Stat label="청구 여부 확인 필요" value={won(t.unknown)} />
      </div>
      <h2 className="h4">센터 통장</h2>
      <div className="stats">
        <Stat label="누적 입금" value={won(t.income)} />
        <Stat label="누적 출금" value={won(t.outflow)} />
        <Stat label="계산된 잔액" value={t.balance === undefined ? '기초잔액 미설정' : won(t.balance)} hint={A.opening ? `${fmtDate(A.opening.date)} 기초잔액 기준` : '확인사항·기초잔액에서 설정'} />
      </div>
      <div className="sec-head">
        <h2 className="h4">아직 돌려받지 못한 구매 ({open.length})</h2>
        <button className="linklike" onClick={() => onGo('purchases')}>전체 보기 →</button>
      </div>
      {open.length ? <PurchaseList list={open.slice(0, 8)} onOpen={onOpenP} /> : <Empty>미상환 내역이 없어요.</Empty>}
      {A.notes.length > 0 && (
        <p className="muted small">확인할 사항이 {A.notes.length}개 있어요. <button className="linklike" onClick={() => onGo('checks')}>확인사항 보기 →</button></p>
      )}
    </>
  );
}

function Stat({ label, value, hint, strong }: { label: string; value: string; hint?: string; strong?: boolean }) {
  return (
    <div className={`stat ${strong ? 'strong' : ''}`}>
      <span className="stat-l">{label}</span>
      <b className="stat-v">{value}</b>
      {hint && <span className="stat-h">{hint}</span>}
    </div>
  );
}

function PurchaseList({ list, onOpen }: { list: AcctPurchase[]; onOpen(p: AcctPurchase): void }) {
  return (
    <ul className="admin-list acct-list">
      {list.map((p) => {
        const s = statusOf(p);
        return (
          <li key={p.id} className="admin-item">
            <button className="acct-row" onClick={() => onOpen(p)}>
              <span className="acct-main"><b>{p.description}</b><small className="muted">{fmtDate(p.date)} · {p.project || '사업 미지정'} · {p.payer || p.method}{p.attachments.length ? ` · 영수증 ${p.attachments.length}` : ''}</small></span>
              <span className="acct-amt">{won(p.amount)}{left(p) > 0 && left(p) !== p.amount && <small>남은 {won(left(p))}</small>}</span>
              <span className={`badge ${s.cls}`}>{s.label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Purchases({ A, onNew, onOpen }: { A: Accounting; onNew(): void; onOpen(p: AcctPurchase): void }) {
  const [q, setQ] = useState('');
  const [f, setF] = useState<'all' | 'open' | 'done'>('open');
  const list = A.purchases
    .filter((p) => (f === 'all' ? true : f === 'open' ? left(p) > 0 : left(p) === 0))
    .filter((p) => !q || `${p.description} ${p.project} ${p.payer} ${p.category}`.includes(q))
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <div className="row between">
        <input className="grow" placeholder="구매 내용, 사업명, 결제자 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn" onClick={onNew}>+ 구매 기록하기</button>
      </div>
      <nav className="scroll chips">
        {([['open', '미상환'], ['done', '상환 완료'], ['all', '전체']] as const).map(([k, l]) => (
          <button key={k} className={`chip ${f === k ? 'on' : ''}`} onClick={() => setF(k)}>{l}</button>
        ))}
      </nav>
      {list.length ? <PurchaseList list={list} onOpen={onOpen} /> : <Empty>해당하는 내역이 없어요.</Empty>}
    </>
  );
}

function Bank({ A, onNew, onOpen }: { A: Accounting; onNew(): void; onOpen(b: AcctBank): void }) {
  const [q, setQ] = useState('');
  const [month, setMonth] = useState('');
  const months = [...new Set(A.bank.map((b) => b.date.slice(0, 7)))].sort().reverse();
  const list = A.bank
    .filter((b) => !month || b.date.startsWith(month))
    .filter((b) => !q || `${b.description} ${b.category} ${b.project} ${b.note}`.includes(q))
    .sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? '')));
  const sum = (t: string) => list.filter((b) => b.type === t).reduce((n, b) => n + b.amount, 0);
  return (
    <>
      <div className="row between">
        <input className="grow" placeholder="내용 또는 회계항목 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="월">
          <option value="">전체 기간</option>
          {months.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <button className="btn" onClick={onNew}>+ 입출금 기록</button>
      </div>
      <p className="muted small">{list.length}건 · 입금 {won(sum('입금'))} · 출금 {won(sum('출금'))}</p>
      {!list.length ? <Empty>해당하는 내역이 없어요.</Empty> : (
        <ul className="admin-list acct-list">
          {list.map((b) => (
            <li key={b.id} className="admin-item">
              <button className="acct-row" onClick={() => onOpen(b)}>
                <span className="acct-main"><b>{b.description}</b><small className="muted">{fmtDate(b.date)}{b.time ? ` ${b.time.slice(0, 5)}` : ''} · {b.category || '항목 미지정'} · {b.project || '사업 미지정'}</small>{b.review && <small className="acct-review">확인 필요: {b.review}</small>}</span>
                <span className={`acct-amt ${b.type === '입금' ? 'in' : 'out'}`}>{b.type === '입금' ? '+' : '−'}{won(b.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Monthly({ A }: { A: Accounting }) {
  const rows = useMemo(() => {
    const ms = [...new Set([...A.bank.map((b) => b.date.slice(0, 7)), ...A.purchases.map((p) => p.period)])].filter(Boolean).sort().reverse();
    return ms.map((m) => ({
      m,
      income: A.bank.filter((b) => b.date.startsWith(m) && b.type === '입금').reduce((n, b) => n + b.amount, 0),
      outflow: A.bank.filter((b) => b.date.startsWith(m) && b.type === '출금').reduce((n, b) => n + b.amount, 0),
      prepaid: A.purchases.filter((p) => p.period === m).reduce((n, p) => n + p.amount, 0),
      owed: A.purchases.filter((p) => p.period === m).reduce((n, p) => n + left(p), 0),
    }));
  }, [A]);
  const projects = useMemo(() => {
    const ps = [...new Set(A.purchases.map((p) => p.project || '사업 미지정'))];
    return ps.map((name) => {
      const list = A.purchases.filter((p) => (p.project || '사업 미지정') === name);
      return { name, count: list.length, total: list.reduce((n, p) => n + p.amount, 0), owed: list.reduce((n, p) => n + left(p), 0) };
    }).sort((a, b) => b.total - a.total);
  }, [A]);
  const cats = useMemo(() => {
    const cs = [...new Set(A.bank.filter((b) => b.type === '출금').map((b) => b.category || '항목 미지정'))];
    return cs.map((name) => ({ name, total: A.bank.filter((b) => b.type === '출금' && (b.category || '항목 미지정') === name).reduce((n, b) => n + b.amount, 0) })).sort((a, b) => b.total - a.total);
  }, [A]);
  if (!rows.length) return <Empty>집계할 자료가 없어요.</Empty>;
  return (
    <div className="acct-report">
      <h2 className="h4">월별 집계</h2>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>귀속월</th><th>통장 입금</th><th>통장 출금</th><th>개인 선결제</th><th>현재 미상환</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.m}><td>{r.m}</td><td>{won(r.income)}</td><td>{won(r.outflow)}</td><td>{won(r.prepaid)}</td><td>{won(r.owed)}</td></tr>)}</tbody>
        </table>
      </div>
      <h2 className="h4">사업별 개인 선결제</h2>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>사업</th><th>건수</th><th>결제금액</th><th>미상환</th></tr></thead>
          <tbody>{projects.map((r) => <tr key={r.name}><td>{r.name}</td><td>{r.count}</td><td>{won(r.total)}</td><td>{won(r.owed)}</td></tr>)}</tbody>
        </table>
      </div>
      <h2 className="h4">회계항목별 통장 출금</h2>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>회계항목</th><th>출금 합계</th></tr></thead>
          <tbody>{cats.map((r) => <tr key={r.name}><td>{r.name}</td><td>{won(r.total)}</td></tr>)}</tbody>
        </table>
      </div>
      <button className="btn ghost no-print" onClick={() => window.print()}>인쇄하기</button>
    </div>
  );
}

function Checks({ A, onSaved }: { A: Accounting; onSaved(): void }) {
  const [notes, setNotes] = useState(A.notes.join('\n\n'));
  const [op, setOp] = useState({ date: A.opening?.date ?? '', amount: String(A.opening?.amount ?? ''), note: A.opening?.note ?? '' });
  const { run, busy, error } = useAction();
  const [ok, setOk] = useState('');
  const review = A.bank.filter((b) => b.review);
  return (
    <div className="editor">
      <section className="panel">
        <h2 className="h4">통장 기초잔액</h2>
        <p className="muted small">이 날짜의 통장 잔액을 넣으면, 이후 입출금으로 현재 잔액을 계산해요. 실제 통장 잔액과 꼭 맞춰 보세요.</p>
        <div className="form two">
          <label className="field"><span className="field-l">기준일</span><input type="date" value={op.date} onChange={(e) => setOp({ ...op, date: e.target.value })} /></label>
          <label className="field"><span className="field-l">기초잔액 (원)</span><input inputMode="numeric" value={op.amount} onChange={(e) => setOp({ ...op, amount: e.target.value.replace(/[^\d]/g, '') })} /></label>
        </div>
        <label className="field"><span className="field-l">메모</span><input value={op.note} onChange={(e) => setOp({ ...op, note: e.target.value })} /></label>
        <button className="btn" disabled={busy} onClick={() => run(() => call('acctSaveOpening', op)).then((r) => { if (r) { setOk('기초잔액을 저장했어요.'); onSaved(); } })}>기초잔액 저장</button>
      </section>
      <section className="panel">
        <h2 className="h4">확인사항</h2>
        <p className="muted small">확인이 끝난 내용은 지우고 저장하세요. 빈 줄로 항목을 나눠요.</p>
        <textarea rows={10} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <button className="btn" disabled={busy} onClick={() => run(() => call('acctSaveNotes', { notes: notes.split(/\n\s*\n/) })).then((r) => { if (r) { setOk('확인사항을 저장했어요.'); onSaved(); } })}>확인사항 저장</button>
      </section>
      <Alert kind="ok">{ok}</Alert>
      <Alert kind="error">{error}</Alert>
      {review.length > 0 && (
        <section className="panel">
          <h2 className="h4">확인이 필요한 입출금 ({review.length})</h2>
          <ul className="plain small">{review.map((b) => <li key={b.id}>{fmtDate(b.date)} {b.type} {won(b.amount)} {b.description}: {b.review}</li>)}</ul>
        </section>
      )}
    </div>
  );
}

function Log({ A }: { A: Accounting }) {
  if (!A.audit.length) return <Empty>변경 기록이 없어요.</Empty>;
  return (
    <ul className="admin-list">
      {A.audit.slice(0, 300).map((x) => (
        <li key={x.id} className="admin-item"><small className="muted">{x.at ? new Date(x.at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : ''} · {x.actor}</small><br />{x.detail}</li>
      ))}
    </ul>
  );
}

// ---------- editors ----------
const readFile = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(f); });
const opts = (A: Accounting, key: 'project' | 'category' | 'method' | 'payer') =>
  [...new Set([...A.purchases.map((p) => (p as never)[key] as string), ...(key === 'payer' ? [] : A.bank.map((b) => (b as never)[key] as string))].filter(Boolean))].sort();

function PurchaseEditor({ A, p: init, onClose, onSaved }: { A: Accounting; p: Partial<AcctPurchase>; onClose(): void; onSaved(): void }) {
  type Att = AcctFile | { name: string; dataUrl: string; id?: string };
  const [p, setP] = useState<Omit<Partial<AcctPurchase>, 'attachments'> & { attachments: Att[] }>({ ...init, attachments: init.attachments ?? [] });
  const saved = A.purchases.find((x) => x.id === init.id);
  const [pay, setPay] = useState({ date: today(), amount: saved ? String(left(saved)) : '', fee: '0', addBank: true });
  const { run, busy, error } = useAction();
  const set = (k: keyof AcctPurchase) => (e: { target: { value: string } }) => setP({ ...p, [k]: e.target.value });
  const save = () => run(() => call('acctSavePurchase', { ...p, amount: Number(p.amount) })).then((r) => r && onSaved());
  return (
    <div className="editor">
      <button className="linklike" onClick={onClose}>← 목록</button>
      <h2 className="h3">{init.id ? '개인 선결제 수정' : '구매 기록하기'}</h2>
      <Lists A={A} />
      <div className="form two">
        <label className="field"><span className="field-l">결제일 *</span><input type="date" value={p.date ?? ''} onChange={set('date')} /></label>
        <label className="field"><span className="field-l">귀속월 (비우면 결제월)</span><input type="month" value={p.period ?? ''} onChange={set('period')} /></label>
      </div>
      <label className="field"><span className="field-l">구매 내용 *</span><input value={p.description ?? ''} onChange={set('description')} /></label>
      <div className="form two">
        <label className="field"><span className="field-l">결제금액 (원) *</span><input inputMode="numeric" value={p.amount ?? ''} onChange={(e) => setP({ ...p, amount: e.target.value.replace(/[^\d]/g, '') as never })} /></label>
        <label className="field"><span className="field-l">사업</span><input list="acct-projects" value={p.project ?? ''} onChange={set('project')} /></label>
        <label className="field"><span className="field-l">회계항목</span><input list="acct-cats" value={p.category ?? ''} onChange={set('category')} /></label>
        <label className="field"><span className="field-l">결제자</span><input list="acct-payers" value={p.payer ?? ''} onChange={set('payer')} /></label>
        <label className="field"><span className="field-l">결제수단</span><input list="acct-methods" value={p.method ?? ''} onChange={set('method')} /></label>
        <label className="field"><span className="field-l">청구 상태</span>
          <select value={p.claimState ?? 'unclaimed'} onChange={set('claimState')}>
            {Object.entries(CLAIM).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {p.claimState === 'claimed' && <label className="field"><span className="field-l">청구일</span><input type="date" value={p.claimedDate ?? ''} onChange={set('claimedDate')} /></label>}
      </div>
      <label className="field"><span className="field-l">증빙 설명</span><input value={p.receipt ?? ''} onChange={set('receipt')} /></label>
      <label className="field"><span className="field-l">메모</span><textarea rows={2} value={p.note ?? ''} onChange={set('note')} /></label>
      <fieldset className="l10n">
        <legend>영수증 파일 (사진·PDF)</legend>
        <ul className="plain">
          {p.attachments.map((f, i) => (
            <li key={i} className="row">
              {'url' in f ? <a href={fileHref(f as AcctFile)} target="_blank" rel="noopener noreferrer" download={IS_ARTIFACT ? f.name : undefined}>{f.name}</a> : <span>{f.name} (저장하면 올라가요)</span>}
              <button className="btn ghost danger small" onClick={() => setP({ ...p, attachments: p.attachments.filter((_, j) => j !== i) })}>빼기</button>
            </li>
          ))}
        </ul>
        <label className="btn ghost file">파일 추가
          <input type="file" accept="image/*,application/pdf" multiple onChange={async (e) => {
            const fs = [...(e.target.files ?? [])];
            const add = await Promise.all(fs.map(async (f) => ({ name: f.name, dataUrl: await readFile(f) })));
            setP({ ...p, attachments: [...p.attachments, ...add] });
            e.target.value = '';
          }} />
        </label>
        <p className="muted small">영수증은 최고관리자만 열 수 있어요.</p>
      </fieldset>
      <Alert kind="error">{error}</Alert>
      <div className="row">
        <button className="btn" disabled={busy} onClick={save}>저장</button>
        {init.id && <button className="btn ghost danger" disabled={busy} onClick={() => confirm('이 구매 기록을 삭제할까요? 삭제한 기록은 보관함에 남아요.') && run(() => call('acctDelete', { kind: 'purchase', id: init.id })).then((r) => r && onSaved())}>삭제</button>}
      </div>

      {saved && (
        <section className="panel">
          <h2 className="h4">상환 기록</h2>
          <p>결제 {won(saved.amount)} · 상환 {won(paid(saved))} · <b>남은 금액 {won(left(saved))}</b></p>
          {saved.payments.length > 0 && (
            <ul className="plain">
              {saved.payments.map((x) => (
                <li key={x.id} className="row">
                  {fmtDate(x.date)} {won(x.amount)}{x.fee ? ` (수수료 ${won(x.fee)})` : ''}
                  <button className="btn ghost danger small" onClick={() => run(() => call('acctDeletePayment', { purchaseId: saved.id, paymentId: x.id })).then((r) => r && onSaved())}>삭제</button>
                </li>
              ))}
            </ul>
          )}
          {left(saved) > 0 && (
            <>
              <div className="form two">
                <label className="field"><span className="field-l">상환일</span><input type="date" value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} /></label>
                <label className="field"><span className="field-l">상환금액 (원)</span><input inputMode="numeric" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value.replace(/[^\d]/g, '') })} /></label>
                <label className="field"><span className="field-l">이체 수수료 (원)</span><input inputMode="numeric" value={pay.fee} onChange={(e) => setPay({ ...pay, fee: e.target.value.replace(/[^\d]/g, '') })} /></label>
              </div>
              <label className="check"><input type="checkbox" checked={pay.addBank} onChange={(e) => setPay({ ...pay, addBank: e.target.checked })} /><span>센터 통장 출금으로도 기록 (통장 내역에 이미 있으면 끄세요)</span></label>
              <button className="btn" disabled={busy} onClick={() => run(() => call('acctAddPayment', { purchaseId: saved.id, ...pay })).then((r) => r && onSaved())}>상환 기록</button>
            </>
          )}
        </section>
      )}
    </div>
  );
}

function BankEditor({ A, b: init, onClose, onSaved }: { A: Accounting; b: Partial<AcctBank>; onClose(): void; onSaved(): void }) {
  const [b, setB] = useState<Partial<AcctBank>>(init);
  const { run, busy, error } = useAction();
  const set = (k: keyof AcctBank) => (e: { target: { value: string } }) => setB({ ...b, [k]: e.target.value });
  return (
    <div className="editor">
      <button className="linklike" onClick={onClose}>← 목록</button>
      <h2 className="h3">{init.id ? '입출금 수정' : '통장 입출금 기록'}</h2>
      <Lists A={A} />
      <div className="form two">
        <label className="field"><span className="field-l">거래일 *</span><input type="date" value={b.date ?? ''} onChange={set('date')} /></label>
        <label className="field"><span className="field-l">구분</span>
          <select value={b.type ?? '출금'} onChange={set('type')}><option>입금</option><option>출금</option></select>
        </label>
        <label className="field"><span className="field-l">금액 (원) *</span><input inputMode="numeric" value={b.amount ?? ''} onChange={(e) => setB({ ...b, amount: e.target.value.replace(/[^\d]/g, '') as never })} /></label>
        <label className="field"><span className="field-l">회계항목</span><input list="acct-cats" value={b.category ?? ''} onChange={set('category')} /></label>
        <label className="field"><span className="field-l">사업</span><input list="acct-projects" value={b.project ?? ''} onChange={set('project')} /></label>
        <label className="field"><span className="field-l">계좌·수단</span><input list="acct-methods" value={b.method ?? ''} onChange={set('method')} /></label>
      </div>
      <label className="field"><span className="field-l">내용 *</span><input value={b.description ?? ''} onChange={set('description')} /></label>
      {b.bankDescription && <p className="muted small">통장 표기: {b.bankDescription}{b.bankBalance !== undefined ? ` · 거래 후 잔액 ${won(b.bankBalance)}` : ''}</p>}
      <label className="field"><span className="field-l">연결된 개인 선결제</span>
        <select value={b.purchaseId ?? ''} onChange={set('purchaseId')}>
          <option value="">없음</option>
          {A.purchases.map((p) => <option key={p.id} value={p.id}>{p.date} {p.description} {won(p.amount)}</option>)}
        </select>
      </label>
      <label className="field"><span className="field-l">비고</span><input value={b.note ?? ''} onChange={set('note')} /></label>
      <label className="field"><span className="field-l">확인 필요 내용 (비우면 확인 끝)</span><input value={b.review ?? ''} onChange={set('review')} /></label>
      <Alert kind="error">{error}</Alert>
      <div className="row">
        <button className="btn" disabled={busy} onClick={() => run(() => call('acctSaveBank', { ...b, amount: Number(b.amount) })).then((r) => r && onSaved())}>저장</button>
        {init.id && <button className="btn ghost danger" disabled={busy} onClick={() => confirm('이 입출금 기록을 삭제할까요? 삭제한 기록은 보관함에 남아요.') && run(() => call('acctDelete', { kind: 'bank', id: init.id })).then((r) => r && onSaved())}>삭제</button>}
      </div>
    </div>
  );
}

function Lists({ A }: { A: Accounting }) {
  return (
    <>
      <datalist id="acct-projects">{opts(A, 'project').map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="acct-cats">{opts(A, 'category').map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="acct-methods">{opts(A, 'method').map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="acct-payers">{opts(A, 'payer').map((x) => <option key={x} value={x} />)}</datalist>
    </>
  );
}

// ---------- import / export ----------
const csvCell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ImportExport({ A, onDone }: { A: Accounting; onDone(): void }) {
  const [json, setJson] = useState<unknown>(null);
  const [jsonName, setJsonName] = useState('');
  const [files, setFiles] = useState<Record<string, string>>({});
  const [replace, setReplace] = useState(false);
  const [msg, setMsg] = useState('');
  const { run, busy, error } = useAction();
  const hasData = A.purchases.length > 0 || A.bank.length > 0;
  const stamp = today();
  const exportCsv = () => {
    const pRows = [['결제일', '귀속월', '구매 내용', '사업', '회계항목', '결제자', '결제수단', '결제금액', '상환액', '남은 금액', '청구 상태', '청구일', '증빙', '메모']]
      .concat(A.purchases.map((p) => [p.date, p.period, p.description, p.project, p.category, p.payer, p.method, String(p.amount), String(paid(p)), String(left(p)), CLAIM[p.claimState], p.claimedDate ?? '', p.receipt, p.note]));
    const bRows = [['거래일', '시간', '구분', '금액', '내용', '회계항목', '사업', '계좌·수단', '비고', '확인 필요']]
      .concat(A.bank.map((b) => [b.date, b.time ?? '', b.type, String(b.amount), b.description, b.category, b.project, b.method, b.note, b.review]));
    download(`개인선결제_${stamp}.csv`, '﻿' + pRows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv;charset=utf-8');
    setTimeout(() => download(`센터입출금_${stamp}.csv`, '﻿' + bRows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv;charset=utf-8'), 400);
  };
  return (
    <div className="editor">
      <section className="panel">
        <h2 className="h4">내보내기</h2>
        <p className="muted small">엑셀에서 열 수 있는 CSV 파일 두 개(개인 선결제, 센터 입출금)를 내려받아요. 전체 백업은 영수증 파일을 뺀 모든 회계 자료예요.</p>
        <div className="row">
          <button className="btn" onClick={exportCsv} disabled={!hasData}>엑셀용 CSV 내려받기</button>
          <button className="btn ghost" disabled={!hasData} onClick={() => download(`회계_전체백업_${stamp}.json`, JSON.stringify(A, null, 1), 'application/json')}>전체 백업 (JSON)</button>
        </div>
      </section>
      <section className="panel">
        <h2 className="h4">이전 회계 사이트에서 가져오기</h2>
        <ol className="steps small">
          <li>이전 회계 사이트에서 내보낸 자료 파일(.json)을 고르세요.</li>
          <li>영수증 파일들을 함께 고르세요. 파일 이름이 이전 사이트의 영수증 번호와 같으면 해당 구매에 자동으로 붙어요.</li>
          <li>‘가져오기’를 누르면 개인 선결제, 통장 입출금, 변경 기록, 확인사항이 모두 옮겨져요.</li>
        </ol>
        <label className="field"><span className="field-l">자료 파일 (.json)</span>
          <input type="file" accept="application/json,.json" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try { setJson(JSON.parse(await f.text())); setJsonName(f.name); } catch { setJson(null); setJsonName('읽을 수 없는 파일이에요'); }
          }} />
        </label>
        {jsonName && <p className="muted small">{jsonName}</p>}
        <label className="field"><span className="field-l">영수증 파일 (여러 개 선택)</span>
          <input type="file" multiple onChange={async (e) => {
            const out: Record<string, string> = {};
            for (const f of [...(e.target.files ?? [])]) {
              let d = await readFile(f);
              const head = new Uint8Array(await f.slice(0, 4).arrayBuffer());
              const sig = String.fromCharCode(...head);
              const type = sig.startsWith('%PDF') ? 'application/pdf' : head[0] === 0x89 ? 'image/png' : head[0] === 0xff ? 'image/jpeg' : f.type;
              d = d.replace(/^data:[^;]*;/, `data:${type};`);
              out[f.name.replace(/\.[a-z]+$/i, '')] = d;
            }
            setFiles(out);
          }} />
        </label>
        {Object.keys(files).length > 0 && <p className="muted small">영수증 {Object.keys(files).length}개 선택됨</p>}
        {hasData && <label className="check"><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /><span>지금 있는 회계 자료를 모두 바꾸기 (먼저 전체 백업을 받아 두세요)</span></label>}
        <Alert kind="ok">{msg}</Alert>
        <Alert kind="error">{error}</Alert>
        <button className="btn" disabled={busy || !json || (hasData && !replace)} onClick={() => run(() => call<{ purchases: number; bank: number; missingFiles: number }>('acctImport', { data: json, files, replace })).then((r) => {
          if (r) { setMsg(`가져왔어요: 개인 선결제 ${r.purchases}건, 통장 입출금 ${r.bank}건${r.missingFiles ? `. 영수증 ${r.missingFiles}개는 파일이 없어 빠졌어요.` : '.'}`); onDone(); }
        })}>가져오기</button>
      </section>
    </div>
  );
}
