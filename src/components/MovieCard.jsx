import { Link } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { formatMoney } from '../services/api';

const FALLBACK_POSTER = `${import.meta.env.BASE_URL || '/cenima-website/'}posters/fallback.svg`;

export default function MovieCard({
  movie,
  showtimes = [],
  selectedShowtimeId,
  onSelectShowtime,
  onBookShowtime,
}) {
  const { lang, t, isFavorite, toggleFavorite } = useCinema();
  const fav = isFavorite(movie.slug);
  const title = lang === 'ar' ? movie.title_ar : movie.title_en;

  const minPriceCents =
    showtimes.length > 0
      ? Math.min(...showtimes.map((s) => s.base_price_cents))
      : null;
  const currency = showtimes[0]?.currency || 'SAR';

  const activeShowtime =
    showtimes.find((s) => s.id === selectedShowtimeId) || showtimes[0] || null;

  return (
    <article className="movie-card">
      <div className="movie-card-media">
        <button
          type="button"
          className={`fav-floating-btn ${fav ? 'active' : ''}`}
          onClick={() => toggleFavorite(movie)}
          aria-label={fav ? t('إزالة من المفضلة', 'Remove from favorites') : t('إضافة إلى المفضلة', 'Add to favorites')}
        >
          <i className={`bx ${fav ? 'bxs-heart' : 'bx-heart'}`} aria-hidden="true"></i>
        </button>

        <Link to={`/movie-details?slug=${encodeURIComponent(movie.slug)}`}>
          <img
            src={movie.poster_url || FALLBACK_POSTER}
            alt={title}
            loading="lazy"
            width="400"
            height="600"
            onError={(e) => {
              e.currentTarget.src = FALLBACK_POSTER;
            }}
          />
        </Link>
      </div>

      <div className="movie-card-body">
        <Link to={`/movie-details?slug=${encodeURIComponent(movie.slug)}`}>
          <h3 className="movie-card-title">{title}</h3>
        </Link>

        <div className="movie-card-meta">
          <span>{(movie.genres || []).join(' • ')}</span>
          <span>• {movie.duration_minutes} {t('دقيقة', 'min')}</span>
          <span>• {movie.age_rating}</span>
        </div>

        {showtimes.length > 0 && (
          <div className="showtime-pills" role="group" aria-label={t('مواعيد العرض', 'Showtimes')}>
            {showtimes.map((st) => (
              <button
                key={st.id}
                type="button"
                className={`showtime-pill ${activeShowtime?.id === st.id ? 'selected' : ''}`}
                onClick={() => onSelectShowtime(st.id)}
              >
                <span>{st.display_time_local}</span>
                <small style={{ color: 'var(--color-text-muted)', fontSize: '0.7rem' }}>
                  {st.format} • {lang === 'ar' ? st.hall_name_ar : st.hall_name_en}
                </small>
              </button>
            ))}
          </div>
        )}

        <div className="movie-card-footer">
          <div>
            {minPriceCents !== null ? (
              <span className="price-label">
                {t('يبدأ من', 'From')} {formatMoney(minPriceCents, currency)}
              </span>
            ) : (
              <span className="price-label">{t('غير مجدول', 'Not scheduled')}</span>
            )}
          </div>

          {activeShowtime ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onBookShowtime(activeShowtime)}
            >
              {t('احجز الآن', 'Book Now')}
            </button>
          ) : (
            <Link
              to={`/movie-details?slug=${encodeURIComponent(movie.slug)}`}
              className="btn btn-secondary btn-sm"
            >
              {t('اختر موعدًا', 'Choose Time')}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
