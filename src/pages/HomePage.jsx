import { Link } from 'react-router-dom';
import { FALLBACK_POSTER } from '../services/api';

export default function HomePage() {
  return (
    <section
      className="home-page"
      id="home"
      style={{
        backgroundImage: `url(${FALLBACK_POSTER})`,
        animation: 'none',
      }}
    >
      <div className="home-text">
        <div className="home-top">
          <div className="top-1">
            <h4>cinema</h4>
          </div>
          <div className="top-2">
            <h4>offline ready</h4>
          </div>
          <div className="top-3">
            <h4>instant barcode</h4>
          </div>
        </div>

        <div className="movie-text-wrapper">
          <div style={{ width: '100%' }}>
            <h1>Cinema Ticket</h1>
            <p>
              Book seats, apply discount vouchers, and receive instant digital barcode tickets —
              powered locally by SQLite for fast, reliable offline operation.
            </p>
            <div className="detls">
              <div className="detls-1">
                <h3>mode:</h3>
                <h3 className="diff">Offline / Local-First</h3>
              </div>
              <div className="detls-1">
                <h3>tickets:</h3>
                <h3 className="diff">Unique Barcode &amp; Verification</h3>
              </div>
              <div className="detls-1">
                <h3>discounts:</h3>
                <h3 className="diff">Voucher &amp; Promo Engine</h3>
              </div>
            </div>
          </div>
        </div>

        <div className="btn-ratting">
          <div className="home-btn">
            <Link to="/movies" className="nav-btn">
              browse movies
              <span>
                <i className="bx bx-left-arrow-alt"></i>
              </span>
            </Link>
          </div>
          <div className="web-star">
            <Link to="/movies">
              <i className="bx bxs-star"></i>
            </Link>
            <h3>5.0</h3>
            <h5>(Local Edition)</h5>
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
