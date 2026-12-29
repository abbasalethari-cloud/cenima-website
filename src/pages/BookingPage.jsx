import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { apiRequest, formatMoney } from '../services/api';
import { buildFallbackSchedule, fallbackHalls } from '../data/fallbackData';

function makeIdempotencyKey(prefix) {
  if (crypto?.randomUUID) return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function BookingPage() {
  const { showtimeId } = useParams();
  const navigate = useNavigate();
  const { lang, t, apiOnline, saveGuestBookingRef, addDemoBooking } = useCinema();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showtime, setShowtime] = useState(null);
  const [takenSet, setTakenSet] = useState(new Set());
  const [zoom, setZoom] = useState(1);

  const [ticketLimit, setTicketLimit] = useState(2);
  const [selectedSeats, setSelectedSeats] = useState([]);

  // Promo & Card eligibility
  const [promoInput, setPromoInput] = useState('');
  const [cardBrand, setCardBrand] = useState('visa');
  const [issuerBank, setIssuerBank] = useState('ALRAJHI');
  const [promoStatus, setPromoStatus] = useState(null);
  const [serverQuote, setServerQuote] = useState(null);

  // Payment step state
  const [pendingBooking, setPendingBooking] = useState(null);
  const [paymentIntent, setPaymentIntent] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [bookingIdemKey] = useState(() => makeIdempotencyKey('bk'));

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await apiRequest(`/showtimes/${showtimeId}/seats`);
        if (!active) return;
        setShowtime(res.showtime);
        setTakenSet(new Set((res.takenSeats || []).map((s) => s.seat_id)));
      } catch {
        if (!active) return;
        const allFb = [
          ...buildFallbackSchedule('this').showtimes,
          ...buildFallbackSchedule('next').showtimes,
        ];
        const found = allFb.find((s) => String(s.id) === String(showtimeId)) || allFb[0];
        const hall = fallbackHalls.find((h) => h.id === found.hall_id) || fallbackHalls[0];
        setShowtime({
          ...found,
          rows: hall.rows,
          seats_per_row: hall.seats_per_row,
          vip_rows: hall.vip_rows,
          vip_surcharge_cents: hall.vip_surcharge_cents,
        });
        setTakenSet(new Set(['B4', 'B5', 'C6', 'E5']));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [showtimeId, apiOnline]);

  // Local preview calculation (always verified by server before payment!)
  const localEstimate = useMemo(() => {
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
    setPromoStatus(null);
    setSelectedSeats((prev) => {
      if (prev.includes(seatId)) return prev.filter((s) => s !== seatId);
      if (prev.length >= ticketLimit) {
        return [...prev.slice(1), seatId];
      }
      return [...prev, seatId];
    });
  };

  const handleApplyPromo = async () => {
    if (!promoInput.trim() || selectedSeats.length === 0) return;
    setError('');
    setPromoStatus(null);

    if (!apiOnline) {
      const code = promoInput.trim().toUpperCase();
      if (code === 'HORIZON20') {
        const discountCents = Math.floor(localEstimate.subtotal * 0.2);
        const taxCents = Math.round((localEstimate.subtotal - discountCents) * 0.15);
        setServerQuote({
          discountCents,
          taxCents,
          totalCents: localEstimate.subtotal - discountCents + taxCents,
        });
        setPromoStatus({ ok: true, msg: t('تم تطبيق خصم 20% (وضع تجريبي)', '20% discount applied (Demo)') });
      } else if (code === 'MADA50' && cardBrand !== 'mada') {
        setPromoStatus({ ok: false, msg: t('هذا الكود متاح لبطاقات مدى فقط', 'This code is only eligible for mada cards') });
      } else if (code === 'MADA50') {
        const target = 3500 * selectedSeats.length;
        const discountCents = Math.max(0, localEstimate.subtotal - target);
        const taxCents = Math.round((localEstimate.subtotal - discountCents) * 0.15);
        setServerQuote({ discountCents, taxCents, totalCents: localEstimate.subtotal - discountCents + taxCents });
        setPromoStatus({ ok: true, msg: t('تم تطبيق السعر الثابت لبطاقة مدى', 'Fixed mada card price applied') });
      } else {
        setPromoStatus({ ok: false, msg: t('الكود غير صالح', 'Invalid promo code') });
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
      setPromoStatus({
        ok: true,
        msg: t('تم التحقق من الكود وحساب الخصم من الخادم', 'Promo verified by server'),
      });
    } catch (err) {
      setServerQuote(null);
      setPromoStatus({ ok: false, msg: err.message });
    }
  };

  const handleLockSeatsAndPreparePayment = async () => {
    if (selectedSeats.length === 0) {
      setError(t('اختر مقعدًا واحدًا على الأقل', 'Please select at least 1 seat'));
      return;
    }
    setSubmitting(true);
    setError('');

    if (!apiOnline) {
      const ref = `BK-DEMO-${Math.floor(100000 + Math.random() * 900000)}`;
      setPendingBooking({
        booking_ref: ref,
        total_cents: localEstimate.total,
        currency: showtime.currency || 'SAR',
        expires_at_utc: new Date(Date.now() + 600000).toISOString(),
      });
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
          promoCode: promoStatus?.ok ? promoInput.trim() : '',
          cardBrand,
          issuerBank,
          idempotencyKey: bookingIdemKey,
        }),
      });

      if (bkRes.accessToken) {
        saveGuestBookingRef(bkRes.booking.booking_ref, bkRes.accessToken);
      }

      const intentRes = await apiRequest('/payments/create-intent', {
        method: 'POST',
        body: JSON.stringify({
          bookingRef: bkRes.booking.booking_ref,
          accessToken: bkRes.accessToken,
          idempotencyKey: `pi-${bookingIdemKey}`,
          cardBrand,
          issuerBank,
        }),
      });

      setPendingBooking({ ...bkRes.booking, accessToken: bkRes.accessToken });
      setPaymentIntent(intentRes);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleMockPayment = async (outcome) => {
    if (!paymentIntent || !pendingBooking) return;
    setSubmitting(true);
    setError('');

    if (!apiOnline) {
      if (outcome === 'failed') {
        setError(t('تم رفض البطاقة (محاكاة تجريبية). تم تحرير المقاعد.', 'Card declined (Demo). Seats released.'));
        setPendingBooking(null);
        setPaymentIntent(null);
        setSubmitting(false);
        return;
      }
      addDemoBooking({
        booking_ref: pendingBooking.booking_ref,
        title_ar: showtime.title_ar,
        title_en: showtime.title_en,
        branch_name_ar: showtime.branch_name_ar,
        branch_name_en: showtime.branch_name_en,
        hall_name_ar: showtime.hall_name_ar,
        hall_name_en: showtime.hall_name_en,
        show_date: showtime.show_date,
        display_time_local: showtime.display_time_local,
        format: showtime.format,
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
          failureReason: outcome === 'failed' ? 'Insufficient funds (test)' : undefined,
        }),
      });
      if (outcome === 'failed') {
        setError(t('تم رفض البطاقة وإلغاء القفل المؤقت للمقاعد.', 'Payment declined and seat lock released.'));
        setPendingBooking(null);
        setPaymentIntent(null);
        const refreshed = await apiRequest(`/showtimes/${showtimeId}/seats`);
        setTakenSet(new Set((refreshed.takenSeats || []).map((s) => s.seat_id)));
      } else {
        navigate('/my-booking');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="page-container">
        <div className="booking-steps-card">{t('جاري تحميل خريطة المقاعد...', 'Loading seat layout...')}</div>
      </main>
    );
  }

  if (!showtime) {
    return (
      <main className="page-container">
        <div className="alert-box alert-error">{t('العرض غير متاح.', 'Showtime not found.')}</div>
        <Link to="/movies" className="btn btn-primary">{t('العودة للجدول', 'Back to Schedule')}</Link>
      </main>
    );
  }

  const movieTitle = lang === 'ar' ? showtime.title_ar : showtime.title_en;
  const branchName = lang === 'ar' ? showtime.branch_name_ar : showtime.branch_name_en;
  const hallName = lang === 'ar' ? showtime.hall_name_ar : showtime.hall_name_en;
  const rows = showtime.rows || ['A', 'B', 'C', 'D', 'E', 'F'];
  const vipRows = showtime.vip_rows || ['E', 'F'];
  const seatsPerRow = showtime.seats_per_row || 10;

  return (
    <main className="page-container">
      {error && (
        <div className="alert-box alert-error" role="alert">
          {error}
        </div>
      )}

      {/* 1-4: Movie -> Branch -> Date -> Showtime */}
      <section className="booking-steps-card" aria-label={t('تفاصيل العرض', 'Showtime details')}>
        <span className="pill-tag" style={{ marginBottom: '8px' }}>
          {showtime.format} • {hallName}
        </span>
        <h1 style={{ fontSize: '1.45rem', marginBottom: '8px' }}>{movieTitle}</h1>
        <div className="hero-meta-row">
          <span><i className="bx bx-map" aria-hidden="true"></i> {branchName}</span>
          <span><i className="bx bx-calendar" aria-hidden="true"></i> {showtime.show_date}</span>
          <span><i className="bx bx-time-five" aria-hidden="true"></i> {showtime.display_time_local}</span>
        </div>
      </section>

      {/* 5: Ticket Count */}
      <section className="booking-steps-card">
        <label className="form-label" htmlFor="ticket-count-select">
          {t('1. عدد التذاكر المطلوب (بحد أقصى 10):', '1. Number of Tickets (max 10):')}
        </label>
        <select
          id="ticket-count-select"
          className="form-control"
          value={ticketLimit}
          disabled={Boolean(pendingBooking)}
          onChange={(e) => {
            const next = Number(e.target.value);
            setTicketLimit(next);
            if (selectedSeats.length > next) {
              setSelectedSeats((prev) => prev.slice(0, next));
            }
          }}
        >
          {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
            <option key={n} value={n}>
              {n} {t('تذكرة', 'Ticket(s)')}
            </option>
          ))}
        </select>
      </section>

      {/* 6: Interactive Seat Map */}
      <section className="booking-steps-card" aria-label={t('اختيار المقاعد', 'Seat selection')}>
        <div className="seat-zoom-controls">
          <h2 style={{ fontSize: '1.1rem' }}>{t('2. اختر مقاعدك', '2. Select Your Seats')}</h2>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="icon-btn"
              aria-label={t('تصغير خريطة المقاعد', 'Zoom out seat map')}
              onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}
            >
              <i className="bx bx-minus"></i>
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={t('تكبير خريطة المقاعد', 'Zoom in seat map')}
              onClick={() => setZoom((z) => Math.min(1.35, +(z + 0.15).toFixed(2)))}
            >
              <i className="bx bx-plus"></i>
            </button>
          </div>
        </div>

        <div className="seat-map-viewport">
          <div
            className="seat-grid-inner"
            style={{ transform: `scale(${zoom})` }}
          >
            <div className="screen-arc"></div>
            <p style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '12px' }}>
              {t('شاشة العرض', 'CINEMA SCREEN')}
            </p>

            {rows.map((row) => {
              const isVip = vipRows.includes(row);
              return (
                <div className="seat-row" key={row}>
                  <span className="seat-row-label">{row}</span>
                  {Array.from({ length: seatsPerRow }, (_, i) => {
                    const num = i + 1;
                    const seatId = `${row}${num}`;
                    const isOcc = takenSet.has(seatId);
                    const isSel = selectedSeats.includes(seatId);
                    return (
                      <button
                        key={seatId}
                        type="button"
                        disabled={isOcc || Boolean(pendingBooking)}
                        className={`seat-btn ${isVip ? 'vip' : ''} ${isOcc ? 'occupied' : ''} ${
                          isSel ? 'selected' : ''
                        } ${num === 5 ? 'aisle' : ''}`}
                        aria-label={`${t('مقعد', 'Seat')} ${seatId} ${
                          isOcc ? t('محجوز', 'occupied') : isVip ? 'VIP' : t('متاح', 'available')
                        }`}
                        aria-pressed={isSel}
                        onClick={() => toggleSeat(seatId)}
                      >
                        {isOcc ? <i className="bx bxs-lock-alt" aria-hidden="true"></i> : num}
                      </button>
                    );
                  })}
                  <span className="seat-row-label">{row}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="seat-legend-row">
          <span className="legend-item">
            <span className="legend-swatch" style={{ border: '2px solid var(--color-success)', backgroundColor: 'var(--color-success-soft)' }}></span>
            {t('متاح', 'Available')}
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ border: '2px solid var(--color-vip)', backgroundColor: 'var(--color-vip-soft)' }}>★</span>
            VIP (+{formatMoney(showtime.vip_surcharge_cents || 0, showtime.currency)})
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ backgroundColor: 'var(--color-primary)', border: '2px solid #fff' }}>✓</span>
            {t('مختار', 'Selected')}
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ border: '2px solid var(--color-reserved)', backgroundColor: '#262936' }}>
              <i className="bx bxs-lock-alt"></i>
            </span>
            {t('محجوز', 'Occupied')}
          </span>
        </div>
      </section>

      {/* 7: Promo Code & Card Payment Element */}
      <section className="booking-steps-card">
        <h2 style={{ fontSize: '1.1rem', marginBottom: '12px' }}>
          {t('3. كود الخصم وطريقة الدفع (بيئة اختبار آمنة)', '3. Promo Code & Payment (Safe Test Mode)')}
        </h2>

        <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: '12px' }}>
          {t(
            'ملاحظة أمنية: في الإنتاج تُدخل بيانات البطاقة مباشرة في عنصر بوابة الدفع المعتمدة (Stripe Element / Hosted Checkout) ولا تُجمع أرقام البطاقات أو CVV في موقعنا. أكواد تجريبية: HORIZON20، MADA50 (لبطاقة مدى)، VISA15.',
            'Security note: In production, card numbers are entered directly in a hosted payment gateway element; no PAN/CVV is ever stored here. Test codes: HORIZON20, MADA50 (mada only), VISA15.'
          )}
        </p>

        <div className="filters-bar" style={{ marginBottom: '12px' }}>
          <div>
            <label className="form-label" htmlFor="card-brand-select">
              {t('شبكة البطاقة (بيانات البوابة)', 'Card Network (Gateway Metadata)')}
            </label>
            <select
              id="card-brand-select"
              className="form-control"
              value={cardBrand}
              disabled={Boolean(pendingBooking)}
              onChange={(e) => {
                setCardBrand(e.target.value);
                setServerQuote(null);
              }}
            >
              <option value="visa">Visa</option>
              <option value="mastercard">Mastercard</option>
              <option value="mada">mada (مدى)</option>
            </select>
          </div>

          <div>
            <label className="form-label" htmlFor="issuer-bank-select">
              {t('البنك المصدر (تقدير البوابة)', 'Card Issuer (Gateway Metadata)')}
            </label>
            <select
              id="issuer-bank-select"
              className="form-control"
              value={issuerBank}
              disabled={Boolean(pendingBooking)}
              onChange={(e) => {
                setIssuerBank(e.target.value);
                setServerQuote(null);
              }}
            >
              <option value="ALRAJHI">Al Rajhi Bank</option>
              <option value="SNB">Saudi National Bank (SNB)</option>
              <option value="OTHER">Other Bank</option>
            </select>
          </div>

          <div>
            <label className="form-label" htmlFor="promo-code-input">
              {t('كود البروموكود', 'Promo Code')}
            </label>
            <input
              id="promo-code-input"
              type="text"
              className="form-control"
              placeholder="HORIZON20 / MADA50"
              value={promoInput}
              disabled={Boolean(pendingBooking)}
              onChange={(e) => setPromoInput(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%' }}
              disabled={Boolean(pendingBooking) || selectedSeats.length === 0}
              onClick={handleApplyPromo}
            >
              {t('تطبيق الكود', 'Apply Promo')}
            </button>
          </div>
        </div>

        {promoStatus && (
          <div className={`alert-box ${promoStatus.ok ? 'alert-success' : 'alert-error'}`} role="status">
            {promoStatus.msg}
          </div>
        )}

        {/* 8: Final Price Summary */}
        <div
          style={{
            backgroundColor: 'var(--color-bg)',
            padding: '14px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--color-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>{t('السعر قبل الخصم:', 'Subtotal:')}</span>
            <strong>{formatMoney(localEstimate.subtotal, showtime.currency)}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-success)' }}>
            <span>{t('قيمة الخصم:', 'Discount:')}</span>
            <strong>- {formatMoney(localEstimate.discount, showtime.currency)}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-text-muted)' }}>
            <span>{t('الضريبة (15%):', 'VAT (15%):')}</span>
            <strong>{formatMoney(localEstimate.tax, showtime.currency)}</strong>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              paddingTop: '8px',
              borderTop: '1px solid var(--color-border)',
              fontSize: '1.1rem',
            }}
          >
            <span>{t('الإجمالي النهائي:', 'Final Total:')}</span>
            <strong style={{ color: '#FCA5A5' }}>{formatMoney(localEstimate.total, showtime.currency)}</strong>
          </div>
        </div>

        {pendingBooking && paymentIntent && (
          <div
            style={{
              marginTop: '16px',
              padding: '14px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--color-success)',
              backgroundColor: 'var(--color-success-soft)',
            }}
          >
            <p style={{ fontWeight: 700, marginBottom: '8px' }}>
              {t('تم قفل المقاعد مؤقتًا! رقم الحجز المرجعي:', 'Seats temporarily locked! Reference:')}{' '}
              {pendingBooking.booking_ref}
            </p>
            <p style={{ fontSize: '0.85rem', marginBottom: '12px' }}>
              {t(
                'بوابة الدفع في الوضع التجريبي (Mock/Test Mode). اختر نتيجة الدفع لاختبار التدفق:',
                'Payment Gateway is in Test/Mock Mode. Choose an outcome to test webhook verification:'
              )}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting}
                onClick={() => handleMockPayment('succeeded')}
              >
                {t('إتمام الدفع بنجاح (اختبار)', 'Complete Test Payment')}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={submitting}
                onClick={() => handleMockPayment('failed')}
              >
                {t('محاكاة رفض البطاقة', 'Simulate Card Declined')}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Sticky Bottom Summary Bar */}
      {!pendingBooking && (
        <div className="sticky-checkout-bar">
          <div>
            <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
              {selectedSeats.length > 0
                ? `${t('المقاعد:', 'Seats:')} ${selectedSeats.join(', ')} (${selectedSeats.length})`
                : t('لم يتم اختيار مقاعد بعد', 'No seats selected yet')}
            </div>
            <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>
              {formatMoney(localEstimate.total, showtime.currency)}
              {localEstimate.discount > 0 && (
                <small style={{ color: 'var(--color-success)', marginInlineStart: '8px' }}>
                  ({t('وفّرت', 'Saved')} {formatMoney(localEstimate.discount, showtime.currency)})
                </small>
              )}
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={selectedSeats.length === 0 || submitting}
            onClick={handleLockSeatsAndPreparePayment}
          >
            {submitting
              ? t('جاري قفل المقاعد...', 'Locking seats...')
              : t('متابعة للدفع الآمن', 'Continue to Secure Payment')}
          </button>
        </div>
      )}
    </main>
  );
}
