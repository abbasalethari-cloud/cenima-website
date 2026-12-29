import { useNavigate } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';

const FALLBACK_POSTER = `${import.meta.env.BASE_URL || '/cenima-website/'}posters/fallback.svg`;

export default function FavoritesPage() {
  const { favorites, toggleFavorite } = useCinema();
  const navigate = useNavigate();

  return (
    <section className="favorite-page" id="favorite">
      <h2 className="fav-title">My Favorite Movies</h2>

      {favorites.length === 0 ? (
        <p className="empty-msg" style={{ display: 'block' }}>
          No favorite movies added yet.
        </p>
      ) : (
        <div className="movies-grid" id="favorite-grid">
          {favorites.map((movie) => (
            <div className="m-card" key={movie.slug}>
              <button
                type="button"
                className="fav-btn active"
                onClick={() => toggleFavorite(movie)}
              >
                <i className="bx bxs-heart"></i>
              </button>
              <img
                src={movie.poster_url || FALLBACK_POSTER}
                alt={movie.title_en}
                style={{ cursor: 'pointer' }}
                onClick={() =>
                  navigate(`/movie-details?slug=${encodeURIComponent(movie.slug)}`)
                }
                onError={(e) => {
                  e.currentTarget.src = FALLBACK_POSTER;
                }}
              />
              <h3
                style={{ cursor: 'pointer' }}
                onClick={() =>
                  navigate(`/movie-details?slug=${encodeURIComponent(movie.slug)}`)
                }
              >
                {movie.title_en}
              </h3>
              <p>{(movie.genres || []).join(' • ')}</p>
              <div className="m-card-footer">
                <span className="m-price">{movie.duration_minutes}m</span>
                <button
                  type="button"
                  className="m-buy-btn"
                  style={{ border: 'none', cursor: 'pointer' }}
                  onClick={() =>
                    navigate(`/movie-details?slug=${encodeURIComponent(movie.slug)}`)
                  }
                >
                  View Showtimes
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
