const BASE = import.meta.env.BASE_URL || '/cenima-website/';

export const fallbackBranches = [
  { id: 1, code: 'RUH-NORTH', name_en: 'Al-Nakheel Cinema Hub', name_ar: 'سينما النخيل - الشمال', city: 'Riyadh' },
  { id: 2, code: 'JED-SEA', name_en: 'Red Sea Promenade', name_ar: 'سينما واجهة البحر', city: 'Jeddah' },
];

export const fallbackHalls = [
  {
    id: 1,
    branch_id: 1,
    name_en: 'Platinum Hall 1',
    name_ar: 'صالة بلاتينيوم 1',
    tier: 'platinum',
    rows: ['A', 'B', 'C', 'D', 'E', 'F'],
    seats_per_row: 10,
    vip_rows: ['E', 'F'],
    vip_surcharge_cents: 2000,
    features: ['Luxury Leather Recliners', 'Dolby Atmos 3D Sound', 'In-Seat Service'],
  },
  {
    id: 2,
    branch_id: 1,
    name_en: 'Gold Hall 2',
    name_ar: 'صالة جولد 2',
    tier: 'gold',
    rows: ['A', 'B', 'C', 'D', 'E', 'F'],
    seats_per_row: 10,
    vip_rows: ['E', 'F'],
    vip_surcharge_cents: 1500,
    features: ['Extra Legroom Comfort', '4K Laser Projection'],
  },
  {
    id: 3,
    branch_id: 2,
    name_en: 'Silver Hall 1',
    name_ar: 'صالة سيلفر 1',
    tier: 'silver',
    rows: ['A', 'B', 'C', 'D', 'E', 'F'],
    seats_per_row: 10,
    vip_rows: ['E', 'F'],
    vip_surcharge_cents: 1000,
    features: ['Cozy Standard Seating', 'Best Value Tickets'],
  },
];

export const fallbackMovies = [
  {
    id: 1,
    slug: 'beyond-the-horizon',
    title_en: 'Beyond the Horizon',
    title_ar: 'ما وراء الأفق',
    description_en: 'An original expedition team crosses an uncharted orbital gateway to chart a newly discovered habitable system before solar storms sever their return path.',
    description_ar: 'تنطلق بعثة استكشافية عبر بوابة مدارية مجهولة لرسم خريطة نظام كوكبي جديد قبل أن تقطع العواصف الشمسية طريق العودة.',
    poster_url: `${BASE}posters/beyond-the-horizon.svg`,
    duration_minutes: 142,
    language: 'English',
    subtitle_language: 'Arabic',
    genres: ['Science Fiction', 'Adventure'],
    age_rating: 'PG-13',
    cast_note: 'فيلم أصلي لعرض الموقع — شخصيات خيالية',
  },
  {
    id: 2,
    slug: 'echoes-of-the-desert',
    title_en: 'Echoes of the Desert',
    title_ar: 'أصداء الصحراء',
    description_en: 'A young archivist uncovers a century-old caravan journal that leads across forgotten desert oases and timeless family secrets.',
    description_ar: 'يكتشف باحث شاب دفتر قافلة يعود لمئة عام يقوده عبر واحات منسية وأسرار عائلية عابرة للأجيال.',
    poster_url: `${BASE}posters/echoes-of-the-desert.svg`,
    duration_minutes: 128,
    language: 'Arabic',
    subtitle_language: 'English',
    genres: ['Drama', 'History'],
    age_rating: 'PG-13',
    cast_note: 'فيلم تجريبي أصلي لعرض الموقع',
  },
  {
    id: 3,
    slug: 'midnight-express-2099',
    title_en: 'Midnight Express 2099',
    title_ar: 'قطار منتصف الليل',
    description_en: 'A high-speed transcontinental maglev train becomes a locked-room puzzle when an autonomous navigation core goes offline mid-journey.',
    description_ar: 'يتحول قطار مغناطيسي فائق السرعة إلى لغز مغلق عندما يتوقف نظام الملاحة الذاتي في منتصف الرحلة الليلية.',
    poster_url: `${BASE}posters/midnight-express.svg`,
    duration_minutes: 118,
    language: 'English',
    subtitle_language: 'Arabic',
    genres: ['Action', 'Thriller'],
    age_rating: '16+',
    cast_note: 'فيلم تجريبي أصلي لعرض الموقع',
  },
  {
    id: 4,
    slug: 'glass-observatory',
    title_en: 'The Glass Observatory',
    title_ar: 'مرصد الزجاج',
    description_en: 'High above the clouds, an astronomer decodes rhythmic light pulses coming from a dormant satellite thought lost decades ago.',
    description_ar: 'فوق السحاب، تفك عالمة فلك شفرة نبضات ضوئية منتظمة قادمة من قمر صناعي مهجور فُقد منذ عقود.',
    poster_url: `${BASE}posters/glass-observatory.svg`,
    duration_minutes: 134,
    language: 'English',
    subtitle_language: 'Arabic',
    genres: ['Mystery', 'Science Fiction'],
    age_rating: 'PG-13',
    cast_note: 'فيلم تجريبي أصلي لعرض الموقع',
  },
  {
    id: 5,
    slug: 'lanterns-old-town',
    title_en: 'Lanterns Over Old Town',
    title_ar: 'فوانيس البلدة القديمة',
    description_en: 'A heartwarming animated tale of two siblings who restore the forgotten paper-lantern festival to save their neighborhood market.',
    description_ar: 'حكاية رسوم متحركة دافئة عن شقيقين يعيدان إحياء مهرجان الفوانيس الورقية لإنقاذ سوق حيهما القديم.',
    poster_url: `${BASE}posters/lanterns-old-town.svg`,
    duration_minutes: 96,
    language: 'Arabic',
    subtitle_language: 'English',
    genres: ['Animation', 'Family'],
    age_rating: 'PG',
    cast_note: 'فيلم تجريبي أصلي لعرض الموقع',
  },
  {
    id: 6,
    slug: 'deep-current',
    title_en: 'Deep Current',
    title_ar: 'التيار العميق',
    description_en: 'A deep-sea research crew races against rising pressure to repair an underwater fiber observatory before a trench tremor strikes.',
    description_ar: 'يسابق فريق أبحاث أعماق البحار الزمن لإصلاح مرصد تحت الماء قبل وقوع هزة أرضية في الخندق البحري.',
    poster_url: `${BASE}posters/deep-current.svg`,
    duration_minutes: 112,
    language: 'English',
    subtitle_language: 'Arabic',
    genres: ['Thriller', 'Adventure'],
    age_rating: '16+',
    cast_note: 'فيلم تجريبي أصلي لعرض الموقع',
  },
];

