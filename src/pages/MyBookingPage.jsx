import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { apiRequest, formatMoney, resolvePosterUrl, handlePosterError } from '../services/api';
import BarcodeSVG from '../components/BarcodeSVG';

export default function MyBookingPage() {
  const { apiOnline, user, guestRefs, demoBookings, cancelDemoBooking } = useCinema();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      if (!apiOnline) {
        setBookings(demoBookings);
        setLoading(false);
        return;
      }
      try {
        if (user) {
          const res = await apiRequest('/bookings');
          if (active) setBookings(res.bookings || []);
        } else if (guestRefs.length > 0) {
          const results = await Promise.allSettled(
            guestRefs.map((g) =>
              apiRequest(`/bookings?ref=${encodeURIComponent(g.bookingRef)}`, {
                headers: { 'x-booking-token': g.accessToken },
              })
            )
          );
          const list = [];
          for (const r of results) {
            if (r.status === 'fulfilled' && r.value.bookings?.[0]) {
              list.push(r.value.bookings[0]);
            }
          }
          if (active) setBookings(list);
        } else {
          if (active) setBookings([]);
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [apiOnline, user, guestRefs, demoBookings]);

  const handleCancel = async (b) => {
    if (!apiOnline) {
      cancelDemoBooking(b.booking_ref);
      return;
    }
    try {
      const guestEntry = guestRefs.find((g) => g.bookingRef === b.booking_ref);
      await apiRequest(`/bookings/${encodeURIComponent(b.booking_ref)}/cancel`, {
        method: 'POST',
        headers: guestEntry ? { 'x-booking-token': guestEntry.accessToken } : {},
      });
      setBookings((prev) =>
        prev.map((item) =>
          item.booking_ref === b.booking_ref
            ? {
                ...item,
                status: item.payment_status === 'paid' ? 'refunded' : 'cancelled',
              }
            : item
        )
      );
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <section className="booking-page">
      <div className="booking-header">
        <h2>My Booked Tickets</h2>
        <Link to="/movies" className="m-buy-btn">
          + Book Another Movie
        </Link>
      </div>

      {error && <p style={{ color: '#FCA5A5', marginBottom: '12px' }}>{error}</p>}

      {loading ? (
        <p className="empty-msg" style={{ display: 'block' }}>
          Loading tickets...
        </p>
      ) : bookings.length === 0 ? (
        <p className="empty-msg" style={{ display: 'block' }}>
          You haven&apos;t booked any tickets yet. Go to Movie and pick your seat!
        </p>
      ) : (
        <div className="tickets-list">
          {bookings.map((ticket) => (
            <div className="ticket-card" key={ticket.booking_ref}>
              <div className="ticket-left">
                <img
                  src={resolvePosterUrl(ticket.poster_url)}
                  alt={ticket.title_en}
                  onError={handlePosterError}
                />
                <div className="ticket-details">
                  <span className="ticket-badge">
                    {ticket.hall_name_en} • {ticket.status.toUpperCase()}
                  </span>{' '}
                  {ticket.status === 'confirmed' && (
                    <span
                      className={`role-chip ${
                        ticket.ticket_status === 'used' ? 'role-admin' : 'ticket-valid-chip'
                      }`}
                    >
                      {ticket.ticket_status === 'used' ? 'USED' : 'VALID'}
                    </span>
                  )}
                  <h3>{ticket.title_en}</h3>
                  <div className="ticket-meta">
                    <span>
                      <i className="bx bx-calendar"></i> {ticket.show_date}
                    </span>
                    <span>
                      <i className="bx bx-time-five"></i> {ticket.display_time_local}
                    </span>
                    <span>
                      <i className="bx bx-chair"></i> {(ticket.seats || []).length} Seat(s)
                    </span>
                  </div>
                  <div className="ticket-seats-row">
                    <strong style={{ color: '#fff', fontSize: '0.85rem' }}>Seats:</strong>
                    {(ticket.seats || []).map((s) => (
                      <span key={s.seat_id} className="seat-tag">
                        {s.seat_id}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="ticket-right">
                <div className="ticket-barcode-box">
                  <BarcodeSVG code={ticket.barcode_code || ticket.booking_ref} />
                </div>
                <small style={{ color: 'var(--para-color)', fontFamily: 'monospace' }}>
                  Ref: {ticket.booking_ref}
                </small>
                <span className="ticket-price-tag">
                  Total Paid: {formatMoney(ticket.total_cents, ticket.currency)}
                </span>
                {(ticket.status === 'confirmed' || ticket.status === 'pending') && (
                  <button
                    type="button"
                    className="cancel-ticket-btn"
                    onClick={() => handleCancel(ticket)}
                  >
                    Cancel Ticket
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
