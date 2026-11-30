-- Built from data/articles-seed.json
BEGIN;
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('mufti_fayz_muhammad_usmani', 'mufti.fayz@example.com', 'مفتی فیض محمد عثمانی', 'مفتی فیض محمد عثمانی از علمای برجسته افغانستان و متخصص در فقه حنفی و علوم اسلامی می‌باشند.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('mufti_abdul_salam_abid', 'mufti.abdulsalam@example.com', 'مفتی عبدالسلام عابد', 'مفتی عبدالسلام عابد از علمای محترم افغانستان و متخصص در اخلاق اسلامی و تربیت نفس می‌باشند.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('mufti_fazlullah_noori', 'mufti.fazlullah@example.com', 'مفتی فضل الله نوری', 'مفتی فضل الله نوری از علمای برجسته و متخصص در فقه نماز و عبادات طبق مذهب حنفی می‌باشند.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('mufti_mohammad_sarwar_rasooli', 'mufti.sarwar.rasooli@example.com', 'مفتی محمد سرور رسولی', 'مفتی محمد سرور رسولی مسئول دارالعلوم هرات است و در آموزش علوم دینی و تربیت اخلاقی شاگردان نقش دارد.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('mawlana_sayyid_muhammad_shirzadi', 'mawlana.sayyidmuhammad@example.com', 'مولانا سیدمحمد شیرزادی', 'مولانا سیدمحمد شیرزادی از علمای محترم و متخصص در روانشناسی اسلامی و درمان اضطراب می‌باشند.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('mawlana_fazlur_rahman_ansari', 'mawlana.fazlurrahman@example.com', 'مولانا فضل الرحمن انصاری', 'مولانا فضل الرحمن انصاری از علمای برجسته و متخصص در دعا و مناجات و ارتباط با خالق می‌باشند.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('sayyid_abdul_ilah_shirzadi', 'sayyid.abdulilah@example.com', 'سیدعبدالاله شیرزادی', 'سیدعبدالاله شیرزادی از علمای محترم و متخصص در تزکیه نفس و پالایش روح می‌باشند.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('sayyid_abdullah_shirzadi', 'sayyid.abdullah@example.com', 'سیدعبدالله شیرزادی', 'سیدعبدالله شیرزادی از علمای برجسته و متخصص در مسائل رزق و معیشت از دیدگاه اسلامی می‌باشند.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('khwaja_abdullah_ansari', 'khwaja.ansari@example.com', 'خواجه عبدالله انصاری (رح)', 'عارف نامدار هرات و نویسنده مناجات‌نامه و منازل السائرین؛ از چهره‌های برجسته سلوک و تربیت نفس در سنت خراسان.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('abdulrahman_jami', 'abdulrahman.jami@example.com', 'مولانا عبدالرحمن جامی (رح)', 'شاعر، مفسر و عارف بزرگ هرات؛ صاحب نفحات الانس و از شخصیت‌های اثرگذار در پیوند ادب، معرفت و اخلاق اسلامی.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('imam_abu_hanifa', 'imam.abu.hanifa@example.com', 'امام ابوحنیفه (رح)', 'بنیان‌گذار فقه حنفی؛ مکتب او ستون فقه عبادات و معاملات در افغانستان و بخش بزرگی از جهان اسلام است.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('mawlana_jalaluddin_balkhi', 'mawlana.balkhi@example.com', 'مولانا جلال‌الدین محمد بلخی (رح)', 'شاعر و عارف بزرگ بلخ، صاحب مثنوی معنوی و از اثرگذارترین چهره‌های ادب عرفانی در جهان اسلام.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('sayyid_jamaluddin_afghani', 'jamaluddin.afghani@example.com', 'سید جمال‌الدین افغانی (رح)', 'متفکر و مصلح قرن نوزدهم که اندیشه بیداری اسلامی و وحدت امت را در مصر، عثمانی و هند تقویت کرد.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('ahmad_shah_abdali', 'ahmad.shah.abdali@example.com', 'احمد شاه ابدالی (احمدشاه بابا)', 'بنیان‌گذار دولت درانی و از مهم‌ترین حامیان نهادهای دینی سنی-حنفی در خراسان و افغانستان.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('shah_waliullah_dehlawi', 'shah.waliullah@example.com', 'شاه ولی‌الله دهلوی (رح)', 'از بزرگ‌ترین مصلحان حدیث و فقه در شبه‌قاره؛ با پیوند نص، عقل و اصلاح اجتماعی شناخته می‌شود.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('mirza_abdulqadir_bidel', 'bidel@example.com', 'میرزا عبدالقادر بیدل (رح)', 'عارف و شاعر برجسته سبک هندی که تفکر عرفانی و خودشناسی را در ادبیات فارسی به اوج رساند.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('sheikh_sanai_ghaznavi', 'sanai@example.com', 'شیخ سنایی غزنوی (رح)', 'از پیشگامان شعر عرفانی فارسی و صاحب حدیقةالحقیقه؛ الهام‌بخش عطار و مولانا.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('sheikh_ahmad_sirhindi', 'ahmad.sirhindi@example.com', 'شیخ احمد سرهندی (رح)', 'مجدد الف ثانی و اصلاح‌گر بزرگ سلوک اسلامی که نسبت شریعت و طریقت را در عصر خود بازتعریف کرد.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('abu_saeed_abolkhair', 'abu.saeed.abolkhair@example.com', 'ابو سعید ابوالخیر (رح)', 'از پیشگامان تصوف خراسان با تأکید بر سماعِ منضبط، عشق الهی و تهذیب جمعی.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('abulhasan_kharqani', 'abulhasan.kharqani@example.com', 'ابوالحسن خرقانی (رح)', 'عارف بزرگ مکتب خراسان که خدمت به خلق را معیار صدق سلوک می‌دانست.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('khwaja_muhammad_parsa', 'khwaja.muhammad.parsa@example.com', 'خواجه محمد پارسا (رح)', 'از بزرگان نقشبندیه منسوب به بلخ و شارح پیوند شریعت، ذکر و مراقبه.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('sheikh_ahmad_jam', 'sheikh.ahmad.jam@example.com', 'شیخ احمد جام (رح)', 'مشهور به ژنده‌پیل؛ صوفی اثرگذار خراسان در توبه، مجاهده نفس و اصلاح اجتماعی.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('khwaja_baqi_billah', 'khwaja.baqi.billah@example.com', 'خواجه باقی‌بالله (رح)', 'متولد کابل و از احیاگران بزرگ نقشبندیه در هند؛ استاد امام ربانی.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('shah_foulad_kabuli', 'shah.foulad.kabuli@example.com', 'شاه فولاد کابلی (رح)', 'از چهره‌های مشهور معنوی کابل با تأکید بر ادب زیارت، دعا و آرامش اجتماعی.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('nurul_mashayekh_mujaddidi', 'nurul.mashayekh.mujaddidi@example.com', 'نورالمشایخ مجددی (رح)', 'از رهبران نقشبندی-مجددی در قرن اخیر با تمرکز بر تربیت جوانان و وحدت اجتماعی.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
INSERT INTO public.scholars (id, email, full_name, bio, photo_url, verified, role)
VALUES ('amir_ali_shir_navai', 'amir.ali.shir.navai@example.com', 'امیرعلی‌شیر نوایی (رح)', 'ادیب، شاعر و دولتمرد هراتی؛ از ستون‌های فرهنگ اسلامی-ادبی تیموری با تأکید بر اخلاق، خدمت و کرامت انسان.', NULL, TRUE, 'scholar')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  bio = EXCLUDED.bio,
  photo_url = EXCLUDED.photo_url,
  verified = EXCLUDED.verified,
  updated_at = NOW();
COMMIT;
