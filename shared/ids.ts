// Apply-form rules shared by the browser and the server: ID numbers (주민·외국인등록번호), transport choices.
import type { L10n, Program } from './types';

/** Days after a program's last day when its ID numbers are wiped automatically. */
export const ID_KEEP_DAYS = 7;

/** Checks a 13-digit 주민등록번호 / 외국인등록번호 against the birth date and sex given. */
export function idProblem(digits: string, birth: string, sex: 'M' | 'F', nat: 'kr' | 'foreign'): string | null {
  if (!/^\d{13}$/.test(digits)) return 'id_bad';
  if (digits.slice(0, 6) !== birth.slice(2, 4) + birth.slice(5, 7) + birth.slice(8, 10)) return 'id_birth_mismatch';
  const g = Number(digits[6]);
  const y = Number(birth.slice(0, 4));
  const ok = nat === 'kr' ? (y < 2000 ? [1, 2] : [3, 4]) : (y < 2000 ? [5, 6] : [7, 8]);
  if (!ok.includes(g)) return 'id_type_mismatch';
  if ((g % 2 === 1 ? 'M' : 'F') !== sex) return 'id_sex_mismatch';
  return null;
}

/** Program.rideOptions as a list: KO line n goes with ZH line n. */
export function rideChoices(p: Pick<Program, 'rideOptions'>): L10n[] {
  const ko = (p.rideOptions?.ko ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
  const zh = (p.rideOptions?.zh ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
  return ko.map((k, i) => ({ ko: k, zh: zh[i] || k }));
}

/** Participant names for travel insurance: Hangul only (주민등록상 한글 이름) or Latin letters only
 *  (passport / 외국인등록증 English name). Chinese characters and mixed scripts are refused. */
export function nameProblem(name: string): string | null {
  const n = name.trim();
  if (!n) return 'people_row';
  if (/^[가-힣]+(?: [가-힣]+)*$/.test(n)) return null;
  if (/^[A-Za-z]+(?:[ '\-][A-Za-z]+)*$/.test(n)) return null;
  return 'name_script';
}

/** Typing filter for that field: drops anything that is not Hangul, Latin letters, space, hyphen or apostrophe
 *  (Chinese characters cannot be entered), and writes Latin letters in capitals as on a passport. */
export const cleanNameInput = (v: string) => v.replace(/[^가-힣ㄱ-ㅎㅏ-ㅣA-Za-z '\-]/g, '').toUpperCase().replace(/ {2,}/g, ' ');
