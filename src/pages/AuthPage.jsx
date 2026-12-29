import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';

export default function AuthPage() {
  const { t, login, register, apiOnline } = useCinema();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user =
        mode === 'login'
          ? await login(email, password)
          : await register(name, email, password);
      navigate(user.role === 'admin' ? '/admin' : '/movies');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="page-container" style={{ maxWidth: '480px' }}>
      <div className="booking-steps-card">
        <div className="week-toggle" style={{ marginBottom: '16px', width: '100%' }}>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'login' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ flex: 1 }}
            onClick={() => setMode('login')}
          >
            {t('تسجيل الدخول', 'Sign In')}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'register' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ flex: 1 }}
            onClick={() => setMode('register')}
          >
            {t('حساب جديد', 'Register')}
          </button>
        </div>

        {!apiOnline && (
          <div className="alert-box alert-error">
            {t(
              'الخادم الخلفي غير متصل حاليًا. شغّل الخادم للمصادقة الحقيقية.',
              'Backend API is offline. Start the backend server for authentication.'
            )}
          </div>
        )}

        {error && <div className="alert-box alert-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {mode === 'register' && (
            <div>
              <label className="form-label" htmlFor="auth-name">{t('الاسم', 'Full Name')}</label>
              <input
                id="auth-name"
                className="form-control"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          )}

          <div>
            <label className="form-label" htmlFor="auth-email">{t('البريد الإلكتروني', 'Email')}</label>
            <input
              id="auth-email"
              type="email"
              className="form-control"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="form-label" htmlFor="auth-password">{t('كلمة المرور', 'Password')}</label>
            <input
              id="auth-password"
              type="password"
              className="form-control"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting || !apiOnline}>
            {submitting
              ? t('جاري المعالجة...', 'Processing...')
              : mode === 'login'
              ? t('دخول', 'Sign In')
              : t('إنشاء حساب', 'Create Account')}
          </button>
        </form>
      </div>
    </main>
  );
}
