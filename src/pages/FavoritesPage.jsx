import { Link } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';

const FALLBACK_POSTER = `${import.meta.env.BASE_URL || '/cenima-website/'}posters/fallback.svg`;

export default function FavoritesPage() {
  const { lang, t, favorites, toggleFavorite } = useCinema();

  return (
    <main className="page-container">
      <div className="section-header">
        <h1 className="section-title">{t('أفلامي المفضلة', 'My Favorite Movies')}</h1>
        <Link to="/movies" className="btn btn-secondary btn-sm">
          {t('تصفح برنامج الأسبوع', 'Browse Weekly Schedule')}
        </Link>
      </div>

      {favorites.length === 0 ? (
        <div className="booking-steps-card">
          <p style={{ color: 'var(--color-text-muted)', marginBottom: '12px' }}>
            {t('لم تقم بإضافة أي أفلام إلى المفضلة بعد.', 'No favorite movies added yet.')}
          </p>
          <Link to="/movies" className="btn btn-primary btn-sm">
            {t('استكشف الأفلام', 'Explore Movies')}
          </Link>
        </div>
      ) : (
        <div className="cards-grid">
          {favorites.map((movie) => {
            const title = lang === 'ar' ? movie.title_ar : movie.title_en;
            return (
              <article className="movie-card" key={movie.slug}>
                <div className="movie-card-media">
                  <button
                    type="button"
                    className="fav-floating-btn active"
                    onClick={() => toggleFavorite(movie)}
                    aria-label={t('إزالة من المفضلة', 'Remove from favorites')}
                  >
                    <i className="bx bxs-heart" aria-hidden="true"></i>
                  </button>
                  <Link to={`/movie-details?slug=${encodeURIComponent(movie.slug)}`}>
                    <img
                      src={movie.poster_url || FALLBACK_POSTER}
                      alt={title}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_POSTER;
                      }}
                    />
                  </Link>
                </div>
                <div className="movie-card-body">
                  <h3 className="movie-card-title">{title}</h3>
                  <div className="movie-card-meta">
                    <span>{(movie.genres || []).join(' • ')}</span>
                    {movie.duration_minutes && (
                      <span>• {movie.duration_minutes} {t('دقيقة', 'min')}</span>
                    )}
                  </div>
                  <div className="movie-card-footer">
                    <Link
                      to={`/movie-details?slug=${encodeURIComponent(movie.slug)}`}
                      className="btn btn-primary btn-sm"
                      style={{ width: '100%' }}
                    >
                      {t('اختر موعدًا', 'Choose Showtime')}
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
