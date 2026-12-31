import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../services/api';

const CinemaContext = createContext(null);

function readSafeArray(key, validator) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(validator);
  } catch {
    return [];
  }
}

const isValidFav = (item) =>
  item && typeof item === 'object' && typeof item.slug === 'string' && typeof item.title_en === 'string';

const isValidGuestRef = (item) =>
  item && typeof item === 'object' && typeof item.bookingRef === 'string' && typeof item.accessToken === 'string';

const isValidDemoBooking = (item) =>
  item && typeof item === 'object' && typeof item.booking_ref === 'string' && Array.isArray(item.seats);

export function CinemaProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('cinema_lang') || 'en');
  const [apiOnline, setApiOnline] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [favorites, setFavorites] = useState(() => readSafeArray('favMoviesV2', isValidFav));
  const [guestRefs, setGuestRefs] = useState(() => readSafeArray('guestBookingRefs', isValidGuestRef));
  const [demoBookings, setDemoBookings] = useState(() => readSafeArray('demoBookingsV2', isValidDemoBooking));

  useEffect(() => {
    localStorage.setItem('cinema_lang', lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('favMoviesV2', JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem('guestBookingRefs', JSON.stringify(guestRefs));
  }, [guestRefs]);

  useEffect(() => {
    localStorage.setItem('demoBookingsV2', JSON.stringify(demoBookings));
  }, [demoBookings]);

  const refreshAuth = useCallback(async () => {
    setAuthLoading(true);
    try {
      await apiRequest('/health');
      setApiOnline(true);
      const me = await apiRequest('/auth/me');
      setUser(me.user || null);
    } catch {
      setApiOnline(false);
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const login = async (email, password) => {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.token) sessionStorage.setItem('cinema_bearer_token', res.token);
    if (res.csrfToken) sessionStorage.setItem('cinema_csrf_token', res.csrfToken);
    setUser(res.user);
    return res.user;
  };

  const register = async (name, email, password) => {
    const res = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    if (res.token) sessionStorage.setItem('cinema_bearer_token', res.token);
    if (res.csrfToken) sessionStorage.setItem('cinema_csrf_token', res.csrfToken);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    try {
      if (apiOnline) await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      sessionStorage.removeItem('cinema_bearer_token');
      sessionStorage.removeItem('cinema_csrf_token');
      setUser(null);
    }
  };

  const isFavorite = (slug) => favorites.some((m) => m.slug === slug);

  const toggleFavorite = (movie) => {
    setFavorites((prev) => {
      if (prev.some((m) => m.slug === movie.slug)) {
        return prev.filter((m) => m.slug !== movie.slug);
      }
      return [
        ...prev,
        {
          slug: movie.slug,
          title_en: movie.title_en,
          title_ar: movie.title_ar,
          poster_url: movie.poster_url,
          duration_minutes: movie.duration_minutes,
          age_rating: movie.age_rating,
          genres: movie.genres || [],
        },
      ];
    });
  };

  const saveGuestBookingRef = (bookingRef, accessToken) => {
    setGuestRefs((prev) => {
      if (prev.some((x) => x.bookingRef === bookingRef)) return prev;
      return [{ bookingRef, accessToken }, ...prev];
    });
  };

  const addDemoBooking = (booking) => {
    setDemoBookings((prev) => [booking, ...prev]);
  };

  const cancelDemoBooking = (bookingRef) => {
    setDemoBookings((prev) =>
      prev.map((b) =>
        b.booking_ref === bookingRef
          ? { ...b, status: b.payment_status === 'paid' ? 'refunded' : 'cancelled' }
          : b
      )
    );
  };

  const t = (ar, en) => (lang === 'ar' ? ar : en);

  const isOwner = user?.role === 'owner';
  const isAdminOrOwner = user?.role === 'admin' || user?.role === 'owner';

  return (
    <CinemaContext.Provider
      value={{
        lang,
        setLang,
        t,
        apiOnline,
        authLoading,
        user,
        isOwner,
        isAdminOrOwner,
        login,
        register,
        logout,
        refreshAuth,
        favorites,
        isFavorite,
        toggleFavorite,
        guestRefs,
        saveGuestBookingRef,
        demoBookings,
        addDemoBooking,
        cancelDemoBooking,
      }}
    >
      {children}
    </CinemaContext.Provider>
  );
}

export function useCinema() {
  const ctx = useContext(CinemaContext);
  if (!ctx) throw new Error('useCinema must be used within CinemaProvider');
  return ctx;
}
