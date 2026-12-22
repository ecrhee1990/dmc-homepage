import type { DB, L10n, Photo, Program } from './types';

const now = () => new Date().toISOString();

export const PROGRAMS: Program[] = [
  {
    id: 'online-korean',
    category: 'korean',
    order: 1,
    status: 'recruiting',
    mode: 'online',
    title: { ko: '온라인 무료 한국어반', zh: '线上免费韩语班' },
    summary: {
      ko: 'Zoom으로 듣는 무료 한국어 수업이에요. 초급반과 중급반이 있어요.',
      zh: '通过Zoom上课的免费韩语课程，分为初级班和中级班。',
    },
    description: {
      ko: '한국어를 배우고 싶은 분을 위한 무료 온라인 수업입니다. 내 수준에 맞게 초급반, 중급반, 또는 두 반 모두를 골라 들을 수 있어요. 첫 주에는 시범수업으로 수업 분위기를 먼저 경험해 보세요.',
      zh: '为想学习韩语的朋友开设的免费线上课程。可以根据自己的水平选择初级班、中级班，或两个班都参加。第一周为试听课，可以先体验课堂氛围。',
    },
    target: { ko: '한국어를 배우고 싶은 외국인 주민', zh: '想学习韩语的外国居民' },
    schedule: {
      ko: '중급반 매주 화요일, 초급반 매주 목요일 · 오전 10:00~11:00 (한국시간)',
      zh: '中级班每周二，初级班每周四 · 上午10:00~11:00（韩国时间）',
    },
    place: {
      ko: '온라인 (Zoom) · 접속 정보는 시범수업 신청 후 마이페이지에서 확인',
      zh: '线上（Zoom）· 申请试听课后可在“我的页面”查看上课信息',
    },
    cost: { ko: '무료', zh: '免费' },
    howToApply: {
      ko: '1. 이 화면에서 초급반, 중급반, 두 반 모두 중 하나를 골라 ‘시범수업 참여 신청’을 눌러 주세요.\n2. 첫 주에는 시범수업을 들어요. Zoom 회의번호와 비밀번호는 신청 후 마이페이지에서 볼 수 있어요.\n3. 계속 참여하실 분은 수업 중에 안내받은 선생님 위챗으로 정식 신청해 주세요.\n4. 정식 신청 후 한국어 학습 위챗방에 초대해 드려요. 수업 일정, 공지, 학습자료, Zoom 정보는 위챗방에서 안내해요.',
      zh: '1. 请在本页面选择初级班、中级班或两个班都参加，然后点击“申请参加试听课”。\n2. 第一周先参加试听课。申请后可在“我的页面”查看Zoom会议号和密码。\n3. 希望继续上课的学员，请通过课上公布的老师微信正式报名。\n4. 正式报名后，我们将邀请大家加入韩语学习微信群。今后的课程安排、上课通知、学习资料及Zoom上课信息都将在群内发布。',
    },
    applyLabel: { ko: '시범수업 참여 신청', zh: '申请参加试听课' },
    tracks: [
      {
        id: 'beginner',
        name: { ko: '초급반', zh: '初级班' },
        startDate: '2026-12-17',
        schedule: {
          ko: '2026년 12월 17일(목) 시작 · 매주 목요일 오전 10:00~11:00 (한국시간)',
          zh: '2026年12月17日（周四）开课 · 每周四 上午10:00~11:00（韩国时间）',
        },
      },
      {
        id: 'intermediate',
        name: { ko: '중급반', zh: '中级班' },
        startDate: '2026-12-15',
        schedule: {
          ko: '2026년 12월 15일(화) 시작 · 매주 화요일 오전 10:00~11:00 (한국시간)',
          zh: '2026年12月15日（周二）开课 · 每周二 上午10:00~11:00（韩国时间）',
        },
      },
    ],
    guardianRequired: false,
  },
  {
    id: 'life-korean',
    category: 'korean',
    order: 2,
    status: 'intro',
    mode: 'onsite',
    title: { ko: '생활한국어교실', zh: '生活韩语教室' },
    summary: {
      ko: '성인 여성을 위한 현장 한국어 수업이에요.',
      zh: '面向成年女性的线下韩语课程。',
    },
    description: {
      ko: '한국 생활에 필요한 한국어를 센터에서 이웃과 함께 배우는 현장 수업입니다. 일정이 확정되면 이 페이지와 센터 소식에서 모집을 안내해요.',
      zh: '在中心与邻居们一起学习韩国生活所需韩语的线下课程。日程确定后，将在本页面和中心新闻中发布招募通知。',
    },
    target: { ko: '성인 여성', zh: '成年女性' },
    schedule: { ko: '일정 확정 후 안내', zh: '日程确定后通知' },
    place: { ko: '센터 (안산시 단원구 원곡동)', zh: '中心（安山市檀园区元谷洞）' },
    cost: { ko: '모집 시 안내', zh: '招募时通知' },
    howToApply: { ko: '모집이 시작되면 이 페이지에서 신청할 수 있어요.', zh: '开始招募后，可在本页面报名。' },
    tracks: [],
    guardianRequired: false,
  },
  {
    id: 'dubitnarae',
    category: 'family',
    order: 3,
    status: 'intro',
    mode: 'onsite',
    title: { ko: '두빛나래', zh: '두빛나래（双光之翼）' },
    summary: {
      ko: '8~13세 어린이를 위한 중국어·이중언어 프로그램이에요.',
      zh: '面向8~13岁儿童的中文·双语项目。',
    },
    description: {
      ko: '어린이가 중국어와 한국어, 두 언어를 함께 키워 가는 이중언어 프로그램입니다. 참여자가 만 14세 미만이므로 보호자가 회원가입 후 자녀를 대신해 신청해요.',
      zh: '帮助孩子同时培养中文和韩语两种语言的双语项目。参与者未满14周岁，需由监护人注册会员后代为报名。',
    },
    target: { ko: '8~13세 어린이 (보호자 신청)', zh: '8~13岁儿童（由监护人报名）' },
    schedule: { ko: '일정 확정 후 안내', zh: '日程确定后通知' },
    place: { ko: '센터 (안산시 단원구 원곡동)', zh: '中心（安山市檀园区元谷洞）' },
    cost: { ko: '모집 시 안내', zh: '招募时通知' },
    howToApply: {
      ko: '모집이 시작되면 보호자가 로그인한 뒤 자녀 정보를 입력해 신청해요.',
      zh: '开始招募后，请监护人登录并填写孩子信息进行报名。',
    },
    tracks: [],
    guardianRequired: true,
    minAge: 8,
    maxAge: 13,
  },
  {
    id: 'family-activities',
    category: 'family',
    order: 4,
    status: 'intro',
    mode: 'onsite',
    title: { ko: '한중 가족 활동', zh: '韩中家庭活动' },
    summary: {
      ko: '다문화가정이 함께 참여하는 캠프와 체험 활동이에요.',
      zh: '多文化家庭一起参加的营地和体验活动。',
    },
    description: {
      ko: '부모와 자녀가 함께 참여하는 가족 활동입니다. 지난 활동으로 ‘한중 Family 겨울캠프’가 있었어요. 다음 활동이 정해지면 센터 소식에서 안내해요.',
      zh: '父母和孩子一起参加的家庭活动。往期活动有“韩中Family冬令营”。下次活动确定后将在中心新闻中通知。',
    },
    target: { ko: '다문화가정, 부모와 자녀', zh: '多文化家庭、父母与子女' },
    schedule: { ko: '일정 확정 후 안내', zh: '日程确定后通知' },
    place: { ko: '활동별 안내', zh: '根据活动另行通知' },
    cost: { ko: '모집 시 안내', zh: '招募时通知' },
    howToApply: { ko: '모집이 시작되면 이 페이지에서 신청할 수 있어요.', zh: '开始招募后，可在本页面报名。' },
    tracks: [],
    guardianRequired: false,
  },
  {
    id: 'flower-youth',
    category: 'senior',
    order: 5,
    status: 'ongoing',
    mode: 'onsite',
    title: { ko: '꽃청춘의 행복동행', zh: '花样青春·幸福同行' },
    summary: {
      ko: '어르신을 위한 건강체조, 게임, 교류 활동이에요.',
      zh: '为老年人开设的健康体操、游戏和交流活动。',
    },
    description: {
      ko: '어르신들이 함께 건강체조를 하고, 게임과 교류 활동으로 이웃과 즐거운 시간을 보내는 프로그램입니다.',
      zh: '老年人一起做健康体操，并通过游戏和交流活动与邻居们共度愉快时光的项目。',
    },
    target: { ko: '어르신', zh: '老年人' },
    schedule: { ko: '매주 월요일·금요일 진행 중', zh: '每周一、周五进行中' },
    place: { ko: '센터 (안산시 단원구 원곡동)', zh: '中心（安山市檀园区元谷洞）' },
    cost: { ko: '센터에 문의', zh: '请咨询中心' },
    howToApply: { ko: '지금 매주 월요일과 금요일에 진행하고 있어요. 참여하고 싶으시면 센터로 문의해 주세요.', zh: '目前每周一和周五进行。如想参加，请咨询中心。' },
    tracks: [],
    guardianRequired: false,
  },
  {
    id: 'intl-students',
    category: 'exchange',
    order: 6,
    status: 'intro',
    mode: 'onsite',
    title: { ko: '유학생 교류 활동', zh: '留学生交流活动' },
    summary: {
      ko: '외국인 유학생과 지역 이웃이 만나 문화를 나눠요.',
      zh: '外国留学生与当地邻居相聚，分享彼此的文化。',
    },
    description: {
      ko: '외국인 유학생이 지역 이웃과 만나 함께 활동하며 문화를 나누는 교류 프로그램입니다. 지난 활동으로 ‘2023 외국인 유학생들을 위한 쿠킹데이’가 있었어요.',
      zh: '外国留学生与当地邻居相聚、一起活动、分享文化的交流项目。往期活动有“2023 为外国留学生举办的烹饪日”。',
    },
    target: { ko: '외국인 유학생, 지역 주민', zh: '外国留学生、当地居民' },
    schedule: { ko: '일정 확정 후 안내', zh: '日程确定后通知' },
    place: { ko: '활동별 안내', zh: '根据活动另行通知' },
    cost: { ko: '모집 시 안내', zh: '招募时通知' },
    howToApply: { ko: '모집이 시작되면 이 페이지에서 신청할 수 있어요.', zh: '开始招募后，可在本页面报名。' },
    tracks: [],
    guardianRequired: false,
  },
];

