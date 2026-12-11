/**
 * Home-shelf order and chunk boundaries for prayer memorization.
 * Arabic and translations come from prayerLearning.json; chunks only split them.
 */

import prayerData from '@/data/prayerLearning.json';
import type { AppLanguage } from '@/types/quran';

export type MemorizeField = 'arabic' | 'qunoot';

export interface MemorizeTarget {
  id: string;
  categoryId: string;
  sectionId: string;
  field: MemorizeField;
}

export interface MemorizeChunk {
  arabic: string;
  translation: Partial<Record<Exclude<AppLanguage, 'arabic'>, string>>;
}

/** Long texts people struggle to memorize — shown first on the home shelf. */
export const MEMORIZE_LONG: MemorizeTarget[] = [
  { id: 'tashahhud', categoryId: 'prayer_recitations', sectionId: 'tashahhud', field: 'arabic' },
  { id: 'qunoot', categoryId: 'prayer_types', sectionId: 'witr', field: 'qunoot' },
  { id: 'durood', categoryId: 'prayer_recitations', sectionId: 'durood', field: 'arabic' },
  { id: 'thana', categoryId: 'prayer_recitations', sectionId: 'thana', field: 'arabic' },
  { id: 'fatiha', categoryId: 'prayer_recitations', sectionId: 'fatiha', field: 'arabic' },
];

/** Short dhikr — compact row under the long shelf. */
export const MEMORIZE_SHORT: MemorizeTarget[] = [
  { id: 'takbir', categoryId: 'prayer_recitations', sectionId: 'takbir', field: 'arabic' },
  { id: 'taawwuz', categoryId: 'prayer_recitations', sectionId: 'taawwuz', field: 'arabic' },
  { id: 'tasmiyah', categoryId: 'prayer_recitations', sectionId: 'tasmiyah', field: 'arabic' },
  { id: 'ruku_tasbeeh', categoryId: 'prayer_recitations', sectionId: 'ruku_tasbeeh', field: 'arabic' },
  { id: 'qawmah', categoryId: 'prayer_recitations', sectionId: 'qawmah', field: 'arabic' },
  { id: 'sujud_tasbeeh', categoryId: 'prayer_recitations', sectionId: 'sujud_tasbeeh', field: 'arabic' },
  { id: 'dua_before_salam', categoryId: 'prayer_recitations', sectionId: 'dua_before_salam', field: 'arabic' },
  { id: 'salam', categoryId: 'prayer_recitations', sectionId: 'salam', field: 'arabic' },
];

const TOPIC_IDS = [
  'wudu',
  'ghusl',
  'prayer_basics',
  'prayer_recitations',
  'prayer_types',
  'sajda_sahw',
  'janazah',
] as const;

export function topicCategories() {
  return prayerData.categories.filter((c) => (TOPIC_IDS as readonly string[]).includes(c.id));
}

export function contributorCategory() {
  return prayerData.categories.find((c) => c.id === 'contributor') ?? null;
}

export function findSection(categoryId: string, sectionId: string) {
  const category = prayerData.categories.find((c) => c.id === categoryId);
  const section = category?.sections.find((s) => s.id === sectionId);
  return { category, section };
}

export function findMemorizeTarget(id: string): MemorizeTarget | undefined {
  return [...MEMORIZE_LONG, ...MEMORIZE_SHORT].find((item) => item.id === id);
}

/** Sections whose Arabic body should render as memorize chunks. */
export function hasArabicChunks(sectionId: string): boolean {
  return ['tashahhud', 'durood', 'thana', 'fatiha'].includes(sectionId);
}

export function qunootWhenNote(language: AppLanguage): string {
  switch (language) {
    case 'pashto':
      return 'په دریم رکعت وتر کې، له سورت وروسته';
    case 'english':
      return 'In the third rak‘ah of Witr, after the surah';
    case 'turkish':
      return 'Vitir’in üçüncü rekatında, sureden sonra';
    case 'arabic':
      return 'في الركعة الثالثة من الوتر، بعد السورة';
    default:
      return 'در رکعت سوم وتر، بعد از سوره';
  }
}

