import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    {
      sender: 'bot',
      text: 'Welcome to Cinema Ticket! Need help choosing a hall or booking seats?',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const { favorites, bookings } = useCinema();

  const closeMenu = () => setMenuOpen(false);

  const handleSendChat = (e) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;

    const userMsg = { sender: 'user', text: trimmed };
    let reply = 'Thanks for reaching out! You can book any movie directly from the Movies or Seat Layout page.';
    const lower = trimmed.toLowerCase();
    if (lower.includes('price') || lower.includes('ticket')) {
      reply = 'Ticket prices start at 5$ (Silver), 10$ (Gold), and 15$ (Platinum), with +5$ for VIP rows E & F in the hall layout.';
    } else if (lower.includes('hall') || lower.includes('seat')) {
      reply = 'We offer Platinum (Dolby Atmos & Recliners), Gold (4K Laser), and Silver halls. Check the Seat Layout page!';
    }

    setChatMessages((prev) => [...prev, userMsg, { sender: 'bot', text: reply }]);
    setChatInput('');
  };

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
            My booking{bookings.length > 0 ? ` (${bookings.length})` : ''}
          </NavLink>
          <NavLink to="/seat-layout" onClick={closeMenu}>
            Seat layout
          </NavLink>
        </ul>

        <div className="head-btn">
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
            <h3 style={{ marginBottom: '12px', color: '#fff' }}>
              <i className="bx bxs-message-dots" style={{ color: 'var(--secoundry-color)', marginRight: '8px' }}></i>
              Cinema Support Chat
            </h3>
            <div className="chat-box-messages">
              {chatMessages.map((msg, idx) => (
                <div key={idx} className={`chat-bubble ${msg.sender}`}>
                  {msg.text}
                </div>
              ))}
            </div>
            <form onSubmit={handleSendChat} className="chat-input-row">
              <input
                type="text"
                placeholder="Ask about prices, halls, showtimes..."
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
