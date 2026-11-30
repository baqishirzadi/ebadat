-- Built from data/ahadith/hadiths.curated.v1.json
-- Safe to re-run: clears curated rows by daily_index range first.
BEGIN;
DELETE FROM public.hadith_entries WHERE daily_index BETWEEN 1 AND 120;
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى',
  'عمل‌ها تنها به نیت‌هاست، و هر کس را همان است که نیت کرده است.',
  'بېشکه چې عملونه د نیتونو له مخې دي، او هر سړي ته هماغه دی چې نیت یې کړی وي.',
  'Deeds are only by intentions, and each person has only what he intended.',
  'Bukhari',
  '1',
  TRUE,
  'sahih',
  ARRAY['intention', 'sincerity']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  1,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الدِّينُ النَّصِيحَةُ',
  'دین نصیحت است.',
  'دین نصیحت دی.',
  'Religion is sincere counsel.',
  'Muslim',
  '55',
  FALSE,
  'sahih',
  ARRAY['advice', 'faith']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  2,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ صَامَ رَمَضَانَ إِيمَانًا وَاحْتِسَابًا غُفِرَ لَهُ مَا تَقَدَّمَ مِنْ ذَنْبِهِ',
  'کسی که رمضان را از روی ایمان و به امید ثواب روزه بگیرد، گناهان قبلی او بخشیده می شود.',
  'چا چې د رمضان روژه - په الله تعالی - د ایمان په وجه د ثواب په نیت ونیوله؛ نو مخکني ټول ګناهونه یې وبخښل شي.',
  'Whoever observes fasts during the month of Ramadan out of sincere faith, and hoping to attain Allah''s rewards, then all his past sins will be forgiven.',
  'Bukhari',
  '38',
  TRUE,
  'sahih',
  ARRAY['ramadan', 'fasting']::text[],
  ARRAY['ramadan']::text[],
  9,
  1,
  30,
  NULL,
  3,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ قَامَ لَيْلَةَ الْقَدْرِ إِيمَانًا وَاحْتِسَابًا غُفِرَ لَهُ مَا تَقَدَّمَ مِنْ ذَنْبِهِ',
  'هرکس شب قدر را با ایمان و امید پاداش عبادت کند، گناهان گذشته‌اش بخشیده می‌شود.',
  'څوک چې د قدر شپه په ايمان او د ثواب په نيت عبادت کړي، پخواني ګناهونه يې بښل کېږي.',
  'Whoever spends the Night of Decree in worship out of faith and hoping for reward will have their past sins forgiven.',
  'Bukhari',
  '1901',
  TRUE,
  'sahih',
  ARRAY['ramadan', 'laylat_al_qadr']::text[],
  ARRAY['laylat_al_qadr', 'ramadan']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  4,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الصَّلَاةُ نُورٌ',
  'نماز نور است.',
  'لمونځ رڼا ده.',
  'Prayer is a light.',
  'Muslim',
  '223',
  FALSE,
  'sahih',
  ARRAY['prayer', 'worship']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  'friday',
  5,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ',
  'کسی که به الله و روز آخرت ایمان دارد سخن خیر بگوید یا سکوت کند.',
  'څوک چې په الله او د آخرت په ورځ ایمان لري، نو هغه دې یا د خیر وینا وکړي او یا دې چوپ پاتې شي.',
  'Whoever believes in Allah and the Last Day should speak good or remain silent.',
  'Bukhari',
  '6018',
  TRUE,
  'sahih',
  ARRAY['manners', 'speech']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  6,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ',
  'بهترین شما کسی است که قرآن را بیاموزد، و آن را به دیگران بیاموزاند.',
  'په تاسو کې غوره هغه څوک دی چې قرآن زده کړي او نورو ته یې وښایي.',
  'The best of you is the one who learns the Quran and teaches it.',
  'Bukhari',
  '5027',
  FALSE,
  'sahih',
  ARRAY['quran', 'knowledge']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  'friday',
  7,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْمُسْلِمُ مَنْ سَلِمَ الْمُسْلِمُونَ مِنْ لِسَانِهِ وَيَدِهِ',
  'مسلمان کسی است که مسلمانان از زبان و دست او در امان باشند.',
  'مسلمان هغه څوک دی چې مسلمانان یې له ژبې او لاس څخه په امان کې وي.',
  'The Muslim is the one from whose tongue and hand the Muslims are safe.',
  'Bukhari',
  '10',
  TRUE,
  'sahih',
  ARRAY['manners', 'community']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  8,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'لاَ يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ',
  'هیچ یک از شما ایمان نمی‌برد تا این که برای برادر خود دوست بدارد آن‌چه را که برای خود دوست می دارد.',
  'په تاسو کې هیڅوک مومن کیدلی نه شي؛ تر څو چې د خپل ورور لپاره هغه څه خوښ کړي چې د ځان لپاره یې خوښوي.',
  'None of you believes until he loves for his brother what he loves for himself.',
  'Bukhari',
  '13',
  TRUE,
  'sahih',
  ARRAY['brotherhood', 'faith']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  9,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّ اللَّهَ كَتَبَ الإِحْسَانَ عَلَى كُلِّ شَيْءٍ',
  'همانا الله احسان را بر هر چیز مقرر کرده است.',
  'بېشکه الله پر هر شي احسان لیکلی دی.',
  'Allah has prescribed excellence upon everything.',
  'Muslim',
  '1955',
  FALSE,
  'sahih',
  ARRAY['ihsan', 'ethics']::text[],
  ARRAY['first_10_dhul_hijjah']::text[],
  12,
  1,
  10,
  NULL,
  10,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّ أَوَّلَ مَا نَبْدَأُ فِي يَوْمِنَا هَذَا أَنْ نُصَلِّيَ، ثُمَّ نَرْجِعَ فَنَنْحَرَ',
  'نخستین کاری که در این روزمان آغاز می‌کنیم این است که نماز بخوانیم، سپس برگردیم و قربانی کنیم.',
  'په دې ورځ مو لومړی کار دا دی چې لمونځ وکړو، بیا راګرځو او قرباني کوو.',
  'The first thing we begin with on this day of ours is to pray, then we return and offer the sacrifice.',
  'Bukhari',
  '5545',
  TRUE,
  'sahih',
  ARRAY['eid_al_adha', 'qurbani', 'prayer']::text[],
  ARRAY['eid_al_adha']::text[],
  12,
  10,
  10,
  NULL,
  11,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَا مِنْ أَيَّامٍ الْعَمَلُ الصَّالِحُ فِيهَا أَحَبُّ إِلَى اللَّهِ مِنْ هَذِهِ الأَيَّامِ',
  'هیچ روزهایی نیست که عمل صالح در آن‌ها نزد الله محبوب‌تر از این روزها باشد.',
  'هېڅ داسې ورځې نشته چې نېک عمل پکې الله ته له دې ورځو ډېر خوښ وي.',
  'There are no days in which righteous deeds are more beloved to Allah than these days.',
  'Bukhari',
  '969',
  FALSE,
  'sahih',
  ARRAY['dhul_hijjah', 'good_deeds']::text[],
  ARRAY['first_10_dhul_hijjah']::text[],
  12,
  1,
  10,
  NULL,
  12,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'أَفْضَلُ الصِّيَامِ بَعْدَ رَمَضَانَ شَهْرُ اللَّهِ الْمُحَرَّمُ',
  'بهترین روزه پس از رمضان، ماه الله محرم است.',
  'له رمضان وروسته غوره روژه د الله مياشت محرم ده.',
  'The best fast after Ramadan is in Allah''s month, Muharram.',
  'Muslim',
  '1163',
  FALSE,
  'sahih',
  ARRAY['fasting', 'muharram', 'hijri_new_year']::text[],
  ARRAY['hijri_new_year']::text[],
  1,
  1,
  1,
  NULL,
  13,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'صِيَامُ يَوْمِ عَاشُورَاءَ أَحْتَسِبُ عَلَى اللَّهِ أَنْ يُكَفِّرَ السَّنَةَ الَّتِي قَبْلَهُ',
  'امید دارم روزه عاشورا گناهان یک سال گذشته را پاک کند.',
  'هيله لرم چې د عاشورا روژه د تېر کال ګناهونه وبښي.',
  'I hope that fasting on Ashura will cleanse the sins of the past year.',
  'Muslim',
  '1162',
  FALSE,
  'sahih',
  ARRAY['ashura', 'fasting']::text[],
  ARRAY['ashura']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  14,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'غُسْلُ يَوْمِ الْجُمُعَةِ وَاجِبٌ عَلَى كُلِّ مُحْتَلِمٍ',
  'غسل روز جمعه بر هر بالغ واجب است.',
  'د جمعې غسل پر هر بالغ واجب دی.',
  'The Friday bath is obligatory upon everyone who has reached puberty.',
  'Bukhari',
  '879',
  FALSE,
  'sahih',
  ARRAY['jumuah', 'purity']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  'friday',
  15,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِذَا قُلْتَ لِصَاحِبِكَ يَوْمَ الْجُمُعَةِ أَنْصِتْ وَالإِمَامُ يَخْطُبُ فَقَدْ لَغَوْتَ',
  'اگر در روز جمعه، در حالی که امام خطبه می‌خواند، به هم‌نشینت بگویی ساکت باش، لغو کرده‌ای.',
  'که د جمعې په ورځ خپل ملګري ته ووایې چې چپ شه، په داسې حال کې چې امام خطبه وايي، نو لغو دې کړی دی.',
  'When the Imam is delivering the Khutba, and you ask your companion to keep quiet and listen, then no doubt you have done an evil act.',
  'Bukhari',
  '934',
  FALSE,
  'sahih',
  ARRAY['jumuah', 'manners']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  'friday',
  16,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'يَسِّرُوا وَلَا تُعَسِّرُوا، وَبَشِّرُوا وَلَا تُنَفِّرُوا',
  'آسان بگیرید وسختگیر نباشید، بشارت دهید و متنفر کننده نباشید.',
  '(پر خلکو) اسانتیا راولئ او سختي مه کوئ، زیری ورکړئ او خلک مه زړه توري کوئ.',
  'Make things easy and do not make them hard; give glad tidings and do not drive people away.',
  'Bukhari',
  '69',
  TRUE,
  'sahih',
  ARRAY['dawah', 'manners']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  17,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الرَّاحِمُونَ يَرْحَمُهُمُ الرَّحْمَنُ',
  'مهربانان را الله رحمان رحم می‌کند.',
  'پر رحم کوونکو باندې رحمان رحم کوي.',
  'The merciful are shown mercy by Ar-Rahman.',
  'Muslim',
  '2319',
  FALSE,
  'sahih',
  ARRAY['mercy', 'character']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  18,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الطُّهُورُ شَطْرُ الإِيمَانِ',
  'پاکی نیمی از ایمان است.',
  'طهارت د ایمان نیمایي ده.',
  'Purification is half of faith.',
  'Muslim',
  '223',
  FALSE,
  'sahih',
  ARRAY['purity', 'faith']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  'friday',
  19,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ لاَ يَرْحَمْ لاَ يُرْحَمْ',
  'کسی که رحم نکند، مورد رحمت قرار نمی گیرد.',
  'څوک چې رحم ونه کړي، پر هغه رحم نه کېږي.',
  'Whoever does not show mercy is not shown mercy.',
  'Bukhari',
  '5997',
  TRUE,
  'sahih',
  ARRAY['mercy', 'character']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  20,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'السَّاعِي عَلَى الأَرْمَلَةِ وَالْمِسْكِينِ كَالْمُجَاهِدِ فِي سَبِيلِ اللَّهِ',
  'آن که برای بیوه و بینوا می‌کوشد، مانند مجاهد در راه الله است.',
  'د کونډې او مسکین چارې کوونکی د الله په لاره کې د مجاهد په څېر دی.',
  'The one who strives for the widow and the poor is like the one who strives in the path of Allah.',
  'Bukhari',
  '5353',
  TRUE,
  'sahih',
  ARRAY['charity', 'social_justice']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  21,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'أَحَبُّ الأَعْمَالِ إِلَى اللَّهِ أَدْوَمُهَا وَإِنْ قَلَّ',
  'محبوب‌ترین اعمال نزد خدا، پایدارترین آن‌هاست، هرچند اندک باشد.',
  'الله ته تر ټولو خوښ عمل هغه دی چې دوام ولري، که څه هم لږ وي.',
  'The deeds most beloved to Allah are the most regular, even if they are few.',
  'Bukhari',
  '6464',
  TRUE,
  'sahih',
  ARRAY['consistency', 'worship']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  22,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ طَرِيقًا إِلَى الْجَنَّةِ',
  'هر که راهی را در جستجوی دانش بپیماید، خدا به سبب آن راهی به سوی بهشت برایش آسان می‌کند.',
  'څوک چې د علم د لټون لپاره لار ونیسي، الله به پرې د جنت لار ورته اسانه کړي.',
  'Whoever travels a path seeking knowledge, Allah makes easy for him by it a path to Paradise.',
  'Muslim',
  '2699',
  FALSE,
  'sahih',
  ARRAY['knowledge', 'education']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  'friday',
  23,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّ اللَّهَ لاَ يَنْظُرُ إِلَى صُوَرِكُمْ وَأَمْوَالِكُمْ وَلَكِنْ يَنْظُرُ إِلَى قُلُوبِكُمْ وَأَعْمَالِكُمْ',
  'الله متعال به چهره ها، و اموال شما نگاه نمی کند، بلکه به قلب ها و اعمال شما می نگرد.',
  'الله تعالی ستاسو شکلونو او مالونو ته نه ګوري، بلکې هغه ستاسو زړونو او عملونو ته ګوري.',
  'Verily Allah does not look to your faces and your wealth but He looks to your heart and to your deeds.',
  'Muslim',
  '2564',
  FALSE,
  'sahih',
  ARRAY['heart', 'sincerity']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  24,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْبِرُّ حُسْنُ الْخُلُقِ',
  'نیکی، خوش‌اخلاقی است.',
  'نیکي ښه اخلاق دي.',
  'Righteousness is good character.',
  'Muslim',
  '2553',
  FALSE,
  'sahih',
  ARRAY['ethics', 'character']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  25,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّ اللَّهَ جَمِيلٌ يُحِبُّ الْجَمَالَ',
  'خدا زیباست و زیبایی را دوست دارد.',
  'الله ښکلی دی او ښکلا خوښوي.',
  'Allah is beautiful and He loves beauty.',
  'Muslim',
  '91',
  FALSE,
  'sahih',
  ARRAY['beauty', 'ethics']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  26,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ غَشَّنَا فَلَيْسَ مِنَّا',
  'هرکس با ما فریب‌کاری کند از ما نیست.',
  'څوک چې دوکه راکړي، له موږ څخه نه دی.',
  'Whoever deceives us is not one of us.',
  'Muslim',
  '102',
  FALSE,
  'sahih',
  ARRAY['honesty', 'business']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  27,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْيَدُ الْعُلْيَا خَيْرٌ مِنَ الْيَدِ السُّفْلَى',
  'دست بالا از دست پایین بهتر است.',
  'پورته لاس له ښکته لاس څخه غوره دی.',
  'The upper hand is better than the lower hand.',
  'Bukhari',
  '1429',
  TRUE,
  'sahih',
  ARRAY['charity', 'generosity']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  28,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ فَرَّجَ عَنْ مُسْلِمٍ كُرْبَةً ... فَرَّجَ اللَّهُ عَنْهُ كُرْبَةً مِنْ كُرَبِ يَوْمِ القِيَامَةِ',
  'هرکس گرفتاری مسلمانی را برطرف کند، خدا گرفتاری او را در قیامت برطرف می‌کند.',
  'څوک چې د مسلمان ستونزه لرې کړي، الله به د قيامت په ورځ د هغه ستونزه لرې کړي.',
  'Whoever relieves a Muslim of a distress, Allah will relieve him of a distress among the distresses of the Day of Resurrection.',
  'Muslim',
  '2699',
  FALSE,
  'sahih',
  ARRAY['helping_others', 'community']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  29,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ سَتَرَ مُسْلِمًا سَتَرَهُ اللَّهُ فِي الدُّنْيَا وَالآخِرَةِ',
  'هرکس عیب مسلمانی را بپوشاند، خدا در دنیا و آخرت عیب او را می‌پوشاند.',
  'څوک چې د مسلمان عيب پټ کړي، الله به يې دنيا او آخرت کې عيب پټ کړي.',
  'Whoever covers (the sin of) a Muslim, Allah will cover him (his sin) in this world and in the Hereafter.',
  'Muslim',
  '2699',
  FALSE,
  'sahih',
  ARRAY['privacy', 'character']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  30,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِذَا مَاتَ الإِنْسَانُ انْقَطَعَ عَمَلُهُ إِلَّا مِنْ ثَلاَثٍ: صَدَقَةٍ جَارِيَةٍ ...',
  'هرگاه انسان بمیرد، عملش قطع می‌شود مگر از سه چیز: صدقهٔ جاریه.',
  'کله چې انسان مړ شي، عمل یې پرې کېږي پرته له درېیو شیانو: روانه صدقه.',
  'When a person dies, his deeds are cut off except for three things: ongoing charity.',
  'Muslim',
  '1631',
  FALSE,
  'sahih',
  ARRAY['charity', 'legacy']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  31,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْمُؤْمِنُ الْقَوِيُّ خَيْرٌ وَأَحَبُّ إِلَى اللَّهِ مِنَ الْمُؤْمِنِ الضَّعِيفِ',
  'مؤمن نیرومند بهتر و نزد الله دوست‌داشتنی‌تر از مؤمن ناتوان است.',
  'قوي مؤمن الله ته له کمزوري مؤمنه غوره او ډېر محبوب دی.',
  'The strong believer is better and more beloved to Allah than the weak believer.',
  'Muslim',
  '2664',
  FALSE,
  'sahih',
  ARRAY['strength', 'mindset']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  32,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'احْرِصْ عَلَى مَا يَنْفَعُكَ وَاسْتَعِنْ بِاللَّهِ وَلاَ تَعْجِزْ',
  'بر آنچه برایت سودمند است حریص باش، از خدا کمک بخواه و ناتوان نشو.',
  'پر هغه څه حريص اوسه چې تا ته ګټه رسوي، له الله مرسته وغواړه او مه کمزوری کېږه.',
  'Be keen on what benefits you, seek help from Allah, and do not give up.',
  'Muslim',
  '2664',
  FALSE,
  'sahih',
  ARRAY['mindset', 'tawakkul']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  33,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'لاَ تَحْقِرَنَّ مِنَ الْمَعْرُوفِ شَيْئًا وَلَوْ أَنْ تَلْقَى أَخَاكَ بِوَجْهٍ طَلْقٍ',
  'هیچ چیزی از نیکوئی را ناچیز مشمار، حتی اگر برادرت را با چهره ای بشاش ملاقات کنی.',
  'له ښېګڼې څخه څه شی سپک مه ګڼه، اګر که د خپل ورور سره په ورین تندي مخامخ شې.',
  'Do not regard any act of kindness as insignificant, even if it is meeting your brother with a cheerful face.',
  'Muslim',
  '2626',
  FALSE,
  'sahih',
  ARRAY['manners', 'community']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  34,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّمَا يَرْحَمُ اللَّهُ مِنْ عِبَادِهِ الرُّحَمَاءَ',
  'الله تنها به بندگان مهربان خود رحم می‌کند.',
  'الله تعالی پر خپلو مهربانو بندګانو رحم کوي.',
  'Allah shows mercy only to His merciful servants.',
  'Bukhari',
  '7376',
  TRUE,
  'sahih',
  ARRAY['mercy', 'character']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  35,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْمَرْءُ مَعَ مَنْ أَحَبَّ',
  'هر شخصی با کسی خواهد بود که او را دوست دارد.',
  'انسان به له هغه چا سره وي چې مينه ورسره لري.',
  'A person will be with those they love.',
  'Bukhari',
  '6169',
  TRUE,
  'sahih',
  ARRAY['love', 'faith']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  36,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'نِعْمَتَانِ مَغْبُونٌ فِيهِمَا كَثِيرٌ مِنَ النَّاسِ: الصِّحَّةُ وَالْفَرَاغُ',
  'دو نعمت است که بسیاری از مردم در آن‌ها زیان‌کارند: تندرستی و فراغت.',
  'دوه نعمتونه داسې دي چې ډېری خلک یې له پامه غورځوي: روغتیا او فارغ وخت.',
  'There are two blessings that many people are deceived into losing: health and free time.',
  'Bukhari',
  '6412',
  FALSE,
  'sahih',
  ARRAY['gratitude', 'mindset']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  37,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'اتَّقُوا النَّارَ وَلَوْ بِشِقِّ تَمْرَةٍ',
  'از آتش بپرهیزید، اگرچه با نیم خرما باشد.',
  'له اوره ځان وساتئ، که څه هم د نیمې کجورې په اندازه وي.',
  'Guard yourselves against the Fire, even with half a date.',
  'Bukhari',
  '1417',
  TRUE,
  'sahih',
  ARRAY['taqwa', 'charity']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  38,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْكَلِمَةُ الطَّيِّبَةُ صَدَقَةٌ',
  'سخن نیک صدقه است.',
  'ښه خبره صدقه ده.',
  'A kind word is charity.',
  'Muslim',
  '1009',
  TRUE,
  'sahih',
  ARRAY['charity', 'speech']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  39,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'لَا تَحَاسَدُوا، وَلَا تَبَاغَضُوا، وَلَا تَدَابَرُوا، وَكُونُوا عِبَادَ اللَّهِ إِخْوَانًا',
  'به یکدیگر حسد نورزید، با یکدیگر کینه نورزید، به یکدیگر پشت نکنید، و بندگان الله و برادر یکدیگر باشید.',
  'له یو بل سره حسد مه کوئ، له یو بل سره کینه مه کوئ، یو بل ته شا مه اړوئ، او د الله بندګان او وروڼه اوسئ.',
  'Do not envy one another, do not hate one another, do not turn your backs on one another, and be servants of Allah, brothers to one another.',
  'Bukhari',
  '6065',
  TRUE,
  'sahih',
  ARRAY['brotherhood', 'character']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  40,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ كَانَ فِي حَاجَةِ أَخِيهِ كَانَ اللَّهُ فِي حَاجَتِهِ',
  'هرکه در نیاز برادرش باشد، خدا در نیاز او خواهد بود.',
  'څوک چې د خپل ورور اړتیا پوره کړي، الله به د هغه اړتیا پوره کړي.',
  'Whoever is attending to his brother’s need, Allah is attending to his need.',
  'Bukhari',
  '2442',
  TRUE,
  'sahih',
  ARRAY['helping_others', 'brotherhood']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  41,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'لَا يَحِلُّ لِمُسْلِمٍ أَنْ يَهْجُرَ أَخَاهُ فَوْقَ ثَلَاثٍ',
  'برای هیچ مسلمانی روا نیست که برادرش را بیش از سه روز ترک کند.',
  'مسلمان ته روا نه ده چې له خپل ورور سره تر درې ورځو ډېر قهر پاتې شي.',
  'It is not lawful for a man to desert his brother Muslim for more than three nights.',
  'Bukhari',
  '6077',
  TRUE,
  'sahih',
  ARRAY['reconciliation', 'manners']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  42,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ يَرِدِ اللَّهُ بِهِ خَيْرًا يُفَقِّهْهُ فِي الدِّينِ',
  'هر که را الله برایش خیر بخواهد، او را در دین دانا می‌کند.',
  'د چا لپاره چې الله جل جلاله د خیر اراده وکړي نو هغه ته په دین کې پوهه ورکړي.',
  'If Allah wants to do good to a person, He makes him comprehend the religion.',
  'Bukhari',
  '71',
  TRUE,
  'sahih',
  ARRAY['knowledge', 'faith']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  'friday',
  43,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْحَيَاءُ شُعْبَةٌ مِنَ الإِيمَانِ',
  'حیا شاخه‌ای از ایمان است.',
  'حيا د ايمان يوه څانګه ده.',
  'Modesty is a branch of faith.',
  'Bukhari',
  '9',
  TRUE,
  'sahih',
  ARRAY['modesty', 'faith']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  44,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ بَنَى لِلَّهِ مَسْجِدًا بَنَى اللَّهُ لَهُ بَيْتًا فِي الْجَنَّةِ',
  'هر که برای خدا مسجدی بسازد، خدا برای او در بهشت خانه‌ای می‌سازد.',
  'څوک چې د الله لپاره جومات جوړ کړي، الله به ورته په جنت کې کور جوړ کړي.',
  'Whoever builds a mosque for Allah, Allah builds for him a house in Paradise.',
  'Bukhari',
  '450',
  TRUE,
  'sahih',
  ARRAY['mosque', 'charity']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  'friday',
  45,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّ مِنْ خِيَارِكُمْ أَحْسَنَكُمْ أَخْلَاقًا',
  'همانا بهترین شما، خوش اخلاق ترین شماست.',
  'یقینا چې په تاسو کې غوره هغه څوک دی چې ښه اخلاق ولري.',
  'Among the best of you are those with the finest character.',
  'Bukhari',
  '6035',
  TRUE,
  'sahih',
  ARRAY['character', 'akhlaq']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  46,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِذَا أَقْبَلَ اللَّيْلُ مِنْ هَا هُنَا وَأَدْبَرَ النَّهَارُ مِنْ هَا هُنَا فَقَدْ أَفْطَرَ الصَّائِمُ',
  'هرگاه شب از این سو روی آورد و روز از این سو پشت کند، روزه‌دار افطار کرده است.',
  'کله چې شپه راشي او ورځ ولاړه شي، روژه دار افطار کړی دی.',
  'When the night approaches from this side and the day departs from that side, the fasting person has broken the fast.',
  'Bukhari',
  '1954',
  FALSE,
  'sahih',
  ARRAY['ramadan', 'fasting']::text[],
  ARRAY['ramadan']::text[],
  9,
  1,
  30,
  NULL,
  47,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'كَانَ رَسُولُ اللَّهِ أَجْوَدَ النَّاسِ، وَكَانَ أَجْوَدَ مَا يَكُونُ فِي رَمَضَانَ',
  'رسول الله سخاوتمندترین مردم بود، و سخاوتمندترین حالت او در رمضان بود.',
  'رسول الله تر ټولو سخي و، او تر ټولو سخي حالت یې په رمضان کې و.',
  'The Prophet was the most generous of people, and he was even more generous in Ramadan.',
  'Bukhari',
  '1902',
  TRUE,
  'sahih',
  ARRAY['ramadan', 'generosity']::text[],
  ARRAY['ramadan']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  48,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'تَسَحَّرُوا فَإِنَّ فِي السَّحُورِ بَرَكَةً',
  'سحری بخورید، زیرا در سحری برکت است.',
  'پېشلمی وکړئ، ځکه چې په پېشلمي کې برکت دی.',
  'Take the pre-dawn meal, for there is blessing in it.',
  'Bukhari',
  '1923',
  TRUE,
  'sahih',
  ARRAY['ramadan', 'barakah']::text[],
  ARRAY['ramadan']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  49,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'صِيَامُ يَوْمِ عَرَفَةَ أَحْتَسِبُ عَلَى اللَّهِ أَنْ يُكَفِّرَ السَّنَةَ الَّتِي قَبْلَهُ وَالسَّنَةَ الَّتِي بَعْدَهُ',
  'روزهٔ روز عرفه را از خدا امید دارم که سال پیش و سال پس را بپوشاند.',
  'د عرفې د ورځې روژه له الله څخه هيله لرم چې تېر کال او راتلونکی کال وبښي.',
  'I hope from Allah that fasting the Day of Arafah will cover the year before it and the year after it.',
  'Muslim',
  '1162',
  FALSE,
  'sahih',
  ARRAY['arafah', 'fasting']::text[],
  ARRAY['arafah']::text[],
  12,
  9,
  9,
  NULL,
  50,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَا مِنْ يَوْمٍ أَكْثَرَ مِنْ أَنْ يُعْتِقَ اللَّهُ فِيهِ عَبْدًا مِنَ النَّارِ مِنْ يَوْمِ عَرَفَةَ',
  'الله متعال در هیچ روزی به اندازه ی روز عرفه، بندگان را از آتش جهنم آزاد نمی کند.',
  'د عرفې له ورځې زياته بله ورځ نشته چې الله پکې بندګان له اوره آزاد کړي.',
  'There is no day when God sets free more servants from Hell than the Day of ''Arafa.',
  'Muslim',
  '1348',
  FALSE,
  'sahih',
  ARRAY['arafah', 'mercy']::text[],
  ARRAY['arafah']::text[],
  12,
  9,
  9,
  NULL,
  51,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'أَيَّامُ التَّشْرِيقِ أَيَّامُ أَكْلٍ وَشُرْبٍ وَذِكْرٍ لِلَّهِ',
  'ایام تشریق روزهای خوردن، نوشیدن و یاد خداست.',
  'د تشریق ورځې د خوراک، څښاک او د الله د ذکر ورځې دي.',
  'The days of Tashreeq are days of eating, drinking, and remembering Allah.',
  'Muslim',
  '1141',
  FALSE,
  'sahih',
  ARRAY['tashreeq', 'dhikr']::text[],
  ARRAY['tashreeq']::text[],
  12,
  11,
  13,
  NULL,
  52,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'أَحَبُّ الْكَلَامِ إِلَى اللَّهِ أَرْبَعٌ: سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ',
  'محبوب‌ترین سخن نزد الله چهار است: سبحان الله، الحمد لله، لا إله إلا الله، و الله اکبر.',
  'الله ته تر ټولو خوښې خبرې څلور دي: سبحان الله، الحمدلله، لا اله الا الله او الله اکبر.',
  'The words most beloved to Allah are four: SubhanAllah, Alhamdulillah, La ilaha illallah, and Allahu Akbar.',
  'Muslim',
  '2137',
  FALSE,
  'sahih',
  ARRAY['dhikr', 'worship']::text[],
  ARRAY['tashreeq']::text[],
  12,
  11,
  13,
  NULL,
  53,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'أَحَبُّ الْبِلَادِ إِلَى اللَّهِ مَسَاجِدُهَا',
  'محبوب‌ترین سرزمین‌ها نزد خدا، مسجدهای آن‌هاست.',
  'الله ته تر ټولو خوښې ځمکې، جوماتونه یې دي.',
  'The lands most beloved to Allah are their mosques.',
  'Muslim',
  '671',
  FALSE,
  'sahih',
  ARRAY['mosque', 'worship']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  'friday',
  54,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ دَلَّ عَلَى خَيْرٍ فَلَهُ مِثْلُ أَجْرِ فَاعِلِهِ',
  'هر که به خیری راهنمایی کند، پاداشی مانند انجام‌دهندهٔ آن دارد.',
  'چا چې د یو ښه کار لارښوونه وکړه، هغه لره د هغه کار د تر سره کوونکي په څېر اجر دی.',
  'Whoever points to a good deed has the same reward as the one who does it.',
  'Muslim',
  '1893',
  FALSE,
  'sahih',
  ARRAY['guidance', 'good_deeds']::text[],
  ARRAY['first_10_dhul_hijjah']::text[],
  12,
  1,
  10,
  NULL,
  55,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّ اللهَ رَفِيقٌ يُحِبُّ الرِّفْقَ',
  'همانا الله نرم‌خو است و نرمی را دوست دارد.',
  'بېشکه الله نرم دی او نرمي خوښوي.',
  'Allah is gentle and loves gentleness.',
  'Bukhari',
  '6927',
  TRUE,
  'sahih',
  ARRAY['gentleness', 'character']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  56,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'لَا يَدْخُلُ الْجَنَّةَ قَاطِعٌ',
  'قطع کنندۀ پیوند خویشاوندی وارد بهشت نمی شود.',
  'خپلوي پرې کوونکی به جنت ته داخل نه شي.',
  'The person who severs the bond of kinship will not enter Paradise.',
  'Bukhari',
  '5984',
  TRUE,
  'sahih',
  ARRAY['family', 'relationships']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  57,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ أَحَبَّ أَنْ يُبْسَطَ لَهُ فِي رِزْقِهِ وَيُنْسَأَ لَهُ فِي أَثَرِهِ فَلْيَصِلْ رَحِمَهُ',
  'هر کی دوست دارد رزق وی افزایش یابد، و اجل وی به تأخیر بیافتد، پس صله ی رحمی کند.',
  'څوک چې دا غواړي چې روزي يې پراخه شي او عمر يې اوږد شي، نو خپلوي دې وپالي.',
  'Whoever loves that he be granted more wealth and that his lease of life be prolonged then he should keep good relations with his Kith and kin.',
  'Bukhari',
  '5986',
  TRUE,
  'sahih',
  ARRAY['family', 'barakah']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  58,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'أَنَا عِنْدَ ظَنِّ عَبْدِي بِي',
  'من نزد گمان بنده‌ام نسبت به خودم هستم.',
  'الله تعالی فرمايي: زه د خپل بنده له ګمان سره سم يم.',
  'I am as My servant thinks of Me.',
  'Bukhari',
  '7405',
  FALSE,
  'sahih',
  ARRAY['dua', 'tawakkul']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  59,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'كَلِمَتَانِ خَفِيفَتَانِ عَلَى اللِّسَانِ، ثَقِيلَتَانِ فِي الْمِيزَانِ، حَبِيبَتَانِ إِلَى الرَّحْمَنِ',
  'دو کلمه وجود دارد که بر زبان آسان گفته می شود، و در ترازوی اعمال سنگین هستند، و در نزد الله رحمان محبوبیت دارد.',
  'دوه کلمې دي چې په ژبه سپکې، په تله کې درنې او رحمان - ذات - ته محبوبې دي.',
  'Two words are light on the tongue, heavy on the scale, and beloved to the Most Merciful.',
  'Bukhari',
  '6406',
  TRUE,
  'sahih',
  ARRAY['dhikr', 'worship']::text[],
  ARRAY['tashreeq']::text[],
  12,
  11,
  13,
  NULL,
  60,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'أَيُّ الْعَمَلِ أَحَبُّ إِلَى اللَّهِ؟ قَالَ: الصَّلَاةُ لِوَقْتِهَا، قَالَ: ثُمَّ أَيٌّ؟ قَالَ: بِرُّ الْوَالِدَيْنِ',
  'کدام عمل نزد خدا محبوب‌تر است؟ فرمود: نماز به وقتش، گفت: بعد از آن؟ فرمود: نیکی به والدین.',
  'کوم عمل الله ته ډېر خوښ دی؟ وفرمايل: لمونځ په خپل وخت، وويل: بيا؟ وفرمايل: د مور او پلار سره نېکي.',
  'Which deed is most beloved to Allah? He said: Prayer at its time. He said: Then which? He said: Kindness to parents.',
  'Bukhari',
  '527',
  TRUE,
  'sahih',
  ARRAY['parents', 'worship', 'good_deeds']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  61,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْجَنَّةُ تَحْتَ أَقْدَامِ الأُمَّهَاتِ',
  'بهشت زیر پای مادران است.',
  'جنت د مینو لاندې ده.',
  'Paradise lies at the feet of mothers.',
  'Nasai',
  '3104',
  FALSE,
  'hasan',
  ARRAY['parents', 'family', 'mercy']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  62,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'وَالَّذِي نَفْسِي بِيَدِهِ لاَ يُؤْمِنُ عَبْدٌ حَتَّى يُحِبَّ لأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ مِنَ الْخَيْرِ',
  'سوگند به آنکه جانم در دست اوست، بنده ایمان ندارد تا برای برادرش از خیر همان را بخواهد که برای خود می‌خواهد.',
  'قسم د هغه چې زما روح يې په خپل لاس کې ده، بنده ايمان نه لري تر څو چې د خپل ورور لپاره له خیره هغه څه وغواړي چې ځان ته يې غواړي.',
  'By Him in Whose hand is my soul, a servant does not truly believe until they wish for their brother the good they wish for themselves.',
  'Bukhari',
  '13',
  TRUE,
  'sahih',
  ARRAY['neighbors', 'brotherhood', 'faith']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  63,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الآخِرِ فَلْيُكْرِمْ جَارَهُ',
  'هر که به خدا و روز آخرت ایمان دارد، همسایه‌اش را گرامی بدارد.',
  'څوک چې پر الله او د آخرت پر ورځ ایمان لري، خپل ګاونډي ته دې عزت وکړي.',
  'Whoever believes in Allah and the Last Day should honor his neighbor.',
  'Bukhari',
  '6014',
  TRUE,
  'sahih',
  ARRAY['neighbors', 'manners', 'community']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  64,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الآخِرِ فَلْيُكْرِمْ ضَيْفَهُ',
  'هر که به الله و روز آخرت ایمان دارد، مهمانش را گرامی بدارد.',
  'څوک چې پر الله او د آخرت پر ورځ ایمان لري، خپل مېلمه دې عزت کړي.',
  'Whoever believes in Allah and the Last Day should honor his guest.',
  'Bukhari',
  '6138',
  TRUE,
  'sahih',
  ARRAY['hospitality', 'guests', 'manners']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  65,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'أَنَا وَكَافِلُ الْيَتِيمِ فِي الْجَنَّةِ هَكَذَا',
  'من و سرپرست یتیم در بهشت این‌گونه‌ایم.',
  'زه او د یتیم ساتونکی په جنت کې همداسې یو.',
  'I and the guardian of the orphan will be in Paradise like this.',
  'Bukhari',
  '6005',
  TRUE,
  'sahih',
  ARRAY['orphans', 'charity', 'mercy']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  66,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَطْلُ الْغَنِيِّ ظُلْمٌ',
  'تأخیر توانگر در پرداخت بدهی، ظلم است.',
  'د شتمن سړي پور ورکول ځنډول ظلم دی.',
  'A wealthy person’s delay in paying a debt is wrongdoing.',
  'Bukhari',
  '2300',
  FALSE,
  'sahih',
  ARRAY['debt', 'business', 'social_justice']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  67,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'التَّاجِرُ الصَّدُوقُ الأَمِينُ مَعَ النَّبِيِّينَ وَالصِّدِّيقِينَ وَالشُّهَدَاءِ',
  'تاجر راستگو و امین با پیامبران و صدیقان و شهیدان است.',
  'رښتينی او امانتدار سوداګر له نبيانو، صدیقانو او شهیدانو سره دی.',
  'The honest, trustworthy merchant is with the prophets, the truthful, and the martyrs.',
  'Tirmidhi',
  '1209',
  FALSE,
  'hasan',
  ARRAY['business', 'honesty', 'character']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  68,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّ الظُّلْمَ ظُلُمَاتٌ يَوْمَ الْقِيَامَةِ',
  'همانا ظلم در روز قیامت تاریکی‌هاست.',
  'ظلم د قیامت په ورځ تیارۍ دي.',
  'Oppression is the darkness on the Day of Resurrection.',
  'Bukhari',
  '2315',
  TRUE,
  'sahih',
  ARRAY['social_justice', 'ethics', 'end_times']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  69,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الدُّنْيَا سِجْنُ الْمُؤْمِنِ وَجَنَّةُ الْكَافِرِ',
  'دنیا برای مؤمن زندان و برای کافر بهشت است.',
  'دنیا د مؤمن لپاره زندان او د کافر لپاره جنت دی.',
  'The world is a prison-house for a believer and Paradise for a non-believer.',
  'Muslim',
  '2956',
  FALSE,
  'sahih',
  ARRAY['travel', 'faith', 'mindset']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  70,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ بَنَى مَسْجِدًا لِلَّهِ بَنَى اللَّهُ لَهُ بَيْتًا فِي الْجَنَّةِ',
  'هر که مسجدی برای خدا بسازد، خدا برای او در بهشت خانه‌ای می‌سازد.',
  'څوک چې د الله لپاره جومات جوړ کړي، الله به ورته په جنت کې کور جوړ کړي.',
  'Whoever builds a mosque for Allah, Allah builds for him a house in Paradise.',
  'Bukhari',
  '450',
  TRUE,
  'sahih',
  ARRAY['mosque', 'charity', 'good_deeds']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  71,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'لاَ تَدْخُلُوا الْجَنَّةَ حَتَّى تُؤْمِنُوا وَلاَ تُؤْمِنُوا حَتَّى تَحَابُّوا',
  'وارد بهشت نمی‌شوید مگر اینکه ایمان آورید، و ایمان نمی‌آورید مگر اینکه یکدیگر را دوست بدارید.',
  'جنت ته ننوځئ نه تر څو چې ايمان راوړئ، او ايمان نه راوړئ نه تر څو چې يو بل مینه وکړئ.',
  'You will not enter Paradise until you believe, and you will not believe until you love one another.',
  'Muslim',
  '54',
  FALSE,
  'sahih',
  ARRAY['brotherhood', 'community', 'faith']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  72,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'اتَّقُوا اللَّهَ حَيْثُمَا كُنْتُمْ، وَأَتْبِعُوا السَّيِّئَةَ الْحَسَنَةَ تَمْحُهَا، وَخَالِقُوا النَّاسَ بِخُلُقٍ حَسَنٍ',
  'هر جا که هستید از خدا بترسید، بدی را با نیکی بپوشانید، و با مردم با اخلاق نیک رفتار کنید.',
  'هر چېرته چې ياست له الله ووېرېږئ، بدي د نېکۍ سره پټه کړئ، او له خلکو سره ښه اخلاق وکړئ.',
  'Fear Allah wherever you are, follow a bad deed with a good one to erase it, and treat people with good character.',
  'Tirmidhi',
  '1987',
  FALSE,
  'hasan',
  ARRAY['akhlaq', 'manners', 'character']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  73,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ لَمْ يَرْحَمْ صَغِيرَنَا وَيُوَقِّرْ كَبِيرَنَا فَلَيْسَ مِنَّا',
  'هر که به کوچک ما رحم نکند و بزرگ ما را گرامی ندارد، از ما نیست.',
  'څوک چې زموږ کوچنیانو ته رحم ونه کړي او لویانو ته درناوی ونه کړي، زموږ څخه نه دی.',
  'Whoever does not show mercy to our young and honor our elders is not one of us.',
  'Tirmidhi',
  '1919',
  FALSE,
  'hasan',
  ARRAY['family', 'manners', 'community']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  74,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْمُسْلِمُ أَخُو الْمُسْلِمِ لاَ يَظْلِمُهُ وَلاَ يُسْلِمُهُ',
  'مسلمان برادر مسلمان است؛ به او ستم نمی‌کند و او را وا نمی‌گذارد.',
  'مسلمان د مسلمان ورور دی؛ پرې ظلم نه کوي او نه یې پرېږدي.',
  'A Muslim is the brother of a Muslim: he does not wrong him and does not abandon him.',
  'Bukhari',
  '2442',
  TRUE,
  'sahih',
  ARRAY['brotherhood', 'social_justice', 'community']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  75,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ نَفَّسَ عَنْ مُؤْمِنٍ كُرْبَةً مِنْ كُرَبِ الدُّنْيَا نَفَّسَ اللَّهُ عَنْهُ كُرْبَةً مِنْ كُرَبِ يَوْمِ الْقِيَامَةِ',
  'هرکس یکی از مشکل‌های مومن را در دنیا رفع کند الله متعال در روز قیامت سختی و مشکل‌های او را رفع می‌کند.',
  'څوک چې له یو مومن څخه یوه دنیوي ستونزه لرې کړي، الله جل جلاله به ترې د قیامت له ستونزو او سختیو څخه یوه لرې کړي.',
  'Whoever relieves a believer of one of the distresses of this world, Allah will relieve him of one of the distresses of the Day of Resurrection.',
  'Muslim',
  '2699',
  FALSE,
  'sahih',
  ARRAY['helping_others', 'mercy', 'community']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  76,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'اتَّقُوا النَّارَ وَلَوْ بِشِقِّ تَمْرَةٍ',
  'از آتش بپرهیزید، اگرچه با نیم خرما باشد.',
  'له اوره ځان وساتئ، که څه هم د نیمې کجورې په اندازه وي.',
  'Guard yourselves against the Fire, even with half a date.',
  'Bukhari',
  '1413',
  TRUE,
  'sahih',
  ARRAY['charity', 'taqwa', 'generosity']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  77,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'طَعَامُ الْوَاحِدِ يَكْفِي الاِثْنَيْنِ وَطَعَامُ الاِثْنَيْنِ يَكْفِي الأَرْبَعَةَ',
  'غذای یک نفر برای دو نفر کافی است و غذای دو نفر برای چهار نفر.',
  'د يو سړي خوراک دوو ته بسېږي او د دوو سړو خوراک څلورو ته.',
  'The food of one person suffices two, and the food of two suffices four.',
  'Muslim',
  '2059',
  FALSE,
  'sahih',
  ARRAY['hospitality', 'guests', 'generosity']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  78,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّمَا الْأَعْمَالُ بِالْخَوَاتِيمِ',
  'اعمال به پایان‌ها بستگی دارد.',
  'اعمال د پایونو پر بنسټ دي.',
  'Deeds are judged by their endings.',
  'Bukhari',
  '6609',
  FALSE,
  'sahih',
  ARRAY['consistency', 'faith', 'mindset']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  79,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ طَرِيقًا إِلَى الْجَنَّةِ',
  'هر که راهی را در جستجوی دانش بپیماید، خدا به سبب آن راهی به سوی بهشت برایش آسان می‌کند.',
  'څوک چې د علم د لټون لپاره لار ونیسي، الله به پرې د جنت لار ورته اسانه کړي.',
  'Whoever travels a path seeking knowledge, Allah makes easy for him by it a path to Paradise.',
  'Muslim',
  '2699',
  FALSE,
  'sahih',
  ARRAY['education', 'knowledge', 'guidance']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  80,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ كَذَبَ عَلَيَّ مُتَعَمِّدًا فَلْيَتَبَوَّأْ مَقْعَدَهُ مِنَ النَّارِ',
  'کسی که به عمد بر من دروغ بندد، جایگاه خود را در آتش مهیا سازد.',
  'څوک چې په ما باندې په قصد دروغ ووایي، خپل ځای دې په اور کې تیار کړي.',
  'Whoever deliberately lies about me, let him take his seat in the Fire.',
  'Bukhari',
  '107',
  TRUE,
  'sahih',
  ARRAY['speech', 'honesty', 'prophet']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  81,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'لاَ يَرْحَمُ اللَّهُ مَنْ لاَ يَرْحَمُ النَّاسَ',
  'کسی که بالای مردم رحم نمی کند، الله متعال به او رحم نخواهد کرد.',
  'څوک چې پر خلکو رحم نه کوي، الله تعالی به پر هغه رحم ونه کړي.',
  'Allah does not show mercy to whoever does not show mercy to people.',
  'Bukhari',
  '5997',
  FALSE,
  'sahih',
  ARRAY['mercy', 'community', 'character']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  82,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْبِرُّ حُسْنُ الْخُلُقِ',
  'نیکی، خوش‌اخلاقی است.',
  'نیکي ښه اخلاق دي.',
  'Righteousness is good character.',
  'Muslim',
  '2553',
  FALSE,
  'sahih',
  ARRAY['akhlaq', 'character', 'good_deeds']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  83,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّ اللَّهَ طَيِّبٌ لاَ يَقْبَلُ إِلاَّ طَيِّبًا',
  'همانا الله پاک است و جز پاک را نمی‌پذیرد.',
  'بېشکه الله پاک دی او یوازې پاک شی قبلوي.',
  'Allah is pure and accepts only what is pure.',
  'Muslim',
  '1015',
  FALSE,
  'sahih',
  ARRAY['purity', 'honesty', 'charity']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  84,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ كَانَتْ لَهُ أَرْضٌ فَلْيَزْرَعْهَا أَوْ لِيَمْنَحْهَا أَخَاهُ',
  'هر که زمینی دارد، آن را بکارد یا به برادرش ببخشد (تا بکاراند).',
  'څوک چې ځمکه لري، دې کره کړي يا خپل ورور ته يې ورکړي.',
  'Whoever has land should cultivate it or grant it to his brother.',
  'Bukhari',
  '2164',
  FALSE,
  'sahih',
  ARRAY['business', 'brotherhood', 'service']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  85,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْمُؤْمِنُ لِلْمُؤْمِنِ كَالْبُنْيَانِ يَشُدُّ بَعْضُهُ بَعْضًا',
  'مؤمن برای مؤمن مانند بنایی است که یکدیگر را محکم می‌کنند.',
  'مومن د مومن لپاره داسې دی لکه ودانۍ چې يو بل يې پياوړي کوي.',
  'A faithful believer to a faithful believer is like the bricks of a wall, enforcing each other.',
  'Bukhari',
  '481',
  TRUE,
  'sahih',
  ARRAY['brotherhood', 'community', 'strength']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  86,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ غَشَّ فَلَيْسَ مِنَّا',
  'هر که فریب کند، از ما نیست.',
  'څوک چې دوکه وکړي، له موږ څخه نه دی.',
  'Whoever cheats is not one of us.',
  'Muslim',
  '101',
  FALSE,
  'sahih',
  ARRAY['business', 'honesty', 'ethics']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  87,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'خَيْرُ النَّاسِ أَنْفَعُهُمْ لِلنَّاسِ',
  'بهترین مردم، سودمندترین‌شان برای مردم است.',
  'غوره خلک هغه دي چې خلکو ته تر ټولو ډېر ګټه رسوي.',
  'The best of people are those most beneficial to people.',
  'Ahmad',
  '14433',
  FALSE,
  'hasan',
  ARRAY['service', 'helping_others', 'community']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  88,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'بُعِثْتُ أَنَا وَالسَّاعَةُ كَهَاتَيْنِ',
  'من و قیامت مانند این دو فرستاده شدیم.',
  'زه او قیامت د دې دوو په څېر سره لېږل شوي یو.',
  'I and the Hour have been sent like these two.',
  'Bukhari',
  '6502',
  TRUE,
  'sahih',
  ARRAY['end_times', 'signs_of_hour', 'prophet']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  89,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّ بَيْنَ يَدَيِ السَّاعَةِ سِنِينَ خُدَّاعًا',
  'پیش از قیامت سال‌های فریبنده‌ای خواهد بود.',
  'د قیامت مخکې د فریب ورځې به وي.',
  'Before the Hour there will be years of deception.',
  'Muslim',
  '157',
  FALSE,
  'sahih',
  ARRAY['end_times', 'fitan', 'signs_of_hour']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  90,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'لاَ تَقُومُ السَّاعَةُ حَتَّى يُقْبَضَ الْعِلْمُ',
  'قیامت برنمی‌خیزد مگر آنکه علم برداشته شود.',
  'قیامت نه راځي تر څو چې علم واخيستل شي.',
  'The Hour will not come until knowledge is taken away.',
  'Bukhari',
  '80',
  FALSE,
  'sahih',
  ARRAY['end_times', 'knowledge', 'signs_of_hour']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  91,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'لاَ تَقُومُ السَّاعَةُ حَتَّى تَخْرُجَ فِتْنَةٌ تَدْعُو الْعَاقِلَ مِنْهَا',
  'قیامت برنمی‌خیزد مگر آنکه فتنه‌ای بیرون آید که عاقل را به خود می‌خواند.',
  'قیامت نه راځي تر څو چې فتنه راوځي چې عاقل يې خپلو ته راجلبوي.',
  'The Hour will not come until a trial emerges that calls the sensible person to itself.',
  'Muslim',
  '2880',
  FALSE,
  'sahih',
  ARRAY['end_times', 'fitan', 'signs_of_hour']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  92,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'يَأْتِي عَلَى النَّاسِ زَمَانٌ لاَ يَبْقَى مِنَ الإِسْلاَمِ إِلاَّ اسْمُهُ',
  'زمانی بر مردم می‌آید که از اسلام جز نامش باقی نمی‌ماند.',
  'په خلکو باندې داسې وخت راځي چې له اسلامه يوازې نوم به پاتې وي.',
  'A time will come upon people when nothing of Islam remains except its name.',
  'IbnMajah',
  '4042',
  FALSE,
  'hasan',
  ARRAY['end_times', 'fitan', 'faith']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  93,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِذَا تَطَاوَلَتِ الأَعْنَاقُ وَقَلَّتِ الأَمَانَةُ فَانْتَظِرِ السَّاعَةَ',
  'وقتی گردن‌ها دراز شود و امانت کم گردد، منتظر قیامت باش.',
  'کله چې غاړې اوږدې شي او امانت کم شي، د قیامت انتظار وباسه.',
  'When necks are stretched out and trust is scarce, expect the Hour.',
  'Bukhari',
  '1037',
  FALSE,
  'sahih',
  ARRAY['end_times', 'signs_of_hour', 'honesty']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  94,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'يُوشِكُ أَنْ يَكُونَ خَيْرَ مَالِ الْمُسْلِمِ غَنَمًا يَتْبَعُ بِهَا شَعَفَ الْجِبَالِ وَمَوَاقِعَ الْقَطْرِ',
  'نزدیک است بهترین مال مسلمان، گوسفندانی باشد که با آن‌ها کوه‌های دور و باران‌خیز را دنبال کند.',
  'نږدې ده چې د مسلمان غوره مال ولاړې وي چې له هغو سره لرې غرونه او باران‌خورې ځایونه تعقیبوي.',
  'A time is near when the best wealth of a Muslim will be sheep with which they follow distant rainy mountains.',
  'Bukhari',
  '3470',
  FALSE,
  'sahih',
  ARRAY['end_times', 'signs_of_hour', 'travel']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  95,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'يَأْتِي عَلَى النَّاسِ زَمَانٌ الْمُؤْمِنُ فِيهِ عَلَى دِينِهِ كَالْمُتَحَمِّلِ لَجَمْرَةِ الْفَحْمِ',
  'زمانی می‌آید که مؤمن بر دینش مانند کسی است که زغال سوزان را بر دوش می‌کشد.',
  'داسې وخت راځي چې مومن به په خپل دین کې لکه د سوځېدونکي سکرو اخیستونکی وي.',
  'A time will come when the believer holding to their religion will be like one holding a burning coal.',
  'Tirmidhi',
  '2267',
  FALSE,
  'hasan',
  ARRAY['end_times', 'fitan', 'strength']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  96,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'لاَ تَزَالُ طَائِفَةٌ مِنْ أُمَّتِي ظَاهِرِينَ عَلَى الْحَقِّ لاَ يَضُرُّهُمْ مَنْ خَذَلَهُمْ',
  'همیشه گروهی از امت من بر حق آشکارند، و آن که آنان را واگذارد به آنان زیان نمی‌رساند.',
  'تل به زموږ امت کې یوه ډله به په حق ښکاره وي او هغه چې يې پرېږدي زیان نه رسوي.',
  'A group of my ummah will always remain upon the truth; those who abandon them will not harm them.',
  'Muslim',
  '1920',
  FALSE,
  'sahih',
  ARRAY['end_times', 'faith', 'strength']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  97,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّ اللَّهَ يَبْعَثُ لِهَذِهِ الأُمَّةِ عَلَى رَأْسِ كُلِّ مِائَةِ سَنَةٍ مَنْ يُجَدِّدُ لَهَا دِينَهَا',
  'خداوند برای این امت در آغاز هر صد سال کسی می‌فرستد که دینش را تجدید کند.',
  'الله به دې امت لپاره د هر سل کال په سر کې يو سړی لېږي چې د هغې دین تجدید کړي.',
  'Allah will raise for this community at the end of every hundred years the one who will renovate its religion for it.',
  'AbuDawud',
  '4291',
  FALSE,
  'hasan',
  ARRAY['end_times', 'guidance', 'faith']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  98,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِذَا وَضَعُوا الأَثْمَانَ وَاتَّخَذُوا الرَّبَا وَقَطَعُوا الرَّحِمَ فَأَذِنُوا بِعَذَابِ اللَّهِ',
  'وقتی وزن را کم کنند، ربا بگیرند و پیوند خویشاوندی را ببرند، منتظر عذاب خدا باشید.',
  'کله چې توله کم کړي، سود واخلي او خپلوي پرې کړي، د الله عذاب ته تیار اوسئ.',
  'When people short-measure, take usury, and cut family ties, expect the punishment of Allah.',
  'Bukhari',
  '6786',
  FALSE,
  'sahih',
  ARRAY['end_times', 'business', 'family']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  99,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنْ بَقِيَ مِنَ الدُّنْيَا إِلاَّ يَوْمٌ لَطَمَ اللَّهُ وَجْهَ فُلَانٍ وَأَعْمَى عَيْنَهُ، قَالَ: يَا رَسُولَ اللَّهِ مَنْ هُوَ؟ قَالَ: رَجُلٌ يَخْرُجُ مِنْ وَادٍ بِخُرَاسَانَ يَقُولُ: هَلُمُّوا إِلَى الْخَيْرِ',
  'اگر از دنیا جز یک روز نماند، خدا بر صورت فلان می‌زند و چشمش را کور می‌کند. گفت: ای رسول خدا، او کیست؟ فرمود: مردی از دره‌ای در خراسان بیرون می‌آید و می‌گوید: به سوی خیر بیایید.',
  'که له نړۍ یوازې یوه ورځ پاتې وي، الله به د فلان مخ ووهي او سترګه به یې ړنده کړي. وویل: ای د الله رسوله، دا څوک دی؟ وفرمایل: له خراسان څخه له یوې درې به یو سړی راوځي چې وايي: خیر ته راشئ.',
  'If only a day of the world remained, Allah would strike so-and-so’s face and blind his eye. He said: O Messenger of Allah, who is he? He said: A man who comes out of a valley in Khurasan, saying: Come to what is good.',
  'IbnMajah',
  '4088',
  FALSE,
  'daif',
  ARRAY['khorasan', 'end_times', 'fitan']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  100,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'تَخْرُجُ رَايَاتٌ سُودٌ مِنْ قِبَلِ الْمَشْرِقِ فَيَأْتُونَ مَهْدِيَّ الْأَرْضِ',
  'پرچم‌های سیاه از سوی مشرق بیرون می‌آیند و به مهد زمین می‌آیند.',
  'تورې رایات له ختیځ څخه راوځي او د ځمکې مهد ته راځي.',
  'Black banners will come out from the direction of the east and come to the cradle of the earth.',
  'Ahmad',
  '8939',
  FALSE,
  'daif',
  ARRAY['khorasan', 'end_times', 'signs_of_hour']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  101,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'لَوْ أَنَّ الإِيمَانَ لَدَى الثُّرَيَّا لَنَالَهُ رِجَالٌ أَوْ رَجُلٌ مِنْ أَهْلِ فَارِسَ',
  'اگر ایمان در ثریا (ستاره پروین) باشد، مردانی از اهل فارس به آن می‌رسند.',
  'که ايمان په ثريا کې وي، به يې د فارس سړي ورسوي.',
  'If faith were at the Pleiades, men from among the Persians would still reach it.',
  'Bukhari',
  '7198',
  TRUE,
  'sahih',
  ARRAY['salman', 'faith', 'knowledge']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  102,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّ مِنْ عِبَادِ اللَّهِ لَمَنْ لَيْسَ بِنَبِيٍّ وَلاَ شَهِيدٍ يَغْبِطُهُمُ الأَنْبِيَاءُ وَالشُّهَدَاءُ يَوْمَ الْقِيَامَةِ بِمَكَانِهِمْ مِنَ اللَّهِ، قَالُوا: يَا رَسُولَ اللَّهِ تُخْبِرُنَا مَنْ هُمْ؟ قَالَ: هُمْ قَوْمٌ تَحَابُّوا بِرُوحِ اللَّهِ غَيْرَ أَبْوَانٍ وَلاَ أَرْحَامٍ',
  'از بندگان خدا کسانی هستند که نه پیامبرند و نه شهید، اما پیامبران و شهیدان در روز قیامت به جایگاهشان نزد خدا غبطه می‌خورند. گفتند: ای رسول خدا، به ما بگو آنان کیستند؟ فرمود: گروهی که به روح خدا با هم دوستی کردند، بی‌آنکه پدر و مادر یا خویشاوند باشند.',
  'د الله په بندګانو کې داسې خلک دي چې نه نبي دي او نه شهید، خو نبيان او شهیدان به د قیامت په ورځ د الله نزد د هغوی پر مقام غبطه کوي. وویل: ای د الله رسوله، موږ ته ووایه هغوی څوک دي؟ وفرمایل: هغه خلک دي چې د الله په روح سره یو له بل سره مینه کوي، بې له دې چې مور او پلار یا خپلوان وي.',
  'Among Allah’s servants are people who are neither prophets nor martyrs, yet prophets and martyrs envy their rank with Allah: a people who befriended one another for the sake of Allah’s spirit, without kinship.',
  'Muslim',
  '2630',
  FALSE,
  'sahih',
  ARRAY['salman', 'brotherhood', 'faith']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  103,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'فَطَّرَكُمُ اللَّهُ وَأَفْطَرْنَا',
  'خدا روزه‌تان را گشود و ما نیز افطار کردیم.',
  'الله مو روژه پرانیزي او موږ هم افطار کوو.',
  'May Allah break your fast, and we have broken ours.',
  'AbuDawud',
  '2354',
  FALSE,
  'sahih',
  ARRAY['eid_al_fitr', 'ramadan', 'dua']::text[],
  ARRAY['eid_al_fitr']::text[],
  10,
  1,
  1,
  NULL,
  104,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'زَكَاةُ الْفِطْرِ صَاعٌ مِنْ تَمْرٍ أَوْ صَاعٌ مِنْ شَعِيرٍ عَنْ كُلِّ حُرٍّ أَوْ عَبْدٍ ذَكَرٍ أَوْ أُنْثَى مِنَ الْمُسْلِمِينَ',
  'زکات فطر یک صاع خرما یا یک صاع جو است، از هر آزاد یا بنده، مرد یا زن از مسلمانان.',
  'د فطر زکات یو صاع خرما یا یو صاع وربشې دي، له هر آزاد یا غلام، نارینه یا ښځینه مسلمان څخه.',
  'Zakat al-Fitr is due from every Muslim, free or enslaved, male or female: one sa‘ of dates or one sa‘ of barley.',
  'Bukhari',
  '1503',
  TRUE,
  'sahih',
  ARRAY['eid_al_fitr', 'charity', 'ramadan']::text[],
  ARRAY['eid_al_fitr']::text[],
  10,
  1,
  1,
  NULL,
  105,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'خَمْسٌ مِنَ الْخِلَالِ لاَ غَيْرَ: الصَّوْمُ يَوْمَ عِيدِ الْفِطْرِ',
  'پنج خصلت است و نه غیر آن: روزهٔ روز عید فطر.',
  'پنځه خصلتونه دي او نور نه: د فطر د اختر د ورځې روژه.',
  'Five traits, and nothing else: fasting on the day of Eid al-Fitr.',
  'Muslim',
  '827',
  FALSE,
  'sahih',
  ARRAY['eid_al_fitr', 'fasting', 'worship']::text[],
  ARRAY['eid_al_fitr']::text[],
  10,
  1,
  1,
  NULL,
  106,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'تَسَحَّرُوا فَإِنَّ فِي السَّحُورِ بَرَكَةً',
  'سحری بخورید، زیرا در سحری برکت است.',
  'پېشلمی وکړئ، ځکه چې په پېشلمي کې برکت دی.',
  'Take the pre-dawn meal, for there is blessing in it.',
  'Bukhari',
  '1923',
  TRUE,
  'sahih',
  ARRAY['ramadan', 'fasting', 'barakah']::text[],
  ARRAY['ramadan']::text[],
  9,
  1,
  30,
  NULL,
  107,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِذَا دَخَلَ الْعَشْرُ شَدَّ الْمِرْآصَ وَأَحْيَا لَيْلَهُ وَأَيْقَظَ أَهْلَهُ',
  'چون دهه درمی‌آمد، کمربندش را محکم می‌بست، شبش را زنده می‌داشت و خانواده‌اش را بیدار می‌کرد.',
  'کله چې لس ورځې راتلې، کمربند به یې کلک تړلو، شپه به یې ژوندۍ ساتله او کورنۍ به یې ویښوله.',
  'When the ten days entered, he tightened his waist-wrap, brought his night to life, and woke his family.',
  'Bukhari',
  '2024',
  FALSE,
  'sahih',
  ARRAY['ramadan', 'laylat_al_qadr', 'worship']::text[],
  ARRAY['ramadan', 'laylat_al_qadr']::text[],
  9,
  21,
  30,
  NULL,
  108,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'تَحَرَّوْا لَيْلَةَ الْقَدْرِ فِي الْوِتْرِ مِنَ الْعَشْرِ الأَوَاخِرِ',
  'شب قدر را در شب های طاق دهه ی آخِر جستجو کنید.',
  'د قدر شپه د وروستیو لسو شپو په طاقو کې ولټوئ.',
  'Seek the Night of Decree in the odd nights of the last ten.',
  'Bukhari',
  '2020',
  TRUE,
  'sahih',
  ARRAY['laylat_al_qadr', 'ramadan', 'worship']::text[],
  ARRAY['laylat_al_qadr', 'ramadan']::text[],
  9,
  21,
  30,
  NULL,
  109,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'خَيْرُ يَوْمٍ طَلَعَتْ عَلَيْهِ الشَّمْسُ يَوْمُ الْجُمُعَةِ',
  'بهترین روزی که خورشید بر آن طلوع کرده، روز جمعه است.',
  'غوره ورځ چې لمر پرې راختلې، د جمعې ورځ ده.',
  'The best day on which the sun has risen is Friday.',
  'Muslim',
  '854',
  FALSE,
  'sahih',
  ARRAY['jumuah', 'worship']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  'friday',
  110,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ تَطَهَّرَ فِي بَيْتِهِ ثُمَّ أَتَى مَسْجِدَ الْجُمُعَةِ فَهُوَ كَمَنْ أَهْدَى إِلَى اللَّهِ بَدَنَةً',
  'هر که در خانه خود طهارت گیرد و به مسجد جمعه بیاید، مانند کسی است که شتر قربانی به خدا هدیه کرده.',
  'څوک چې په کور کې طهارت وکړي بیا د جمعې جومات ته راشي، لکه هغه څوک دی چې الله ته اوښه قرباني کړې وي.',
  'Whoever performs purification at home and comes to the Friday prayer is like one who offers a sacrificial camel to Allah.',
  'Muslim',
  '850',
  FALSE,
  'sahih',
  ARRAY['jumuah', 'mosque', 'purity']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  'friday',
  111,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'صِيَامُ يَوْمِ عَرَفَةَ أَحْتَسِبُ عَلَى اللَّهِ أَنْ يُكَفِّرَ السَّنَةَ الَّتِي قَبْلَهُ وَالسَّنَةَ الَّتِي بَعْدَهُ',
  'امید دارم روزه عرفه گناه سال قبل و بعد را بپوشاند.',
  'هيله لرم چې د عرفې روژه د تېر او راتلونکي کال ګناهونه وبښي.',
  'I hope that fasting on Arafah will cover the sins of the year before and the year after.',
  'Muslim',
  '1162',
  FALSE,
  'sahih',
  ARRAY['arafah', 'fasting', 'hajj']::text[],
  ARRAY['arafah']::text[],
  12,
  9,
  9,
  NULL,
  112,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'أَيَّامُ التَّشْرِيقِ أَيَّامُ أَكْلٍ وَشُرْبٍ وَذِكْرِ اللَّهِ',
  'ایام تشریق، روزهای خوردن و آشامیدن و یاد خداست.',
  'د تشریق ورځې د خوراک، څښاک او د الله یادولو ورځې دي.',
  'The days of Tashreeq are days of eating, drinking, and remembering Allah.',
  'Bukhari',
  '1998',
  FALSE,
  'sahih',
  ARRAY['tashreeq', 'dhikr', 'eid_al_adha']::text[],
  ARRAY['tashreeq']::text[],
  12,
  11,
  13,
  NULL,
  113,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'صُومُوا يَوْمَ عَاشُورَاءَ وَخَالِفُوا فِيهِ الْيَهُودَ',
  'روز عاشورا را روزه بگیرید و در آن با یهود مخالفت کنید.',
  'د عاشورا ورځ روژه ونیسئ او پکې له یهودیانو سره توپیر وکړئ.',
  'Fast on Ashura and differ from the Jews in how you observe it.',
  'Muslim',
  '1134',
  FALSE,
  'sahih',
  ARRAY['ashura', 'fasting', 'muharram']::text[],
  ARRAY['ashura']::text[],
  1,
  10,
  10,
  NULL,
  114,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'أَفْضَلُ الصِّيَامِ بَعْدَ شَهْرِ رَمَضَانَ شَهْرُ اللَّهِ الْمُحَرَّمُ',
  'بهترین روزه پس از ماه رمضان، ماه الله محرم است.',
  'له رمضان وروسته غوره روژه د الله میاشت محرم ده.',
  'The best fasting after the month of Ramadan is Allah’s month, Muharram.',
  'Muslim',
  '1163',
  FALSE,
  'sahih',
  ARRAY['hijri_new_year', 'muharram', 'fasting']::text[],
  ARRAY['hijri_new_year']::text[],
  1,
  1,
  1,
  NULL,
  115,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ صَلَّى الْعِشَاءَ فِي جَمَاعَةٍ فَكَأَنَّمَا قَامَ نِصْفَ اللَّيْلِ',
  'هر که عشا را به جماعت بخواند، گویی نصف شب قیام کرده است.',
  'څوک چې عشا په جماعت ولوي، لکه څنګه چې نیمه شپه قیام کړی وي.',
  'Whoever prays Isha in congregation, it is as if he stood in prayer for half the night.',
  'Muslim',
  '656',
  FALSE,
  'sahih',
  ARRAY['prayer', 'jamaah', 'worship']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  116,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ صَامَ يَوْمًا فِي سَبِيلِ اللَّهِ بَعَّدَ اللَّهُ وَجْهَهُ عَنِ النَّارِ سَبْعِينَ خَرِيفًا',
  'هر که یک روز در راه خدا روزه بگیرد، خدا صورتش را هفتاد پاییز از آتش دور می‌کند.',
  'څوک چې يوه ورځ د الله په لار کې روژه ونيسي، الله به د هغه مخ له اوره اويا لسيزې پاتې کړي.',
  'Indeed, anyone who fasts for one day for Allah''s Pleasure, Allah will keep his face away from the (Hell) fire for (a distance covered by a journey of) seventy years.',
  'Bukhari',
  '2840',
  TRUE,
  'sahih',
  ARRAY['fasting', 'good_deeds', 'taqwa']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  117,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الصَّلَاةُ عِمَادُ الدِّينِ',
  'نماز ستون دین است.',
  'لمونځ د دین ستون دی.',
  'Prayer is the pillar of the religion.',
  'Nasai',
  '493',
  FALSE,
  'hasan',
  ARRAY['prayer', 'faith', 'worship']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  118,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ لَمْ يَرْحَمْ وَلَدَهُ لَمْ يَرْحَمْهُ اللَّهُ',
  'هر که به فرزندش رحم نکند، خدا به او رحم نمی‌کند.',
  'څوک چې خپل ماشوم ته رحم ونه کړي، الله به هغه ته رحم ونه کړي.',
  'Whoever does not show mercy to their child, Allah will not show mercy to them.',
  'AbuDawud',
  '4944',
  FALSE,
  'hasan',
  ARRAY['family', 'parents', 'mercy']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  119,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْحَيَاءُ مِنَ الإِيمَانِ',
  'حیا جزء ایمان است.',
  'حیا له ایمان څخه ده.',
  'Modesty is part of faith.',
  'Bukhari',
  '9',
  TRUE,
  'sahih',
  ARRAY['modesty', 'faith', 'akhlaq']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  120,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى',
  'عمل‌ها تنها به نیت‌هاست، و هر کس را همان است که نیت کرده است.',
  'بېشکه چې عملونه د نیتونو له مخې دي، او هر سړي ته هماغه دی چې نیت یې کړی وي.',
  'Deeds are only by intentions, and each person has only what he intended.',
  'Bukhari',
  '1',
  TRUE,
  'sahih',
  ARRAY['intention', 'sincerity', 'worship']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  121,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'لاَ يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ',
  'هیچ یک از شما ایمان نمی‌برد تا این که برای برادر خود دوست بدارد آن‌چه را که برای خود دوست می دارد.',
  'په تاسو کې هیڅوک مومن کیدلی نه شي؛ تر څو چې د خپل ورور لپاره هغه څه خوښ کړي چې د ځان لپاره یې خوښوي.',
  'None of you believes until he loves for his brother what he loves for himself.',
  'Muslim',
  '45',
  TRUE,
  'sahih',
  ARRAY['brotherhood', 'faith', 'akhlaq']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  122,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'إِنَّ اللَّهَ رَفِيقٌ يُحِبُّ الرِّفْقَ فِي الأَمْرِ كُلِّهِ',
  'همانا خداوند نرم‌خو است و نرمی را در همهٔ کارها دوست دارد.',
  'بېشکه الله نرم دی او په ټولو چارو کې نرمي خوښوي.',
  'Allah is gentle and loves gentleness in all matters.',
  'Muslim',
  '2593',
  FALSE,
  'sahih',
  ARRAY['gentleness', 'mercy', 'akhlaq']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  123,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ',
  'کسی که به الله و روز آخرت ایمان دارد سخن خیر بگوید یا سکوت کند.',
  'څوک چې په الله او د آخرت په ورځ ایمان لري، نو هغه دې یا د خیر وینا وکړي او یا دې چوپ پاتې شي.',
  'Whoever believes in Allah and the Last Day should say what is good or keep silent.',
  'Bukhari',
  '6018',
  TRUE,
  'sahih',
  ARRAY['speech', 'faith', 'manners']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  124,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ',
  'هر که راهی را در جستجوی دانش بپیماید، خدا به سبب آن راهی به سوی بهشت برایش آسان می‌کند.',
  'څوک چې د علم د لټون لپاره لار ونیسي، الله به پرې د جنت لار ورته اسانه کړي.',
  'Whoever travels a path seeking knowledge, Allah makes easy for him by it a path to Paradise.',
  'Muslim',
  '2699',
  FALSE,
  'sahih',
  ARRAY['knowledge', 'education', 'guidance']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  125,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الدِّينُ النَّصِيحَةُ',
  'دین نصیحت است.',
  'دین نصیحت دی.',
  'Religion is sincere counsel.',
  'Muslim',
  '55',
  FALSE,
  'sahih',
  ARRAY['sincerity', 'advice', 'faith']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  126,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'أَحَبُّ الأَعْمَالِ إِلَى اللَّهِ أَدْوَمُهَا وَإِنْ قَلَّ',
  'محبوب‌ترین اعمال نزد خدا، پایدارترین آن‌هاست، هرچند اندک باشد.',
  'الله ته تر ټولو خوښ عمل هغه دی چې دوام ولري، که څه هم لږ وي.',
  'The deeds most beloved to Allah are the most regular, even if they are few.',
  'Bukhari',
  '6465',
  TRUE,
  'sahih',
  ARRAY['consistency', 'worship', 'good_deeds']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  127,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الآخِرِ فَلْيُكْرِمْ ضَيْفَهُ',
  'هر که به الله و روز آخرت ایمان دارد، مهمانش را گرامی بدارد.',
  'څوک چې پر الله او د آخرت پر ورځ ایمان لري، خپل مېلمه دې عزت کړي.',
  'Whoever believes in Allah and the Last Day should honor his guest.',
  'Bukhari',
  '6019',
  TRUE,
  'sahih',
  ARRAY['hospitality', 'manners', 'faith']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  128,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْمُؤْمِنُ الْقَوِيُّ خَيْرٌ وَأَحَبُّ إِلَى اللَّهِ مِنَ الْمُؤْمِنِ الضَّعِيفِ، وَفِي كُلٍّ خَيْرٌ',
  'مؤمن قوی بهتر و نزد الله دوست داشتنی‌تر از مؤمن ضعیف است، و در هر یک خیر است.',
  'زورور مؤمن الله ته له کمزوري مؤمنه غوره او ډېر ګران دی، او په دواړو کې خیر شته.',
  'The strong believer is better and more beloved to Allah than the weak believer, and there is good in both.',
  'Muslim',
  '2664',
  FALSE,
  'sahih',
  ARRAY['strength', 'faith', 'good_deeds']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  129,
  TRUE,
  NOW()
);
INSERT INTO public.hadith_entries (
  arabic_text, dari_translation, pashto_translation, english_translation,
  source_book, source_number, is_muttafaq, authenticity_grade, topics, special_days,
  hijri_month, hijri_day_start, hijri_day_end, weekday_only, daily_index,
  published, published_at
) VALUES (
  'الْمُسْلِمُ مَنْ سَلِمَ الْمُسْلِمُونَ مِنْ لِسَانِهِ وَيَدِهِ',
  'مسلمان کسی است که مسلمانان از زبان و دست او در امان باشند.',
  'مسلمان هغه څوک دی چې مسلمانان یې له ژبې او لاس څخه په امان کې وي.',
  'The Muslim is the one from whose tongue and hand the Muslims are safe.',
  'Bukhari',
  '10',
  TRUE,
  'sahih',
  ARRAY['akhlaq', 'community', 'speech']::text[],
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  130,
  TRUE,
  NOW()
);
COMMIT;