function chunk(
  arabic: string,
  dari: string,
  pashto: string,
  english: string,
  turkish: string,
): MemorizeChunk {
  return {
    arabic,
    translation: { dari, pashto, english, turkish },
  };
}

const TASHAHHUD_CHUNKS: MemorizeChunk[] = [
  chunk(
    'التَّحِيَّاتُ لِلّٰهِ وَالصَّلَوَاتُ وَالطَّيِّبَاتُ',
    'همه سلام‌ها و درودها و پاکی‌ها برای الله است.',
    'ټول سلامونه او درودونه او پاکوالي د الله لپاره دي.',
    'All greetings, prayers, and pure words are for Allah.',
    'Bütün selamlar, salâtlar ve güzel sözler Allah içindir.',
  ),
  chunk(
    'اَلسَّلَامُ عَلَيْكَ أَيُّهَا النَّبِيُّ وَرَحْمَةُ اللهِ وَبَرَكَاتُهُ',
    'سلام بر تو ای پیامبر و رحمت و برکات الله.',
    'سلام دې وي پر تا ای پیغمبره او د الله رحمت او برکتونه.',
    'Peace be upon you, O Prophet, and the mercy of Allah and His blessings.',
    'Selam sana ey Peygamber, Allah’ın rahmeti ve bereketleri üzerine olsun.',
  ),
  chunk(
    'اَلسَّلَامُ عَلَيْنَا وَعَلٰى عِبَادِ اللهِ الصَّالِحِينَ',
    'سلام بر ما و بر بندگان صالح الله.',
    'سلام دې وي پر موږ او پر د الله صالح بندګانو.',
    'Peace be upon us and upon the righteous servants of Allah.',
    'Selam bize ve Allah’ın salih kullarının üzerine olsun.',
  ),
  chunk(
    'أَشْهَدُ أَنْ لَا إِلٰهَ إِلَّا اللهُ وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ',
    'گواهی می‌دهم که هیچ معبودی جز الله نیست و گواهی می‌دهم که محمد بنده و فرستاده اوست.',
    'ګواهي ورکوم چې بل معبود نشته پرته له الله نه او ګواهي ورکوم چې محمد د هغه بنده او استازی دی.',
    'I bear witness that there is no god but Allah, and I bear witness that Muhammad is His servant and messenger.',
    'Şehadet ederim ki Allah’tan başka ilah yoktur ve Muhammed O’nun kulu ve elçisidir.',
  ),
];

