const BASE = import.meta.env.BASE_URL || '/cenima-website/';

export const fallbackBranches = [
  { id: 1, code: 'BGW-MANSOUR', name_en: 'Mansour Cinema Hub', name_ar: 'بغداد - سينما المنصور', city: 'Baghdad' },
  { id: 2, code: 'BSR-TIME', name_en: 'Basra Promenade Cinema', name_ar: 'البصرة - سينما تايمز', city: 'Basra' },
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
    vip_surcharge_cents: 500000,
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
    vip_surcharge_cents: 400000,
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
    vip_surcharge_cents: 300000,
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
    cast_note: 'Original Cinema Feature',
    default_price_cents: 1500000,
    is_active: 1,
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
    cast_note: 'Original Cinema Feature',
    is_active: 1,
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
    cast_note: 'Original Cinema Feature',
    is_active: 1,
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
    cast_note: 'Original Cinema Feature',
    is_active: 1,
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
    cast_note: 'Original Cinema Feature',
    is_active: 1,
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
    cast_note: 'Original Cinema Feature',
    is_active: 1,
  },
  {
    id: 7,
    slug: 'crown-of-salt',
    title_en: 'Crown of Salt',
    title_ar: 'تاج الملح',
    description_en: 'In a kingdom built atop crystalline salt flats, an apprentice cartographer discovers a map leading to a lost subterranean river.',
    description_ar: 'في مملكة شُيدت فوق سهول الملح البلورية، تكتشف رسامة خرائط متدربة خريطة تقود إلى نهر جوفي مفقود.',
    poster_url: `${BASE}posters/crown-of-salt.svg`,
    duration_minutes: 138,
    language: 'English',
    subtitle_language: 'Arabic',
    genres: ['Adventure', 'Fantasy'],
    age_rating: 'PG-13',
    cast_note: 'Original Cinema Feature',
    is_active: 1,
  },
  {
    id: 8,
    slug: 'static-and-silence',
    title_en: 'Static & Silence',
    title_ar: 'سكون التردد',
    description_en: 'An original documentary exploring how acoustic architects design silent sanctuaries inside the world’s busiest cities.',
    description_ar: 'وثائقي أصلي يستكشف كيف يصمم مهندسو الصوتيات مساحات هادئة وسط أكثر مدن العالم صخبًا.',
    poster_url: `${BASE}posters/static-and-silence.svg`,
    duration_minutes: 92,
    language: 'Arabic',
    subtitle_language: 'English',
    genres: ['Documentary'],
    age_rating: 'G',
    cast_note: 'Original Cinema Feature',
    is_active: 1,
  },
];

export function getDemoMovies() {
  try {
    const raw = localStorage.getItem('demoMovieLibrary');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return fallbackMovies;
}

export function saveDemoMovies(movies) {
  localStorage.setItem('demoMovieLibrary', JSON.stringify(movies));
}

function buildDefaultDemoShowtimes() {
  const movies = getDemoMovies();
  const today = new Date();
  const showtimes = [];
  let idCounter = 100;
  for (let i = 0; i < 14; i++) {
    if (i === 3) continue; // Empty day example
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const dateStr = d.toISOString().slice(0, 10);
    const m1 = movies[i % movies.length];
    const m2 = movies[(i + 1) % movies.length];
    showtimes.push({
      ...m1,
      id: idCounter++,
      movie_id: m1.id,
      movie_slug: m1.slug,
      branch_id: 1,
      hall_id: 1,
      show_date: dateStr,
      display_time_local: '19:30',
      format: 'IMAX',
      language: m1.language,
      subtitle_language: m1.subtitle_language,
      base_price_cents: m1.default_price_cents || 1500000,
      currency: 'IQD',
      branch_name_en: fallbackBranches[0].name_en,
      branch_name_ar: fallbackBranches[0].name_ar,
      hall_name_en: fallbackHalls[0].name_en,
      hall_name_ar: fallbackHalls[0].name_ar,
      hall_tier: 'platinum',
      vip_surcharge_cents: 500000,
      available_seats_count: 54,
    });
    showtimes.push({
      ...m2,
      id: idCounter++,
      movie_id: m2.id,
      movie_slug: m2.slug,
      branch_id: 1,
      hall_id: 2,
      show_date: dateStr,
      display_time_local: '21:15',
      format: '2D',
      language: m2.language,
      subtitle_language: m2.subtitle_language,
      base_price_cents: m2.default_price_cents || 1200000,
      currency: 'IQD',
      branch_name_en: fallbackBranches[0].name_en,
      branch_name_ar: fallbackBranches[0].name_ar,
      hall_name_en: fallbackHalls[1].name_en,
      hall_name_ar: fallbackHalls[1].name_ar,
      hall_tier: 'gold',
      vip_surcharge_cents: 400000,
      available_seats_count: 58,
    });
  }
  return showtimes;
}

export function getDemoShowtimes() {
  try {
    const raw = localStorage.getItem('demoPublishedShowtimes');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  const initial = buildDefaultDemoShowtimes();
  localStorage.setItem('demoPublishedShowtimes', JSON.stringify(initial));
  return initial;
}

export function saveDemoShowtimes(showtimes) {
  localStorage.setItem('demoPublishedShowtimes', JSON.stringify(showtimes));
}

export function buildFallbackSchedule(week = 'this') {
  const offsetBase = week === 'next' ? 7 : 0;
  const today = new Date();
  const allShowtimes = getDemoShowtimes();
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + offsetBase + i);
    const dateStr = d.toISOString().slice(0, 10);
    const count = allShowtimes.filter((s) => s.show_date === dateStr).length;
    days.push({ date: dateStr, showtimeCount: count });
  }
  const daySet = new Set(days.map((d) => d.date));
  const showtimes = allShowtimes.filter((s) => daySet.has(s.show_date));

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
