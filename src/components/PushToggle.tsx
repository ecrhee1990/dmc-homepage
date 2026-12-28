import { useEffect, useState } from 'react';
import { useApp } from '../App';
import { currentPrefs, pushSupport, setPush, type PushPrefs } from '../push';

/** One on/off switch for push notifications on this device: news (members) or staff alerts. */
export default function PushToggle({ kind, label, hint }: { kind: keyof PushPrefs; label: string; hint?: string }) {
  const { lang, t } = useApp();
  const [prefs, setPrefs] = useState<PushPrefs | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const blocked = pushSupport();
  useEffect(() => { if (!blocked) currentPrefs().then(setPrefs).catch(() => undefined); }, [blocked]);
  const on = !!prefs?.[kind];
  const toggle = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await setPush({ [kind]: !on }, lang);
      setPrefs(r);
      setMsg(!on ? t('push.onDone') : t('push.offDone'));
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      const known = ['denied', 'ios-install', 'unsupported'].includes(code);
      // Staff see the browser's own reason too, so a screenshot tells us what went wrong.
      setMsg(t(code === 'denied' ? 'push.denied' : code === 'ios-install' ? 'push.iosInstall' : code === 'unsupported' ? 'push.unsupported' : 'push.failed') + (kind === 'staff' && !known && code ? ` (${code.slice(0, 120)})` : ''));
    }
    setBusy(false);
  };
  return (
    <div className="push-toggle">
      <label className="check">
        <input type="checkbox" checked={on} disabled={busy || !!blocked} onChange={toggle} />
        <span><b>{label}</b>{hint && <small className="muted"> {hint}</small>}</span>
      </label>
      {blocked && <p className="muted small">{t(blocked === 'ios-install' ? 'push.iosInstall' : blocked === 'denied' ? 'push.denied' : 'push.unsupported')}</p>}
      {msg && <p className="muted small">{msg}</p>}
    </div>
  );
}