const QUNOOT_CHUNKS: MemorizeChunk[] = [
  chunk(
    'اَللّٰهُمَّ إِنَّا نَسْتَعِيْنُكَ وَنَسْتَغْفِرُكَ وَنُؤْمِنُ بِكَ وَنَتَوَكَّلُ عَلَيْكَ وَنُثْنِيْ عَلَيْكَ الْخَيْرَ وَنَشْكُرُكَ وَلَا نَكْفُرُكَ وَنَخْلَعُ وَنَتْرُكُ مَنْ يَّفْجُرُكَ',
    'خدایا، از تو یاری می‌خواهیم و آمرزش می‌طلبیم؛ به تو ایمان داریم و بر تو توکل می‌کنیم. تو را به نیکی می‌ستاییم، سپاست می‌گوییم و ناسپاسی نمی‌کنیم؛ از کسی که نافرمانی‌ات می‌کند بیزاری می‌جوییم و او را ترک می‌کنیم.',
    'اې الله، ستا مرسته غواړو او له تا بخښنه غواړو؛ پر تا ایمان لرو او پر تا توکل کوو. ستا ښه ستاینه کوو، ستا شکر باسو او ناشکري نه کوو؛ له هغه چا څخه بېزاري کوو او هغه پرېږدو چې ستا نافرماني کوي.',
    'O Allah, we seek Your help and forgiveness; we believe in You and rely on You. We praise You with goodness, thank You, and are not ungrateful; we disassociate from and leave those who disobey You.',
    'Allah’ım, Senden yardım ve bağışlanma dileriz; Sana iman eder ve Sana tevekkül ederiz. Seni hayırla över, Sana şükreder ve nankörlük etmeyiz; Sana karşı gelenlerden uzaklaşır ve onları terk ederiz.',
  ),
  chunk(
    'اَللّٰهُمَّ إِيَّاكَ نَعْبُدُ وَلَكَ نُصَلِّيْ وَنَسْجُدُ وَإِلَيْكَ نَسْعٰى وَنَحْفِدُ وَنَرْجُوْ رَحْمَتَكَ وَنَخْشٰى عَذَابَكَ إِنَّ عَذَابَكَ بِالْكُفَّارِ مُلْحِقٌ',
    'خدایا، تنها تو را می‌پرستیم، برای تو نماز می‌خوانیم و سجده می‌کنیم؛ به سوی تو می‌کوشیم و می‌شتابیم، به رحمتت امید داریم و از عذابت می‌ترسیم. بی‌گمان عذاب تو به کافران می‌رسد.',
    'اې الله، یوازې ستا عبادت کوو، ستا لپاره لمونځ او سجده کوو؛ ستا لوري ته هڅه او بیړه کوو، ستا د رحمت هیله لرو او ستا له عذابه وېرېږو. بېشکه ستا عذاب پر کافرانو رسېږي.',
    'O Allah, You alone we worship; for You we pray and prostrate. We strive and hasten toward You, hope for Your mercy, and fear Your punishment. Surely Your punishment reaches the disbelievers.',
    'Allah’ım, yalnız Sana kulluk eder; Senin için namaz kılar ve secde ederiz. Sana doğru çaba gösterir ve koşarız; rahmetini umar, azabından korkarız. Şüphesiz azabın kâfirlere ulaşır.',
  ),
];

const DUROOD_CHUNKS: MemorizeChunk[] = [
  chunk(
    'اَللّٰهُمَّ صَلِّ عَلٰى مُحَمَّدٍ وَعَلٰى آلِ مُحَمَّدٍ كَمَا صَلَّيْتَ عَلٰى إِبْرَاهِيمَ وَعَلٰى آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ',
    'خدایا درود بفرست بر محمد و بر آل محمد همانگونه که درود فرستادی بر ابراهیم و آل ابراهیم، به درستی که تو ستوده و بزرگوار هستی.',
    'خدایه درود واستوه پر محمد او پر د محمد کورنۍ لکه څنګه چې تا درود واستاوه پر ابراهیم او پر د ابراهیم کورنۍ، یقینا ته ستایلی او بزرګوار یې.',
    'O Allah, send blessings upon Muhammad and the family of Muhammad, as You sent blessings upon Ibrahim and the family of Ibrahim. Indeed, You are Praiseworthy, Glorious.',
    'Allah’ım, Muhammed’e ve Muhammed’in ailesine, İbrahim’e ve İbrahim’in ailesine salât ettiğin gibi salât eyle. Şüphesiz Sen övülensin, şereflisin.',
  ),
  chunk(
    'اَللّٰهُمَّ بَارِكْ عَلٰى مُحَمَّدٍ وَعَلٰى آلِ مُحَمَّدٍ كَمَا بَارَكْتَ عَلٰى إِبْرَاهِيمَ وَعَلٰى آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ',
    'خدایا برکت بده بر محمد و بر آل محمد همانگونه که برکت دادی بر ابراهیم و آل ابراهیم، به درستی که تو ستوده و بزرگوار هستی.',
    'خدایه برکت ورکړه محمد ته او د محمد کورنۍ ته لکه څنګه چې تا برکت ورکړ ابراهیم ته او د ابراهیم کورنۍ ته، یقینا ته ستایلی او بزرګوار یې.',
    'O Allah, bless Muhammad and the family of Muhammad, as You blessed Ibrahim and the family of Ibrahim. Indeed, You are Praiseworthy, Glorious.',
    'Allah’ım, Muhammed’e ve Muhammed’in ailesine, İbrahim’e ve İbrahim’in ailesine bereket verdiğin gibi bereket ver. Şüphesiz Sen övülensin, şereflisin.',
  ),
];