// Photos in the order Noah attached them (2026-12-09). Event names and host wording are copied from
// each banner; photos without a banner get no event name or year.
const KFSC = '대한외국인지원센터';
const credit2024: L10n = { ko: `주최 ${KFSC} · 주관 이지중국어 · 후원 newcop`, zh: `主办 ${KFSC} · 承办 이지중국어 · 赞助 newcop` };
const credit2023: L10n = { ko: `주최 이지중국어 · 주관 ${KFSC} · 후원 인천일보`, zh: `主办 이지중국어 · 承办 ${KFSC} · 赞助 인천일보` };
const creditKfsc: L10n = { ko: KFSC, zh: KFSC };
const camp2024: L10n = { ko: '2024 겨울방학 어린이 중국어캠프', zh: '2024 寒假儿童中文冬令营' };
const family: L10n = { ko: '한중 Family 겨울캠프', zh: '韩中Family冬令营' };
const playroom: L10n = { ko: '어린이 중국어 놀이교실', zh: '儿童中文趣味课堂' };

export const PHOTOS: Photo[] = [
  { id: 'ph-01', slot: 1, order: 3, src: 'photos/01.jpg', year: '2024', featured: false, public: true, categories: ['children', 'history', 'gallery'], programId: 'dubitnarae', caption: camp2024, eventName: camp2024, credit: credit2024 },
  { id: 'ph-02', slot: 2, order: 4, src: 'photos/02.jpg', year: '2024', featured: false, public: true, categories: ['children', 'gallery'], programId: 'dubitnarae', caption: camp2024, eventName: camp2024, credit: credit2024 },
  { id: 'ph-03', slot: 3, order: 6, src: 'photos/03.jpg', year: '2024', featured: false, public: true, categories: ['family', 'history', 'gallery'], programId: 'family-activities', caption: family, eventName: family, credit: creditKfsc },
  { id: 'ph-05', slot: 5, order: 7, src: 'photos/05.jpg', year: '2024', featured: false, public: true, categories: ['family', 'gallery'], programId: 'family-activities', caption: family, eventName: family, credit: creditKfsc },
  {
    id: 'ph-06', slot: 6, order: 9, src: 'photos/06.jpg', year: '2023', featured: false, public: true, categories: ['exchange', 'history', 'gallery'], programId: 'intl-students',
    caption: { ko: '2023 외국인 유학생들을 위한 쿠킹데이', zh: '2023 为外国留学生举办的烹饪日' },
    eventName: { ko: '2023 외국인 유학생들을 위한 쿠킹데이', zh: '2023 为外国留学生举办的烹饪日' },
    credit: creditKfsc,
  },
  {
    id: 'ph-07', slot: 7, order: 5, src: 'photos/07.jpg', year: '2023', date: '2023-01-16', featured: false, public: true, categories: ['children', 'history', 'gallery'], programId: 'dubitnarae',
    caption: { ko: '겨울방학 어린이 중국어캠프 (2023.1.16~17, 경기도청소년수련원)', zh: '寒假儿童中文营（2023.1.16~17，京畿道青少年修炼院）' },
    eventName: { ko: '겨울방학 어린이 중국어캠프', zh: '寒假儿童中文营' },
    credit: credit2023,
  },
  {
    id: 'ph-08', slot: 8, order: 2, src: 'photos/08.jpg', featured: false, public: true, categories: ['history', 'gallery'],
    caption: { ko: '국립횡성숲체원과 함께하는 외국인캠프', zh: '与国立横城森林体验院一起的外国人营地' },
    eventName: { ko: '국립횡성숲체원과 함께하는 외국인캠프', zh: '与国立横城森林体验院一起的外国人营地' },
    credit: creditKfsc,
  },
  { id: 'ph-09', slot: 9, order: 1, src: 'photos/09.jpg', year: '2023', featured: true, public: true, categories: ['hero', 'children', 'history', 'gallery'], programId: 'dubitnarae', caption: playroom, eventName: playroom, credit: creditKfsc },
  { id: 'ph-10', slot: 10, order: 10, src: 'photos/10.jpg', year: '2023', featured: false, public: true, categories: ['children', 'gallery'], programId: 'dubitnarae', caption: { ko: '어린이 중국어 놀이교실 (실내)', zh: '儿童中文趣味课堂（室内）' }, eventName: playroom, credit: creditKfsc },
  {
    id: 'ph-12', order: 12, src: 'photos/12.jpg', year: '2022', date: '2022-11-19', featured: false, public: true, categories: ['korean', 'history', 'gallery'],
    caption: { ko: '제3회 전국 외국인 한국어 말하기 대회 (2022.11.19, 함박종합사회복지관)', zh: '第三届全国外国人韩语演讲大赛（2022.11.19，咸朴综合社会福利馆）' },
    eventName: { ko: '제3회 전국 외국인 한국어 말하기 대회', zh: '第三届全国外国人韩语演讲大赛' },
    credit: { ko: `주최 ${KFSC} · 후원 인천일보, 스바보다 러시아어권지원센터`, zh: `主办 ${KFSC} · 赞助 인천일보、스바보다 러시아어권지원센터` },
  },
  {
    id: 'ph-13', order: 13, src: 'photos/13.jpg', year: '2022', date: '2022-09-03', featured: false, public: true, categories: ['exchange', 'history', 'gallery'],
    caption: { ko: '외국인 한가위 대잔치 (2022.9.3)', zh: '外国人中秋大庆典（2022.9.3）' },
    eventName: { ko: '외국인 한가위 대잔치', zh: '外国人中秋大庆典' },
  },
  // 11: no banner. Noah (2026-12-09): international students' Wolmido event; the Drive folder holding it is named 2023 월미도.
  { id: 'ph-11', slot: 11, order: 11, src: 'photos/11.jpg', year: '2023', featured: false, public: true, categories: ['exchange', 'history', 'gallery'], programId: 'intl-students', caption: { ko: '유학생 월미도 행사', zh: '留学生月尾岛活动' }, eventName: { ko: '유학생 월미도 행사', zh: '留学生月尾岛活动' } },
];

