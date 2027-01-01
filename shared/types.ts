// Data model shared by the server and the in-browser preview backend.

export type Lang = 'ko' | 'zh';
export type L10n = { ko: string; zh: string };
export type Region = { code: string; city?: string; detail?: string }; // city: 시·군 (Korean name) for a 도 // see shared/regions.ts
export type Role = 'member' | 'staff' | 'super';
/** none: not verified. preview: test-mode check only (no real SMS/email was sent). real: verified through a configured provider. */
export type VerifyState = 'none' | 'preview' | 'real';

export type ProgramCategory = 'korean' | 'family' | 'senior' | 'exchange' | 'benefit';
/** hidden: not public. intro: description only, no confirmed schedule. recruiting: apply button shown. closed: recruitment closed. */
export type ProgramStatus = 'hidden' | 'intro' | 'recruiting' | 'ongoing' | 'closed' | 'soon' | 'ended'; // soon, ended: worked out from the dates, never stored
export type AppStatus = 'pending' | 'approved' | 'waitlist' | 'rejected' | 'cancelled' | 'completed';
export type PostType = 'notice' | 'review' | 'life' | 'blog';

export const MEMBER_TAGS = ['korean_student', 'parent', 'volunteer', 'senior', 'intl_student', 'partner', 'staff_note'] as const;
export type MemberTag = (typeof MEMBER_TAGS)[number] | string;

export interface Member {
  id: string;
  username: string;
  passwordHash: string;
  name: string; // Korean name (required)
  nameZh?: string; // Chinese name (optional)
  phone: string; // Korean mobile, digits only
  phoneVerified: VerifyState;
  email?: string;
  emailVerified: VerifyState;
  wechatId?: string;
  koreanLevel?: 'none' | 'beginner' | 'intermediate' | 'advanced';
  preferredLang: Lang;
  role: Role;
  tags: MemberTag[];
  consents: { privacyAt: string; photo: boolean; photoAt: string; sms?: boolean; smsAt?: string }; // sms: agreed to news/promotion texts
  region?: Region; // last place given when applying (fills the next form)
  broadcastsSeenAt?: string; // 알림: broadcasts after this are unread
  createdAt: string;
  adminMemo?: string;
}

export interface Child {
  id: string;
  guardianId: string;
  name: string;
  birthYear: number;
  relation: string; // e.g. 어머니
}

export interface Track {
  id: string;
  name: L10n;
  schedule: L10n;
  startDate?: string; // YYYY-MM-DD
}

export interface Program {
  id: string; // slug
  category: ProgramCategory;
  title: L10n;
  summary: L10n;
  description: L10n;
  target: L10n;
  schedule: L10n;
  mode: 'online' | 'onsite';
  place: L10n;
  cost: L10n;
  howToApply: L10n;
  applyLabel?: L10n;
  accessInfo?: L10n; // e.g. Zoom meeting number and password: shown only to people who applied
  wechatQr?: string; // WeChat group QR image: shown only to signed-in members on the apply page and to applicants
  wechatQrAt?: string; // when the QR image was uploaded (WeChat group QR codes expire after 7 days)
  createdAt?: string; // when the program was first saved (newest is listed first)
  updatedAt?: string; // last save; an editor that opened an older copy cannot overwrite it
  peopleInfo?: boolean; // ask each participant's ID name, birth date, sex and ID number (needs groupApply)
  payPublic?: boolean; // also show payInfo (bank account) on the public program page
  applyNote?: L10n; // shown at the top of the apply form (e.g. bus time, what the fee does not cover)
  rideOptions?: L10n; // how the family comes (one choice per line, KO and ZH lines in the same order), e.g. 안산역 탑승 / 자차
  peopleRecipients?: L10n; // who gets the participant list (e.g. venue, insurer), shown in the consent
  groupApply?: boolean; // family/group sign-up: the applicant gives how many adults and children come
  feePerPerson?: number; // won per person (0 or empty = free)
  payInfo?: L10n; // bank account etc., shown to applicants after applying
  capacity?: number; // places (families/groups); later applications go on the waiting list
  seatsLeft?: number; // computed for visitors when capacity is set
  past?: boolean; // computed for visitors: application deadline or last day has passed
  cardPhotoId?: string; // photo shown on the program list card (default: poster, then a photo of this program)
  poster?: string; // program poster image, shown on the public program page
  posterZh?: string; // Chinese version of the poster (shown on the Chinese pages; falls back to poster)
  posterHash?: string; // server only: which import/program-poster file was last applied
  wechatQrHash?: string; // server only: which import/program-qr file was last applied
  status: ProgramStatus;
  runAlways?: boolean; // 상시 운영 (else dates below; nothing set = not shown)
  runStart?: string; // 운영 기간 (YYYY-MM-DD)
  runEnd?: string;
  recruitAlways?: boolean; // 상시 모집
  recruitStart?: string; // 모집 기간
  recruitEnd?: string;
  tracks: Track[];
  guardianRequired: boolean; // participants are children; a guardian applies
  minAge?: number;
  maxAge?: number;
  order: number;
}

