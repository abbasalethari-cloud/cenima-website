import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { moviesDatabase } from '../data/movies';
import BookingModal from '../components/BookingModal';

export default function FavoritesPage() {
  const { favorites, removeFavorite } = useCinema();
  const navigate = useNavigate();
  const [bookingMovie, setBookingMovie] = useState(null);

  const openMovieDetails = (title) => {
    navigate(`/movie-details?movie=${encodeURIComponent(title)}`);
  };

  const handleBookFromFav = (fav) => {
    const fullMovie = moviesDatabase.find((m) => m.title === fav.title) || {
      ...fav,
      priceNum: parseFloat(fav.price) || 15,
    };
    setBookingMovie(fullMovie);
  };

  return (
    <>
      <section className="favorite-page" id="favorite">
        <h2 className="fav-title">My Favorite Movies</h2>

        {favorites.length === 0 ? (
          <p className="empty-msg" style={{ display: 'block' }}>
            No favorite movies added yet.
          </p>
        ) : (
          <div className="movies-grid" id="favorite-grid">
            {favorites.map((movie) => (
              <div className="m-card" key={movie.title}>
                <button
                  type="button"
                  className="fav-btn active"
                  onClick={() => removeFavorite(movie.title)}
                  aria-label="Remove from favorites"
                >
                  <i className="bx bxs-heart"></i>
                </button>
                <img
                  src={movie.img}
                  alt={movie.title}
                  style={{ cursor: 'pointer' }}
                  onClick={() => openMovieDetails(movie.title)}
                />
                <h3
                  style={{ cursor: 'pointer' }}
                  onClick={() => openMovieDetails(movie.title)}
                >
                  {movie.title}
                </h3>
                <p>{movie.screen}</p>
                <div className="m-card-footer">
                  <span className="m-price">{movie.price}</span>
                  <button
                    type="button"
                    className="m-buy-btn"
                    style={{ border: 'none', cursor: 'pointer' }}
                    onClick={() => handleBookFromFav(movie)}
                  >
                    Buy Tickets
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {bookingMovie && (
        <BookingModal
          movie={bookingMovie}
          onClose={() => setBookingMovie(null)}
        />
      )}
    </>
  );
}
