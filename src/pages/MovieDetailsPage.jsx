import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { apiRequest, formatMoney } from '../services/api';
import { buildFallbackSchedule, getDemoMovies } from '../data/fallbackData';

const FALLBACK_POSTER = `${import.meta.env.BASE_URL || '/cenima-website/'}posters/fallback.svg`;

export default function MovieDetailsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const slugParam = searchParams.get('slug') || 'beyond-the-horizon';
  const { isFavorite, toggleFavorite } = useCinema();
  const navigate = useNavigate();

  const [movies, setMovies] = useState(() => getDemoMovies());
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
        setMovies(mRes.movies || getDemoMovies());
        setShowtimes([...(sThis.showtimes || []), ...(sNext.showtimes || [])]);
      } catch {
        if (!active) return;
        setMovies(getDemoMovies());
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

  const activeMovie = useMemo(() => {
    return movies.find((m) => m.slug === slugParam) || movies[0];
  }, [movies, slugParam]);

  const movieShowtimes = useMemo(() => {
    if (!activeMovie) return [];
    return showtimes.filter((s) => s.movie_id === activeMovie.id || s.movie_slug === activeMovie.slug);
  }, [activeMovie, showtimes]);

  if (!activeMovie) return null;

  const isFav = isFavorite(activeMovie.slug);

  return (
    <section className="details-page">
      <div className="movie-switcher-bar">
        <span>
          <i className="bx bx-movie-play"></i> Select a Movie from Library:
        </span>
        <select
          className="details-movie-select"
          value={activeMovie.slug}
          onChange={(e) => setSearchParams({ slug: e.target.value })}
        >
          {movies.map((m) => (
            <option key={m.slug} value={m.slug}>
              {m.title_en} ({m.duration_minutes}m)
            </option>
          ))}
        </select>
      </div>

      <div
        className="details-hero-card"
        style={{ backgroundImage: `url('${activeMovie.poster_url || FALLBACK_POSTER}')` }}
      >
        <div className="details-hero-inner">
          <img
            src={activeMovie.poster_url || FALLBACK_POSTER}
            alt={activeMovie.title_en}
            className="details-poster"
            onError={(e) => {
              e.currentTarget.src = FALLBACK_POSTER;
            }}
          />

          <div className="details-info-col">
            <div className="details-badges">
              <span className="badge-gold">{activeMovie.age_rating}</span>
              <span className="badge-outline">{activeMovie.duration_minutes} min</span>
              <span className="badge-outline">{activeMovie.language}</span>
              <span className="badge-outline">Sub: {activeMovie.subtitle_language}</span>
            </div>

            <h1>{activeMovie.title_en}</h1>

            <div className="details-genres">
              {(activeMovie.genres || []).map((g) => (
                <span key={g} className="genre-chip">
                  {g}
                </span>
              ))}
            </div>

            <p className="details-story">{activeMovie.description_en}</p>

            <div className="details-meta-grid">
              <div className="meta-item" style={{ gridColumn: '1 / -1' }}>
                <span>Published Showtimes ({movieShowtimes.length})</span>
                {movieShowtimes.length === 0 ? (
                  <strong>Not scheduled this week</strong>
                ) : (
                  <div className="pill-group" style={{ marginTop: '8px' }}>
                    {movieShowtimes.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        className="pill-btn"
                        onClick={() => navigate(`/book/${st.id}`)}
                      >
                        {st.show_date} • {st.display_time_local} ({st.format}) —{' '}
                        {formatMoney(st.base_price_cents, st.currency)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="details-actions">
              {movieShowtimes[0] && (
                <button
                  type="button"
                  className="details-book-btn"
                  onClick={() => navigate(`/book/${movieShowtimes[0].id}`)}
                >
                  <i className="bx bxs-coupon"></i> Book Next Showtime (
                  {movieShowtimes[0].display_time_local})
                </button>
              )}
              <button
                type="button"
                className={`details-fav-btn ${isFav ? 'active' : ''}`}
                onClick={() => toggleFavorite(activeMovie)}
              >
                <i className={`bx ${isFav ? 'bxs-heart' : 'bx-heart'}`}></i>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
