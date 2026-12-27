import { createContext, useContext, useState, useEffect } from 'react';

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
  item &&
  typeof item === 'object' &&
  typeof item.title === 'string' &&
  typeof item.img === 'string';

const isValidBooking = (item) =>
  item &&
  typeof item === 'object' &&
  typeof item.id === 'string' &&
  typeof item.title === 'string' &&
  Array.isArray(item.seats);

export function CinemaProvider({ children }) {
  const [favorites, setFavorites] = useState(() =>
    readSafeArray('favMovies', isValidFav)
  );

  const [bookings, setBookings] = useState(() =>
    readSafeArray('myBookings', isValidBooking)
  );

  useEffect(() => {
    localStorage.setItem('favMovies', JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem('myBookings', JSON.stringify(bookings));
  }, [bookings]);

  const isFavorite = (title) => favorites.some((m) => m.title === title);

  const toggleFavorite = (movie) => {
    setFavorites((prev) => {
      const exists = prev.some((m) => m.title === movie.title);
      if (exists) {
        return prev.filter((m) => m.title !== movie.title);
      }
      return [
        ...prev,
        {
          title: movie.title,
          screen: movie.screen,
          price: movie.price,
          img: movie.img,
        },
      ];
    });
  };

  const removeFavorite = (title) => {
    setFavorites((prev) => prev.filter((m) => m.title !== title));
  };

  const addBooking = (booking) => {
    if (!isValidBooking(booking)) return;
    setBookings((prev) => [...prev, booking]);
  };

  const cancelBooking = (id) => {
    setBookings((prev) => prev.filter((t) => t.id !== id));
  };

  const getBookedSeatsForMovie = (title) => {
    return bookings
      .filter((b) => b.title === title)
      .flatMap((b) => b.seats);
  };

  return (
    <CinemaContext.Provider
      value={{
        favorites,
        bookings,
        isFavorite,
        toggleFavorite,
        removeFavorite,
        addBooking,
        cancelBooking,
        getBookedSeatsForMovie,
      }}
    >
      {children}
    </CinemaContext.Provider>
  );
}

export function useCinema() {
  const ctx = useContext(CinemaContext);
  if (!ctx) {
    throw new Error('useCinema must be used within a CinemaProvider');
  }
  return ctx;
}
