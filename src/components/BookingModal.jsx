import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import BarcodeSVG from './BarcodeSVG';

const DATES = ['Today', 'Tomorrow', 'Friday'];
const TIMES = ['04:30 PM', '07:30 PM', '10:30 PM'];
const ROWS = ['A', 'B', 'C', 'D', 'E'];
const DEFAULT_OCCUPIED = ['B4', 'B5', 'C3', 'D6'];

export default function BookingModal({ movie, onClose, redirectOnConfirm = false }) {
  const { getBookedSeatsForMovie, addBooking } = useCinema();
  const navigate = useNavigate();

  const [selectedSeats, setSelectedSeats] = useState([]);
  const [selectedDate, setSelectedDate] = useState('Today');
  const [selectedTime, setSelectedTime] = useState('07:30 PM');
  const [confirmedTicket, setConfirmedTicket] = useState(null);

  const occupiedSeats = useMemo(() => {
    const booked = getBookedSeatsForMovie(movie.title);
    return new Set([...DEFAULT_OCCUPIED, ...booked]);
  }, [movie.title, getBookedSeatsForMovie]);

  const toggleSeat = (seatId) => {
    if (occupiedSeats.has(seatId)) return;
    setSelectedSeats((prev) =>
      prev.includes(seatId) ? prev.filter((s) => s !== seatId) : [...prev, seatId]
    );
  };

  const handleConfirm = () => {
    if (selectedSeats.length === 0) {
      alert('Please select at least 1 seat first!');
      return;
    }

    const ticketCode = 'TCK-' + Math.floor(100000 + Math.random() * 900000);
    const newBooking = {
      id: ticketCode,
      title: movie.title,
      screen: movie.screen,
      img: movie.img,
      date: selectedDate,
      time: selectedTime,
      seats: [...selectedSeats],
      totalPrice: `${selectedSeats.length * movie.priceNum}$`,
    };

    addBooking(newBooking);

    if (redirectOnConfirm) {
      onClose();
      navigate('/my-booking');
    } else {
      setConfirmedTicket(newBooking);
    }
  };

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

        {confirmedTicket ? (
          <div className="success-ticket-box">
            <i className="bx bxs-check-circle check-icon"></i>
            <h3>Booking Confirmed!</h3>
            <p>
              Seats <strong>{confirmedTicket.seats.join(', ')}</strong> reserved for{' '}
              <strong>{confirmedTicket.title}</strong>
            </p>
            <div className="barcode-preview">
              <BarcodeSVG code={confirmedTicket.id} />
            </div>
            <div className="success-actions">
              <button
                type="button"
                className="confirm-book-btn"
                onClick={() => {
                  onClose();
                  navigate('/my-booking');
                }}
              >
                Go to My Booking
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="modal-movie-header">
              <img src={movie.img} alt={movie.title} />
              <div>
                <h3>{movie.title}</h3>
                <p>{movie.screen}</p>
                <span>{movie.priceNum}$ / Seat</span>
              </div>
            </div>

            <div className="selector-row">
              <label>Select Date:</label>
              <div className="pill-group">
                {DATES.map((date) => (
                  <button
                    key={date}
                    type="button"
                    className={`pill-btn ${selectedDate === date ? 'active' : ''}`}
                    onClick={() => setSelectedDate(date)}
                  >
                    {date}
                  </button>
                ))}
              </div>
            </div>

            <div className="selector-row">
              <label>Select Showtime:</label>
              <div className="pill-group">
                {TIMES.map((time) => (
                  <button
                    key={time}
                    type="button"
                    className={`pill-btn ${selectedTime === time ? 'active' : ''}`}
                    onClick={() => setSelectedTime(time)}
                  >
                    {time}
                  </button>
                ))}
              </div>
            </div>

            <div className="screen-wrapper">
              <div className="cinema-screen"></div>
              <small>Cinema Screen</small>
            </div>

            <div className="seats-grid">
              {ROWS.map((row) =>
                Array.from({ length: 8 }, (_, i) => {
                  const seatId = `${row}${i + 1}`;
                  const isOcc = occupiedSeats.has(seatId);
                  const isSel = selectedSeats.includes(seatId);
                  return (
                    <div
                      key={seatId}
                      className={`seat ${isOcc ? 'occupied' : ''} ${
                        isSel ? 'selected' : ''
                      }`}
                      onClick={() => toggleSeat(seatId)}
                    >
                      {seatId}
                    </div>
                  );
                })
              )}
            </div>

            <div className="seat-legend">
              <span>
                <i className="legend-box avail"></i> Available
              </span>
              <span>
                <i className="legend-box sel"></i> Selected
              </span>
              <span>
                <i className="legend-box occ"></i> Occupied
              </span>
            </div>

            <div className="modal-footer">
              <div className="total-info">
                <p>
                  {selectedSeats.length} Seat(s)
                  {selectedSeats.length > 0 ? `: ${selectedSeats.join(', ')}` : ' selected'}
                </p>
                <h4>{selectedSeats.length * movie.priceNum}$</h4>
              </div>
              <button
                type="button"
                className="confirm-book-btn"
                onClick={handleConfirm}
              >
                {redirectOnConfirm
                  ? 'Confirm & Go to My Booking'
                  : 'Confirm & Get Barcode'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
