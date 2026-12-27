import { useState } from 'react';
import { Link } from 'react-router-dom';
import { moviesDatabase } from '../data/movies';
import TrailerModal from '../components/TrailerModal';
import BookingModal from '../components/BookingModal';

export default function HomePage() {
  const [trailerMovie, setTrailerMovie] = useState(null);
  const [bookingMovie, setBookingMovie] = useState(null);

  const featuredMovie = moviesDatabase[0];

  return (
    <>
      <section className="home-page" id="home">
        <div className="home-text">
          <div className="home-top">
            <div className="top-1">
              <h4>movie</h4>
            </div>
            <div className="top-2">
              <h4>8k views</h4>
            </div>
            <div className="top-3">
              <h4>21h: 33m: 34s</h4>
            </div>
          </div>

          <div className="movie-text-wrapper">
            <div className="m1">
              <h1>Avengers: Doomsday</h1>
              <p>
                &quot;Three universes. One existential threat. When Doctor Doom rises,
                heroes from every reality must unite—or fall together. 💥🛡️
                #AvengersDoomsday&quot;
              </p>
              <div className="detls">
                <div className="detls-1">
                  <h3>languages:</h3>
                  <h3 className="diff">english</h3>
                </div>
                <div className="detls-1">
                  <h3>genre:</h3>
                  <h3 className="diff">
                    Action, Adventure, Sci-Fi, Fantasy, and Superhero Thriller
                  </h3>
                </div>
                <div className="detls-1">
                  <h3>cast:</h3>
                  <h3 className="diff">
                    Robert Downey Jr,Chris Evans,Chris Hemsworth,Anthony Mackie
                  </h3>
                </div>
              </div>
            </div>

            <div className="m2">
              <h1>Above The Below</h1>
              <p>
                Three astronauts survive a catastrophic return to Earth, only to
                splash down in the ocean and fight for survival as their capsule
                sinks into the abyss.
              </p>
              <div className="detls-1">
                <h3>languages:</h3>
                <h3 className="diff">english</h3>
              </div>
              <div className="detls-1">
                <h3>genre:</h3>
                <h3 className="diff">Thriller,Sci-fi,Survival</h3>
              </div>
              <div className="detls-1">
                <h3>cast:</h3>
                <h3 className="diff">
                  Idris Elba,Caitlin FitzGerald,Hero Finners Tiffin
                </h3>
              </div>
            </div>

            <div className="m3">
              <h1>The Thomas Crown Affair</h1>
              <p>
                A billionaire art thief becomes entangled in a high-stakes game of
                cat and mouse with a brilliant insurance investigator in this sleek,
                modern heist thriller.
              </p>
              <div className="detls-1">
                <h3>languages:</h3>
                <h3 className="diff">english</h3>
              </div>
              <div className="detls-1">
                <h3>genre</h3>
                <h3 className="diff">Crime, Thriller, Romance</h3>
              </div>
              <div className="detls-1">
                <h3>cast:</h3>
                <h3 className="diff">
                  Michael B. Jordan, Adria Arjona, Kenneth Branagh
                </h3>
              </div>
            </div>
          </div>

          <div className="btn-ratting">
            <div className="home-btn">
              <Link
                to={`/movie-details?movie=${encodeURIComponent(featuredMovie.title)}`}
                className="nav-btn"
              >
                view details
                <span>
                  <i className="bx bx-left-arrow-alt"></i>
                </span>
              </Link>
            </div>
            <div className="web-star">
              <Link to="/movies">
                <i className="bx bxs-star"></i>
              </Link>
              <h3>4.9</h3>
              <h5>(4 reviews)</h5>
            </div>
          </div>
        </div>

        <div className="home-icon">
          <button
            type="button"
            className="play-icon"
            style={{ background: 'none', border: 'none', cursor: 'pointer' }}
            onClick={() => setTrailerMovie(featuredMovie)}
          >
            <i className="bx bx-play"></i>
            <span>play Now</span>
          </button>
        </div>
      </section>

      {trailerMovie && (
        <TrailerModal
          movie={trailerMovie}
          onClose={() => setTrailerMovie(null)}
          onBook={(m) => setBookingMovie(m)}
        />
      )}

      {bookingMovie && (
        <BookingModal
          movie={bookingMovie}
          onClose={() => setBookingMovie(null)}
        />
      )}
    </>
  );
}
