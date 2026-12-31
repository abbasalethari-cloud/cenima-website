import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { apiRequest, formatMoney, resolvePosterUrl, handlePosterError } from '../services/api';
import { getDemoShowtimes, fallbackHalls } from '../data/fallbackData';
import StripeCheckoutForm from '../components/StripeCheckoutForm';

function makeIdempotencyKey(prefix) {
  if (crypto?.randomUUID) return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function BookingPage() {
  const { showtimeId } = useParams();
  const navigate = useNavigate();
  const { apiOnline, saveGuestBookingRef, addDemoBooking } = useCinema();

  const [allShowtimes, setAllShowtimes] = useState([]);
  const [activeShowtimeId, setActiveShowtimeId] = useState(showtimeId || '');
  const [showtime, setShowtime] = useState(null);
  const [takenSet, setTakenSet] = useState(new Set());
  const [selectedSeats, setSelectedSeats] = useState([]);

  const [promoInput, setPromoInput] = useState('');
  const [cardBrand, setCardBrand] = useState('mastercard');
  const [issuerBank, setIssuerBank] = useState('QI');
  const [promoMsg, setPromoMsg] = useState(null);
  const [serverQuote, setServerQuote] = useState(null);

  const [pendingBooking, setPendingBooking] = useState(null);
  const [bookingAccessToken, setBookingAccessToken] = useState(null);
  const [paymentIntent, setPaymentIntent] = useState(null);
  const [paymentConfig, setPaymentConfig] = useState({ mode: 'mock', stripePublishableKey: null });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [idemKey, setIdemKey] = useState(() => makeIdempotencyKey('bk'));

  // Load payment provider config from backend
  useEffect(() => {
    let active = true;
    async function loadPaymentCfg() {
      if (!apiOnline) return;
      try {
        const cfg = await apiRequest('/payments/config');
        if (active && cfg?.mode) setPaymentConfig(cfg);
      } catch {
        // leave default mock fallback
      }
    }
    loadPaymentCfg();
    return () => {
      active = false;
    };
  }, [apiOnline]);

  // Load published showtimes list for dropdown
  useEffect(() => {
    let active = true;
    async function loadList() {
      try {
        const res = await apiRequest('/schedule?week=this');
        if (!active) return;
        const list = res.showtimes || [];
        setAllShowtimes(list);
        if (!activeShowtimeId && list[0]) setActiveShowtimeId(String(list[0].id));
      } catch {
        if (!active) return;
        const fb = getDemoShowtimes();
        setAllShowtimes(fb);
        if (!activeShowtimeId && fb[0]) setActiveShowtimeId(String(fb[0].id));
      }
    }
    loadList();
    return () => {
      active = false;
    };
  }, [apiOnline]);

  // Load selected showtime seats
  useEffect(() => {
    if (!activeShowtimeId) return;
    let active = true;
    async function loadSeats() {
      setError('');
      setSelectedSeats([]);
      setServerQuote(null);
      setPromoMsg(null);
      try {
        const res = await apiRequest(`/showtimes/${activeShowtimeId}/seats`);
        if (!active) return;
        setShowtime(res.showtime);
        setTakenSet(new Set((res.takenSeats || []).map((s) => s.seat_id)));
      } catch {
        if (!active) return;
        const fb = getDemoShowtimes();
        const found = fb.find((s) => String(s.id) === String(activeShowtimeId)) || fb[0];
        if (!found) {
          setShowtime(null);
          setTakenSet(new Set());
          return;
        }
        const hall = fallbackHalls.find((h) => h.id === found.hall_id) || fallbackHalls[0];
        setShowtime({
          ...found,
          rows: hall.rows,
          seats_per_row: hall.seats_per_row,
          vip_rows: hall.vip_rows,
          vip_surcharge_cents: hall.vip_surcharge_cents,
          features: hall.features.map((f) => ({ icon: 'bx-check', text: f })),
        });
        setTakenSet(new Set());
      }
    }
    loadSeats();
    return () => {
      active = false;
    };
  }, [activeShowtimeId, apiOnline]);

  const pricing = useMemo(() => {
    if (!showtime) return { subtotal: 0, discount: 0, tax: 0, total: 0 };
    const vipRows = showtime.vip_rows || ['E', 'F'];
    const subtotal = selectedSeats.reduce((sum, s) => {
      const isVip = vipRows.includes(s.charAt(0));
      return sum + showtime.base_price_cents + (isVip ? showtime.vip_surcharge_cents || 0 : 0);
    }, 0);
    const discount = serverQuote?.discountCents || 0;
    const taxable = Math.max(0, subtotal - discount);
    const tax = serverQuote?.taxCents ?? Math.round(taxable * 0.15);
    const total = serverQuote?.totalCents ?? taxable + tax;
    return { subtotal, discount, tax, total };
  }, [showtime, selectedSeats, serverQuote]);

  const toggleSeat = (seatId) => {
    if (takenSet.has(seatId) || pendingBooking) return;
    setServerQuote(null);
    setPromoMsg(null);
    setSelectedSeats((prev) =>
      prev.includes(seatId) ? prev.filter((s) => s !== seatId) : [...prev, seatId]
    );
  };

  const handleApplyPromo = async () => {
    if (!promoInput.trim() || selectedSeats.length === 0 || !showtime) return;
    setPromoMsg(null);
    if (!apiOnline) {
      const code = promoInput.trim().toUpperCase();
      if (code === 'HORIZON20') {
        const discountCents = Math.floor(pricing.subtotal * 0.2);
        const taxCents = Math.round((pricing.subtotal - discountCents) * 0.15);
        setServerQuote({ discountCents, taxCents, totalCents: pricing.subtotal - discountCents + taxCents });
        setPromoMsg({ ok: true, text: '20% discount applied (Demo)' });
      } else if ((code === 'IQMASTER20' || code === 'QI5000') && cardBrand !== 'mastercard') {
        setPromoMsg({ ok: false, text: 'This promo code is only available for Iraqi Mastercard' });
      } else if (code === 'IQMASTER20') {
        const discountCents = Math.floor(pricing.subtotal * 0.2);
        const taxCents = Math.round((pricing.subtotal - discountCents) * 0.15);
        setServerQuote({ discountCents, taxCents, totalCents: pricing.subtotal - discountCents + taxCents });
        setPromoMsg({ ok: true, text: '20% Iraqi Mastercard discount applied (Demo)' });
      } else if (code === 'QI5000') {
        const discountCents = Math.min(pricing.subtotal, 500000);
        const taxCents = Math.round((pricing.subtotal - discountCents) * 0.15);
        setServerQuote({ discountCents, taxCents, totalCents: pricing.subtotal - discountCents + taxCents });
        setPromoMsg({ ok: true, text: '5,000 IQD QiCard Mastercard discount applied (Demo)' });
      } else {
        setPromoMsg({ ok: false, text: 'Invalid promo code' });
      }
      return;
    }

    try {
      const res = await apiRequest('/promo/validate', {
        method: 'POST',
        body: JSON.stringify({
          showtimeId: showtime.id,
          seatIds: selectedSeats,
          promoCode: promoInput.trim(),
          cardBrand,
          issuerBank,
        }),
      });
      setServerQuote({
        discountCents: res.discountCents,
        taxCents: res.taxCents,
        totalCents: res.totalCents,
      });
      setPromoMsg({ ok: true, text: 'Promo verified by server!' });
    } catch (err) {
      setServerQuote(null);
      setPromoMsg({ ok: false, text: err.message });
    }
  };

  const handleConfirmSeats = async () => {
    if (selectedSeats.length === 0) {
      setError('Please select at least 1 seat on the layout!');
      return;
    }
    setSubmitting(true);
    setError('');

    if (!apiOnline) {
      const ref = `BK-DEMO-${Math.floor(100000 + Math.random() * 900000)}`;
      setPendingBooking({ booking_ref: ref, total_cents: pricing.total, currency: showtime.currency || 'IQD' });
      setBookingAccessToken(null);
      setPaymentIntent({ intentId: `pi_demo_${Date.now()}`, mode: 'mock' });
      setSubmitting(false);
      return;
    }

    try {
      const bkRes = await apiRequest('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          showtimeId: showtime.id,
          seatIds: selectedSeats,
          promoCode: promoMsg?.ok ? promoInput.trim() : '',
          cardBrand,
          issuerBank,
          idempotencyKey: idemKey,
        }),
      });
      if (bkRes.accessToken) {
        saveGuestBookingRef(bkRes.booking.booking_ref, bkRes.accessToken);
        setBookingAccessToken(bkRes.accessToken);
      } else {
        setBookingAccessToken(null);
      }
      const intentRes = await apiRequest('/payments/create-intent', {
        method: 'POST',
        body: JSON.stringify({
          bookingRef: bkRes.booking.booking_ref,
          accessToken: bkRes.accessToken,
          idempotencyKey: `pi-${idemKey}`,
          cardBrand,
          issuerBank,
        }),
      });
      setPendingBooking(bkRes.booking);
      setPaymentIntent(intentRes);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReleasePendingBooking = async () => {
    if (!pendingBooking) return;
    if (apiOnline) {
      try {
        await apiRequest(`/bookings/${encodeURIComponent(pendingBooking.booking_ref)}/cancel`, {
          method: 'POST',
          headers: bookingAccessToken ? { 'x-booking-token': bookingAccessToken } : {},
          body: JSON.stringify({}),
        });
      } catch {
        // Ignore if already expired/released
      }
    }
    setPendingBooking(null);
    setPaymentIntent(null);
    setBookingAccessToken(null);
    setIdemKey(makeIdempotencyKey('bk'));
    // Refresh seat availability
    if (activeShowtimeId && apiOnline) {
      try {
        const res = await apiRequest(`/showtimes/${activeShowtimeId}/seats`);
        setTakenSet(new Set((res.takenSeats || []).map((s) => s.seat_id)));
      } catch {
        // ignore
      }
    }
  };

  const handleMockPayment = async (outcome) => {
    if (!paymentIntent || !pendingBooking) return;
    setSubmitting(true);
    setError('');
    if (!apiOnline) {
      if (outcome === 'failed') {
        setError('Card declined (Demo). Seat lock released.');
        setPendingBooking(null);
        setPaymentIntent(null);
        setSubmitting(false);
        return;
      }
      addDemoBooking({
        booking_ref: pendingBooking.booking_ref,
        title_en: showtime.title_en,
        hall_name_en: showtime.hall_name_en,
        poster_url: showtime.poster_url,
        show_date: showtime.show_date,
        display_time_local: showtime.display_time_local,
        total_cents: pendingBooking.total_cents,
        currency: pendingBooking.currency,
        status: 'confirmed',
        payment_status: 'paid',
        seats: selectedSeats.map((s) => ({ seat_id: s })),
      });
      navigate('/my-booking');
      return;
    }

    try {
      await apiRequest('/payments/mock-complete', {
        method: 'POST',
        body: JSON.stringify({
          intentId: paymentIntent.intentId,
          outcome,
          cardBrand,
          issuerBank,
          last4: outcome === 'succeeded' ? '4242' : '0002',
        }),
      });
      if (outcome === 'failed') {
        setError('Card declined. Seat lock released.');
        setPendingBooking(null);
        setPaymentIntent(null);
        setBookingAccessToken(null);
        setIdemKey(makeIdempotencyKey('bk'));
      } else {
        navigate('/my-booking');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const rows = showtime?.rows || ['A', 'B', 'C', 'D', 'E', 'F'];
  const vipRows = showtime?.vip_rows || ['E', 'F'];
  const seatsPerRow = showtime?.seats_per_row || 10;

  if (!showtime && allShowtimes.length === 0) {
    return (
      <section className="seat-layout-page">
        <div className="empty-state-card">
          <i className="bx bx-chair"></i>
          <h3>لا توجد عروض مجدولة للحجز حالياً</h3>
          <p>No showtimes available for booking yet. An Admin needs to add a movie and publish a showtime first.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="seat-layout-page">
      <div className="layout-top-header">
        <h2>Cinema Halls &amp; Seat Layout</h2>
        <p>Select a published showtime, pick your seats, apply a promo code, and confirm securely</p>
      </div>

      {showtime && (
        <div className="hall-info-bar">
          <div className="hall-features">
            <img
              src={resolvePosterUrl(showtime.poster_url)}
              alt={showtime.title_en}
              onError={handlePosterError}
              style={{ width: '40px', height: '56px', objectFit: 'cover', borderRadius: '6px' }}
            />
            <span><i className="bx bx-film"></i> {showtime.title_en}</span>
            <span><i className="bx bx-calendar"></i> {showtime.show_date} • {showtime.display_time_local}</span>
            <span><i className="bx bx-chair"></i> {showtime.hall_name_en} ({showtime.format})</span>
          </div>
          <span className="hall-price-badge">
            Base Ticket: {formatMoney(showtime.base_price_cents, showtime.currency)}
          </span>
        </div>
      )}

      {error && (
        <p style={{ color: '#FCA5A5', textAlign: 'center', marginBottom: '12px' }}>{error}</p>
      )}

      <div className="auditorium-wrapper">
        <div className="cinema-auditorium">
          <div className="curved-screen"></div>
          <span className="screen-label">Cinema Screen</span>

          <div className="auditorium-rows">
            {rows.map((row) => {
              const isVip = vipRows.includes(row);
              return (
                <div className="aud-row" key={row}>
                  <span className="row-letter">{row}</span>
                  {Array.from({ length: seatsPerRow }, (_, idx) => {
                    const num = idx + 1;
                    const seatId = `${row}${num}`;
                    const isOcc = takenSet.has(seatId);
                    const isSel = selectedSeats.includes(seatId);
                    return (
                      <div
                        key={seatId}
                        className={`aud-seat ${num === 5 ? 'aisle-gap' : ''} ${isVip ? 'vip-seat' : ''} ${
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
            <span><i className="legend-box avail"></i> Standard</span>
            <span><i className="legend-box vip-box"></i> VIP Row</span>
            <span><i className="legend-box sel"></i> Selected</span>
            <span><i className="legend-box occ"></i> Occupied</span>
          </div>
        </div>

        <div className="seat-summary-card">
          <h3>Quick Seat Reservation</h3>

          <div className="summary-field">
            <label>Published Showtime:</label>
            <select
              className="summary-select"
              value={activeShowtimeId}
              disabled={Boolean(pendingBooking)}
              onChange={(e) => setActiveShowtimeId(e.target.value)}
            >
              {allShowtimes.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.title_en} — {st.show_date} {st.display_time_local} ({st.hall_name_en})
                </option>
              ))}
            </select>
          </div>

          <div className="summary-field">
            <label>Iraqi Payment Card &amp; Bank (Gateway Metadata):</label>
            <div className="promo-row-inline">
              <select
                className="summary-select"
                value={cardBrand}
                disabled={Boolean(pendingBooking)}
                onChange={(e) => {
                  setCardBrand(e.target.value);
                  setServerQuote(null);
                }}
              >
                <option value="mastercard">Iraqi Mastercard (ماستر كارد عراقي)</option>
                <option value="visa">Visa</option>
              </select>
              <select
                className="summary-select"
                value={issuerBank}
                disabled={Boolean(pendingBooking)}
                onChange={(e) => {
                  setIssuerBank(e.target.value);
                  setServerQuote(null);
                }}
              >
                <option value="QI">QiCard (كي كارد)</option>
                <option value="TBI">Trade Bank of Iraq (TBI)</option>
                <option value="FIB">First Iraqi Bank (FIB)</option>
                <option value="ALTAIF">Al-Taif Islamic Bank</option>
                <option value="OTHER">Other Bank</option>
              </select>
            </div>
          </div>

          <div className="summary-field">
            <label>Voucher / Promo Code:</label>
            <div className="promo-row-inline">
              <input
                type="text"
                placeholder="Enter voucher code"
                value={promoInput}
                disabled={Boolean(pendingBooking)}
                onChange={(e) => setPromoInput(e.target.value)}
              />
              <button
                type="button"
                className="confirm-book-btn"
                disabled={Boolean(pendingBooking) || selectedSeats.length === 0}
                onClick={handleApplyPromo}
              >
                Apply
              </button>
            </div>
            {promoMsg && (
              <small style={{ color: promoMsg.ok ? '#6EE7B7' : '#FCA5A5', display: 'block', marginTop: '6px' }}>
                {promoMsg.text}
              </small>
            )}
          </div>

          <div className="summary-field">
            <label>Selected Seats:</label>
            <div className="summary-seats-box">
              {selectedSeats.length === 0
                ? 'No seats selected yet'
                : selectedSeats.map((s) => (
                    <span key={s} className="seat-tag">
                      {s}
                    </span>
                  ))}
            </div>
          </div>

          <div className="summary-total-row">
            <span>Total (incl. VAT &amp; discount):</span>
            <strong>{formatMoney(pricing.total, showtime?.currency || 'IQD')}</strong>
          </div>

          {!pendingBooking ? (
            <button
              type="button"
              className="confirm-book-btn"
              style={{ width: '100%' }}
              disabled={selectedSeats.length === 0 || submitting}
              onClick={handleConfirmSeats}
            >
              {submitting
                ? 'Locking Seats...'
                : paymentConfig.mode === 'stripe'
                ? 'Continue to Secure Card Payment'
                : 'Continue to Payment (Test Mode)'}
            </button>
          ) : paymentIntent?.mode === 'stripe' && paymentIntent?.clientSecret ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <small style={{ color: '#6EE7B7' }}>
                Seats locked! Ref: {pendingBooking.booking_ref}
              </small>
              <StripeCheckoutForm
                publishableKey={paymentIntent.publishableKey || paymentConfig.stripePublishableKey}
                clientSecret={paymentIntent.clientSecret}
                intentId={paymentIntent.intentId}
                bookingRef={pendingBooking.booking_ref}
                accessToken={bookingAccessToken}
                amountCents={paymentIntent.amountCents}
                currency={paymentIntent.currency}
                displayTotalCents={paymentIntent.displayTotalCents ?? pendingBooking.total_cents}
                displayCurrency={paymentIntent.displayCurrency ?? pendingBooking.currency}
                onSuccess={() => navigate('/my-booking')}
                onCancel={handleReleasePendingBooking}
              />
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <small style={{ color: '#6EE7B7' }}>
                Seats locked! Ref: {pendingBooking.booking_ref}
              </small>
              <div className="auth-alert warn" style={{ marginBottom: '4px', fontSize: '0.8rem' }}>
                <strong>Test Mode:</strong> Add <code>STRIPE_SECRET_KEY</code>,{' '}
                <code>STRIPE_PUBLISHABLE_KEY</code>, and <code>STRIPE_WEBHOOK_SECRET</code> to{' '}
                <code>.env</code> to enable live Stripe card checkout.
              </div>
              <button
                type="button"
                className="confirm-book-btn"
                style={{ width: '100%' }}
                disabled={submitting}
                onClick={() => handleMockPayment('succeeded')}
              >
                Complete Test Payment
              </button>
              <button
                type="button"
                className="cancel-ticket-btn"
                style={{ width: '100%' }}
                disabled={submitting}
                onClick={() => handleMockPayment('failed')}
              >
                Simulate Card Declined
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
