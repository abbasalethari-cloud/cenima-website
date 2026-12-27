import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { CinemaProvider } from './context/CinemaContext';
import Header from './components/Header';
import HomePage from './pages/HomePage';
import MoviesPage from './pages/MoviesPage';
import FavoritesPage from './pages/FavoritesPage';
import MovieDetailsPage from './pages/MovieDetailsPage';
import MyBookingPage from './pages/MyBookingPage';
import SeatLayoutPage from './pages/SeatLayoutPage';

export default function App() {
  return (
    <CinemaProvider>
      <BrowserRouter>
        <Header />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/movies" element={<MoviesPage />} />
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="/movie-details" element={<MovieDetailsPage />} />
          <Route path="/my-booking" element={<MyBookingPage />} />
          <Route path="/seat-layout" element={<SeatLayoutPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </CinemaProvider>
  );
}
