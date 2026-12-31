import { useMemo, useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from '@stripe/react-stripe-js';
import { apiRequest, formatMoney } from '../services/api';

const stripePromiseCache = new Map();

function getStripePromise(publishableKey) {
  if (!publishableKey) return null;
  if (!stripePromiseCache.has(publishableKey)) {
    stripePromiseCache.set(publishableKey, loadStripe(publishableKey));
  }
  return stripePromiseCache.get(publishableKey);
}

function InnerStripeForm({
  bookingRef,
  accessToken,
  intentId,
  amountCents,
  currency,
  displayTotalCents,
  displayCurrency,
  onSuccess,
  onCancel,
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setSubmitting(true);
    setError('');

    try {
      const result = await stripe.confirmPayment({
        elements,
        redirect: 'if_required',
      });

      if (result.error) {
        setError(result.error.message || 'Card payment failed. Please check your card details.');
        setSubmitting(false);
        return;
      }

      const confirmedPi = result.paymentIntent;
      if (confirmedPi?.status === 'succeeded') {
        await apiRequest('/payments/verify-stripe', {
          method: 'POST',
          body: JSON.stringify({
            bookingRef,
            intentId: confirmedPi.id || intentId,
            ...(accessToken ? { accessToken } : {}),
          }),
        });
        onSuccess();
      } else {
        setError(
          `Payment status is "${confirmedPi?.status || 'pending'}". Please complete verification or try another card.`
        );
      }
    } catch (err) {
      setError(err.message || 'Unable to verify payment with the server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="stripe-checkout-box">
      <div className="stripe-checkout-summary">
        <span>
          <i className="bx bx-lock-alt"></i> Secure Card Payment via Stripe
        </span>
        <div className="stripe-charge-note">
          Booking Total: <strong>{formatMoney(displayTotalCents, displayCurrency)}</strong>
          {String(displayCurrency).toUpperCase() !== String(currency).toUpperCase() && (
            <small> (Charged as {formatMoney(amountCents, currency)})</small>
          )}
        </div>
      </div>

      <div className="stripe-element-wrap">
        <PaymentElement />
      </div>

      {error && <div className="auth-alert error" style={{ marginTop: '10px', marginBottom: 0 }}>{error}</div>}

      <div className="stripe-actions">
        <button
          type="submit"
          className="confirm-book-btn"
          style={{ width: '100%' }}
          disabled={!stripe || submitting}
        >
          {submitting
            ? 'Processing Payment...'
            : `Pay ${formatMoney(amountCents, currency)}`}
        </button>
        <button
          type="button"
          className="cancel-ticket-btn"
          style={{ width: '100%' }}
          disabled={submitting}
          onClick={onCancel}
        >
          Cancel &amp; Release Seats
        </button>
      </div>
    </form>
  );
}

export default function StripeCheckoutForm(props) {
  const { publishableKey, clientSecret } = props;
  const stripePromise = useMemo(() => getStripePromise(publishableKey), [publishableKey]);

  const options = useMemo(
    () => ({
      clientSecret,
      appearance: {
        theme: 'night',
        variables: {
          colorPrimary: '#D9232E',
          colorBackground: '#141414',
          colorText: '#ffffff',
          colorDanger: '#FCA5A5',
          borderRadius: '8px',
        },
      },
    }),
    [clientSecret]
  );

  if (!stripePromise || !clientSecret) {
    return (
      <div className="auth-alert error">
        Stripe checkout is missing publishable key or client secret.
      </div>
    );
  }

  return (
    <Elements stripe={stripePromise} options={options}>
      <InnerStripeForm {...props} />
    </Elements>
  );
}