export const STORY: L10n = {
  ko: '다문화행복센터는 대한외국인지원센터에서 출발했습니다.\n\n2018년 다문화가정과 외국인 가정을 위한 프로그램으로 첫걸음을 뗐고, 2022년 대한외국인지원센터가 정식으로 출범했습니다. 외국인 한국어 말하기 대회와 한가위 잔치로 외국인 주민과 이웃을 이었고, 어린이 중국어 놀이교실과 겨울방학 캠프로 아이들이 두 언어와 두 문화를 즐겁게 만나게 했습니다.\n\n그리고 2026년, 대한외국인지원센터에서 분리해 안산에 다문화행복센터로 자리 잡았습니다. 새 이름에는 서로 다른 문화가 함께 행복하기를 바라는 마음을 담았습니다.\n\n그동안 함께해 주신 가정과 선생님, 자원봉사자, 후원해 주신 기관 덕분에 오늘의 센터가 있습니다. 앞으로도 안산에서 외국인 주민과 다문화가정, 그리고 모든 이웃이 함께 행복한 마을을 만들어 가겠습니다.',
  zh: '多文化幸福中心源自大韩外国人支援中心。\n\n2018年，我们从为多文化家庭和外国人家庭开设的项目起步；2022年，大韩外国人支援中心正式成立。我们通过外国人韩语演讲大赛和中秋庆典，把外国居民和邻居们联系在一起；通过儿童中文趣味课堂和寒假营，让孩子们在快乐中接触两种语言、两种文化。\n\n2026年，我们从大韩外国人支援中心分立出来，以多文化幸福中心之名扎根安山。新的名字承载着希望不同文化共同幸福的心愿。\n\n感谢一路同行的家庭、老师、志愿者和支持我们的机构，才有了今天的中心。今后，我们将继续在安山，与外国居民、多文化家庭以及所有邻居一起，建设共同幸福的社区。',
};

