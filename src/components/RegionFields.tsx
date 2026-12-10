import { CITIES, REGIONS, REGION_WRITE_IN } from '../../shared/regions';
import { useApp } from '../App';
import { pick } from '../i18n';
import { Field } from './ui';

export type RegionValue = { code: string; city: string; detail: string };
export const regionValue = (r?: { code: string; city?: string; detail?: string }): RegionValue => ({ code: r?.code ?? '', city: r?.city ?? '', detail: r?.detail ?? '' });

/** 사는 지역: 시·도, then 시·군 for a 도; China / abroad: the place written in. All required. */
export function RegionFields({ value, onChange }: { value: RegionValue; onChange(v: RegionValue): void }) {
  const { t, lang } = useApp();
  const cities = CITIES[value.code];
  const writeIn = REGION_WRITE_IN.includes(value.code);
  return (
    <>
      <Field label={`${t('apply.region')} *`}>
        <select value={value.code} required onChange={(e) => onChange({ code: e.target.value, city: '', detail: REGION_WRITE_IN.includes(e.target.value) && writeIn ? value.detail : '' })}>
          <option value="">{t('apply.regionPick')}</option>
          <optgroup label={t('apply.regionKr')}>
            {REGIONS.filter((r) => !REGION_WRITE_IN.includes(r.code)).map((r) => <option key={r.code} value={r.code}>{pick(r.name, lang)}</option>)}
          </optgroup>
          <optgroup label={t('apply.regionOut')}>
            {REGIONS.filter((r) => REGION_WRITE_IN.includes(r.code)).map((r) => <option key={r.code} value={r.code}>{pick(r.name, lang)}</option>)}
          </optgroup>
        </select>
      </Field>
      {cities && (
        <Field label={`${t('apply.regionCity')} *`}>
          <select value={value.city} required onChange={(e) => onChange({ ...value, city: e.target.value })}>
            <option value="">{t('apply.regionPick')}</option>
            {cities.map(([ko, zh]) => <option key={ko} value={ko}>{lang === 'zh' ? `${zh} (${ko})` : ko}</option>)}
          </select>
        </Field>
      )}
      {writeIn && (
        <Field label={`${t(value.code === 'cn' ? 'apply.regionDetailCn' : 'apply.regionDetailAbroad')} *`}>
          <input value={value.detail} maxLength={60} required placeholder={t(value.code === 'cn' ? 'apply.regionDetailCnPh' : 'apply.regionDetailAbroadPh')} onChange={(e) => onChange({ ...value, detail: e.target.value })} />
        </Field>
      )}
    </>
  );
}