export function buildFallbackSchedule(week = 'this') {
  const offsetBase = week === 'next' ? 7 : 0;
  const today = new Date();
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + offsetBase + i);
    const dateStr = d.toISOString().slice(0, 10);
    days.push({ date: dateStr, showtimeCount: i === 3 ? 0 : 2 });
  }

  const showtimes = [];
  let idCounter = week === 'next' ? 200 : 100;
  days.forEach((day, idx) => {
    if (idx === 3) return; // Empty day example
    const m1 = fallbackMovies[idx % fallbackMovies.length];
    const m2 = fallbackMovies[(idx + 1) % fallbackMovies.length];
    showtimes.push({
      id: idCounter++,
      movie_id: m1.id,
      branch_id: 1,
      hall_id: 1,
      show_date: day.date,
      display_time_local: '19:30',
      format: 'IMAX',
      language: m1.language,
      subtitle_language: m1.subtitle_language,
      base_price_cents: 6500,
      currency: 'SAR',
      ...m1,
      branch_name_en: fallbackBranches[0].name_en,
      branch_name_ar: fallbackBranches[0].name_ar,
      hall_name_en: fallbackHalls[0].name_en,
      hall_name_ar: fallbackHalls[0].name_ar,
      hall_tier: 'platinum',
      vip_surcharge_cents: 2000,
      available_seats_count: 54,
    });
    showtimes.push({
      id: idCounter++,
      movie_id: m2.id,
      branch_id: 1,
      hall_id: 2,
      show_date: day.date,
      display_time_local: '21:15',
      format: '2D',
      language: m2.language,
      subtitle_language: m2.subtitle_language,
      base_price_cents: 4500,
      currency: 'SAR',
      ...m2,
      branch_name_en: fallbackBranches[0].name_en,
      branch_name_ar: fallbackBranches[0].name_ar,
      hall_name_en: fallbackHalls[1].name_en,
      hall_name_ar: fallbackHalls[1].name_ar,
      hall_tier: 'gold',
      vip_surcharge_cents: 1500,
      available_seats_count: 58,
    });
  });

  return {
    schedule: {
      id: week === 'next' ? 2 : 1,
      title: week === 'next' ? 'Next Week Program' : 'This Week Program',
      status: 'published',
    },
    days,
    showtimes,
  };
}