// Previous default story ("renamed" wording), replaced if still unedited.
const STORY_V2: L10n = {
  ko: '다문화행복센터의 전신은 대한외국인지원센터입니다.\n\n대한외국인지원센터는 외국인 주민과 다문화가정이 한국에서 함께 어울려 살 수 있도록 여러 활동을 이어 왔습니다. 외국인 한국어 말하기 대회와 한가위 잔치로 외국인 주민과 이웃을 이었고, 어린이 중국어 놀이교실과 겨울방학 캠프로 아이들이 두 언어와 두 문화를 즐겁게 만나게 했습니다.\n\n그리고 최근, 대한외국인지원센터는 다문화행복센터로 이름을 바꾸고 안산 원곡동에서 새롭게 출발했습니다. 새 이름에는 서로 다른 문화가 함께 행복하기를 바라는 마음을 담았습니다.\n\n그동안 함께해 주신 가정과 선생님, 자원봉사자, 후원해 주신 기관 덕분에 오늘의 센터가 있습니다. 앞으로도 원곡동에서 외국인 주민과 다문화가정, 그리고 모든 이웃이 함께 행복한 마을을 만들어 가겠습니다.',
  zh: '多文化幸福中心的前身是大韩外国人支援中心。\n\n大韩外国人支援中心一直为外国居民和多文化家庭开展各种活动，帮助大家在韩国融洽地生活在一起。我们通过外国人韩语演讲大赛和中秋庆典，把外国居民和邻居们联系在一起；通过儿童中文趣味课堂和寒假营，让孩子们在快乐中接触两种语言、两种文化。\n\n最近，大韩外国人支援中心更名为多文化幸福中心，在安山元谷洞重新出发。新的名字承载着希望不同文化共同幸福的心愿。\n\n感谢一路同行的家庭、老师、志愿者和支持我们的机构，才有了今天的中心。今后，我们将继续在元谷洞，与外国居民、多文化家庭以及所有邻居一起，建设共同幸福的社区。',
};


