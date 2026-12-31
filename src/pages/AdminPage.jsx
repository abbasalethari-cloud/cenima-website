import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import {
  apiRequest,
  formatMoney,
  resolvePosterUrl,
  handlePosterError,
  FALLBACK_POSTER,
  centsToInputValue,
  inputValueToCents,
} from '../services/api';

export default function AdminPage() {
  const { user, isOwner, isAdminOrOwner, authLoading, apiOnline } = useCinema();
  const [tab, setTab] = useState('library');
  const [movies, setMovies] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [showtimes, setShowtimes] = useState([]);
  const [promos, setPromos] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [branches, setBranches] = useState([]);
  const [halls, setHalls] = useState([]);
  const [currency, setCurrency] = useState('IQD');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Upload & Add Movie state
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [newMovie, setNewMovie] = useState({
    title_en: '',
    title_ar: '',
    description_en: '',
    poster_url: '',
    duration_minutes: 120,
    language: 'English',
    subtitle_language: 'Arabic',
    genre: 'Adventure',
    age_rating: 'PG-13',
    ticket_price: '15000',
    also_schedule: true,
    show_date: new Date().toISOString().slice(0, 10),
    display_time_local: '20:00',
    branch_id: '1',
    hall_id: '1',
    format: '2D',
  });

  // Inline edit movie price / poster
  const [editingMovieId, setEditingMovieId] = useState(null);
  const [editMoviePrice, setEditMoviePrice] = useState('');
  const [editMoviePoster, setEditMoviePoster] = useState('');
  const [editSyncShowtimes, setEditSyncShowtimes] = useState(true);

  // Publish showtime state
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
    ticket_price: '15000',
  });

  // Inline edit showtime price
  const [editingShowtimeId, setEditingShowtimeId] = useState(null);
  const [editShowtimePrice, setEditShowtimePrice] = useState('');

  // Vouchers management state
  const [voucherForm, setVoucherForm] = useState({
    code: '',
    benefit_type: 'percent_discount',
    value: '20',
    ends_at_utc: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    max_total_uses: '100',
  });

  // Ticket / Barcode verification state
  const [verifyCode, setVerifyCode] = useState('');
  const [lookedUpTicket, setLookedUpTicket] = useState(null);
  const [verifyLoading, setVerifyLoading] = useState(false);

  const loadAll = async () => {
    try {
      const [mRes, sRes, stRes, pRes, bRes, payCfg] = await Promise.all([
        apiRequest('/admin/movies'),
        apiRequest('/admin/schedules'),
        apiRequest('/admin/showtimes'),
        apiRequest('/admin/promos'),
        apiRequest('/branches'),
        apiRequest('/payments/config').catch(() => ({ currency: 'IQD' })),
      ]);

      const cur = (payCfg?.currency || 'IQD').toUpperCase();
      setCurrency(cur);
      setMovies(mRes.movies || []);
      setSchedules(sRes.schedules || []);
      setShowtimes(stRes.showtimes || []);
      setPromos(pRes.promos || []);
      setBranches(bRes.branches || []);
      setHalls(bRes.halls || []);

      const firstBranch = bRes.branches?.[0];
      const firstHall = firstBranch
        ? (bRes.halls || []).find((h) => h.branch_id === firstBranch.id)
        : bRes.halls?.[0];

      if (sRes.schedules?.[0]) {
        setStForm((f) => ({ ...f, schedule_id: String(sRes.schedules[0].id) }));
      }
      if (mRes.movies?.[0]) {
        setStForm((f) => ({
          ...f,
          movie_id: String(mRes.movies[0].id),
          ticket_price: centsToInputValue(mRes.movies[0].default_price_cents || 1500000, cur),
        }));
      }
      if (firstBranch && firstHall) {
        setStForm((f) => ({
          ...f,
          branch_id: String(firstBranch.id),
          hall_id: String(firstHall.id),
        }));
        setNewMovie((m) => ({
          ...m,
          branch_id: String(firstBranch.id),
          hall_id: String(firstHall.id),
        }));
      }

      if (isOwner) {
        const uRes = await apiRequest('/admin/users');
        setUsersList(uRes.users || []);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (isAdminOrOwner) {
      loadAll();
    }
  }, [isAdminOrOwner, isOwner]);

  if (authLoading) {
    return (
      <section className="seat-layout-page">
        <div className="seat-summary-card" style={{ maxWidth: '520px', margin: '40px auto', textAlign: 'center' }}>
          <h3>Checking authorization...</h3>
        </div>
      </section>
    );
  }

  if (!apiOnline) {
    return (
      <section className="seat-layout-page">
        <div className="seat-summary-card" style={{ maxWidth: '520px', margin: '40px auto', textAlign: 'center' }}>
          <h3>Backend Connection Required</h3>
          <p style={{ color: 'var(--para-color)', marginBottom: '16px' }}>
            The Admin &amp; Owner dashboard is strictly protected by the backend API. Start the server with{' '}
            <code>npm.cmd run server</code> and sign in with an authorized account.
          </p>
          <Link to="/auth" className="confirm-book-btn" style={{ display: 'inline-block' }}>
            Go to Sign In
          </Link>
        </div>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="seat-layout-page">
        <div className="seat-summary-card" style={{ maxWidth: '520px', margin: '40px auto', textAlign: 'center' }}>
          <h3>Authentication Required</h3>
          <p style={{ color: 'var(--para-color)', marginBottom: '16px' }}>
            Please sign in with an Admin or Owner account to access this dashboard.
          </p>
          <Link to="/auth" className="confirm-book-btn" style={{ display: 'inline-block' }}>
            Sign In
          </Link>
        </div>
      </section>
    );
  }

  if (!isAdminOrOwner) {
    return (
      <section className="seat-layout-page">
        <div className="seat-summary-card" style={{ maxWidth: '520px', margin: '40px auto', textAlign: 'center' }}>
          <h3>403 — Access Denied</h3>
          <p style={{ color: 'var(--para-color)', marginBottom: '16px' }}>
            Your account ({user.email}) has role <strong>{user.role}</strong>. Only <strong>Admin</strong> or{' '}
            <strong>Owner</strong> accounts can access the management panel.
          </p>
          <Link to="/movies" className="confirm-book-btn" style={{ display: 'inline-block' }}>
            Browse Movies
          </Link>
        </div>
      </section>
    );
  }

  const handlePosterFileChange = async (e, onUrlReady) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setMessage('');
    setUploadingPoster(true);
    try {
      const formData = new FormData();
      formData.append('poster', file);
      const res = await apiRequest('/admin/upload-poster', {
        method: 'POST',
        body: formData,
      });
      onUrlReady(res.url);
      setMessage('Poster image uploaded successfully!');
    } catch (err) {
      setError(`Poster upload failed: ${err.message}`);
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleAddMovie = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    const priceCents = inputValueToCents(newMovie.ticket_price, currency);
    if (priceCents < 100) {
      setError('Please enter a valid ticket price.');
      return;
    }

    try {
      const created = await apiRequest('/admin/movies', {
        method: 'POST',
        body: JSON.stringify({
          title_en: newMovie.title_en,
          title_ar: newMovie.title_ar || newMovie.title_en,
          description_en: newMovie.description_en || 'Original Cinema Feature',
          description_ar: newMovie.description_en || 'عرض سينمائي أصلي',
          poster_url: newMovie.poster_url.trim() || undefined,
          duration_minutes: Number(newMovie.duration_minutes),
          language: newMovie.language,
          subtitle_language: newMovie.subtitle_language,
          genres: [newMovie.genre],
          age_rating: newMovie.age_rating,
          default_price_cents: priceCents,
        }),
      });

      let extraMsg = '';
      if (newMovie.also_schedule && schedules[0]) {
        try {
          await apiRequest('/admin/showtimes', {
            method: 'POST',
            body: JSON.stringify({
              schedule_id: Number(schedules[0].id),
              movie_id: Number(created.id),
              branch_id: Number(newMovie.branch_id),
              hall_id: Number(newMovie.hall_id),
              show_date: newMovie.show_date,
              display_time_local: newMovie.display_time_local,
              format: newMovie.format,
              language: newMovie.language,
              subtitle_language: newMovie.subtitle_language,
              base_price_cents: priceCents,
            }),
          });
          extraMsg = ` & scheduled for ${newMovie.show_date} at ${newMovie.display_time_local}!`;
        } catch (schErr) {
          extraMsg = ` (Note: movie saved, showtime not scheduled: ${schErr.message})`;
        }
      }

      setNewMovie((prev) => ({
        ...prev,
        title_en: '',
        title_ar: '',
        description_en: '',
        poster_url: '',
      }));
      setMessage(`Movie added to library${extraMsg}`);
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const openEditMovie = (m) => {
    setEditingMovieId(m.id);
    setEditMoviePrice(centsToInputValue(m.default_price_cents || 1500000, currency));
    setEditMoviePoster(m.poster_url || '');
    setEditSyncShowtimes(true);
    setError('');
    setMessage('');
  };

  const handleSaveMovieEdit = async (movieId) => {
    setError('');
    setMessage('');
    const priceCents = inputValueToCents(editMoviePrice, currency);
    if (priceCents < 100) {
      setError('Please enter a valid ticket price.');
      return;
    }
    try {
      const res = await apiRequest(`/admin/movies/${movieId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          default_price_cents: priceCents,
          poster_url: editMoviePoster.trim() || undefined,
          syncShowtimes: editSyncShowtimes,
        }),
      });
      setEditingMovieId(null);
      setMessage(
        `Movie updated! Price: ${formatMoney(priceCents, currency)}${
          res.updatedShowtimes ? ` (${res.updatedShowtimes} active showtime(s) synced)` : ''
        }.`
      );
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

  const handlePublishShowtime = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    const priceCents = inputValueToCents(stForm.ticket_price, currency);
    if (priceCents < 100) {
      setError('Please enter a valid ticket price.');
      return;
    }
    try {
      await apiRequest('/admin/showtimes', {
        method: 'POST',
        body: JSON.stringify({
          schedule_id: Number(stForm.schedule_id),
          movie_id: Number(stForm.movie_id),
          branch_id: Number(stForm.branch_id),
          hall_id: Number(stForm.hall_id),
          show_date: stForm.show_date,
          display_time_local: stForm.display_time_local,
          format: stForm.format,
          language: stForm.language,
          subtitle_language: stForm.subtitle_language,
          base_price_cents: priceCents,
        }),
      });
      setMessage(`Showtime published at ${formatMoney(priceCents, currency)}!`);
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveShowtimePrice = async (showtimeId) => {
    setError('');
    setMessage('');
    const priceCents = inputValueToCents(editShowtimePrice, currency);
    if (priceCents < 100) {
      setError('Please enter a valid ticket price.');
      return;
    }
    try {
      await apiRequest(`/admin/showtimes/${showtimeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ base_price_cents: priceCents }),
      });
      setEditingShowtimeId(null);
      setMessage(`Showtime price updated to ${formatMoney(priceCents, currency)}!`);
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRoleChange = async (targetUser, nextRole) => {
    setError('');
    setMessage('');
    try {
      await apiRequest(`/admin/users/${targetUser.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      setMessage(
        `${targetUser.email} is now ${nextRole === 'admin' ? 'an Admin' : 'a regular User'}.`
      );
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateVoucher = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    const isPercent = voucherForm.benefit_type === 'percent_discount';
    const valueInt = isPercent
      ? Math.round(Number(voucherForm.value))
      : inputValueToCents(voucherForm.value, currency);
    if (!Number.isFinite(valueInt) || valueInt <= 0) {
      setError('Please enter a valid voucher discount value.');
      return;
    }
    try {
      await apiRequest('/admin/promos', {
        method: 'POST',
        body: JSON.stringify({
          code: voucherForm.code.trim().toUpperCase(),
          benefit_type: voucherForm.benefit_type,
          value_int: valueInt,
          ends_at_utc: voucherForm.ends_at_utc,
          max_total_uses: Number(voucherForm.max_total_uses) || 100,
        }),
      });
      setVoucherForm((prev) => ({ ...prev, code: '' }));
      setMessage(`Voucher "${voucherForm.code.trim().toUpperCase()}" created!`);
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleVoucher = async (v) => {
    setError('');
    try {
      await apiRequest(`/admin/promos/${v.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !v.is_active }),
      });
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteVoucher = async (v) => {
    setError('');
    setMessage('');
    try {
      await apiRequest(`/admin/promos/${v.id}`, { method: 'DELETE' });
      setMessage(`Deleted voucher "${v.code}".`);
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLookupTicket = async (e) => {
    e.preventDefault();
    if (!verifyCode.trim()) return;
    setError('');
    setMessage('');
    setVerifyLoading(true);
    try {
      const res = await apiRequest(
        `/admin/tickets/lookup?code=${encodeURIComponent(verifyCode.trim())}`
      );
      setLookedUpTicket(res.ticket);
    } catch (err) {
      setLookedUpTicket(null);
      setError(err.message);
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleRedeemTicket = async () => {
    if (!lookedUpTicket) return;
    setError('');
    setMessage('');
    setVerifyLoading(true);
    try {
      const res = await apiRequest('/admin/tickets/redeem', {
        method: 'POST',
        body: JSON.stringify({ code: lookedUpTicket.barcode_code || lookedUpTicket.booking_ref }),
      });
      setLookedUpTicket(res.ticket);
      setMessage(`Ticket ${res.ticket.barcode_code || res.ticket.booking_ref} marked as USED!`);
    } catch (err) {
      setError(err.message);
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleMovieSelectionChange = (movieId) => {
    const selected = movies.find((m) => String(m.id) === String(movieId));
    setStForm((f) => ({
      ...f,
      movie_id: movieId,
      ticket_price: selected
        ? centsToInputValue(selected.default_price_cents || 1500000, currency)
        : f.ticket_price,
      language: selected?.language || f.language,
      subtitle_language: selected?.subtitle_language || f.subtitle_language,
    }));
  };

  const handleBranchChange = (branchId, setter) => {
    const matchingHall = halls.find((h) => String(h.branch_id) === String(branchId));
    setter((prev) => ({
      ...prev,
      branch_id: branchId,
      hall_id: matchingHall ? String(matchingHall.id) : prev.hall_id,
    }));
  };

  return (
    <section className="seat-layout-page">
      <div className="layout-top-header">
        <h2>{isOwner ? 'Owner & Cinema Control Panel' : 'Admin Dashboard'}</h2>
        <p>
          Signed in as <strong>{user.email}</strong>{' '}
          <span className={`role-chip role-${user.role}`}>{user.role.toUpperCase()}</span>
        </p>
      </div>

      <div className="hall-tabs">
        <button type="button" className={`hall-tab-btn ${tab === 'library' ? 'active' : ''}`} onClick={() => setTab('library')}>
          <i className="bx bx-library"></i> Movie Library ({movies.length})
        </button>
        <button type="button" className={`hall-tab-btn ${tab === 'publish' ? 'active' : ''}`} onClick={() => setTab('publish')}>
          <i className="bx bx-broadcast"></i> Showtimes &amp; Prices ({showtimes.length})
        </button>
        <button type="button" className={`hall-tab-btn ${tab === 'promos' ? 'active' : ''}`} onClick={() => setTab('promos')}>
          <i className="bx bx-purchase-tag"></i> Vouchers ({promos.length})
        </button>
        <button type="button" className={`hall-tab-btn ${tab === 'verify' ? 'active' : ''}`} onClick={() => setTab('verify')}>
          <i className="bx bx-barcode-reader"></i> Verify Ticket
        </button>
        {isOwner && (
          <button type="button" className={`hall-tab-btn ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>
            <i className="bx bx-shield-alt-2"></i> Manage Admins ({usersList.length})
          </button>
        )}
      </div>

      {error && <div className="auth-alert error" style={{ maxWidth: '1000px', margin: '0 auto 14px' }}>{error}</div>}
      {message && <div className="auth-alert warn" style={{ maxWidth: '1000px', margin: '0 auto 14px', borderColor: '#10b981', color: '#a7f3d0', background: 'rgba(16,185,129,0.14)' }}>{message}</div>}

      {tab === 'library' && (
        <div className="auditorium-wrapper">
          <div className="seat-summary-card" style={{ flex: 1 }}>
            <h3>Add New Movie</h3>
            <form onSubmit={handleAddMovie} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input className="summary-select" placeholder="Movie Title (English)" required value={newMovie.title_en} onChange={(e) => setNewMovie({ ...newMovie, title_en: e.target.value })} />
              <input className="summary-select" placeholder="Movie Title (Arabic)" value={newMovie.title_ar} onChange={(e) => setNewMovie({ ...newMovie, title_ar: e.target.value })} />
              <input className="summary-select" placeholder="Short description" required value={newMovie.description_en} onChange={(e) => setNewMovie({ ...newMovie, description_en: e.target.value })} />

              <div className="summary-field">
                <label>Poster Image (Upload PNG/JPG/WebP or paste URL):</label>
                <div className="admin-poster-uploader">
                  <img
                    src={resolvePosterUrl(newMovie.poster_url) || FALLBACK_POSTER}
                    alt="Poster preview"
                    className="admin-poster-preview"
                    onError={handlePosterError}
                  />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingPoster}
                      onChange={(e) =>
                        handlePosterFileChange(e, (url) =>
                          setNewMovie((prev) => ({ ...prev, poster_url: url }))
                        )
                      }
                    />
                    <input
                      className="summary-select"
                      placeholder="Or direct poster URL (optional — uses fallback if empty)"
                      value={newMovie.poster_url}
                      onChange={(e) => setNewMovie({ ...newMovie, poster_url: e.target.value })}
                    />
                    {uploadingPoster && <small style={{ color: '#fde68a' }}>Uploading poster...</small>}
                  </div>
                </div>
              </div>

              <div className="promo-row-inline">
                <input type="number" min="40" max="300" placeholder="Duration (min)" value={newMovie.duration_minutes} onChange={(e) => setNewMovie({ ...newMovie, duration_minutes: e.target.value })} />
                <select value={newMovie.genre} onChange={(e) => setNewMovie({ ...newMovie, genre: e.target.value })}>
                  <option value="Adventure">Adventure</option>
                  <option value="Action">Action</option>
                  <option value="Science Fiction">Science Fiction</option>
                  <option value="Drama">Drama</option>
                  <option value="Animation">Animation</option>
                  <option value="Thriller">Thriller</option>
                  <option value="History">History</option>
                  <option value="Documentary">Documentary</option>
                  <option value="Fantasy">Fantasy</option>
                </select>
              </div>

              <div className="summary-field">
                <label>Ticket Price ({currency}) — Preview: {formatMoney(inputValueToCents(newMovie.ticket_price, currency), currency)}</label>
                <input
                  className="summary-select"
                  type="number"
                  min="1"
                  step={currency === 'IQD' ? '500' : '0.5'}
                  value={newMovie.ticket_price}
                  onChange={(e) => setNewMovie({ ...newMovie, ticket_price: e.target.value })}
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--para-color)', fontSize: '0.88rem' }}>
                <input
                  type="checkbox"
                  checked={newMovie.also_schedule}
                  onChange={(e) => setNewMovie({ ...newMovie, also_schedule: e.target.checked })}
                />
                Also publish an initial showtime now
              </label>

              {newMovie.also_schedule && (
                <>
                  <div className="promo-row-inline">
                    <select className="summary-select" value={newMovie.branch_id} onChange={(e) => handleBranchChange(e.target.value, setNewMovie)}>
                      {branches.map((b) => <option key={b.id} value={b.id}>{b.name_en}</option>)}
                    </select>
                    <select className="summary-select" value={newMovie.hall_id} onChange={(e) => setNewMovie({ ...newMovie, hall_id: e.target.value })}>
                      {halls.filter((h) => String(h.branch_id) === String(newMovie.branch_id)).map((h) => (
                        <option key={h.id} value={h.id}>{h.name_en}</option>
                      ))}
                    </select>
                  </div>
                  <div className="promo-row-inline">
                    <input type="date" value={newMovie.show_date} onChange={(e) => setNewMovie({ ...newMovie, show_date: e.target.value })} />
                    <input type="time" value={newMovie.display_time_local} onChange={(e) => setNewMovie({ ...newMovie, display_time_local: e.target.value })} />
                    <select value={newMovie.format} onChange={(e) => setNewMovie({ ...newMovie, format: e.target.value })}>
                      <option value="2D">2D</option>
                      <option value="3D">3D</option>
                      <option value="IMAX">IMAX</option>
                    </select>
                  </div>
                </>
              )}

              <button type="submit" className="confirm-book-btn" style={{ width: '100%' }} disabled={uploadingPoster}>
                Save Movie to Library
              </button>
            </form>
          </div>

          <div className="cinema-auditorium" style={{ flex: 1.25, textAlign: 'left' }}>
            <h3 style={{ color: '#fff', marginBottom: '12px' }}>Cinema Movie Library</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '620px', overflowY: 'auto' }}>
              {movies.map((m) => {
                const isEditing = editingMovieId === m.id;
                return (
                  <div key={m.id} className="admin-movie-row">
                    <div className="admin-movie-row-top">
                      <img
                        src={resolvePosterUrl(m.poster_url)}
                        alt={m.title_en}
                        className="admin-movie-thumb"
                        onError={handlePosterError}
                      />
                      <div style={{ flex: 1 }}>
                        <strong style={{ color: '#fff' }}>{m.title_en}</strong>
                        <div style={{ fontSize: '0.82rem', color: 'var(--para-color)' }}>
                          {m.duration_minutes}m • {m.language} • {(m.genres || []).join(', ')}
                        </div>
                        <div style={{ fontSize: '0.85rem', color: '#fca5a5', marginTop: '2px' }}>
                          Price: {formatMoney(m.default_price_cents || 1500000, currency)}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="pill-btn"
                          onClick={() => (isEditing ? setEditingMovieId(null) : openEditMovie(m))}
                        >
                          {isEditing ? 'Close' : 'Edit Price / Poster'}
                        </button>
                        <button
                          type="button"
                          className="m-buy-btn"
                          style={{ border: 'none', cursor: 'pointer', opacity: m.is_active ? 1 : 0.6 }}
                          onClick={() => handleToggleMovie(m)}
                        >
                          {m.is_active ? 'Active' : 'Disabled'}
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="admin-inline-editor">
                        <div className="promo-row-inline">
                          <input
                            type="number"
                            min="1"
                            step={currency === 'IQD' ? '500' : '0.5'}
                            placeholder={`Price (${currency})`}
                            value={editMoviePrice}
                            onChange={(e) => setEditMoviePrice(e.target.value)}
                          />
                          <input
                            type="text"
                            placeholder="Poster URL"
                            value={editMoviePoster}
                            onChange={(e) => setEditMoviePoster(e.target.value)}
                          />
                        </div>
                        <div className="promo-row-inline" style={{ alignItems: 'center' }}>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            disabled={uploadingPoster}
                            onChange={(e) =>
                              handlePosterFileChange(e, (url) => setEditMoviePoster(url))
                            }
                          />
                          <label style={{ fontSize: '0.82rem', color: 'var(--para-color)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <input
                              type="checkbox"
                              checked={editSyncShowtimes}
                              onChange={(e) => setEditSyncShowtimes(e.target.checked)}
                            />
                            Apply price to all upcoming showtimes
                          </label>
                          <button
                            type="button"
                            className="confirm-book-btn"
                            onClick={() => handleSaveMovieEdit(m.id)}
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'publish' && (
        <div className="auditorium-wrapper">
          <div className="seat-summary-card" style={{ flex: 1 }}>
            <h3>Publish a Movie Showtime</h3>
            <form onSubmit={handlePublishShowtime} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {schedules.length > 0 && (
                <div className="summary-field">
                  <label>Weekly Schedule:</label>
                  <select className="summary-select" value={stForm.schedule_id} onChange={(e) => setStForm({ ...stForm, schedule_id: e.target.value })}>
                    {schedules.map((s) => <option key={s.id} value={s.id}>{s.title} ({s.status})</option>)}
                  </select>
                </div>
              )}

              <div className="summary-field">
                <label>Choose Movie from Library:</label>
                <select className="summary-select" value={stForm.movie_id} onChange={(e) => handleMovieSelectionChange(e.target.value)}>
                  {movies.filter((m) => m.is_active !== 0).map((m) => (
                    <option key={m.id} value={m.id}>{m.title_en} ({m.duration_minutes}m)</option>
                  ))}
                </select>
              </div>

              <div className="summary-field">
                <label>Branch &amp; Hall:</label>
                <div className="promo-row-inline">
                  <select className="summary-select" value={stForm.branch_id} onChange={(e) => handleBranchChange(e.target.value, setStForm)}>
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
                <label>Format &amp; Price ({currency}) — {formatMoney(inputValueToCents(stForm.ticket_price, currency), currency)}:</label>
                <div className="promo-row-inline">
                  <select className="summary-select" value={stForm.format} onChange={(e) => setStForm({ ...stForm, format: e.target.value })}>
                    <option value="2D">2D</option>
                    <option value="3D">3D</option>
                    <option value="IMAX">IMAX</option>
                  </select>
                  <input
                    type="number"
                    min="1"
                    step={currency === 'IQD' ? '500' : '0.5'}
                    value={stForm.ticket_price}
                    onChange={(e) => setStForm({ ...stForm, ticket_price: e.target.value })}
                  />
                </div>
              </div>

              <button type="submit" className="confirm-book-btn" style={{ width: '100%' }}>
                Publish Showtime for Customers
              </button>
            </form>
          </div>

          <div className="cinema-auditorium" style={{ flex: 1.25, textAlign: 'left' }}>
            <h3 style={{ color: '#fff', marginBottom: '12px' }}>Published Showtimes ({showtimes.length})</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '500px', overflowY: 'auto' }}>
              {showtimes.map((st) => {
                const isEditing = editingShowtimeId === st.id;
                return (
                  <div key={st.id} className="admin-movie-row">
                    <div className="admin-movie-row-top">
                      <img
                        src={resolvePosterUrl(st.poster_url)}
                        alt={st.title_en}
                        className="admin-movie-thumb"
                        onError={handlePosterError}
                      />
                      <div style={{ flex: 1 }}>
                        <strong style={{ color: '#fff' }}>{st.title_en}</strong>
                        <div style={{ fontSize: '0.82rem', color: 'var(--para-color)' }}>
                          {st.show_date} • {st.display_time_local} ({st.format}) — {st.hall_name_en}
                        </div>
                      </div>
                      <span className="m-price">{formatMoney(st.base_price_cents, st.currency)}</span>
                      <button
                        type="button"
                        className="pill-btn"
                        onClick={() => {
                          if (isEditing) {
                            setEditingShowtimeId(null);
                          } else {
                            setEditingShowtimeId(st.id);
                            setEditShowtimePrice(centsToInputValue(st.base_price_cents, st.currency));
                          }
                        }}
                      >
                        {isEditing ? 'Close' : 'Edit Price'}
                      </button>
                    </div>
                    {isEditing && (
                      <div className="admin-inline-editor">
                        <div className="promo-row-inline">
                          <input
                            type="number"
                            min="1"
                            step={st.currency === 'IQD' ? '500' : '0.5'}
                            value={editShowtimePrice}
                            onChange={(e) => setEditShowtimePrice(e.target.value)}
                          />
                          <button
                            type="button"
                            className="confirm-book-btn"
                            onClick={() => handleSaveShowtimePrice(st.id)}
                          >
                            Update Price
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'promos' && (
        <div className="auditorium-wrapper">
          <div className="seat-summary-card" style={{ flex: 1 }}>
            <h3>Create Discount Voucher</h3>
            <form onSubmit={handleCreateVoucher} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input
                className="summary-select"
                placeholder="Voucher Code (e.g. WELCOME20)"
                required
                value={voucherForm.code}
                onChange={(e) => setVoucherForm({ ...voucherForm, code: e.target.value.toUpperCase() })}
              />
              <div className="promo-row-inline">
                <select
                  value={voucherForm.benefit_type}
                  onChange={(e) => setVoucherForm({ ...voucherForm, benefit_type: e.target.value })}
                >
                  <option value="percent_discount">Percentage (%)</option>
                  <option value="fixed_discount">Fixed Discount ({currency})</option>
                </select>
                <input
                  type="number"
                  min="1"
                  max={voucherForm.benefit_type === 'percent_discount' ? '100' : '1000000'}
                  placeholder={voucherForm.benefit_type === 'percent_discount' ? 'e.g. 20' : 'e.g. 5000'}
                  required
                  value={voucherForm.value}
                  onChange={(e) => setVoucherForm({ ...voucherForm, value: e.target.value })}
                />
              </div>
              <div className="promo-row-inline">
                <div className="summary-field" style={{ flex: 1, marginBottom: 0 }}>
                  <label>Expiry Date</label>
                  <input
                    type="date"
                    required
                    value={voucherForm.ends_at_utc}
                    onChange={(e) => setVoucherForm({ ...voucherForm, ends_at_utc: e.target.value })}
                  />
                </div>
                <div className="summary-field" style={{ flex: 1, marginBottom: 0 }}>
                  <label>Max Uses</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={voucherForm.max_total_uses}
                    onChange={(e) => setVoucherForm({ ...voucherForm, max_total_uses: e.target.value })}
                  />
                </div>
              </div>
              <button type="submit" className="confirm-book-btn" style={{ width: '100%' }}>
                Create Voucher
              </button>
            </form>
          </div>

          <div className="cinema-auditorium" style={{ flex: 1.25, textAlign: 'left' }}>
            <h3 style={{ color: '#fff', marginBottom: '12px' }}>Active &amp; Saved Vouchers ({promos.length})</h3>
            {promos.length === 0 ? (
              <p style={{ color: 'var(--para-color)' }}>No vouchers created yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '460px', overflowY: 'auto' }}>
                {promos.map((p) => (
                  <div key={p.id} className="admin-movie-row">
                    <div className="admin-movie-row-top">
                      <div style={{ flex: 1 }}>
                        <strong style={{ color: '#fff' }}>{p.code}</strong>{' '}
                        <span className={`role-chip ${p.is_active ? 'ticket-valid-chip' : 'role-admin'}`}>
                          {p.is_active ? 'ACTIVE' : 'DISABLED'}
                        </span>
                        <div style={{ fontSize: '0.82rem', color: 'var(--para-color)', marginTop: '2px' }}>
                          {p.benefit_type === 'percent_discount'
                            ? `${p.value_int}% OFF`
                            : `${formatMoney(p.value_int, p.currency)} OFF`}{' '}
                          • Uses: {p.current_uses}/{p.max_total_uses} • Expires: {String(p.ends_at_utc).slice(0, 10)}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button type="button" className="pill-btn" onClick={() => handleToggleVoucher(p)}>
                          {p.is_active ? 'Disable' : 'Enable'}
                        </button>
                        <button type="button" className="cancel-ticket-btn" onClick={() => handleDeleteVoucher(p)}>
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'verify' && (
        <div className="cinema-auditorium" style={{ textAlign: 'left', maxWidth: '720px', margin: '0 auto' }}>
          <h3 style={{ color: '#fff', marginBottom: '8px' }}>Verify Ticket Barcode / Reference</h3>
          <p style={{ color: 'var(--para-color)', fontSize: '0.88rem', marginBottom: '14px' }}>
            Enter or scan the ticket barcode (<code>TKT-...</code>) or booking reference (<code>BK-...</code>) to check validity and mark it as used.
          </p>
          <form onSubmit={handleLookupTicket} className="promo-row-inline" style={{ marginBottom: '16px' }}>
            <input
              type="text"
              placeholder="TKT-XXXXXXXXXXXX or BK-XXXXXXXXXX"
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
            />
            <button type="submit" className="confirm-book-btn" disabled={verifyLoading}>
              {verifyLoading ? 'Checking...' : 'Check Ticket'}
            </button>
          </form>

          {lookedUpTicket && (
            <div className="verify-ticket-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                <strong style={{ color: '#fff', fontSize: '1.1rem' }}>{lookedUpTicket.title_en}</strong>
                <span
                  className={`role-chip ${
                    lookedUpTicket.ticket_status === 'used'
                      ? 'role-admin'
                      : lookedUpTicket.payment_status === 'paid'
                      ? 'ticket-valid-chip'
                      : 'role-owner'
                  }`}
                >
                  {lookedUpTicket.ticket_status === 'used'
                    ? 'USED'
                    : lookedUpTicket.payment_status === 'paid'
                    ? 'VALID'
                    : lookedUpTicket.payment_status.toUpperCase()}
                </span>
              </div>
              <div style={{ fontSize: '0.88rem', color: 'var(--para-color)', display: 'grid', gap: '4px', marginBottom: '14px' }}>
                <span><strong>Barcode:</strong> <code>{lookedUpTicket.barcode_code || lookedUpTicket.booking_ref}</code></span>
                <span><strong>Booking Ref:</strong> <code>{lookedUpTicket.booking_ref}</code></span>
                <span><strong>Showtime:</strong> {lookedUpTicket.show_date} • {lookedUpTicket.display_time_local} ({lookedUpTicket.format})</span>
                <span><strong>Hall:</strong> {lookedUpTicket.branch_name_en} — {lookedUpTicket.hall_name_en}</span>
                <span><strong>Seats:</strong> {(lookedUpTicket.seats || []).map((s) => s.seat_id).join(', ')}</span>
                <span><strong>Total:</strong> {formatMoney(lookedUpTicket.total_cents, lookedUpTicket.currency)}</span>
                {lookedUpTicket.used_at && (
                  <span style={{ color: '#fca5a5' }}>
                    <strong>Used At:</strong> {lookedUpTicket.used_at} {lookedUpTicket.used_by_email ? `by ${lookedUpTicket.used_by_email}` : ''}
                  </span>
                )}
              </div>
              {lookedUpTicket.status === 'confirmed' &&
                lookedUpTicket.payment_status === 'paid' &&
                lookedUpTicket.ticket_status === 'valid' && (
                  <button
                    type="button"
                    className="confirm-book-btn"
                    style={{ width: '100%' }}
                    disabled={verifyLoading}
                    onClick={handleRedeemTicket}
                  >
                    <i className="bx bx-check-circle"></i> Mark Ticket as Used (Admit Guest)
                  </button>
                )}
            </div>
          )}
        </div>
      )}

      {tab === 'users' && isOwner && (
        <div className="cinema-auditorium" style={{ textAlign: 'left', maxWidth: '920px', margin: '0 auto' }}>
          <h3 style={{ color: '#fff', marginBottom: '8px' }}>Owner Access Control — Manage Admins</h3>
          <p style={{ color: 'var(--para-color)', fontSize: '0.88rem', marginBottom: '16px' }}>
            Only the Cinema Owner can grant or revoke Admin privileges. Role changes take effect immediately.
          </p>
          <div className="admin-users-list">
            {usersList.map((u) => (
              <div key={u.id} className="admin-user-row">
                <div>
                  <strong style={{ color: '#fff' }}>{u.name}</strong>{' '}
                  <span className={`role-chip role-${u.role}`}>{u.role.toUpperCase()}</span>
                  <div style={{ fontSize: '0.82rem', color: 'var(--para-color)' }}>{u.email}</div>
                </div>
                <div>
                  {u.role === 'owner' ? (
                    <span style={{ color: '#fde68a', fontSize: '0.82rem' }}>Protected Owner</span>
                  ) : u.role === 'admin' ? (
                    <button
                      type="button"
                      className="cancel-ticket-btn"
                      onClick={() => handleRoleChange(u, 'user')}
                    >
                      Revoke Admin
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="confirm-book-btn"
                      onClick={() => handleRoleChange(u, 'admin')}
                    >
                      Grant Admin
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