const THANA_CHUNKS: MemorizeChunk[] = [
  chunk(
    'سُبْحَانَكَ اللّٰهُمَّ وَبِحَمْدِكَ وَتَبَارَكَ اسْمُكَ وَتَعَالٰى جَدُّكَ وَلَا إِلٰهَ غَيْرُكَ',
    'پاک هستی ای الله و با ستایش تو، و مبارک است نام تو، و بلند است بزرگی تو، و هیچ معبودی جز تو نیست.',
    'پاک یې ای الله او ستا ستاینه ده، او ستا نوم بختور دی، او ستا لویي لوړه ده، او ستا پرته بل معبود نشته.',
    'Glory be to You, O Allah, and praise. Blessed is Your name, exalted is Your majesty, and there is no god but You.',
    'Sen pak ve hamd ile yücesin Allah’ım; ismin mübarek, azametin yücedir; Senden başka ilah yoktur.',
  ),
];

const FATIHA_CHUNKS: MemorizeChunk[] = [
  chunk(
    'اَلْحَمْدُ لِلّٰهِ رَبِّ الْعَالَمِينَ',
    'ستایش مخصوص الله است که پروردگار جهانیان است،',
    'ټول ستاینه د الله لپاره ده چې د ټولو عالمونو پالونکی دی،',
    'All praise be to Allah, Lord of the worlds,',
    'Hamd, âlemlerin Rabbi Allah’a mahsustur,',
  ),
  chunk(
    'الرَّحْمٰنِ الرَّحِيمِ',
    'بخشنده مهربان،',
    'ډېر مهربان،',
    'the Most Compassionate, the Most Merciful,',
    'Rahman ve Rahîm,',
  ),
  chunk(
    'مَالِكِ يَوْمِ الدِّينِ',
    'مالک روز جزا،',
    'د جزا د ورځې مالک،',
    'Master of the Day of Judgment.',
    'din gününün sahibi.',
  ),
  chunk(
    'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ',
    'تنها تو را عبادت می‌کنیم و تنها از تو کمک می‌خواهیم،',
    'موږ یوازې ستا عبادت کوو او یوازې له تا مدد غواړو،',
    'You alone we worship, and You alone we ask for help.',
    'Yalnız Sana ibadet eder, yalnız Senden yardım dileriz.',
  ),
  chunk(
    'اِهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ',
    'ما را به راه راست هدایت کن،',
    'موږ ته سمه لار وښیه،',
    'Guide us to the straight path,',
    'Bizi doğru yola ilet,',
  ),
  chunk(
    'صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّآلِّينَ',
    'راه کسانی که به آنها نعمت دادی، نه راه غضب‌شدگان و نه گمراهان.',
    'د هغو لار چې تا پرې نعمت وکړ، نه د غضب شویو لار او نه د ګمراهانو.',
    'the path of those You have blessed—not of those who incurred anger, nor of those who went astray.',
    'nimet verdiklerinin yolu; gazaba uğrayanların ve sapıkların yolu değil.',
  ),
];

export function chunksForSection(sectionId: string): MemorizeChunk[] | null {
  switch (sectionId) {
    case 'tashahhud':
      return TASHAHHUD_CHUNKS;
    case 'durood':
      return DUROOD_CHUNKS;
    case 'thana':
      return THANA_CHUNKS;
    case 'fatiha':
      return FATIHA_CHUNKS;
    case 'witr':
      return QUNOOT_CHUNKS;
    default:
      return null;
  }
}

export function chunksForQunoot(): MemorizeChunk[] {
  return QUNOOT_CHUNKS;
}
