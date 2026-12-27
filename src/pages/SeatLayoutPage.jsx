import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { hallsData } from '../data/halls';
import { moviesDatabase } from '../data/movies';
import { useCinema } from '../context/CinemaContext';

const ROWS = ['A', 'B', 'C', 'D', 'E', 'F'];

export default function SeatLayoutPage() {
  const { getBookedSeatsForMovie, addBooking } = useCinema();
  const navigate = useNavigate();

  const [currentHallKey, setCurrentHallKey] = useState('platinum');
  const [selectedMovieTitle, setSelectedMovieTitle] = useState(
    moviesDatabase[0].title
  );
  const [showDate, setShowDate] = useState('Today');
  const [showtime, setShowtime] = useState('07:30 PM');
  const [selectedSeats, setSelectedSeats] = useState([]);

  const hall = hallsData[currentHallKey];
  const selectedMovie =
    moviesDatabase.find((m) => m.title === selectedMovieTitle) ||
    moviesDatabase[0];

  const occupiedSeats = useMemo(() => {
    const booked = getBookedSeatsForMovie(selectedMovieTitle);
    return new Set([...hall.occupied, ...booked]);
  }, [hall.occupied, selectedMovieTitle, getBookedSeatsForMovie]);

  const handleHallChange = (hallKey) => {
    setCurrentHallKey(hallKey);
    setSelectedSeats([]);
  };

  const handleMovieChange = (e) => {
    setSelectedMovieTitle(e.target.value);
    setSelectedSeats([]);
  };

  const toggleSeat = (seatId) => {
    if (occupiedSeats.has(seatId)) return;
    setSelectedSeats((prev) =>
      prev.includes(seatId) ? prev.filter((s) => s !== seatId) : [...prev, seatId]
    );
  };

  const totalPrice = useMemo(() => {
    return selectedSeats.reduce((sum, s) => {
      const isVip = s.startsWith('E') || s.startsWith('F');
      return sum + hall.basePrice + (isVip ? 5 : 0);
    }, 0);
  }, [selectedSeats, hall.basePrice]);

  const handleConfirm = () => {
    if (selectedSeats.length === 0) {
      alert('Please select at least 1 seat on the layout!');
      return;
    }

    const ticketCode = 'TCK-' + Math.floor(100000 + Math.random() * 900000);
    addBooking({
      id: ticketCode,
      title: selectedMovie.title,
      screen: hall.name,
      img: selectedMovie.img,
      date: showDate,
      time: showtime,
      seats: [...selectedSeats],
      totalPrice: `${totalPrice}$`,
    });

    navigate('/my-booking');
  };

  return (
    <section className="seat-layout-page">
      <div className="layout-top-header">
        <h2>Cinema Halls & Seat Layout</h2>
        <p>
          Explore our screening rooms, compare seat tiers, and reserve your
          favorite spot directly
        </p>
      </div>

      <div className="hall-tabs">
        {Object.values(hallsData).map((h) => (
          <button
            key={h.key}
            type="button"
            className={`hall-tab-btn ${currentHallKey === h.key ? 'active' : ''}`}
            onClick={() => handleHallChange(h.key)}
          >
            <i className={`bx ${h.icon}`}></i> {h.label}
          </button>
        ))}
      </div>

      <div className="hall-info-bar">
        <div className="hall-features">
          {hall.features.map((f) => (
            <span key={f.text}>
              <i className={`bx ${f.icon}`}></i> {f.text}
            </span>
          ))}
        </div>
        <span className="hall-price-badge">Base Ticket: {hall.basePrice}$</span>
      </div>

      <div className="auditorium-wrapper">
        <div className="cinema-auditorium">
          <div className="curved-screen"></div>
          <span className="screen-label">Cinema Screen</span>

          <div className="auditorium-rows">
            {ROWS.map((row) => {
              const isVipRow = row === 'E' || row === 'F';
              return (
                <div className="aud-row" key={row}>
                  <span className="row-letter">{row}</span>
                  {Array.from({ length: 10 }, (_, idx) => {
                    const num = idx + 1;
                    const seatId = `${row}${num}`;
                    const isOcc = occupiedSeats.has(seatId);
                    const isSel = selectedSeats.includes(seatId);
                    const aisleClass = num === 5 ? 'aisle-gap' : '';
                    const vipClass = isVipRow ? 'vip-seat' : '';

                    return (
                      <div
                        key={seatId}
                        className={`aud-seat ${aisleClass} ${vipClass} ${
                          isOcc ? 'occupied' : ''
                        } ${isSel ? 'selected' : ''}`}
                        onClick={() => toggleSeat(seatId)}
                      >
                        {num}
                      </div>
                    );
                  })}
                  <span className="row-letter">{row}</span>
                </div>
              );
            })}
          </div>

          <div className="aud-legend">
            <span>
              <i className="legend-box avail"></i> Standard
            </span>
            <span>
              <i className="legend-box vip-box"></i> VIP Row (+5$)
            </span>
            <span>
              <i className="legend-box sel"></i> Selected
            </span>
            <span>
              <i className="legend-box occ"></i> Occupied
            </span>
          </div>
        </div>

        <div className="seat-summary-card">
          <h3>Quick Seat Reservation</h3>

          <div className="summary-field">
            <label>Choose Movie:</label>
            <select
              className="summary-select"
              value={selectedMovieTitle}
              onChange={handleMovieChange}
            >
              {moviesDatabase.map((m) => (
                <option key={m.id} value={m.title}>
                  {m.title}
                </option>
              ))}
            </select>
          </div>

          <div className="summary-field">
            <label>Date:</label>
            <select
              className="summary-select"
              value={showDate}
              onChange={(e) => setShowDate(e.target.value)}
            >
              <option value="Today">Today</option>
              <option value="Tomorrow">Tomorrow</option>
              <option value="Friday">Friday</option>
            </select>
          </div>

          <div className="summary-field">
            <label>Showtime:</label>
            <select
              className="summary-select"
              value={showtime}
              onChange={(e) => setShowtime(e.target.value)}
            >
              <option value="01:30 PM">01:30 PM</option>
              <option value="04:30 PM">04:30 PM</option>
              <option value="07:30 PM">07:30 PM</option>
              <option value="10:30 PM">10:30 PM</option>
            </select>
          </div>

          <div className="summary-field">
            <label>Selected Seats:</label>
            <div className="summary-seats-box">
              {selectedSeats.length === 0
                ? 'No seats selected yet'
                : selectedSeats.map((s) => {
                    const isVip = s.startsWith('E') || s.startsWith('F');
                    return (
                      <span key={s} className="seat-tag">
                        {s}
                        {isVip ? ' (VIP)' : ''}
                      </span>
                    );
                  })}
            </div>
          </div>

          <div className="summary-total-row">
            <span>Total Amount:</span>
            <strong>{totalPrice}$</strong>
          </div>

          <button
            type="button"
            className="confirm-book-btn"
            style={{ width: '100%' }}
            onClick={handleConfirm}
          >
            Confirm &amp; Go to My Booking
          </button>
        </div>
      </div>
    </section>
  );
}
