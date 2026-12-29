import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { apiRequest } from '../services/api';
import { buildFallbackSchedule, fallbackBranches } from '../data/fallbackData';
import MovieCard from '../components/MovieCard';

export default function MoviesPage() {
  const { lang, t, apiOnline } = useCinema();
  const navigate = useNavigate();

  const [week, setWeek] = useState('this');
  const [loading, setLoading] = useState(true);
  const [scheduleData, setScheduleData] = useState({ schedule: null, days: [], showtimes: [] });
  const [branches, setBranches] = useState(fallbackBranches);

  const [selectedDate, setSelectedDate] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [genreFilter, setGenreFilter] = useState('');
  const [languageFilter, setLanguageFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState('');
  const [selectedShowtimeByMovie, setSelectedShowtimeByMovie] = useState({});

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [brRes, schRes] = await Promise.all([
          apiRequest('/branches'),
          apiRequest(`/schedule?week=${week}${branchFilter ? `&branchId=${branchFilter}` : ''}`),
        ]);
        if (!active) return;
        setBranches(brRes.branches || fallbackBranches);
        setScheduleData(schRes);
        const firstNonEmpty = schRes.days?.find((d) => d.showtimeCount > 0)?.date || schRes.days?.[0]?.date || '';
        setSelectedDate(firstNonEmpty);
      } catch {
        if (!active) return;
        const fb = buildFallbackSchedule(week);
        setBranches(fallbackBranches);
        setScheduleData(fb);
        const firstNonEmpty = fb.days.find((d) => d.showtimeCount > 0)?.date || '';
        setSelectedDate(firstNonEmpty);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [week, branchFilter, apiOnline]);

  const filteredShowtimes = useMemo(() => {
    return (scheduleData.showtimes || []).filter((s) => {
      if (selectedDate && s.show_date !== selectedDate) return false;
      if (branchFilter && String(s.branch_id) !== String(branchFilter)) return false;
      if (genreFilter && !(s.genres || []).includes(genreFilter)) return false;
      if (languageFilter && s.language !== languageFilter) return false;
      if (formatFilter && s.format !== formatFilter) return false;
      return true;
    });
  }, [scheduleData.showtimes, selectedDate, branchFilter, genreFilter, languageFilter, formatFilter]);

  // Group filtered showtimes by movie
  const groupedMovies = useMemo(() => {
    const map = new Map();
    for (const st of filteredShowtimes) {
      if (!map.has(st.movie_id)) {
        map.set(st.movie_id, {
          movie: st,
          showtimes: [],
        });
      }
      map.get(st.movie_id).showtimes.push(st);
    }
    return Array.from(map.values());
  }, [filteredShowtimes]);

  const allGenres = useMemo(() => {
    const set = new Set();
    for (const s of scheduleData.showtimes || []) {
      (s.genres || []).forEach((g) => set.add(g));
    }
    return Array.from(set);
  }, [scheduleData.showtimes]);

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <main className="page-container">
      <div className="section-header">
        <div>
          <h1 className="section-title">{t('برنامج السينما هذا الأسبوع', 'Weekly Cinema Program')}</h1>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.95rem' }}>
            {t(
              'اختر اليوم والموعد المناسب لحجز مقاعدك بدقة.',
              'Pick a day and showtime to reserve your seats.'
            )}
          </p>
        </div>

        <div className="week-toggle" role="tablist" aria-label={t('اختيار الأسبوع', 'Week selection')}>
          <button
            type="button"
            role="tab"
            aria-selected={week === 'this'}
            className={`btn btn-sm ${week === 'this' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setWeek('this')}
          >
            {t('هذا الأسبوع', 'This Week')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={week === 'next'}
            className={`btn btn-sm ${week === 'next' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setWeek('next')}
          >
            {t('الأسبوع القادم', 'Next Week')}
          </button>
        </div>
      </div>

      {/* Horizontal Scrollable Date Strip */}
      <div className="date-strip" role="listbox" aria-label={t('أيام الأسبوع', 'Schedule days')}>
        {(scheduleData.days || []).map((day) => {
          const d = new Date(`${day.date}T12:00:00Z`);
          const dayName =
            day.date === todayStr
              ? t('اليوم', 'Today')
              : d.toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US', { weekday: 'short', timeZone: 'UTC' });
          const dayNum = d.toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US', {
            day: 'numeric',
            month: 'short',
            timeZone: 'UTC',
          });
          const isEmpty = day.showtimeCount === 0;
          return (
            <button
              key={day.date}
              type="button"
              role="option"
              aria-selected={selectedDate === day.date}
              className={`date-chip ${selectedDate === day.date ? 'active' : ''} ${
                isEmpty ? 'empty-day' : ''
              }`}
              onClick={() => setSelectedDate(day.date)}
            >
              <span className="date-chip-day">{dayName}</span>
              <span className="date-chip-num">{dayNum}</span>
              <span className="date-chip-count">
                {isEmpty
                  ? t('لا عروض', 'No shows')
                  : `${day.showtimeCount} ${t('عروض', 'shows')}`}
              </span>
            </button>
          );
        })}
      </div>

      {/* Optional Filters */}
      <div className="filters-bar">
        <div>
          <label className="form-label" htmlFor="filter-branch">
            {t('الفرع', 'Branch')}
          </label>
          <select
            id="filter-branch"
            className="form-control"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
          >
            <option value="">{t('كل الفروع', 'All Branches')}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {lang === 'ar' ? b.name_ar : b.name_en}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="form-label" htmlFor="filter-genre">
            {t('النوع', 'Genre')}
          </label>
          <select
            id="filter-genre"
            className="form-control"
            value={genreFilter}
            onChange={(e) => setGenreFilter(e.target.value)}
          >
            <option value="">{t('كل الأنواع', 'All Genres')}</option>
            {allGenres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="form-label" htmlFor="filter-lang">
            {t('اللغة', 'Language')}
          </label>
          <select
            id="filter-lang"
            className="form-control"
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
          >
            <option value="">{t('كل اللغات', 'All Languages')}</option>
            <option value="Arabic">Arabic</option>
            <option value="English">English</option>
          </select>
        </div>

        <div>
          <label className="form-label" htmlFor="filter-format">
            {t('نوع العرض', 'Format')}
          </label>
          <select
            id="filter-format"
            className="form-control"
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value)}
          >
            <option value="">{t('كل الصيغ', 'All Formats')}</option>
            <option value="2D">2D</option>
            <option value="3D">3D</option>
            <option value="IMAX">IMAX</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="booking-steps-card" role="status">
          {t('جاري تحميل برنامج العروض...', 'Loading weekly schedule...')}
        </div>
      ) : groupedMovies.length === 0 ? (
        <div className="booking-steps-card" role="status">
          <p style={{ marginBottom: '12px' }}>
            {t(
              'لا توجد عروض متاحة في هذا اليوم أو وفق الفلاتر المختارة.',
              'No showtimes available for this day or selected filters.'
            )}
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setBranchFilter('');
              setGenreFilter('');
              setLanguageFilter('');
              setFormatFilter('');
            }}
          >
            {t('إعادة ضبط الفلاتر', 'Reset Filters')}
          </button>
        </div>
      ) : (
        <div className="cards-grid">
          {groupedMovies.map(({ movie, showtimes }) => (
            <MovieCard
              key={movie.movie_id}
              movie={movie}
              showtimes={showtimes}
              selectedShowtimeId={selectedShowtimeByMovie[movie.movie_id] || showtimes[0]?.id}
              onSelectShowtime={(id) =>
                setSelectedShowtimeByMovie((prev) => ({ ...prev, [movie.movie_id]: id }))
              }
              onBookShowtime={(chosen) => navigate(`/book/${chosen.id}`)}
            />
          ))}
        </div>
      )}
    </main>
  );
}
