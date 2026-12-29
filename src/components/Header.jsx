import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { lang, setLang, t, user, favorites, logout } = useCinema();

  const closeMenu = () => setMenuOpen(false);
  const toggleLang = () => setLang(lang === 'ar' ? 'en' : 'ar');

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand-logo" onClick={closeMenu}>
            <i className="bx bxs-film" aria-hidden="true"></i>
            <span>{t('ريد فريم سينما', 'RedFrame Cinema')}</span>
          </Link>

          <nav className="desktop-nav" aria-label={t('التنقل الرئيسي', 'Main navigation')}>
            <NavLink to="/" end className="nav-link">
              {t('الرئيسية', 'Home')}
            </NavLink>
            <NavLink to="/movies" className="nav-link">
              {t('برنامج الأسبوع', 'Weekly Schedule')}
            </NavLink>
            <NavLink to="/favorites" className="nav-link">
              {t('المفضلة', 'Favorites')}
              {favorites.length > 0 && <span className="badge-count">{favorites.length}</span>}
            </NavLink>
            <NavLink to="/my-booking" className="nav-link">
              {t('حجوزاتي', 'My Bookings')}
            </NavLink>
            {user?.role === 'admin' && (
              <NavLink to="/admin" className="nav-link">
                {t('الإدارة', 'Admin')}
              </NavLink>
            )}
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={toggleLang}
              aria-label={t('تغيير اللغة إلى الإنجليزية', 'Switch language to Arabic')}
            >
              {lang === 'ar' ? 'EN' : 'AR'}
            </button>

            {user ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={logout}>
                <i className="bx bx-log-out" aria-hidden="true"></i>
                <span>{t('خروج', 'Logout')}</span>
              </button>
            ) : (
              <Link to="/auth" className="btn btn-primary btn-sm">
                <i className="bx bx-user" aria-hidden="true"></i>
                <span>{t('دخول', 'Sign In')}</span>
              </Link>
            )}

            <button
              type="button"
              className="icon-btn mobile-menu-toggle"
              aria-expanded={menuOpen}
              aria-label={t('فتح القائمة', 'Toggle navigation menu')}
              onClick={() => setMenuOpen((p) => !p)}
            >
              <i className={`bx ${menuOpen ? 'bx-x' : 'bx-menu'}`} style={{ fontSize: '1.5rem' }}></i>
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav className="mobile-drawer" aria-label={t('قائمة الجوال', 'Mobile navigation')}>
            <NavLink to="/" end className="nav-link" onClick={closeMenu}>
              <i className="bx bx-home" aria-hidden="true"></i> {t('الرئيسية', 'Home')}
            </NavLink>
            <NavLink to="/movies" className="nav-link" onClick={closeMenu}>
              <i className="bx bx-calendar-week" aria-hidden="true"></i> {t('برنامج السينما الأسبوعي', 'Weekly Schedule')}
            </NavLink>
            <NavLink to="/favorites" className="nav-link" onClick={closeMenu}>
              <i className="bx bx-heart" aria-hidden="true"></i> {t('المفضلة', 'Favorites')} ({favorites.length})
            </NavLink>
            <NavLink to="/my-booking" className="nav-link" onClick={closeMenu}>
              <i className="bx bx-receipt" aria-hidden="true"></i> {t('حجوزاتي', 'My Bookings')}
            </NavLink>
            <NavLink to="/admin" className="nav-link" onClick={closeMenu}>
              <i className="bx bx-shield-quarter" aria-hidden="true"></i> {t('لوحة الإدارة', 'Admin Dashboard')}
            </NavLink>
          </nav>
        )}
      </header>

      <nav className="mobile-bottom-nav" aria-label={t('شريط التنقل السفلي', 'Bottom mobile navigation')}>
        <NavLink to="/" end className="bottom-nav-item">
          <i className="bx bx-home-alt" aria-hidden="true"></i>
          <span>{t('الرئيسية', 'Home')}</span>
        </NavLink>
        <NavLink to="/movies" className="bottom-nav-item">
          <i className="bx bx-movie-play" aria-hidden="true"></i>
          <span>{t('الأفلام', 'Movies')}</span>
        </NavLink>
        <NavLink to="/my-booking" className="bottom-nav-item">
          <i className="bx bx-ticket" aria-hidden="true"></i>
          <span>{t('حجوزاتي', 'Bookings')}</span>
        </NavLink>
        <NavLink to="/favorites" className="bottom-nav-item">
          <i className="bx bx-heart" aria-hidden="true"></i>
          <span>{t('المفضلة', 'Favorites')}</span>
        </NavLink>
      </nav>
    </>
  );
}
