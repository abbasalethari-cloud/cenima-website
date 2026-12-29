import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { apiRequest, formatMoney } from '../services/api';

export default function AdminPage() {
  const { t, user, apiOnline } = useCinema();
  const [tab, setTab] = useState('schedules');
  const [movies, setMovies] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [showtimes, setShowtimes] = useState([]);
  const [promos, setPromos] = useState([]);
  const [branches, setBranches] = useState([]);
  const [halls, setHalls] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // New showtime form
  const [stForm, setStForm] = useState({
    schedule_id: '',
    movie_id: '',
    branch_id: '1',
    hall_id: '1',
    show_date: new Date().toISOString().slice(0, 10),
    display_time_local: '19:30',
    format: '2D',
    language: 'English',
    subtitle_language: 'Arabic',
    base_price_cents: 5000,
  });

  const loadAll = async () => {
    try {
      const [mRes, sRes, stRes, pRes, bRes] = await Promise.all([
        apiRequest('/admin/movies'),
        apiRequest('/admin/schedules'),
        apiRequest('/admin/showtimes'),
        apiRequest('/admin/promos'),
        apiRequest('/branches'),
      ]);
      setMovies(mRes.movies || []);
      setSchedules(sRes.schedules || []);
      setShowtimes(stRes.showtimes || []);
      setPromos(pRes.promos || []);
      setBranches(bRes.branches || []);
      setHalls(bRes.halls || []);
      if (sRes.schedules?.[0] && !stForm.schedule_id) {
        setStForm((f) => ({ ...f, schedule_id: String(sRes.schedules[0].id) }));
      }
      if (mRes.movies?.[0] && !stForm.movie_id) {
        setStForm((f) => ({ ...f, movie_id: String(mRes.movies[0].id) }));
      }
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (apiOnline && user?.role === 'admin') {
      loadAll();
    }
  }, [apiOnline, user]);

  if (!apiOnline) {
    return (
      <main className="page-container">
        <div className="alert-box alert-error">
          {t('لوحة الإدارة تتطلب تشغيل الخادم الخلفي والمصادقة.', 'Admin dashboard requires running the backend server.')}
        </div>
      </main>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <main className="page-container">
        <div className="booking-steps-card">
          <h1 style={{ marginBottom: '10px' }}>{t('صلاحيات الإدارة مطلوبة', 'Admin Authorization Required')}</h1>
          <p style={{ color: 'var(--color-text-muted)', marginBottom: '14px' }}>
            {t('هذه الصفحة محمية من الخادم لحسابات الإدارة فقط.', 'This dashboard is protected server-side for Admin accounts only.')}
          </p>
          <Link to="/auth" className="btn btn-primary">{t('تسجيل الدخول', 'Sign In')}</Link>
        </div>
      </main>
    );
  }

  const handleAddShowtime = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await apiRequest('/admin/showtimes', {
        method: 'POST',
        body: JSON.stringify({
          ...stForm,
          schedule_id: Number(stForm.schedule_id),
          movie_id: Number(stForm.movie_id),
          branch_id: Number(stForm.branch_id),
          hall_id: Number(stForm.hall_id),
          base_price_cents: Number(stForm.base_price_cents),
        }),
      });
      setMessage(t('تمت إضافة العرض بنجاح.', 'Showtime added successfully.'));
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCopyDraft = async (scheduleId) => {
    setError('');
    setMessage('');
    try {
      await apiRequest(`/admin/schedules/${scheduleId}/copy-draft`, { method: 'POST' });
      setMessage(t('تم نسخ الجدول كمسودة جديدة للأسبوع التالي.', 'Copied schedule as a new draft.'));
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleScheduleStatus = async (scheduleId, status) => {
    setError('');
    try {
      await apiRequest(`/admin/schedules/${scheduleId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleMovie = async (m) => {
    try {
      await apiRequest(`/admin/movies/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !m.is_active }),
      });
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <main className="page-container">
      <div className="section-header">
        <h1 className="section-title">{t('لوحة تحكم إدارة السينما', 'Cinema Admin Dashboard')}</h1>
        <div className="week-toggle">
          {['schedules', 'movies', 'promos'].map((k) => (
            <button
              key={k}
              type="button"
              className={`btn btn-sm ${tab === k ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTab(k)}
            >
              {k === 'schedules' ? t('الجدول الأسبوعي', 'Schedules') : k === 'movies' ? t('الأفلام', 'Movies') : t('البروموكود', 'Promos')}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="alert-box alert-error">{error}</div>}
      {message && <div className="alert-box alert-success">{message}</div>}

      {tab === 'schedules' && (
        <>
          <section className="booking-steps-card">
            <h2 style={{ fontSize: '1.1rem', marginBottom: '12px' }}>{t('الجداول الأسبوعية', 'Weekly Schedules')}</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {schedules.map((sc) => (
                <div
                  key={sc.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px',
                    backgroundColor: 'var(--color-bg)',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--color-border)',
                  }}
                >
                  <div>
                    <strong>{sc.title}</strong> ({sc.week_start_date} → {sc.week_end_date}) —{' '}
                    <span className={`status-badge ${sc.status === 'published' ? 'confirmed' : 'pending'}`}>
                      {sc.status}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleCopyDraft(sc.id)}>
                      {t('نسخ كمسودة', 'Copy as Draft')}
                    </button>
                    {sc.status !== 'published' && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => handleScheduleStatus(sc.id, 'published')}>
                        {t('نشر', 'Publish')}
                      </button>
                    )}
                    {sc.status !== 'archived' && (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleScheduleStatus(sc.id, 'archived')}>
                        {t('أرشفة', 'Archive')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="booking-steps-card">
            <h2 style={{ fontSize: '1.1rem', marginBottom: '12px' }}>{t('إضافة عرض جديد (مع فحص التداخل)', 'Add Showtime (Overlap Protected)')}</h2>
            <form onSubmit={handleAddShowtime} className="filters-bar">
              <div>
                <label className="form-label">Schedule</label>
                <select className="form-control" value={stForm.schedule_id} onChange={(e) => setStForm({ ...stForm, schedule_id: e.target.value })}>
                  {schedules.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Movie</label>
                <select className="form-control" value={stForm.movie_id} onChange={(e) => setStForm({ ...stForm, movie_id: e.target.value })}>
                  {movies.map((m) => <option key={m.id} value={m.id}>{m.title_en}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Branch</label>
                <select className="form-control" value={stForm.branch_id} onChange={(e) => setStForm({ ...stForm, branch_id: e.target.value })}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name_en}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Hall</label>
                <select className="form-control" value={stForm.hall_id} onChange={(e) => setStForm({ ...stForm, hall_id: e.target.value })}>
                  {halls.filter((h) => String(h.branch_id) === String(stForm.branch_id)).map((h) => (
                    <option key={h.id} value={h.id}>{h.name_en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Date</label>
                <input type="date" className="form-control" value={stForm.show_date} onChange={(e) => setStForm({ ...stForm, show_date: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Time</label>
                <input type="time" className="form-control" value={stForm.display_time_local} onChange={(e) => setStForm({ ...stForm, display_time_local: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Price (Minor Units)</label>
                <input type="number" className="form-control" value={stForm.base_price_cents} onChange={(e) => setStForm({ ...stForm, base_price_cents: e.target.value })} />
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                  {t('إضافة العرض', 'Add Showtime')}
                </button>
              </div>
            </form>

            <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
              {t(`إجمالي العروض المجدولة: ${showtimes.length}`, `Total scheduled showtimes: ${showtimes.length}`)}
            </p>
          </section>
        </>
      )}

      {tab === 'movies' && (
        <section className="booking-steps-card">
          <h2 style={{ fontSize: '1.1rem', marginBottom: '12px' }}>{t('مكتبة الأفلام', 'Movie Library')}</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {movies.map((m) => (
              <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px', backgroundColor: 'var(--color-bg)', borderRadius: 'var(--radius-sm)' }}>
                <div>
                  <strong>{m.title_ar} / {m.title_en}</strong> ({m.duration_minutes}m)
                </div>
                <button type="button" className={`btn btn-sm ${m.is_active ? 'btn-secondary' : 'btn-primary'}`} onClick={() => handleToggleMovie(m)}>
                  {m.is_active ? t('تعطيل', 'Disable') : t('تفعيل', 'Enable')}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'promos' && (
        <section className="booking-steps-card">
          <h2 style={{ fontSize: '1.1rem', marginBottom: '12px' }}>{t('أكواد الخصم', 'Promo Codes')}</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {promos.map((p) => (
              <div key={p.id} style={{ padding: '10px', backgroundColor: 'var(--color-bg)', borderRadius: 'var(--radius-sm)' }}>
                <strong>{p.code}</strong> — {p.benefit_type} ({p.benefit_type === 'percent_discount' ? `${p.value_int}%` : formatMoney(p.value_int, p.currency)}) | Uses: {p.current_uses}/{p.max_total_uses}
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