// Earlier story text (partner wording), replaced in data files that still hold it unchanged.
const STORY_V1: L10n = {
  ko: '다문화행복센터는 대한외국인지원센터와 이지중국어가 함께 걸어온 길 위에서 시작되었습니다.\n\n이지중국어는 외국인 주민을 돕는 대한외국인지원센터에서 분리되어 나온 단체입니다. 그 뒤로 두 단체는 각자의 자리에서, 또 서로 손을 맞잡고 활동해 왔습니다. 이지중국어는 어린이 중국어 놀이교실과 겨울방학 중국어캠프로 아이들이 두 언어와 두 문화를 즐겁게 만나게 했습니다. 대한외국인지원센터는 외국인 한국어 말하기 대회와 한가위 잔치로 외국인 주민과 이웃을 이어 왔습니다. 어린이 중국어캠프와 가족 겨울캠프처럼 두 단체가 서로 주최하고 주관하며 함께 만든 행사도 많았습니다.\n\n그리고 최근, 이지중국어는 다문화행복센터로 이름을 바꾸고 안산 원곡동에서 새롭게 출발했습니다. 새 이름에는 서로 다른 문화가 함께 행복하기를 바라는 마음을 담았습니다.\n\n대한외국인지원센터는 지금도 외국인 주민을 위해 활동하고 있으며, 다문화행복센터와 계속 함께하는 든든한 동반자입니다. 그동안 함께해 주신 가정과 선생님, 자원봉사자, 후원해 주신 기관 덕분에 오늘의 센터가 있습니다. 앞으로도 원곡동에서 외국인 주민과 다문화가정, 그리고 모든 이웃이 함께 행복한 마을을 만들어 가겠습니다.',
  zh: '多文化幸福中心，诞生于外国人支援机构「대한외국인지원센터」与中文教育机构「이지중국어」一路同行的足迹之上。\n\n「이지중국어」是从帮助外国居民的「대한외국인지원센터」分立出来的团体。此后，两个团体既各自努力，也携手合作。「이지중국어」通过儿童中文趣味课堂和寒假中文营，让孩子们在快乐中接触两种语言、两种文化；「대한외국인지원센터」则通过外国人韩语演讲大赛和中秋庆典，把外国居民和邻居们联系在一起。儿童中文营、家庭冬令营等许多活动，也由两个团体互相主办、承办，共同完成。\n\n最近，「이지중국어」更名为多文化幸福中心，在安山元谷洞重新出发。新的名字承载着希望不同文化共同幸福的心愿。\n\n「대한외국인지원센터」至今仍在为外国居民开展活动，也是与多文化幸福中心继续同行的可靠伙伴。感谢一路同行的家庭、老师、志愿者和支持我们的机构，才有了今天的中心。今后，我们将继续在元谷洞，与外国居民、多文化家庭以及所有邻居一起，建设共同幸福的社区。',
};

