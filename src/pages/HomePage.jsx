import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const BASE = import.meta.env.BASE_URL || '/cenima-website/';

const HERO_MOVIES = [
  {
    slug: 'beyond-the-horizon',
    title: 'Beyond the Horizon',
    desc: 'An original expedition team crosses an uncharted orbital gateway to chart a newly discovered habitable system before solar storms sever their return path.',
    languages: 'english (Arabic Sub)',
    genre: 'Science Fiction, Adventure',
    edition: 'Original Cinema Feature',
    bg: `${BASE}posters/beyond-the-horizon.svg`,
  },
  {
    slug: 'deep-current',
    title: 'Deep Current',
    desc: 'A deep-sea research crew races against rising pressure to repair an underwater fiber observatory before a trench tremor strikes.',
    languages: 'english (Arabic Sub)',
    genre: 'Thriller, Adventure',
    edition: 'Original Cinema Feature',
    bg: `${BASE}posters/deep-current.svg`,
  },
  {
    slug: 'crown-of-salt',
    title: 'Crown of Salt',
    desc: 'In a kingdom built atop crystalline salt flats, an apprentice cartographer discovers a map leading to a lost subterranean river.',
    languages: 'english (Arabic Sub)',
    genre: 'Adventure, Fantasy',
    edition: 'Original Cinema Feature',
    bg: `${BASE}posters/crown-of-salt.svg`,
  },
];

export default function HomePage() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % HERO_MOVIES.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const current = HERO_MOVIES[activeIndex];

  return (
    <section
      className="home-page"
      id="home"
      style={{
        backgroundImage: `url(${current.bg})`,
        animation: 'none',
        transition: 'background-image 0.6s ease-in-out',
      }}
    >
      <div className="home-text">
        <div className="home-top">
          <div className="top-1">
            <h4>movie</h4>
          </div>
          <div className="top-2">
            <h4>now showing</h4>
          </div>
          <div className="top-3">
            <h4>weekly schedule</h4>
          </div>
        </div>

        <div className="movie-text-wrapper">
          <div style={{ width: '100%' }}>
            <h1>{current.title}</h1>
            <p>{current.desc}</p>
            <div className="detls">
              <div className="detls-1">
                <h3>languages:</h3>
                <h3 className="diff">{current.languages}</h3>
              </div>
              <div className="detls-1">
                <h3>genre:</h3>
                <h3 className="diff">{current.genre}</h3>
              </div>
              <div className="detls-1">
                <h3>edition:</h3>
                <h3 className="diff">{current.edition}</h3>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', marginTop: '16px' }}>
            {HERO_MOVIES.map((m, idx) => (
              <button
                key={m.slug}
                type="button"
                aria-label={`Show ${m.title}`}
                onClick={() => setActiveIndex(idx)}
                style={{
                  width: idx === activeIndex ? '28px' : '12px',
                  height: '12px',
                  minHeight: '12px',
                  borderRadius: '999px',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: idx === activeIndex ? 'var(--secoundry-color)' : 'rgba(255,255,255,0.4)',
                  transition: 'all 0.3s',
                }}
              />
            ))}
          </div>
        </div>

        <div className="btn-ratting">
          <div className="home-btn">
            <Link to={`/movie-details?slug=${encodeURIComponent(current.slug)}`} className="nav-btn">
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
            <h5>(Weekly Program)</h5>
          </div>
        </div>
      </div>

      <div className="home-icon">
        <Link to="/movies" className="play-icon">
          <i className="bx bx-play"></i>
          <span>Book Now</span>
        </Link>
      </div>
    </section>
  );
}
