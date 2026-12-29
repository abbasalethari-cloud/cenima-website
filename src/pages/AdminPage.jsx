import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { apiRequest, formatMoney } from '../services/api';
import {
  fallbackBranches,
  fallbackHalls,
  getDemoMovies,
  saveDemoMovies,
  getDemoShowtimes,
  saveDemoShowtimes,
} from '../data/fallbackData';

export default function AdminPage() {
  const { user, apiOnline } = useCinema();
  const [tab, setTab] = useState('publish');
  const [movies, setMovies] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [showtimes, setShowtimes] = useState([]);
  const [promos, setPromos] = useState([]);
  const [branches, setBranches] = useState(fallbackBranches);
  const [halls, setHalls] = useState(fallbackHalls);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [stForm, setStForm] = useState({
    schedule_id: '1',
    movie_id: '1',
    branch_id: '1',
    hall_id: '1',
    show_date: new Date().toISOString().slice(0, 10),
    display_time_local: '19:30',
    format: '2D',
    language: 'English',
    subtitle_language: 'Arabic',
    base_price_cents: 1500000,
  });

  const [newMovie, setNewMovie] = useState({
    title_en: '',
    title_ar: '',
    description_en: '',
    duration_minutes: 120,
    language: 'English',
    subtitle_language: 'Arabic',
    genre: 'Adventure',
    age_rating: 'PG-13',
  });

  const loadAll = async () => {
    if (!apiOnline) {
      const dm = getDemoMovies();
      const ds = getDemoShowtimes();
      setMovies(dm);
      setShowtimes(ds);
      setBranches(fallbackBranches);
      setHalls(fallbackHalls);
      if (dm[0]) setStForm((f) => ({ ...f, movie_id: String(dm[0].id) }));
      return;
    }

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
      if (sRes.schedules?.[0]) setStForm((f) => ({ ...f, schedule_id: String(sRes.schedules[0].id) }));
      if (mRes.movies?.[0]) setStForm((f) => ({ ...f, movie_id: String(mRes.movies[0].id) }));
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (!apiOnline || user?.role === 'admin') {
      loadAll();
    }
  }, [apiOnline, user]);

  if (apiOnline && (!user || user.role !== 'admin')) {
    return (
      <section className="seat-layout-page">
        <div className="seat-summary-card" style={{ maxWidth: '520px', margin: '40px auto' }}>
          <h3>Admin Authorization Required</h3>
          <p style={{ color: 'var(--para-color)', marginBottom: '16px' }}>
            This dashboard is protected server-side for Cinema Admin accounts only.
          </p>
          <Link to="/auth" className="confirm-book-btn" style={{ display: 'inline-block', textAlign: 'center' }}>
            Sign In as Admin
          </Link>
        </div>
      </section>
    );
  }

  const handlePublishShowtime = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (!apiOnline) {
      const movie = movies.find((m) => String(m.id) === String(stForm.movie_id));
      const hall = halls.find((h) => String(h.id) === String(stForm.hall_id)) || halls[0];
      const branch = branches.find((b) => String(b.id) === String(stForm.branch_id)) || branches[0];
      if (!movie) return;

      const conflict = showtimes.find(
        (s) =>
          String(s.hall_id) === String(hall.id) &&
          s.show_date === stForm.show_date &&
          s.display_time_local === stForm.display_time_local
      );
      if (conflict) {
        setError(`Time conflict in ${hall.name_en} at ${stForm.display_time_local} on ${stForm.show_date}.`);
        return;
      }

      const newShow = {
        ...movie,
        id: Date.now(),
        movie_id: movie.id,
        movie_slug: movie.slug,
        branch_id: branch.id,
        hall_id: hall.id,
        show_date: stForm.show_date,
        display_time_local: stForm.display_time_local,
        format: stForm.format,
        base_price_cents: Number(stForm.base_price_cents),
        currency: 'IQD',
        branch_name_en: branch.name_en,
        branch_name_ar: branch.name_ar,
        hall_name_en: hall.name_en,
        hall_name_ar: hall.name_ar,
        hall_tier: hall.tier,
        vip_surcharge_cents: hall.vip_surcharge_cents,
      };
      const updated = [newShow, ...showtimes];
      saveDemoShowtimes(updated);
      setShowtimes(updated);
      setMessage(`Published "${movie.title_en}" for ${stForm.show_date} at ${stForm.display_time_local}! Customers can now book it on the Movie page.`);
      return;
    }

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
      setMessage('Showtime published to weekly schedule!');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddMovie = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    const slug = `${newMovie.title_en.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    const fallbackPoster = `${import.meta.env.BASE_URL || '/cenima-website/'}posters/beyond-the-horizon.svg`;

    if (!apiOnline) {
      const created = {
        id: Date.now(),
        slug,
        title_en: newMovie.title_en,
        title_ar: newMovie.title_ar || newMovie.title_en,
        description_en: newMovie.description_en || 'Original Cinema Feature',
        description_ar: newMovie.description_en || 'عرض سينمائي أصلي',
        poster_url: fallbackPoster,
        duration_minutes: Number(newMovie.duration_minutes),
        language: newMovie.language,
        subtitle_language: newMovie.subtitle_language,
        genres: [newMovie.genre],
        age_rating: newMovie.age_rating,
        is_active: 1,
      };
      const updated = [created, ...movies];
      saveDemoMovies(updated);
      setMovies(updated);
      setNewMovie({ ...newMovie, title_en: '', title_ar: '', description_en: '' });
      setMessage(`Added "${created.title_en}" to Movie Library!`);
      return;
    }

    try {
      await apiRequest('/admin/movies', {
        method: 'POST',
        body: JSON.stringify({
          title_en: newMovie.title_en,
          title_ar: newMovie.title_ar || newMovie.title_en,
          description_en: newMovie.description_en || 'Original Cinema Feature',
          description_ar: newMovie.description_en || 'عرض سينمائي أصلي',
          poster_url: fallbackPoster,
          duration_minutes: Number(newMovie.duration_minutes),
          language: newMovie.language,
          subtitle_language: newMovie.subtitle_language,
          genres: [newMovie.genre],
          age_rating: newMovie.age_rating,
        }),
      });
      setNewMovie({ ...newMovie, title_en: '', title_ar: '', description_en: '' });
      setMessage('Movie added to library!');
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleMovie = async (m) => {
    if (!apiOnline) {
      const updated = movies.map((x) => (x.id === m.id ? { ...x, is_active: x.is_active ? 0 : 1 } : x));
      saveDemoMovies(updated);
      setMovies(updated);
      return;
    }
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
    <section className="seat-layout-page">
      <div className="layout-top-header">
        <h2>Cinema Movie Library &amp; Showtime Publisher</h2>
        <p>Choose movies from your library, set their dates and showtimes, and publish them directly for booking</p>
      </div>

      {!apiOnline && (
        <div className="hall-info-bar" style={{ borderColor: '#F59E0B' }}>
          <span>
            <i className="bx bx-info-circle" style={{ color: '#F59E0B' }}></i> Demo Manager Mode (Browser Preview):
            Published movies &amp; showtimes appear immediately on the <strong>movie</strong> page. Connect the Backend server for Admin login &amp; database persistence.
          </span>
        </div>
      )}

      <div className="hall-tabs">
        <button type="button" className={`hall-tab-btn ${tab === 'publish' ? 'active' : ''}`} onClick={() => setTab('publish')}>
          <i className="bx bx-broadcast"></i> Publish Showtime
        </button>
        <button type="button" className={`hall-tab-btn ${tab === 'library' ? 'active' : ''}`} onClick={() => setTab('library')}>
          <i className="bx bx-library"></i> Movie Library ({movies.length})
        </button>
        {apiOnline && (
          <button type="button" className={`hall-tab-btn ${tab === 'promos' ? 'active' : ''}`} onClick={() => setTab('promos')}>
            <i className="bx bx-purchase-tag"></i> Promo Codes ({promos.length})
          </button>
        )}
      </div>

      {error && <p style={{ color: '#FCA5A5', textAlign: 'center', marginBottom: '14px' }}>{error}</p>}
      {message && <p style={{ color: '#6EE7B7', textAlign: 'center', marginBottom: '14px' }}>{message}</p>}

      {tab === 'publish' && (
        <div className="auditorium-wrapper">
          <div className="seat-summary-card" style={{ flex: 1 }}>
            <h3>Publish a Movie Showtime</h3>
            <form onSubmit={handlePublishShowtime} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {apiOnline && schedules.length > 0 && (
                <div className="summary-field">
                  <label>Weekly Schedule:</label>
                  <select className="summary-select" value={stForm.schedule_id} onChange={(e) => setStForm({ ...stForm, schedule_id: e.target.value })}>
                    {schedules.map((s) => <option key={s.id} value={s.id}>{s.title} ({s.status})</option>)}
                  </select>
                </div>
              )}

              <div className="summary-field">
                <label>Choose Movie from Library:</label>
                <select className="summary-select" value={stForm.movie_id} onChange={(e) => setStForm({ ...stForm, movie_id: e.target.value })}>
                  {movies.filter((m) => m.is_active !== 0).map((m) => (
                    <option key={m.id} value={m.id}>{m.title_en} ({m.duration_minutes}m)</option>
                  ))}
                </select>
              </div>

              <div className="summary-field">
                <label>Branch &amp; Hall:</label>
                <div className="promo-row-inline">
                  <select className="summary-select" value={stForm.branch_id} onChange={(e) => setStForm({ ...stForm, branch_id: e.target.value })}>
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.name_en}</option>)}
                  </select>
                  <select className="summary-select" value={stForm.hall_id} onChange={(e) => setStForm({ ...stForm, hall_id: e.target.value })}>
                    {halls.filter((h) => String(h.branch_id) === String(stForm.branch_id)).map((h) => (
                      <option key={h.id} value={h.id}>{h.name_en}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="summary-field">
                <label>Show Date &amp; Time:</label>
                <div className="promo-row-inline">
                  <input type="date" value={stForm.show_date} onChange={(e) => setStForm({ ...stForm, show_date: e.target.value })} />
                  <input type="time" value={stForm.display_time_local} onChange={(e) => setStForm({ ...stForm, display_time_local: e.target.value })} />
                </div>
              </div>

              <div className="summary-field">
                <label>Format &amp; Price (Minor Units, e.g. 1500000 = 15,000 IQD):</label>
                <div className="promo-row-inline">
                  <select className="summary-select" value={stForm.format} onChange={(e) => setStForm({ ...stForm, format: e.target.value })}>
                    <option value="2D">2D</option>
                    <option value="3D">3D</option>
                    <option value="IMAX">IMAX</option>
                  </select>
                  <input type="number" min="500" step="100" value={stForm.base_price_cents} onChange={(e) => setStForm({ ...stForm, base_price_cents: e.target.value })} />
                </div>
              </div>

              <button type="submit" className="confirm-book-btn" style={{ width: '100%' }}>
                Publish Showtime for Customers
              </button>
            </form>
          </div>

          <div className="cinema-auditorium" style={{ flex: 1.2, textAlign: 'left' }}>
            <h3 style={{ color: '#fff', marginBottom: '12px' }}>Currently Published Showtimes ({showtimes.length})</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '420px', overflowY: 'auto' }}>
              {showtimes.slice(0, 15).map((st) => (
                <div key={st.id} style={{ padding: '10px 12px', borderRadius: '8px', background: '#141414', border: '1px solid #2a2a2a', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                  <div>
                    <strong style={{ color: '#fff' }}>{st.title_en}</strong>
                    <div style={{ fontSize: '0.82rem', color: 'var(--para-color)' }}>
                      {st.show_date} • {st.display_time_local} ({st.format}) — {st.hall_name_en}
                    </div>
                  </div>
                  <span className="m-price">{formatMoney(st.base_price_cents, st.currency)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'library' && (
        <div className="auditorium-wrapper">
          <div className="seat-summary-card" style={{ flex: 1 }}>
            <h3>Add Movie to Library</h3>
            <form onSubmit={handleAddMovie} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input className="summary-select" placeholder="Movie Title (English)" required value={newMovie.title_en} onChange={(e) => setNewMovie({ ...newMovie, title_en: e.target.value })} />
              <input className="summary-select" placeholder="Movie Title (Arabic)" value={newMovie.title_ar} onChange={(e) => setNewMovie({ ...newMovie, title_ar: e.target.value })} />
              <input className="summary-select" placeholder="Short original description" required value={newMovie.description_en} onChange={(e) => setNewMovie({ ...newMovie, description_en: e.target.value })} />
              <div className="promo-row-inline">
                <input type="number" min="40" max="300" placeholder="Duration (min)" value={newMovie.duration_minutes} onChange={(e) => setNewMovie({ ...newMovie, duration_minutes: e.target.value })} />
                <select value={newMovie.genre} onChange={(e) => setNewMovie({ ...newMovie, genre: e.target.value })}>
                  <option value="Adventure">Adventure</option>
                  <option value="Action">Action</option>
                  <option value="Science Fiction">Science Fiction</option>
                  <option value="Drama">Drama</option>
                  <option value="Animation">Animation</option>
                  <option value="Thriller">Thriller</option>
                </select>
              </div>
              <button type="submit" className="confirm-book-btn" style={{ width: '100%' }}>
                Add to Movie Library
              </button>
            </form>
          </div>

          <div className="cinema-auditorium" style={{ flex: 1.2, textAlign: 'left' }}>
            <h3 style={{ color: '#fff', marginBottom: '12px' }}>Cinema Movie Library</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '420px', overflowY: 'auto' }}>
              {movies.map((m) => (
                <div key={m.id} style={{ padding: '10px 12px', borderRadius: '8px', background: '#141414', border: '1px solid #2a2a2a', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                  <div>
                    <strong style={{ color: '#fff' }}>{m.title_en}</strong>
                    <div style={{ fontSize: '0.82rem', color: 'var(--para-color)' }}>
                      {m.duration_minutes}m • {m.language} • {(m.genres || []).join(', ')}
                    </div>
                  </div>
                  <button type="button" className="m-buy-btn" style={{ border: 'none', cursor: 'pointer' }} onClick={() => handleToggleMovie(m)}>
                    {m.is_active ? 'Active' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'promos' && apiOnline && (
        <div className="cinema-auditorium" style={{ textAlign: 'left' }}>
          <h3 style={{ color: '#fff', marginBottom: '12px' }}>Promo Codes</h3>
          {promos.map((p) => (
            <div key={p.id} style={{ padding: '10px', borderBottom: '1px solid #2a2a2a', color: '#fff' }}>
              <strong>{p.code}</strong> — {p.benefit_type} | Uses: {p.current_uses}/{p.max_total_uses}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
