import { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    {
      sender: 'bot',
      text: 'Welcome to Cinema Ticket! Need help choosing a published showtime or booking seats?',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const { favorites, user, isAdminOrOwner, logout } = useCinema();
  const navigate = useNavigate();

  const closeMenu = () => setMenuOpen(false);

  const handleLogout = async () => {
    closeMenu();
    await logout();
    navigate('/');
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    let reply = 'You can browse all published weekly movies and showtimes on the Movie page.';
    if (trimmed.toLowerCase().includes('promo')) {
      reply = 'Try test promo codes IQMASTER20, QI5000 (Iraqi Mastercard), or HORIZON20 during checkout!';
    }
    setChatMessages((prev) => [
      ...prev,
      { sender: 'user', text: trimmed },
      { sender: 'bot', text: reply },
    ]);
    setChatInput('');
  };

  const roleLabel =
    user?.role === 'owner' ? 'Owner' : user?.role === 'admin' ? 'Admin' : 'User';

  return (
    <>
      <header>
        <div className="heade-img">
          <Link to="/" className="movie-icon" onClick={closeMenu}>
            <i className="bx bxs-camera-movie"></i>
          </Link>
        </div>

        <ul className={`navigation ${menuOpen ? 'active' : ''}`}>
          <NavLink to="/" end onClick={closeMenu}>
            home
          </NavLink>
          <NavLink to="/movies" onClick={closeMenu}>
            movie
          </NavLink>
          <NavLink to="/favorites" onClick={closeMenu}>
            Favorite{favorites.length > 0 ? ` (${favorites.length})` : ''}
          </NavLink>
          <NavLink to="/movie-details" onClick={closeMenu}>
            Movie Details
          </NavLink>
          <NavLink to="/my-booking" onClick={closeMenu}>
            My booking
          </NavLink>
          <NavLink to="/seat-layout" onClick={closeMenu}>
            Seat layout
          </NavLink>
          {isAdminOrOwner && (
            <NavLink to="/admin" onClick={closeMenu}>
              {user?.role === 'owner' ? 'Owner Panel' : 'Admin Panel'}
            </NavLink>
          )}
        </ul>

        <div className="head-btn header-actions">
          {user ? (
            <div className="header-user-pill">
              <span className={`role-chip role-${user.role}`}>{roleLabel}</span>
              <span className="header-user-name">{user.name}</span>
              <button
                type="button"
                className="header-logout-btn"
                onClick={handleLogout}
                title="Sign Out"
              >
                <i className="bx bx-log-out"></i>
              </button>
            </div>
          ) : (
            <Link to="/auth" className="header-signin-link" onClick={closeMenu}>
              Sign In
            </Link>
          )}

          <button
            type="button"
            className="nav-btn"
            style={{ border: 'none', cursor: 'pointer' }}
            onClick={() => setChatOpen(true)}
          >
            lets chat{' '}
            <span>
              <i className="bx bx-left-arrow-alt"></i>
            </span>
          </button>
          <div
            className={`bx ${menuOpen ? 'bx-x' : 'bx-menu-alt-right'}`}
            id="menu-icon"
            onClick={() => setMenuOpen((prev) => !prev)}
          ></div>
        </div>
      </header>

      {chatOpen && (
        <div
          className="booking-modal-overlay open"
          onClick={(e) => {
            if (e.target === e.currentTarget) setChatOpen(false);
          }}
        >
          <div className="booking-modal" style={{ maxWidth: '420px' }}>
            <button
              type="button"
              className="close-modal-btn"
              onClick={() => setChatOpen(false)}
            >
              <i className="bx bx-x"></i>
            </button>
            <h3 style={{ marginBottom: '12px', color: '#fff' }}>Cinema Support Chat</h3>
            <div style={{ maxHeight: '220px', overflowY: 'auto', marginBottom: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    backgroundColor: msg.sender === 'user' ? 'var(--secoundry-color)' : '#262626',
                    color: '#fff',
                    alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                    fontSize: '0.88rem',
                  }}
                >
                  {msg.text}
                </div>
              ))}
            </div>
            <form onSubmit={handleSendChat} className="promo-row-inline">
              <input
                type="text"
                placeholder="Ask about showtimes, halls, promo codes..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
              />
              <button type="submit" className="confirm-book-btn">
                Send
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
