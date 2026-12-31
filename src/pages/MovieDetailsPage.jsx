import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { apiRequest, formatMoney, resolvePosterUrl, handlePosterError } from '../services/api';

export default function MovieDetailsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const slugParam = searchParams.get('slug') || '';
  const { isFavorite, toggleFavorite, apiOnline } = useCinema();
  const navigate = useNavigate();

  const [movies, setMovies] = useState([]);
  const [showtimes, setShowtimes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [mRes, sThis, sNext] = await Promise.all([
          apiRequest('/movies'),
          apiRequest('/schedule?week=this'),
          apiRequest('/schedule?week=next'),
        ]);
        if (!active) return;
        setMovies(mRes.movies || []);
        setShowtimes([...(sThis.showtimes || []), ...(sNext.showtimes || [])]);
      } catch {
        if (!active) return;
        setMovies([]);
        setShowtimes([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [apiOnline]);

  const activeMovie = useMemo(() => {
    if (movies.length === 0) return null;
    return movies.find((m) => m.slug === slugParam) || movies[0];
  }, [movies, slugParam]);

  const movieShowtimes = useMemo(() => {
    if (!activeMovie) return [];
    return showtimes.filter((s) => s.movie_id === activeMovie.id || s.movie_slug === activeMovie.slug);
  }, [activeMovie, showtimes]);

  if (loading) {
    return (
      <section className="details-page">
        <p className="empty-msg" style={{ display: 'block' }}>Loading movie details...</p>
      </section>
    );
  }

  if (!activeMovie) {
    return (
      <section className="details-page">
        <div className="empty-state-card">
          <i className="bx bx-movie-play"></i>
          <h3>لا توجد أفلام معروضة حالياً</h3>
          <p>No movies available yet. Once an Admin adds movies, their details and showtimes will appear here.</p>
          <Link to="/movies" className="confirm-book-btn" style={{ display: 'inline-block', marginTop: '12px' }}>
            Back to Movies
          </Link>
        </div>
      </section>
    );
  }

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
        style={{ backgroundImage: `url('${resolvePosterUrl(activeMovie.poster_url)}')` }}
      >
        <div className="details-hero-inner">
          <img
            src={resolvePosterUrl(activeMovie.poster_url)}
            alt={activeMovie.title_en}
            className="details-poster"
            onError={handlePosterError}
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
