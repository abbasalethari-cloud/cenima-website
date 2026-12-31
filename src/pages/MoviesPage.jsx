import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { apiRequest, formatMoney, resolvePosterUrl, handlePosterError } from '../services/api';
import { buildFallbackSchedule, getDemoMovies } from '../data/fallbackData';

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
  const [libraryMovies, setLibraryMovies] = useState([]);
  const [selectedDate, setSelectedDate] = useState('all');
  const [selectedGenres, setSelectedGenres] = useState([]);
  const [selectedLangs, setSelectedLangs] = useState([]);
  const [selectedFormat, setSelectedFormat] = useState('All');

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [schRes, movRes] = await Promise.all([
          apiRequest(`/schedule?week=${week}`),
          apiRequest('/movies'),
        ]);
        if (!active) return;
        setScheduleData(schRes);
        setLibraryMovies(movRes.movies || []);
        setSelectedDate('all');
      } catch {
        if (!active) return;
        const fb = buildFallbackSchedule(week);
        setScheduleData(fb);
        setLibraryMovies(getDemoMovies());
        setSelectedDate('all');
      } finally {
        if (active) setLoading(false);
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
      if (selectedDate !== 'all' && selectedDate && s.show_date !== selectedDate) return false;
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

  const filteredLibrary = useMemo(() => {
    return (libraryMovies || []).filter((m) => {
      if (selectedGenres.length > 0 && !selectedGenres.some((g) => (m.genres || []).includes(g))) {
        return false;
      }
      if (selectedLangs.length > 0 && !selectedLangs.includes(m.language)) {
        return false;
      }
      return true;
    });
  }, [libraryMovies, selectedGenres, selectedLangs]);

  const firstShowtimeByMovie = useMemo(() => {
    const map = new Map();
    for (const st of scheduleData.showtimes || []) {
      const key = st.movie_id ?? st.movie_slug;
      if (!map.has(key)) map.set(key, st);
    }
    return map;
  }, [scheduleData.showtimes]);

  const featured = scheduleData.showtimes?.[0] || libraryMovies?.[0];
  const featuredBg = resolvePosterUrl(featured?.poster_url);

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
            <label>
              <input
                type="radio"
                name="showday"
                checked={selectedDate === 'all'}
                onChange={() => setSelectedDate('all')}
              />{' '}
              All Days ({(scheduleData.showtimes || []).length})
            </label>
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
              setSelectedDate('all');
            }}
          >
            Reset Filters
          </button>
        </aside>

        <div className="movie-content">
          {!loading && libraryMovies.length === 0 && (scheduleData.showtimes || []).length === 0 ? (
            <div className="empty-state-card">
              <i className="bx bx-film"></i>
              <h3>لا توجد أفلام معروضة حالياً</h3>
              <p>No movies available yet. Once an Admin adds a movie with its poster, showtime, and price, it will appear here immediately.</p>
            </div>
          ) : (
            <>
              {featured && (
                <div
                  className="featured-banner"
                  style={{
                    backgroundImage: `url(${featuredBg})`,
                  }}
                >
                  <span className="banner-badge">Published Weekly Showtime</span>

                  <div className="banner-info">
                    <h2>{featured.title_en}</h2>
                    <div className="banner-btns">
                      {featured.display_time_local && (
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
                        to={`/movie-details?slug=${encodeURIComponent(featured.movie_slug || featured.slug || '')}`}
                        className="btn-outline"
                      >
                        View Showtimes
                      </Link>
                    </div>
                  </div>
                </div>
              )}

          <div className="section-sub-header">
            <h3>Movie Library ({filteredLibrary.length})</h3>
            <span>All active movies — including newly added posters &amp; ticket prices</span>
          </div>

          {filteredLibrary.length === 0 ? (
            <p className="empty-msg" style={{ display: 'block', marginBottom: '28px' }}>
              No movies in the library match the selected filters.
            </p>
          ) : (
            <div className="movies-grid" style={{ marginBottom: '36px' }}>
              {filteredLibrary.map((m) => {
                const fav = isFavorite(m.slug);
                const nextSt = firstShowtimeByMovie.get(m.id) || firstShowtimeByMovie.get(m.slug);
                const displayPrice = nextSt?.base_price_cents ?? m.default_price_cents ?? 1500000;
                const displayCurrency = nextSt?.currency ?? m.currency ?? 'IQD';
                return (
                  <div className="m-card" key={`lib-${m.id}-${m.slug}`}>
                    <button
                      type="button"
                      className={`fav-btn ${fav ? 'active' : ''}`}
                      onClick={() =>
                        toggleFavorite({
                          slug: m.slug,
                          title_en: m.title_en,
                          title_ar: m.title_ar,
                          poster_url: resolvePosterUrl(m.poster_url),
                          duration_minutes: m.duration_minutes,
                          age_rating: m.age_rating,
                          genres: m.genres,
                        })
                      }
                    >
                      <i className={`bx ${fav ? 'bxs-heart' : 'bx-heart'}`}></i>
                    </button>

                    <img
                      src={resolvePosterUrl(m.poster_url)}
                      alt={m.title_en}
                      loading="lazy"
                      style={{ cursor: 'pointer' }}
                      onClick={() =>
                        navigate(`/movie-details?slug=${encodeURIComponent(m.slug)}`)
                      }
                      onError={handlePosterError}
                    />

                    <h3
                      style={{ cursor: 'pointer' }}
                      onClick={() =>
                        navigate(`/movie-details?slug=${encodeURIComponent(m.slug)}`)
                      }
                    >
                      {m.title_en}
                    </h3>

                    <p>
                      {(m.genres || []).join(' • ')} • {m.duration_minutes}m
                    </p>
                    <p style={{ fontSize: '0.8rem' }}>
                      {nextSt ? `Next: ${nextSt.show_date} ${nextSt.display_time_local}` : 'View details & schedule'}
                    </p>

                    <div className="m-card-footer">
                      <span className="m-price">{formatMoney(displayPrice, displayCurrency)}</span>
                      <button
                        type="button"
                        className="m-buy-btn"
                        style={{ border: 'none', cursor: 'pointer' }}
                        onClick={() =>
                          nextSt
                            ? navigate(`/book/${nextSt.id}`)
                            : navigate(`/movie-details?slug=${encodeURIComponent(m.slug)}`)
                        }
                      >
                        {nextSt ? 'Book Now' : 'Details'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="section-sub-header">
            <h3>Published Showtimes ({filteredShowtimes.length})</h3>
            <span>{week === 'this' ? 'This Week Program' : 'Next Week Program'}</span>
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
                          poster_url: resolvePosterUrl(st.poster_url),
                          duration_minutes: st.duration_minutes,
                          age_rating: st.age_rating,
                          genres: st.genres,
                        })
                      }
                    >
                      <i className={`bx ${fav ? 'bxs-heart' : 'bx-heart'}`}></i>
                    </button>

                    <img
                      src={resolvePosterUrl(st.poster_url)}
                      alt={st.title_en}
                      loading="lazy"
                      style={{ cursor: 'pointer' }}
                      onClick={() =>
                        navigate(`/movie-details?slug=${encodeURIComponent(st.movie_slug || st.slug)}`)
                      }
                      onError={handlePosterError}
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
            </>
          )}
        </div>
      </div>
    </section>
  );
}
