export default function TrailerModal({ movie, onClose, onBook }) {
  if (!movie) return null;

  return (
    <div
      className="booking-modal-overlay open"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="booking-modal">
        <button type="button" className="close-modal-btn" onClick={onClose}>
          <i className="bx bx-x"></i>
        </button>
        <div className="trailer-box">
          <h3 style={{ color: '#fff', marginBottom: '4px' }}>
            {movie.title} - Official Trailer
          </h3>
          <p style={{ color: 'var(--para-color)', fontSize: '0.85rem' }}>
            HD 1080p • Dolby Surround Preview
          </p>
          <div
            className="trailer-screen-sim"
            style={{ backgroundImage: `url('${movie.img}')` }}
          >
            <i className="bx bx-play-circle"></i>
            <span style={{ color: '#fff', fontWeight: 600 }}>
              Now Playing Official Teaser...
            </span>
          </div>
          <button
            type="button"
            className="confirm-book-btn"
            onClick={() => {
              onClose();
              onBook(movie);
            }}
          >
            Book Seats for This Movie
          </button>
        </div>
      </div>
    </div>
  );
}
