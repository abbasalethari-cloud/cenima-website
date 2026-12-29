import { Link } from 'react-router-dom';

export default function HomePage() {
  return (
    <section className="home-page" id="home">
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
          <div className="m1">
            <h1>Beyond the Horizon</h1>
            <p>
              An original expedition team crosses an uncharted orbital gateway to chart a newly discovered habitable system before solar storms sever their return path.
            </p>
            <div className="detls">
              <div className="detls-1">
                <h3>languages:</h3>
                <h3 className="diff">english (Arabic Sub)</h3>
              </div>
              <div className="detls-1">
                <h3>genre:</h3>
                <h3 className="diff">Science Fiction, Adventure</h3>
              </div>
              <div className="detls-1">
                <h3>edition:</h3>
                <h3 className="diff">Original Cinema Feature</h3>
              </div>
            </div>
          </div>

          <div className="m2">
            <h1>Deep Current</h1>
            <p>
              A deep-sea research crew races against rising pressure to repair an underwater fiber observatory before a trench tremor strikes.
            </p>
            <div className="detls-1">
              <h3>languages:</h3>
              <h3 className="diff">english</h3>
            </div>
            <div className="detls-1">
              <h3>genre:</h3>
              <h3 className="diff">Thriller, Adventure</h3>
            </div>
            <div className="detls-1">
              <h3>edition:</h3>
              <h3 className="diff">Original Cinema Feature</h3>
            </div>
          </div>

          <div className="m3">
            <h1>Crown of Salt</h1>
            <p>
              In a kingdom built atop crystalline salt flats, an apprentice cartographer discovers a map leading to a lost subterranean river.
            </p>
            <div className="detls-1">
              <h3>languages:</h3>
              <h3 className="diff">english</h3>
            </div>
            <div className="detls-1">
              <h3>genre:</h3>
              <h3 className="diff">Adventure, Fantasy</h3>
            </div>
            <div className="detls-1">
              <h3>edition:</h3>
              <h3 className="diff">Original Cinema Feature</h3>
            </div>
          </div>
        </div>

        <div className="btn-ratting">
          <div className="home-btn">
            <Link to="/movie-details?slug=beyond-the-horizon" className="nav-btn">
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