export const ADDRESS: L10n = { ko: '경기도 안산시 단원구 원선로 11, 4층', zh: '京畿道安山市檀园区 원선로（Wonseon-ro）11号 4楼' };
const ADDRESS_ZH_V1 = '京畿道安山市檀园区 원선로 11，4楼';
export const MAP_URL = `https://map.naver.com/p/search/${encodeURIComponent('다문화행복센터')}`;

/** Fill fields added after a data file was first created. */
const DONATE = {
  ko: '농협 301-0326-4184-71\n예금주: 다문화행복센터',
  zh: '农协银行（NH） 301-0326-4184-71\n户名：다문화행복센터（多文化幸福中心）',
};

export function upgradeDb(db: DB): DB {
  if (!db.settings.story || [STORY_V1.ko, STORY_V2.ko].includes(db.settings.story.ko)) db.settings.story = { ...STORY };
  if (!db.settings.address?.ko) db.settings.address = { ...ADDRESS };
  else if (db.settings.address.zh === ADDRESS_ZH_V1) db.settings.address.zh = ADDRESS.zh;
  if (!db.settings.mapUrl) db.settings.mapUrl = MAP_URL;
  if (db.settings.blogId === undefined) db.settings.blogId = 'happy_multiculture';
  // Donation account (Noah 2026-12-22: same NH account as program fees). Set once; staff edit it in 센터 정보.
  if (db.settings.donateInfo === undefined) db.settings.donateInfo = { ...DONATE };
  return db;
}

