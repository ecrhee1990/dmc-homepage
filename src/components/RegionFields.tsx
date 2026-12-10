import { REGIONS, REGION_WRITE_IN } from '../../shared/regions';
import { useApp } from '../App';
import { pick } from '../i18n';
import { Field } from './ui';

export type RegionValue = { code: string; detail: string };

/** 사는 지역: Korean 시·도 (시·군·구 optional), or China / abroad with the place written in (required). */
export function RegionFields({ value, onChange }: { value: RegionValue; onChange(v: RegionValue): void }) {
  const { t, lang } = useApp();
  const writeIn = REGION_WRITE_IN.includes(value.code);
  return (
    <>
      <Field label={`${t('apply.region')} *`}>
        <select value={value.code} required onChange={(e) => onChange({ code: e.target.value, detail: REGION_WRITE_IN.includes(e.target.value) === writeIn ? value.detail : '' })}>
          <option value="">{t('apply.regionPick')}</option>
          <optgroup label={t('apply.regionKr')}>
            {REGIONS.filter((r) => !REGION_WRITE_IN.includes(r.code)).map((r) => <option key={r.code} value={r.code}>{pick(r.name, lang)}</option>)}
          </optgroup>
          <optgroup label={t('apply.regionOut')}>
            {REGIONS.filter((r) => REGION_WRITE_IN.includes(r.code)).map((r) => <option key={r.code} value={r.code}>{pick(r.name, lang)}</option>)}
          </optgroup>
        </select>
      </Field>
      {value.code && (
        <Field label={value.code === 'cn' ? `${t('apply.regionDetailCn')} *` : value.code === 'abroad' ? `${t('apply.regionDetailAbroad')} *` : t('apply.regionDetailKr')}>
          <input
            value={value.detail}
            maxLength={60}
            required={writeIn}
            placeholder={t(value.code === 'cn' ? 'apply.regionDetailCnPh' : value.code === 'abroad' ? 'apply.regionDetailAbroadPh' : 'apply.regionDetailKrPh')}
            onChange={(e) => onChange({ ...value, detail: e.target.value })}
          />
        </Field>
      )}
    </>
  );
}
