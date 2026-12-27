import { Link } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import BarcodeSVG from '../components/BarcodeSVG';

export default function MyBookingPage() {
  const { bookings, cancelBooking } = useCinema();

  return (
    <section className="booking-page">
      <div className="booking-header">
        <h2>My Booked Tickets</h2>
        <Link to="/movies" className="m-buy-btn">
          + Book Another Movie
        </Link>
      </div>

      {bookings.length === 0 ? (
        <p className="empty-msg" style={{ display: 'block' }}>
          You haven&apos;t booked any tickets yet. Go to Movies and pick your seat!
        </p>
      ) : (
        <div className="tickets-list">
          {bookings
            .slice()
            .reverse()
            .map((ticket) => (
              <div className="ticket-card" key={ticket.id}>
                <div className="ticket-left">
                  <img src={ticket.img} alt={ticket.title} />
                  <div className="ticket-details">
                    <span className="ticket-badge">{ticket.screen}</span>
                    <h3>{ticket.title}</h3>
                    <div className="ticket-meta">
                      <span>
                        <i className="bx bx-calendar"></i> {ticket.date}
                      </span>
                      <span>
                        <i className="bx bx-time-five"></i> {ticket.time}
                      </span>
                      <span>
                        <i className="bx bx-chair"></i> {ticket.seats.length}{' '}
                        Seat(s)
                      </span>
                    </div>
                    <div className="ticket-seats-row">
                      <strong style={{ color: '#fff', fontSize: '0.85rem' }}>
                        Seats:
                      </strong>
                      {ticket.seats.map((s) => (
                        <span key={s} className="seat-tag">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="ticket-right">
                  <div className="ticket-barcode-box">
                    <BarcodeSVG code={ticket.id} />
                  </div>
                  <span className="ticket-price-tag">
                    Total Paid: {ticket.totalPrice}
                  </span>
                  <button
                    type="button"
                    className="cancel-ticket-btn"
                    onClick={() => cancelBooking(ticket.id)}
                  >
                    Cancel Ticket
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}
