import { config } from './config.js';
import { hashPassword } from './security.js';

function addDaysISO(baseDate, days) {
  const d = new Date(baseDate);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function ensureOwnerAccount(db) {
  if (!config.ownerEmail || !config.ownerPassword || config.ownerPassword.length < 8) {
    return false;
  }
  const existing = db.prepare('SELECT id, role FROM users WHERE email = ?').get(config.ownerEmail);
  if (existing) {
    if (existing.role !== 'owner') {
      db.prepare(`UPDATE users SET role = 'owner', token_version = token_version + 1 WHERE id = ?`).run(existing.id);
    }
    return true;
  }
  db.prepare(
    `INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'owner')`
  ).run(config.ownerEmail, config.ownerName || 'Cinema Owner', hashPassword(config.ownerPassword));
  return true;
}

export function seedIfEmpty(db, basePath = '/cenima-website') {
  const movieCount = db.prepare('SELECT COUNT(*) AS c FROM movies').get().c;
  if (movieCount > 0) {
    ensureOwnerAccount(db);
    return;
  }

  const insertBranch = db.prepare(
    'INSERT INTO branches (code, name_en, name_ar, city, timezone) VALUES (?, ?, ?, ?, ?)'
  );
  const b1 = insertBranch.run('BGW-MANSOUR', 'Mansour Cinema Hub', 'بغداد - سينما المنصور', 'Baghdad', config.timezone).lastInsertRowid;
  const b2 = insertBranch.run('BSR-TIME', 'Basra Promenade Cinema', 'البصرة - سينما تايمز', 'Basra', config.timezone).lastInsertRowid;

  const insertHall = db.prepare(`
    INSERT INTO halls (branch_id, name_en, name_ar, tier, rows_json, seats_per_row, vip_rows_json, cleaning_minutes, vip_surcharge_cents, features_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const hPlat1 = insertHall.run(
    b1,
    'Platinum Hall 1',
    'صالة بلاتينيوم 1',
    'platinum',
    JSON.stringify(['A', 'B', 'C', 'D', 'E', 'F']),
    10,
    JSON.stringify(['E', 'F']),
    25,
    500000,
    JSON.stringify([
      { icon: 'bx-chair', text: 'Luxury Leather Recliners', text_ar: 'مقاعد جلدية فاخرة' },
      { icon: 'bx-volume-full', text: 'Dolby Atmos 3D Sound', text_ar: 'صوت دولبي أتموس' },
      { icon: 'bx-dish', text: 'In-Seat Service', text_ar: 'خدمة ضيافة للمقعد' },
    ])
  ).lastInsertRowid;

  const hGold1 = insertHall.run(
    b1,
    'Gold Hall 2',
    'صالة جولد 2',
    'gold',
    JSON.stringify(['A', 'B', 'C', 'D', 'E', 'F']),
    10,
    JSON.stringify(['E', 'F']),
    20,
    400000,
    JSON.stringify([
      { icon: 'bx-expand-alt', text: 'Extra Legroom Comfort', text_ar: 'مساحة أرجل إضافية' },
      { icon: 'bx-tv', text: '4K Laser Projection', text_ar: 'عرض ليزر 4K' },
    ])
  ).lastInsertRowid;

  const hSilver2 = insertHall.run(
    b2,
    'Silver Hall 1',
    'صالة سيلفر 1',
    'silver',
    JSON.stringify(['A', 'B', 'C', 'D', 'E', 'F']),
    10,
    JSON.stringify(['E', 'F']),
    15,
    300000,
    JSON.stringify([
      { icon: 'bx-happy', text: 'Cozy Standard Seating', text_ar: 'مقاعد مريحة' },
      { icon: 'bx-purchase-tag', text: 'Best Value Tickets', text_ar: 'أفضل قيمة للتذكرة' },
    ])
  ).lastInsertRowid;

  const originalMovies = [
    {
      slug: 'beyond-the-horizon',
      title_en: 'Beyond the Horizon',
      title_ar: 'ما وراء الأفق',
      description_en:
        'An original expedition team crosses an uncharted orbital gateway to chart a newly discovered habitable system before solar storms sever their return path.',
      description_ar:
        'تنطلق بعثة استكشافية عبر بوابة مدارية مجهولة لرسم خريطة نظام كوكبي جديد قبل أن تقطع العواصف الشمسية طريق العودة.',
      poster_url: `${basePath}/posters/beyond-the-horizon.svg`,
      cover_url: `${basePath}/posters/beyond-the-horizon.svg`,
      duration_minutes: 142,
      language: 'English',
      subtitle_language: 'Arabic',
      genres: ['Science Fiction', 'Adventure'],
      age_rating: 'PG-13',
      cast_note: 'فيلم أصلي لعرض الموقع — طاقم شخصيات خيالي',
    },
    {
      slug: 'echoes-of-the-desert',
      title_en: 'Echoes of the Desert',
      title_ar: 'أصداء الصحراء',
      description_en:
        'A young archivist uncovers a century-old caravan journal that leads across forgotten desert oases and timeless family secrets.',
      description_ar:
        'يكتشف باحث شاب دفتر قافلة يعود لمئة عام يقوده عبر واحات منسية وأسرار عائلية عابرة للأجيال.',
      poster_url: `${basePath}/posters/echoes-of-the-desert.svg`,
      cover_url: `${basePath}/posters/echoes-of-the-desert.svg`,
      duration_minutes: 128,
      language: 'Arabic',
      subtitle_language: 'English',
      genres: ['Drama', 'History'],
      age_rating: 'PG-13',
      cast_note: 'فيلم تجريبي أصلي لعرض الموقع',
    },
    {
      slug: 'midnight-express-2099',
      title_en: 'Midnight Express 2099',
      title_ar: 'قطار منتصف الليل',
      description_en:
        'A high-speed transcontinental maglev train becomes a locked-room puzzle when an autonomous navigation core goes offline mid-journey.',
      description_ar:
        'يتحول قطار مغناطيسي فائق السرعة إلى لغز مغلق عندما يتوقف نظام الملاحة الذاتي في منتصف الرحلة الليلية.',
      poster_url: `${basePath}/posters/midnight-express.svg`,
      cover_url: `${basePath}/posters/midnight-express.svg`,
      duration_minutes: 118,
      language: 'English',
      subtitle_language: 'Arabic',
      genres: ['Action', 'Thriller'],
      age_rating: '16+',
      cast_note: 'فيلم تجريبي أصلي لعرض الموقع',
    },
    {
      slug: 'glass-observatory',
      title_en: 'The Glass Observatory',
      title_ar: 'مرصد الزجاج',
      description_en:
        'High above the clouds, an astronomer decodes rhythmic light pulses coming from a dormant satellite thought lost decades ago.',
      description_ar:
        'فوق السحاب، تفك عالمة فلك شفرة نبضات ضوئية منتظمة قادمة من قمر صناعي مهجور فُقد منذ عقود.',
      poster_url: `${basePath}/posters/glass-observatory.svg`,
      cover_url: `${basePath}/posters/glass-observatory.svg`,
      duration_minutes: 134,
      language: 'English',
      subtitle_language: 'Arabic',
      genres: ['Mystery', 'Science Fiction'],
      age_rating: 'PG-13',
      cast_note: 'فيلم تجريبي أصلي لعرض الموقع',
    },
    {
      slug: 'lanterns-old-town',
      title_en: 'Lanterns Over Old Town',
      title_ar: 'فوانيس البلدة القديمة',
      description_en:
        'A heartwarming animated tale of two siblings who restore the forgotten paper-lantern festival to save their neighborhood market.',
      description_ar:
        'حكاية رسوم متحركة دافئة عن شقيقين يعيدان إحياء مهرجان الفوانيس الورقية لإنقاذ سوق حيهما القديم.',
      poster_url: `${basePath}/posters/lanterns-old-town.svg`,
      cover_url: `${basePath}/posters/lanterns-old-town.svg`,
      duration_minutes: 96,
      language: 'Arabic',
      subtitle_language: 'English',
      genres: ['Animation', 'Family'],
      age_rating: 'PG',
      cast_note: 'فيلم تجريبي أصلي لعرض الموقع',
    },
    {
      slug: 'deep-current',
      title_en: 'Deep Current',
      title_ar: 'التيار العميق',
      description_en:
        'A deep-sea research crew races against rising pressure to repair an underwater fiber observatory before a trench tremor strikes.',
      description_ar:
        'يسابق فريق أبحاث أعماق البحار الزمن لإصلاح مرصد تحت الماء قبل وقوع هزة أرضية في الخندق البحري.',
      poster_url: `${basePath}/posters/deep-current.svg`,
      cover_url: `${basePath}/posters/deep-current.svg`,
      duration_minutes: 112,
      language: 'English',
      subtitle_language: 'Arabic',
      genres: ['Thriller', 'Adventure'],
      age_rating: '16+',
      cast_note: 'فيلم تجريبي أصلي لعرض الموقع',
    },
    {
      slug: 'crown-of-salt',
      title_en: 'Crown of Salt',
      title_ar: 'تاج الملح',
      description_en:
        'In a kingdom built atop crystalline salt flats, an apprentice cartographer discovers a map leading to a lost subterranean river.',
      description_ar:
        'في مملكة شُيدت فوق سهول الملح البلورية، تكتشف رسامة خرائط متدربة خريطة تقود إلى نهر جوفي مفقود.',
      poster_url: `${basePath}/posters/crown-of-salt.svg`,
      cover_url: `${basePath}/posters/crown-of-salt.svg`,
      duration_minutes: 138,
      language: 'English',
      subtitle_language: 'Arabic',
      genres: ['Adventure', 'Fantasy'],
      age_rating: 'PG-13',
      cast_note: 'فيلم تجريبي أصلي لعرض الموقع',
    },
    {
      slug: 'static-and-silence',
      title_en: 'Static & Silence',
      title_ar: 'سكون التردد',
      description_en:
        'An original documentary exploring how acoustic architects design silent sanctuaries inside the world’s busiest cities.',
      description_ar:
        'وثائقي أصلي يستكشف كيف يصمم مهندسو الصوتيات مساحات هادئة وسط أكثر مدن العالم صخبًا.',
      poster_url: `${basePath}/posters/static-and-silence.svg`,
      cover_url: `${basePath}/posters/static-and-silence.svg`,
      duration_minutes: 92,
      language: 'Arabic',
      subtitle_language: 'English',
      genres: ['Documentary'],
      age_rating: 'G',
      cast_note: 'فيلم وثائقي أصلي لعرض الموقع',
    },
  ];

  const defaultMoviePrice = config.currency === 'IQD' ? 1500000 : 1500;
  const insertMovie = db.prepare(`
    INSERT INTO movies (slug, title_en, title_ar, description_en, description_ar, poster_url, cover_url, duration_minutes, language, subtitle_language, genres_json, age_rating, cast_note, default_price_cents, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const movieIds = originalMovies.map((m) =>
    insertMovie.run(
      m.slug,
      m.title_en,
      m.title_ar,
      m.description_en,
      m.description_ar,
      m.poster_url,
      m.cover_url,
      m.duration_minutes,
      m.language,
      m.subtitle_language,
      JSON.stringify(m.genres),
      m.age_rating,
      m.cast_note,
      defaultMoviePrice
    ).lastInsertRowid
  );

  // Weekly schedules: This Week (published) & Next Week (published)
  const today = new Date();
  const thisWeekStart = addDaysISO(today, 0);
  const thisWeekEnd = addDaysISO(today, 6);
  const nextWeekStart = addDaysISO(today, 7);
  const nextWeekEnd = addDaysISO(today, 13);

  const insertSchedule = db.prepare(`
    INSERT INTO weekly_schedules (title, week_start_date, week_end_date, status)
    VALUES (?, ?, ?, ?)
  `);

  const sThisWeek = insertSchedule.run('This Week Program', thisWeekStart, thisWeekEnd, 'published').lastInsertRowid;
  const sNextWeek = insertSchedule.run('Next Week Program', nextWeekStart, nextWeekEnd, 'published').lastInsertRowid;

  const insertShowtime = db.prepare(`
    INSERT INTO showtimes (schedule_id, movie_id, branch_id, hall_id, show_date, start_time_utc, end_time_utc, display_time_local, format, language, subtitle_language, base_price_cents, currency, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
  `);

  const slots = [
    { dayOffset: 0, movieIdx: 0, branch: b1, hall: hPlat1, hour: 19, min: 30, format: 'IMAX', price: 1500000 },
    { dayOffset: 0, movieIdx: 1, branch: b1, hall: hGold1, hour: 17, min: 0, format: '2D', price: 1200000 },
    { dayOffset: 0, movieIdx: 2, branch: b1, hall: hGold1, hour: 21, min: 30, format: '3D', price: 1400000 },
    { dayOffset: 0, movieIdx: 4, branch: b2, hall: hSilver2, hour: 16, min: 30, format: '2D', price: 1000000 },
    { dayOffset: 1, movieIdx: 0, branch: b1, hall: hPlat1, hour: 20, min: 0, format: 'IMAX', price: 1500000 },
    { dayOffset: 1, movieIdx: 3, branch: b1, hall: hGold1, hour: 18, min: 15, format: '2D', price: 1200000 },
    { dayOffset: 1, movieIdx: 5, branch: b2, hall: hSilver2, hour: 21, min: 0, format: '2D', price: 1000000 },
    { dayOffset: 2, movieIdx: 6, branch: b1, hall: hPlat1, hour: 19, min: 0, format: '3D', price: 1400000 },
    { dayOffset: 2, movieIdx: 1, branch: b2, hall: hSilver2, hour: 18, min: 0, format: '2D', price: 1000000 },
    // Day 3 intentionally left empty to demonstrate empty-day UX!
    { dayOffset: 4, movieIdx: 0, branch: b1, hall: hPlat1, hour: 20, min: 30, format: 'IMAX', price: 1500000 },
    { dayOffset: 4, movieIdx: 4, branch: b1, hall: hGold1, hour: 16, min: 0, format: '2D', price: 1200000 },
    { dayOffset: 5, movieIdx: 2, branch: b1, hall: hPlat1, hour: 22, min: 0, format: '3D', price: 1400000 },
    { dayOffset: 6, movieIdx: 3, branch: b2, hall: hSilver2, hour: 19, min: 30, format: '2D', price: 1000000 },
    // Next week
    { dayOffset: 7, movieIdx: 0, branch: b1, hall: hPlat1, hour: 19, min: 30, format: 'IMAX', price: 1500000, nextWeek: true },
    { dayOffset: 8, movieIdx: 6, branch: b1, hall: hGold1, hour: 20, min: 0, format: '3D', price: 1400000, nextWeek: true },
  ];

  for (const s of slots) {
    let showDate = addDaysISO(today, s.dayOffset);
    // Ensure future time if dayOffset === 0, keeping show_date & display_time_local aligned to +03:00
    const startDt = new Date(`${showDate}T${String(s.hour).padStart(2, '0')}:${String(s.min).padStart(2, '0')}:00+03:00`);
    if (s.dayOffset === 0 && startDt <= new Date()) {
      startDt.setTime(Date.now() + 2 * 60 * 60 * 1000);
      startDt.setSeconds(0, 0);
    }
    const localShifted = new Date(startDt.getTime() + 3 * 60 * 60 * 1000);
    showDate = localShifted.toISOString().slice(0, 10);
    const localHHMM = localShifted.toISOString().slice(11, 16);
    const movie = originalMovies[s.movieIdx];
    const endDt = new Date(startDt.getTime() + (movie.duration_minutes + 20) * 60 * 1000);
    insertShowtime.run(
      s.nextWeek ? sNextWeek : sThisWeek,
      movieIds[s.movieIdx],
      s.branch,
      s.hall,
      showDate,
      startDt.toISOString(),
      endDt.toISOString(),
      localHHMM,
      s.format,
      movie.language,
      movie.subtitle_language,
      s.price,
      config.currency
    );
  }

  // Sample non-production promo codes
  const insertPromo = db.prepare(`
    INSERT INTO promo_codes (code, benefit_type, value_int, currency, starts_at_utc, ends_at_utc, max_total_uses, max_uses_per_user, is_active, min_tickets, min_order_cents, eligible_card_brands_json, eligible_issuer_banks_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const pastStart = addDaysISO(today, -5) + 'T00:00:00Z';
  const futureEnd = addDaysISO(today, 30) + 'T23:59:59Z';
  const pastEnd = addDaysISO(today, -1) + 'T23:59:59Z';

  insertPromo.run('HORIZON20', 'percent_discount', 20, config.currency, pastStart, futureEnd, 500, 5, 1, 1, 0, null, null);
  insertPromo.run('IQMASTER20', 'percent_discount', 20, config.currency, pastStart, futureEnd, 300, 3, 1, 1, 0, JSON.stringify(['mastercard']), JSON.stringify(['QI', 'TBI', 'FIB', 'ALTAIF']));
  insertPromo.run('QI5000', 'fixed_discount', 500000, config.currency, pastStart, futureEnd, 200, 2, 1, 1, 1000000, JSON.stringify(['mastercard']), JSON.stringify(['QI', 'TBI', 'FIB']));
  insertPromo.run('EXPIRED10', 'percent_discount', 10, config.currency, pastStart, pastEnd, 100, 1, 1, 1, 0, null, null);

  // Bootstrap Owner account if configured via OWNER_EMAIL / OWNER_PASSWORD
  ensureOwnerAccount(db);

  // Optional bootstrap admin ONLY if explicitly provided via environment variables
  if (process.env.ADMIN_BOOTSTRAP_EMAIL && process.env.ADMIN_BOOTSTRAP_PASSWORD) {
    db.prepare(
      `INSERT OR IGNORE INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'admin')`
    ).run(
      process.env.ADMIN_BOOTSTRAP_EMAIL.trim().toLowerCase(),
      process.env.ADMIN_BOOTSTRAP_NAME || 'Cinema Admin',
      hashPassword(process.env.ADMIN_BOOTSTRAP_PASSWORD)
    );
  }
}
