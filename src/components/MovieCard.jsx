import { useNavigate } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';

export default function MovieCard({ movie, onBook }) {
  const navigate = useNavigate();
  const { isFavorite, toggleFavorite } = useCinema();
  const favActive = isFavorite(movie.title);

  const openDetails = () => {
    navigate(`/movie-details?movie=${encodeURIComponent(movie.title)}`);
  };

  return (
    <div className="m-card">
      <button
        type="button"
        className={`fav-btn ${favActive ? 'active' : ''}`}
        onClick={() => toggleFavorite(movie)}
        aria-label={favActive ? 'Remove from favorites' : 'Add to favorites'}
      >
        <i className={`bx ${favActive ? 'bxs-heart' : 'bx-heart'}`}></i>
      </button>

      <img
        src={movie.img}
        alt={movie.title}
        style={{ cursor: 'pointer' }}
        onClick={openDetails}
      />

      <h3 style={{ cursor: 'pointer' }} onClick={openDetails}>
        {movie.title}
      </h3>

      <p>{movie.screen}</p>

      <div className="m-card-footer">
        <span className="m-price">{movie.price}</span>
        <button
          type="button"
          className="m-buy-btn"
          style={{ border: 'none', cursor: 'pointer' }}
          onClick={() => onBook(movie)}
        >
          Buy Tickets
        </button>
      </div>
    </div>
  );
}
