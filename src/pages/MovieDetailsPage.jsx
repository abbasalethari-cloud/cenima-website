import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { apiRequest, formatMoney } from '../services/api';
import { buildFallbackSchedule, fallbackMovies } from '../data/fallbackData';

const FALLBACK_POSTER = `${import.meta.env.BASE_URL || '/cenima-website/'}posters/fallback.svg`;

export default function MovieDetailsPage() {
  const [searchParams] = useSearchParams();
  const slugParam = searchParams.get('slug') || 'beyond-the-horizon';
  const { lang, t, isFavorite, toggleFavorite } = useCinema();
  const navigate = useNavigate();

  const [movies, setMovies] = useState(fallbackMovies);
  const [showtimes, setShowtimes] = useState([]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [mRes, sThis, sNext] = await Promise.all([
          apiRequest('/movies'),
          apiRequest('/schedule?week=this'),
          apiRequest('/schedule?week=next'),
        ]);
        if (!active) return;
        setMovies(mRes.movies || fallbackMovies);
        setShowtimes([...(sThis.showtimes || []), ...(sNext.showtimes || [])]);
      } catch {
        if (!active) return;
        setMovies(fallbackMovies);
        setShowtimes([
          ...buildFallbackSchedule('this').showtimes,
          ...buildFallbackSchedule('next').showtimes,
        ]);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const movie = useMemo(() => {
    return movies.find((m) => m.slug === slugParam) || movies[0];
  }, [movies, slugParam]);

  const movieShowtimesByDay = useMemo(() => {
    if (!movie) return [];
    const list = showtimes.filter((s) => s.movie_id === movie.id || s.slug === movie.slug);
    const map = new Map();
    for (const st of list) {
      if (!map.has(st.show_date)) map.set(st.show_date, []);
      map.get(st.show_date).push(st);
    }
    return Array.from(map.entries());
  }, [movie, showtimes]);

  if (!movie) return null;

  const title = lang === 'ar' ? movie.title_ar : movie.title_en;
  const desc = lang === 'ar' ? movie.description_ar : movie.description_en;
  const fav = isFavorite(movie.slug);

  return (
    <main className="page-container">
      <div className="hero-card">
        <div className="hero-poster-wrap">
          <img
            src={movie.poster_url || FALLBACK_POSTER}
            alt={title}
            width="400"
            height="600"
            onError={(e) => {
              e.currentTarget.src = FALLBACK_POSTER;
            }}
          />
        </div>

        <div className="hero-content">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <span className="pill-tag">{movie.age_rating}</span>
            <span className="pill-tag">{movie.language}</span>
            <span className="pill-tag">
              {t('الترجمة:', 'Subtitles:')} {movie.subtitle_language}
            </span>
          </div>

          <h1 className="hero-title">{title}</h1>
          <p className="hero-desc">{desc}</p>

          <div className="hero-meta-row">
            <span>
              <i className="bx bx-time-five" aria-hidden="true"></i> {movie.duration_minutes}{' '}
              {t('دقيقة', 'min')}
            </span>
            <span>• {(movie.genres || []).join(' • ')}</span>
          </div>

          {movie.cast_note && (
            <p style={{ fontSize: '0.9rem', color: 'var(--color-text-muted)' }}>
              {movie.cast_note}
            </p>
          )}

          <div className="hero-actions">
            <button
              type="button"
              className={`btn ${fav ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => toggleFavorite(movie)}
            >
              <i className={`bx ${fav ? 'bxs-heart' : 'bx-heart'}`} aria-hidden="true"></i>
              {fav ? t('في المفضلة', 'In Favorites') : t('إضافة للمفضلة', 'Add to Favorites')}
            </button>
            <Link to="/movies" className="btn btn-ghost">
              {t('العودة للبرنامج الأسبوعي', 'Back to Weekly Schedule')}
            </Link>
          </div>
        </div>
      </div>

      <section className="booking-steps-card" aria-labelledby="movie-times-heading">
        <h2 id="movie-times-heading" className="section-title" style={{ marginBottom: '14px' }}>
          {t('مواعيد العرض المتاحة خلال الأسبوع', 'Available Showtimes This Week')}
        </h2>

        {movieShowtimesByDay.length === 0 ? (
          <p style={{ color: 'var(--color-text-muted)' }}>
            {t(
              'لا توجد عروض مجدولة لهذا الفيلم حاليًا.',
              'No showtimes currently scheduled for this movie.'
            )}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {movieShowtimesByDay.map(([dateStr, list]) => (
              <div
                key={dateStr}
                style={{
                  padding: '12px',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'var(--color-bg)',
                  border: '1px solid var(--color-border)',
                }}
              >
                <h3 style={{ fontSize: '1rem', marginBottom: '10px' }}>
                  <i className="bx bx-calendar" aria-hidden="true"></i> {dateStr}
                </h3>
                <div className="showtime-pills">
                  {list.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      className="showtime-pill"
                      onClick={() => navigate(`/book/${st.id}`)}
                    >
                      <span>{st.display_time_local} ({st.format})</span>
                      <small style={{ color: 'var(--color-text-muted)' }}>
                        {lang === 'ar' ? st.branch_name_ar : st.branch_name_en} •{' '}
                        {lang === 'ar' ? st.hall_name_ar : st.hall_name_en} •{' '}
                        {formatMoney(st.base_price_cents, st.currency)}
                      </small>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
