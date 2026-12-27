import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { moviesDatabase } from '../data/movies';
import { useCinema } from '../context/CinemaContext';
import BookingModal from '../components/BookingModal';
import TrailerModal from '../components/TrailerModal';

export default function MovieDetailsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { isFavorite, toggleFavorite } = useCinema();

  const requestedTitle = searchParams.get('movie');
  const initialIndex = (() => {
    if (requestedTitle) {
      const idx = moviesDatabase.findIndex(
        (m) => m.title.toLowerCase() === requestedTitle.toLowerCase()
      );
      if (idx > -1) return idx;
    }
    return 0;
  })();

  const [selectedIndex, setSelectedIndex] = useState(initialIndex);
  const [showBooking, setShowBooking] = useState(false);
  const [showTrailer, setShowTrailer] = useState(false);

  useEffect(() => {
    if (requestedTitle) {
      const idx = moviesDatabase.findIndex(
        (m) => m.title.toLowerCase() === requestedTitle.toLowerCase()
      );
      if (idx > -1) setSelectedIndex(idx);
    }
  }, [requestedTitle]);

  const activeMovie = moviesDatabase[selectedIndex];
  const favActive = isFavorite(activeMovie.title);

  const handleSelectChange = (e) => {
    const idx = Number(e.target.value);
    setSelectedIndex(idx);
    setSearchParams({ movie: moviesDatabase[idx].title });
  };

  return (
    <>
      <section className="details-page">
        <div className="movie-switcher-bar">
          <span>
            <i className="bx bx-movie-play"></i> Select a Movie to View Full
            Details:
          </span>
          <select
            className="details-movie-select"
            value={selectedIndex}
            onChange={handleSelectChange}
          >
            {moviesDatabase.map((m, idx) => (
              <option key={m.id} value={idx}>
                {m.title} ({m.price})
              </option>
            ))}
          </select>
        </div>

        <div
          className="details-hero-card"
          style={{ backgroundImage: `url('${activeMovie.img}')` }}
        >
          <div className="details-hero-inner">
            <img
              src={activeMovie.img}
              alt={activeMovie.title}
              className="details-poster"
            />

            <div className="details-info-col">
              <div className="details-badges">
                <span className="badge-gold">{activeMovie.age}</span>
                <span className="badge-outline">{activeMovie.screen}</span>
                <span className="badge-outline">{activeMovie.duration}</span>
                <span className="badge-outline">{activeMovie.year}</span>
                <span className="badge-rating">
                  <i className="bx bxs-star"></i> {activeMovie.rating} / 10
                </span>
              </div>

              <h1>{activeMovie.title}</h1>

              <div className="details-genres">
                {activeMovie.genres.map((g) => (
                  <span key={g} className="genre-chip">
                    {g}
                  </span>
                ))}
              </div>

              <p className="details-story">{activeMovie.story}</p>

              <div className="details-meta-grid">
                <div className="meta-item">
                  <span>Director</span>
                  <strong>{activeMovie.director}</strong>
                </div>
                <div className="meta-item">
                  <span>Language</span>
                  <strong>{activeMovie.language}</strong>
                </div>
                <div className="meta-item">
                  <span>Ticket Price</span>
                  <strong style={{ color: 'var(--secoundry-color)' }}>
                    {activeMovie.price} / Seat
                  </strong>
                </div>
                <div className="meta-item" style={{ gridColumn: '1 / -1' }}>
                  <span>Cast</span>
                  <strong>{activeMovie.cast}</strong>
                </div>
              </div>

              <div className="details-actions">
                <button
                  type="button"
                  className="details-book-btn"
                  onClick={() => setShowBooking(true)}
                >
                  <i className="bx bxs-coupon"></i> Book Tickets (
                  {activeMovie.price})
                </button>
                <button
                  type="button"
                  className="details-trailer-btn"
                  onClick={() => setShowTrailer(true)}
                >
                  <i className="bx bx-play-circle"></i> Watch Trailer
                </button>
                <button
                  type="button"
                  className={`details-fav-btn ${favActive ? 'active' : ''}`}
                  onClick={() => toggleFavorite(activeMovie)}
                  aria-label="Toggle favorite"
                >
                  <i className={`bx ${favActive ? 'bxs-heart' : 'bx-heart'}`}></i>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {showTrailer && (
        <TrailerModal
          movie={activeMovie}
          onClose={() => setShowTrailer(false)}
          onBook={() => setShowBooking(true)}
        />
      )}

      {showBooking && (
        <BookingModal
          movie={activeMovie}
          onClose={() => setShowBooking(false)}
          redirectOnConfirm={true}
        />
      )}
    </>
  );
}
