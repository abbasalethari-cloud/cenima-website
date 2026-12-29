import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { apiRequest, formatMoney } from '../services/api';
import { buildFallbackSchedule } from '../data/fallbackData';

const FALLBACK_POSTER = `${import.meta.env.BASE_URL || '/cenima-website/'}posters/fallback.svg`;

const CATEGORIES = [
  'Adventure',
  'Action',
  'Animation',
  'Drama',
  'Science Fiction',
  'Thriller',
  'History',
  'Documentary',
  'Fantasy',
];

export default function MoviesPage() {
  const { isFavorite, toggleFavorite, apiOnline } = useCinema();
  const navigate = useNavigate();

  const [week, setWeek] = useState('this');
  const [scheduleData, setScheduleData] = useState({ days: [], showtimes: [] });
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedGenres, setSelectedGenres] = useState([]);
  const [selectedLangs, setSelectedLangs] = useState([]);
  const [selectedFormat, setSelectedFormat] = useState('All');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await apiRequest(`/schedule?week=${week}`);
        if (!active) return;
        setScheduleData(res);
        const firstDay = res.days?.find((d) => d.showtimeCount > 0)?.date || '';
        setSelectedDate(firstDay);
      } catch {
        if (!active) return;
        const fb = buildFallbackSchedule(week);
        setScheduleData(fb);
        const firstDay = fb.days.find((d) => d.showtimeCount > 0)?.date || '';
        setSelectedDate(firstDay);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [week, apiOnline]);

  const toggleArr = (setter, val) => {
    setter((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  };

  const filteredShowtimes = useMemo(() => {
    return (scheduleData.showtimes || []).filter((s) => {
      if (selectedDate && s.show_date !== selectedDate) return false;
      if (selectedGenres.length > 0 && !selectedGenres.some((g) => (s.genres || []).includes(g))) {
        return false;
      }
      if (selectedLangs.length > 0 && !selectedLangs.includes(s.language)) {
        return false;
      }
      if (selectedFormat !== 'All' && s.format !== selectedFormat) {
        return false;
      }
      return true;
    });
  }, [scheduleData.showtimes, selectedDate, selectedGenres, selectedLangs, selectedFormat]);

  const featured = scheduleData.showtimes?.[0];

  return (
    <section className="movie-page" id="movie">
      <div className="movie-layout">
        <aside className="filter-sidebar">
          <div className="filter-group">
            <h3>Weekly Program</h3>
            <label>
              <input
                type="radio"
                name="week"
                checked={week === 'this'}
                onChange={() => setWeek('this')}
              />{' '}
              This Week
            </label>
            <label>
              <input
                type="radio"
                name="week"
                checked={week === 'next'}
                onChange={() => setWeek('next')}
              />{' '}
              Next Week
            </label>
          </div>

          <div className="filter-group">
            <h3>Show Day</h3>
            {(scheduleData.days || []).map((d) => (
              <label key={d.date} style={{ opacity: d.showtimeCount === 0 ? 0.5 : 1 }}>
                <input
                  type="radio"
                  name="showday"
                  checked={selectedDate === d.date}
                  onChange={() => setSelectedDate(d.date)}
                />{' '}
                {d.date} ({d.showtimeCount})
              </label>
            ))}
          </div>

          <div className="filter-group">
            <h3>Categories</h3>
            {CATEGORIES.map((cat) => (
              <label key={cat}>
                <input
                  type="checkbox"
                  checked={selectedGenres.includes(cat)}
                  onChange={() => toggleArr(setSelectedGenres, cat)}
                />{' '}
                {cat}
              </label>
            ))}
          </div>

          <div className="filter-group">
            <h3>Language</h3>
            {['English', 'Arabic'].map((lang) => (
              <label key={lang}>
                <input
                  type="checkbox"
                  checked={selectedLangs.includes(lang)}
                  onChange={() => toggleArr(setSelectedLangs, lang)}
                />{' '}
                {lang}
              </label>
            ))}
          </div>

          <div className="filter-group">
            <h3>Format</h3>
            {['All', '2D', '3D', 'IMAX'].map((fmt) => (
              <label key={fmt}>
                <input
                  type="radio"
                  name="format"
                  checked={selectedFormat === fmt}
                  onChange={() => setSelectedFormat(fmt)}
                />{' '}
                {fmt}
              </label>
            ))}
          </div>

          <button
            type="button"
            className="apply-btn"
            onClick={() => {
              setSelectedGenres([]);
              setSelectedLangs([]);
              setSelectedFormat('All');
            }}
          >
            Reset Filters
          </button>
        </aside>

        <div className="movie-content">
          <div
            className="featured-banner"
            style={{
              backgroundImage: `url(${featured?.poster_url || `${import.meta.env.BASE_URL}posters/beyond-the-horizon.svg`})`,
            }}
          >
            <span className="banner-badge">Published Weekly Showtime</span>

            <div className="banner-info">
              <h2>
                {featured?.title_en || 'Beyond the Horizon'}
              </h2>
              <div className="banner-btns">
                {featured && (
                  <button
                    type="button"
                    className="btn-filled"
                    style={{ border: 'none', cursor: 'pointer' }}
                    onClick={() => navigate(`/book/${featured.id}`)}
                  >
                    Book {featured.display_time_local}
                  </button>
                )}
                <Link
                  to={`/movie-details?slug=${encodeURIComponent(featured?.movie_slug || 'beyond-the-horizon')}`}
                  className="btn-outline"
                >
                  View Showtimes
                </Link>
              </div>
            </div>
          </div>

          {filteredShowtimes.length === 0 ? (
            <p className="empty-msg" style={{ display: 'block' }}>
              No published showtimes on this day for the selected filters.
            </p>
          ) : (
            <div className="movies-grid">
              {filteredShowtimes.map((st) => {
                const fav = isFavorite(st.movie_slug || st.slug);
                return (
                  <div className="m-card" key={st.id}>
                    <button
                      type="button"
                      className={`fav-btn ${fav ? 'active' : ''}`}
                      onClick={() =>
                        toggleFavorite({
                          slug: st.movie_slug || st.slug,
                          title_en: st.title_en,
                          title_ar: st.title_ar,
                          poster_url: st.poster_url,
                          duration_minutes: st.duration_minutes,
                          age_rating: st.age_rating,
                          genres: st.genres,
                        })
                      }
                    >
                      <i className={`bx ${fav ? 'bxs-heart' : 'bx-heart'}`}></i>
                    </button>

                    <img
                      src={st.poster_url || FALLBACK_POSTER}
                      alt={st.title_en}
                      loading="lazy"
                      style={{ cursor: 'pointer' }}
                      onClick={() =>
                        navigate(`/movie-details?slug=${encodeURIComponent(st.movie_slug || st.slug)}`)
                      }
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_POSTER;
                      }}
                    />

                    <h3
                      style={{ cursor: 'pointer' }}
                      onClick={() =>
                        navigate(`/movie-details?slug=${encodeURIComponent(st.movie_slug || st.slug)}`)
                      }
                    >
                      {st.title_en}
                    </h3>

                    <p>
                      {st.show_date} • {st.display_time_local} ({st.format})
                    </p>
                    <p style={{ fontSize: '0.8rem' }}>{st.hall_name_en}</p>

                    <div className="m-card-footer">
                      <span className="m-price">{formatMoney(st.base_price_cents, st.currency)}</span>
                      <button
                        type="button"
                        className="m-buy-btn"
                        style={{ border: 'none', cursor: 'pointer' }}
                        onClick={() => navigate(`/book/${st.id}`)}
                      >
                        Buy Tickets
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
