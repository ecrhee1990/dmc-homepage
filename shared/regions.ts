import type { L10n } from './types';

/** Where an applicant lives: Korean 시·도, or China / another country written in by hand. */
export const REGIONS: { code: string; name: L10n }[] = [
  { code: 'seoul', name: { ko: '서울', zh: '首尔' } },
  { code: 'busan', name: { ko: '부산', zh: '釜山' } },
  { code: 'daegu', name: { ko: '대구', zh: '大邱' } },
  { code: 'incheon', name: { ko: '인천', zh: '仁川' } },
  { code: 'gwangju', name: { ko: '광주', zh: '光州' } },
  { code: 'daejeon', name: { ko: '대전', zh: '大田' } },
  { code: 'ulsan', name: { ko: '울산', zh: '蔚山' } },
  { code: 'sejong', name: { ko: '세종', zh: '世宗' } },
  { code: 'gyeonggi', name: { ko: '경기', zh: '京畿道' } },
  { code: 'gangwon', name: { ko: '강원', zh: '江原道' } },
  { code: 'chungbuk', name: { ko: '충북', zh: '忠清北道' } },
  { code: 'chungnam', name: { ko: '충남', zh: '忠清南道' } },
  { code: 'jeonbuk', name: { ko: '전북', zh: '全罗北道' } },
  { code: 'jeonnam', name: { ko: '전남', zh: '全罗南道' } },
  { code: 'gyeongbuk', name: { ko: '경북', zh: '庆尚北道' } },
  { code: 'gyeongnam', name: { ko: '경남', zh: '庆尚南道' } },
  { code: 'jeju', name: { ko: '제주', zh: '济州道' } },
  { code: 'cn', name: { ko: '중국', zh: '中国' } },
  { code: 'abroad', name: { ko: '그 밖의 해외', zh: '其他国家或地区' } },
];

/** Codes whose place must be written in by hand. */
export const REGION_WRITE_IN = ['cn', 'abroad'];

export function regionText(r: { code: string; detail?: string } | undefined, lang: 'ko' | 'zh' = 'ko') {
  if (!r) return '';
  const name = REGIONS.find((x) => x.code === r.code)?.name[lang] ?? r.code;
  return r.detail ? `${name} ${r.detail}` : name;
}
