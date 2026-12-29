import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { apiRequest, formatMoney } from '../services/api';
import BarcodeSVG from '../components/BarcodeSVG';

export default function MyBookingPage() {
  const { lang, t, apiOnline, user, guestRefs, demoBookings, cancelDemoBooking } = useCinema();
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

  const handleCancel = async (booking) => {
    if (!apiOnline) {
      cancelDemoBooking(booking.booking_ref);
      return;
    }

    try {
      const guestEntry = guestRefs.find((g) => g.bookingRef === booking.booking_ref);
      await apiRequest(`/bookings/${encodeURIComponent(booking.booking_ref)}/cancel`, {
        method: 'POST',
        headers: guestEntry ? { 'x-booking-token': guestEntry.accessToken } : {},
      });
      setBookings((prev) =>
        prev.map((b) =>
          b.booking_ref === booking.booking_ref
            ? {
                ...b,
                status: b.payment_status === 'paid' ? 'refunded' : 'cancelled',
                payment_status: b.payment_status === 'paid' ? 'refunded' : 'failed',
              }
            : b
        )
      );
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <main className="page-container">
      <div className="section-header">
        <h1 className="section-title">{t('حجوزاتي وتذاكري', 'My Bookings & Tickets')}</h1>
        <Link to="/movies" className="btn btn-primary btn-sm">
          + {t('حجز عرض جديد', 'Book Another Show')}
        </Link>
      </div>

      {error && <div className="alert-box alert-error">{error}</div>}

      {loading ? (
        <div className="booking-steps-card">{t('جاري تحميل الحجوزات...', 'Loading bookings...')}</div>
      ) : bookings.length === 0 ? (
        <div className="booking-steps-card">
          <p style={{ color: 'var(--color-text-muted)', marginBottom: '12px' }}>
            {t('لا توجد تذاكر محجوزة حتى الآن.', 'You have no booked tickets yet.')}
          </p>
          <Link to="/movies" className="btn btn-primary btn-sm">
            {t('تصفح برنامج الأسبوع', 'Browse Weekly Schedule')}
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {bookings.map((b) => {
            const title = lang === 'ar' ? b.title_ar : b.title_en;
            const branch = lang === 'ar' ? b.branch_name_ar : b.branch_name_en;
            const hall = lang === 'ar' ? b.hall_name_ar : b.hall_name_en;
            const seatList = (b.seats || []).map((s) => s.seat_id).join(', ');
            const canCancel = b.status === 'confirmed' || b.status === 'pending';

            return (
              <article className="ticket-item" key={b.booking_ref}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                    <span className={`status-badge ${b.status}`}>{b.status.toUpperCase()}</span>
                    <span className="pill-tag">{t('حالة الدفع:', 'Payment:')} {b.payment_status}</span>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                      Ref: {b.booking_ref}
                    </span>
                  </div>

                  <h2 style={{ fontSize: '1.2rem' }}>{title}</h2>

                  <div className="hero-meta-row">
                    <span><i className="bx bx-map" aria-hidden="true"></i> {branch}</span>
                    <span>• {hall} ({b.format})</span>
                    <span>• {b.show_date} {b.display_time_local}</span>
                  </div>

                  <div style={{ fontSize: '0.95rem' }}>
                    <strong>{t('المقاعد:', 'Seats:')}</strong> {seatList}
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#FCA5A5' }}>
                    {t('المبلغ الإجمالي:', 'Total:')} {formatMoney(b.total_cents, b.currency)}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                  <BarcodeSVG code={b.booking_ref} />
                  {canCancel && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleCancel(b)}
                    >
                      {t('إلغاء الحجز', 'Cancel Booking')}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
