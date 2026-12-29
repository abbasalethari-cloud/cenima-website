import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { CinemaProvider } from './context/CinemaContext';
import Header from './components/Header';
import HomePage from './pages/HomePage';
import MoviesPage from './pages/MoviesPage';
import FavoritesPage from './pages/FavoritesPage';
import MovieDetailsPage from './pages/MovieDetailsPage';
import BookingPage from './pages/BookingPage';
import MyBookingPage from './pages/MyBookingPage';
import AuthPage from './pages/AuthPage';
import AdminPage from './pages/AdminPage';

export default function App() {
  return (
    <CinemaProvider>
      <HashRouter>
        <div className="app-shell">
          <Header />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/movies" element={<MoviesPage />} />
            <Route path="/favorites" element={<FavoritesPage />} />
            <Route path="/movie-details" element={<MovieDetailsPage />} />
            <Route path="/book/:showtimeId" element={<BookingPage />} />
            <Route path="/my-booking" element={<MyBookingPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </HashRouter>
    </CinemaProvider>
  );
}