export interface Application {
  id: string;
  programId: string;
  memberId: string;
  participant: { kind: 'self' } | { kind: 'child'; childId: string };
  trackIds: string[];
  memo: string;
  status: AppStatus;
  statusNote?: string;
  consents: { privacyAt: string; photo: boolean; guardianAt?: string; peopleAt?: string; idsAt?: string };
  region?: Region; // where the applicant lives
  party?: { adults: number; kids: number; kidsNote: string }; // group sign-up: who comes
  ride?: L10n; // the family's choice from Program.rideOptions
  people?: Person[]; // per-person details when the program asks for them (camp venue list, travel insurance)
  idsDeletedAt?: string; // when the ID numbers of this application were wiped
  paidAt?: string; // staff confirmed the transfer
  paidBy?: 'bank' | 'staff'; // bank = matched automatically from the center account's deposit list
  depositTid?: string;
  createdAt: string;
  updatedAt: string;
}

/** One participant of a family sign-up. The ID number is stored only encrypted (idEnc). */
export interface Person {
  name: string; // as on the ID card (Korean or English)
  birth: string; // YYYY-MM-DD
  sex: 'M' | 'F';
  nat: 'kr' | 'foreign'; // 내국인 (주민등록번호) / 외국인 (외국인등록번호)
  idEnc?: string; // server-encrypted 13 digits; never sent to the browser
  idMask?: string; // e.g. 900101-1******
  idNone?: boolean; // foreigner without a registration number
}

export interface ClassSession {
  id: string;
  programId: string;
  trackId?: string;
  date: string; // YYYY-MM-DD
  title?: string;
}

export interface Attendance {
  sessionId: string;
  applicationId: string;
  present: boolean;
}

export interface Certificate {
  id: string;
  number: string;
  applicationId: string;
  memberId: string;
  participantName: string;
  programTitle: L10n;
  period: string;
  issuedAt: string;
}

export interface VolunteerLog {
  id: string;
  memberId?: string;
  name: string;
  date: string;
  content: string;
  hours: number;
  createdAt: string;
}

export interface Post {
  id: string;
  type: PostType;
  title: L10n;
  body: L10n;
  photoIds: string[];
  published: boolean;
  createdAt: string;
  updatedAt: string;
  externalUrl?: string; // blog posts: the original on Naver blog
  externalId?: string;
  thumbId?: string; // picture for the list (4:3), when it should differ from the first photo
  copiedAt?: string; // blog posts: when the full text and pictures were copied from Naver
}

export interface Photo {
  id: string;
  src?: string; // missing = placeholder until the real photo is uploaded
  slot?: number; // order in which the original photo was attached
  caption: L10n;
  eventName?: L10n; // only what the banner shows; never guessed
  year?: string;
  credit?: L10n; // host/organizer wording as printed at the time
  categories: string[]; // hero, children, family, exchange, history, senior, library, gallery
  programId?: string;
  date?: string;
  featured: boolean;
  public: boolean;
  order: number;
}

export interface Inquiry {
  id: string;
  name: string;
  contact: string;
  organization?: string;
  message: string;
  createdAt: string;
  handled: boolean;
  memberId?: string;
  kind?: 'inquiry' | 'counsel';
  topic?: string; // counsel topic key
  lang?: 'ko' | 'zh';
  contactMethod?: string; // phone, wechat, email, kakao
  preferredTime?: string;
  staffNote?: string;
}

export interface Notice {
  id: string;
  memberId: string;
  message: L10n;
  createdAt: string;
  read: boolean;
  sms: 'not_configured' | 'sent' | 'failed' | 'none';
  url?: string; // where the notice leads (path without language, e.g. /admin?program=x)
}

/** A new notice or program announced to every member (shown in 알림, pushed to members who turned it on). */
export interface Broadcast {
  id: string;
  at: string;
  title: L10n;
  url: string; // path without language, e.g. /news/abc
  by?: string;
}

/** One browser or installed app that receives push notifications. */
export interface PushSub {
  id: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  memberId?: string;
  lang: Lang;
  news: boolean; // new notices and programs
  staff: boolean; // new sign-ups and applications (staff only)
  createdAt: string;
  staffOff?: boolean; // a staff member turned staff alerts off on this device in admin 알림 설정
  device?: string; // e.g. "안드로이드 · 앱", shown in admin 알림 설정
  lastOkAt?: string; // last push the push service accepted
  lastFail?: string; // last error from the push service (time + reason)
}