export function seed(opts: { preview: boolean }): DB {
  const t = now();
  const db: DB = {
    version: 1,
    seq: 0,
    members: [],
    children: [],
    programs: structuredClone(PROGRAMS),
    applications: [],
    sessions: [],
    attendance: [],
    certificates: [],
    volunteers: [],
    posts: [
      {
        id: 'post-online-korean',
        type: 'notice',
        published: true,
        createdAt: '2026-12-09T09:00:00+09:00',
        updatedAt: t,
        photoIds: [],
        title: { ko: '📢 무료 온라인 한국어 교실 개강 안내', zh: '📢 免费线上韩语课堂开课通知' },
        body: {
          ko: '📢 무료 온라인 한국어 교실 개강 안내\n\n여러분, 안녕하세요! 😊\n\n다문화행복센터의 무료 온라인 한국어 교실이 다음 주에 시작합니다!\n\n📚 첫 주 시범수업 일정\n\n🔹 중급반: 12월 15일 (화)\n오전 10:00~11:00\n\n🔹 초급반: 12월 17일 (목)\n오전 10:00~11:00\n\n※ 모두 한국시간입니다.\n※ 모든 수업은 완전 무료입니다!\n\n💻 Zoom 수업 정보\n\nZoom 회의번호와 비밀번호는 프로그램 페이지에서 ‘시범수업 참여 신청’을 하면 마이페이지에서 바로 확인할 수 있어요.\n\n다음 주는 시범수업입니다. 먼저 수업을 들어 보시고 선생님의 수업 방식과 수업 내용을 알아보세요.\n\n시범수업이 끝난 뒤 계속 배우고 싶은 분은 한국어 선생님께 연락해 정식으로 신청하시면 됩니다. 선생님의 위챗 연락처는 수업 시간에 알려 드려요.\n\n정식 신청 후에는 한국어 학습 위챗방에 초대해 드립니다. 앞으로의 수업 일정, 수업 공지, 학습자료, Zoom 수업 정보는 모두 위챗방에서 안내합니다.\n\n많은 참여 부탁드리며, 한국어를 배우고 싶은 주변 친구들도 함께 초대해 주세요!\n\n다음 주에 만나요! ❤️\n\n🌈 다문화행복센터 (多文化幸福中心)',
          zh: '📢 免费线上韩语课堂开课通知\n\n各位朋友，大家好！😊\n\n多文化幸福中心的免费线上韩语课堂将于下周开始啦！\n\n📚 第一周体验课安排\n\n🔹 中级班：12月15日（星期二）\n上午10:00–11:00\n\n🔹 初级班：12月17日（星期四）\n上午10:00–11:00\n\n※ 以上均为韩国时间。\n※ 所有课程完全免费！\n\n💻 Zoom上课信息\n\n在项目页面点击“申请参加试听课”后，即可在“我的页面”查看Zoom会议号和密码。\n\n下周为体验课，欢迎大家先来听课，了解老师的教学方式和课程内容。\n\n体验课结束后，有意愿继续学习的朋友，可以联系韩语老师进行正式报名。老师的微信联系方式将在上课时公布。\n\n正式报名后，我们将邀请大家加入正式的韩语学习微信群。今后的课程安排、上课通知、学习资料及Zoom上课信息都将在群内发布。\n\n欢迎大家积极参加，也可以邀请身边想学习韩语的朋友一起听课！\n\n期待下周与大家见面！❤️\n\n🌈 多文化幸福中心（다문화행복센터）',
        },
      },
    ],
    photos: structuredClone(PHOTOS).map((p) => ({ ...p, public: opts.preview ? p.public : false })),
    inquiries: [],
    notices: [],
    settings: {
      location: { ko: '경기도 안산시 단원구 원곡동', zh: '京畿道安山市檀园区元谷洞' },
      address: { ...ADDRESS },
      phone: '',
      email: '',
      hours: { ko: '', zh: '' },
      mapUrl: MAP_URL,
      sns: [],
      greeting: {
        ko: '안녕하세요. 다문화행복센터에 오신 것을 환영합니다.\n\n다문화행복센터는 안산 원곡동에서 외국인 주민과 다문화가정이 한국어를 배우고, 이웃을 만나고, 가족과 함께 활동하는 공간입니다. 언어교육, 가족 활동, 유학생 교류, 어르신 프로그램, 한국 생활 상담을 통해 서로 다른 문화가 함께 행복해지는 마을을 만들어 가겠습니다.',
        zh: '您好，欢迎来到多文化幸福中心。\n\n多文化幸福中心位于安山元谷洞，是外国居民和多文化家庭学习韩语、结识邻居、与家人一起参加活动的地方。我们通过语言教育、家庭活动、留学生交流、老年人项目和韩国生活咨询，与大家一起建设不同文化共同幸福的社区。',
      },
      story: { ...STORY },
      blogId: 'happy_multiculture',
      donateInfo: { ...DONATE },
      directorName: '',
      directorTitle: { ko: '센터장', zh: '中心主任' },
    },
    codes: [],
    authSessions: [],
  };
  // The real Zoom number and password are never written into the code: staff enter them in
  // 관리자 › 프로그램 › 온라인 무료 한국어반 › 신청자에게만 보이는 참여 정보.
  if (opts.preview) {
    const online = db.programs.find((p) => p.id === 'online-korean');
    if (online) online.accessInfo = {
      ko: '[미리보기 예시] 실제 서버에서는 관리자가 넣은 Zoom 회의번호와 비밀번호가 여기에 보여요.',
      zh: '[预览示例] 正式网站上将在这里显示管理员填写的Zoom会议号和密码。',
    };
    db.posts.push({
      id: 'post-life-sample',
      type: 'life',
      published: true,
      createdAt: '2026-12-09T09:10:00+09:00',
      updatedAt: t,
      photoIds: [],
      title: { ko: '[예시] 생활정보 글은 관리자 화면에서 작성해요', zh: '[示例] 生活信息文章可在管理页面中撰写' },
      body: {
        ko: '이 글은 미리보기용 예시입니다. 관리자 화면의 ‘게시글’ 메뉴에서 한국어와 중국어로 한국 생활 안내 글을 작성하면 이곳에 표시돼요.',
        zh: '本文为预览示例。在管理页面的“文章”菜单中用韩语和中文撰写韩国生活指南后，将显示在这里。',
      },
    });
  }
  return db;
}
