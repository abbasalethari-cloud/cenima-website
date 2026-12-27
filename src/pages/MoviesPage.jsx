import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  moviesDatabase,
  filterCategories,
  filterLanguages,
} from '../data/movies';
import MovieCard from '../components/MovieCard';
import BookingModal from '../components/BookingModal';

export default function MoviesPage() {
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedLanguages, setSelectedLanguages] = useState([]);
  const [selectedTime, setSelectedTime] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [appliedFilters, setAppliedFilters] = useState({
    categories: [],
    languages: [],
    time: 'All',
  });
  const [bookingMovie, setBookingMovie] = useState(null);

  const featuredMovie = moviesDatabase[0];

  const toggleItem = (list, setList, value) => {
    setList((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  const handleApplyFilters = () => {
    setAppliedFilters({
      categories: selectedCategories,
      languages: selectedLanguages,
      time: selectedTime,
    });
  };

  const handleResetFilters = () => {
    setSelectedCategories([]);
    setSelectedLanguages([]);
    setSelectedTime('All');
    setSearchQuery('');
    setAppliedFilters({
      categories: [],
      languages: [],
      time: 'All',
    });
  };

  const filteredMovies = useMemo(() => {
    return moviesDatabase.filter((movie) => {
      const matchesSearch = movie.title
        .toLowerCase()
        .includes(searchQuery.trim().toLowerCase());

      const matchesCategory =
        appliedFilters.categories.length === 0 ||
        appliedFilters.categories.some((cat) => movie.genres.includes(cat));

      const matchesLanguage =
        appliedFilters.languages.length === 0 ||
        appliedFilters.languages.includes(movie.language);

      const matchesTime =
        appliedFilters.time === 'All' ||
        movie.timeSlot === appliedFilters.time;

      return matchesSearch && matchesCategory && matchesLanguage && matchesTime;
    });
  }, [appliedFilters, searchQuery]);

  return (
    <>
      <section className="movie-page" id="movie">
        <div className="movie-layout">
          <aside className="filter-sidebar">
            <div className="filter-group">
              <h3>Search</h3>
              <input
                type="text"
                className="movie-search-input"
                placeholder="Search movies..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="filter-group">
              <h3>Categories</h3>
              {filterCategories.map((cat) => (
                <label key={cat}>
                  <input
                    type="checkbox"
                    checked={selectedCategories.includes(cat)}
                    onChange={() =>
                      toggleItem(selectedCategories, setSelectedCategories, cat)
                    }
                  />{' '}
                  {cat}
                </label>
              ))}
            </div>

            <div className="filter-group">
              <h3>Language</h3>
              {filterLanguages.map((lang) => (
                <label key={lang}>
                  <input
                    type="checkbox"
                    checked={selectedLanguages.includes(lang)}
                    onChange={() =>
                      toggleItem(selectedLanguages, setSelectedLanguages, lang)
                    }
                  />{' '}
                  {lang}
                </label>
              ))}
            </div>

            <div className="filter-group">
              <h3>Time</h3>
              {['All', 'Morning', 'Night'].map((t) => (
                <label key={t}>
                  <input
                    type="radio"
                    name="time"
                    checked={selectedTime === t}
                    onChange={() => setSelectedTime(t)}
                  />{' '}
                  {t}
                </label>
              ))}
            </div>

            <button
              type="button"
              className="apply-btn"
              onClick={handleApplyFilters}
            >
              Apply Filters
            </button>

            <button
              type="button"
              className="reset-filter-btn"
              onClick={handleResetFilters}
            >
              Reset Filters
            </button>
          </aside>

          <div className="movie-content">
            <div
              className="featured-banner"
              style={{
                backgroundImage: `url(${featuredMovie.img})`,
              }}
            >
              <span className="banner-badge">Upcoming Movie</span>

              <div className="banner-info">
                <h2>
                  Avengers: <span>Doomsday</span>
                </h2>
                <div className="banner-btns">
                  <button
                    type="button"
                    className="btn-filled"
                    style={{ border: 'none', cursor: 'pointer' }}
                    onClick={() => setBookingMovie(featuredMovie)}
                  >
                    Book Now
                  </button>
                  <Link
                    to={`/movie-details?movie=${encodeURIComponent(
                      featuredMovie.title
                    )}`}
                    className="btn-outline"
                  >
                    Play Trailer
                  </Link>
                </div>
              </div>
            </div>

            {filteredMovies.length === 0 ? (
              <p className="empty-msg" style={{ display: 'block' }}>
                No movies match your selected filters. Try resetting filters!
              </p>
            ) : (
              <div className="movies-grid">
                {filteredMovies.map((movie) => (
                  <MovieCard
                    key={movie.id}
                    movie={movie}
                    onBook={(m) => setBookingMovie(m)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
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