export interface Settings {
  appliedImports?: string[]; // server only: one-time import/*.json steps already done
  location: L10n; // confirmed: 경기도 안산시 단원구 원곡동
  address: L10n; // exact address, admin-entered
  phone: string;
  email: string;
  hours: L10n;
  mapUrl: string;
  sns: { label: string; url: string }[];
  greeting: L10n;
  story: L10n; // how the center came to be (About page)
  accountingUrl?: string; // super admin only: the center's accounting site
  accountingSheetUrl?: string; // super admin only: Google Sheets ledger
  blogId?: string; // Naver blog id whose posts appear under 센터 소식
  googleVerify?: string; // Google Search Console verification code (meta tag content)
  naverVerify?: string; // Naver Search Advisor verification code (meta tag content)
  blogSyncedAt?: string;
  blogIgnored?: string[]; // blog posts staff deleted here, so they are not fetched again
  directorName: string;
  donateInfo?: L10n; // 사랑의 후원 page: donation account text (account numbers get a copy button)
  regNo?: string; // 고유번호 (or 사업자등록번호), shown in the footer
  directorTitle: L10n;
  sealImage?: string;
}

export interface VerifyCode {
  key: string; // purpose:target
  code: string;
  expires: number;
  tries: number;
}

export interface AuthSession {
  id: string;
  memberId: string;
  expires: number;
}

export interface DB {
  version: number;
  seq: number;
  members: Member[];
  children: Child[];
  programs: Program[];
  applications: Application[];
  sessions: ClassSession[];
  attendance: Attendance[];
  certificates: Certificate[];
  volunteers: VolunteerLog[];
  posts: Post[];
  photos: Photo[];
  inquiries: Inquiry[];
  notices: Notice[];
  settings: Settings;
  codes: VerifyCode[];
  authSessions: AuthSession[];
  acct?: Accounting;
  smsLog?: SmsCampaign[];
  bankTx?: BankTx[]; // deposits read from the center bank account (Popbill 계좌조회)
  idLog?: { at: string; by: string; programId: string; action: 'view' | 'delete' | 'auto-delete'; count: number }[]; // who opened or wiped ID numbers
  bankSync?: { at: string; ok: boolean; error?: string; read: number; matched: number };
  broadcasts?: Broadcast[];
  pushSubs?: PushSub[];
  vapid?: { publicKey: string; privateKey: string }; // server only
}

/** One group text sent from admin › 단체 문자. */
export interface SmsCampaign {
  id: string;
  at: string;
  by: string; // admin name
  kind: 'news' | 'program'; // news = 소식·홍보 (opted-in members only), program = 신청자 안내
  target: string; // human-readable who it went to
  text: string;
  total: number;
  sent: number;
  failed: number;
  providerIds?: string[]; // 알리고 msg_id per accepted send, for 전달 결과 확인
  errors?: string[]; // provider error texts (first few)
  testmode?: boolean; // sent while ALIGO_TESTMODE=Y: nothing was really delivered
}

// ---------- accounting (최고관리자 only) ----------
export interface AcctFile { id: string; name: string; url: string; size: number; type: string }
export interface AcctPayment { id: string; date: string; amount: number; fee: number }
/** A purchase someone paid for first with their own money, to be paid back by the center. */
export interface AcctPurchase {
  id: string;
  date: string; // YYYY-MM-DD
  period: string; // YYYY-MM the cost belongs to
  description: string;
  project: string;
  category: string;
  payer: string;
  method: string; // 개인카드, 개인현금 …
  amount: number;
  claimState: 'unclaimed' | 'claimed' | 'unknown';
  claimedDate?: string;
  payments: AcctPayment[];
  receipt: string; // text note about the receipt
  note: string;
  attachments: AcctFile[];
  sourceRow?: string;
  updatedAt: string;
}
/** One line of the center's bank account. */
export interface AcctBank {
  id: string;
  date: string;
  time?: string;
  type: '입금' | '출금';
  amount: number;
  description: string;
  category: string;
  project: string;
  method: string;
  note: string;
  review: string; // what still needs checking
  receipt: string;
  purchaseId?: string;
  bankDescription?: string;
  bankBalance?: number;
  sourceRow?: string;
  updatedAt: string;
}
export interface Accounting {
  purchases: AcctPurchase[];
  bank: AcctBank[];
  voided: (AcctBank | AcctPurchase)[];
  audit: { id: string; at: string; actor: string; detail: string }[];
  opening?: { date: string; amount: number; note: string };
  notes: string[]; // things to check, e.g. from the import
  importedAt?: string;
}

/** Member as returned to its owner or to staff (no password hash). */
export type PublicMember = Omit<Member, 'passwordHash'>;

export interface SiteInfo {
  mode: 'preview' | 'live';
  smsConfigured: boolean;
  emailConfigured: boolean;
  settings: Omit<Settings, 'sealImage'>;
  programs: Program[];
  posts: Post[];
  photos: Photo[];
}

/** One deposit into the center bank account, as read by the automatic account check. */
export interface BankTx {
  tid: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM
  amount: number;
  name: string; // depositor name as the bank shows it
  status: 'matched' | 'unmatched' | 'ignored';
  appId?: string;
  at: string; // when it was read
}
