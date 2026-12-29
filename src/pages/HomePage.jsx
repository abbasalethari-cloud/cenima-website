import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCinema } from '../context/CinemaContext';
import { apiRequest } from '../services/api';
import { buildFallbackSchedule, fallbackMovies } from '../data/fallbackData';
import MovieCard from '../components/MovieCard';

const FALLBACK_POSTER = `${import.meta.env.BASE_URL || '/cenima-website/'}posters/fallback.svg`;

export default function HomePage() {
  const { lang, t, apiOnline } = useCinema();
  const navigate = useNavigate();
  const [featuredMovie, setFeaturedMovie] = useState(fallbackMovies[0]);
  const [todayShowtimes, setTodayShowtimes] = useState([]);
  const [selectedStMap, setSelectedStMap] = useState({});

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await apiRequest('/schedule?week=this');
        if (!active) return;
        const first = data.showtimes?.[0];
        if (first) {
          setFeaturedMovie({
            slug: first.movie_slug,
            title_en: first.title_en,
            title_ar: first.title_ar,
            description_en: first.description_en,
            description_ar: first.description_ar,
            poster_url: first.poster_url,
            duration_minutes: first.duration_minutes,
            age_rating: first.age_rating,
            genres: first.genres || [],
            cast_note: first.cast_note,
          });
        }
        setTodayShowtimes((data.showtimes || []).slice(0, 4));
      } catch {
        if (!active) return;
        const fb = buildFallbackSchedule('this');
        setTodayShowtimes(fb.showtimes.slice(0, 4));
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [apiOnline]);

  const title = lang === 'ar' ? featuredMovie.title_ar : featuredMovie.title_en;
  const desc = lang === 'ar' ? featuredMovie.description_ar : featuredMovie.description_en;

  return (
    <main className="page-container">
      {!apiOnline && (
        <div className="demo-banner" role="status">
          <i className="bx bx-info-circle" aria-hidden="true"></i>
          <span>
            {t(
              'وضع العرض المحلي التجريبي (Demo Mode): الخادم غير متصل حاليًا؛ يمكنك تصفح الجدول وتجربة الحجز محليًا.',
              'Local Demo Mode: Backend server is offline; browsing and booking run in local demo mode.'
            )}
          </span>
        </div>
      )}

      <section className="hero-card" aria-label={t('الفيلم المميز', 'Featured Movie')}>
        <div className="hero-poster-wrap">
          <img
            src={featuredMovie.poster_url || FALLBACK_POSTER}
            alt={title}
            width="400"
            height="600"
            onError={(e) => {
              e.currentTarget.src = FALLBACK_POSTER;
            }}
          />
        </div>

        <div className="hero-content">
          <span className="pill-tag">
            <i className="bx bxs-flame" aria-hidden="true"></i>
            {t('عرض الأسبوع الرئيسي', 'Featured Weekly Premiere')}
          </span>

          <h1 className="hero-title">{title}</h1>
          <p className="hero-desc">{desc}</p>

          <div className="hero-meta-row">
            <span>
              <i className="bx bx-time-five" aria-hidden="true"></i> {featuredMovie.duration_minutes}{' '}
              {t('دقيقة', 'min')}
            </span>
            <span>• {featuredMovie.age_rating}</span>
            <span>• {(featuredMovie.genres || []).join(' • ')}</span>
          </div>

          {featuredMovie.cast_note && (
            <p style={{ fontSize: '0.88rem', color: 'var(--color-text-muted)' }}>
              {featuredMovie.cast_note}
            </p>
          )}

          <div className="hero-actions">
            <Link to="/movies" className="btn btn-primary">
              <i className="bx bx-calendar-week" aria-hidden="true"></i>
              {t('تصفح برنامج الأسبوع', 'View Weekly Schedule')}
            </Link>
            <Link
              to={`/movie-details?slug=${encodeURIComponent(featuredMovie.slug)}`}
              className="btn btn-secondary"
            >
              <i className="bx bx-info-circle" aria-hidden="true"></i>
              {t('التفاصيل والمواعيد', 'Details & Showtimes')}
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="upcoming-heading">
        <div className="section-header">
          <h2 id="upcoming-heading" className="section-title">
            {t('أقرب العروض المتاحة', 'Next Available Showtimes')}
          </h2>
          <Link to="/movies" className="btn btn-ghost btn-sm">
            {t('عرض الجدول الكامل', 'Full Schedule')}
          </Link>
        </div>

        <div className="cards-grid">
          {todayShowtimes.map((st) => (
            <MovieCard
              key={st.id}
              movie={st}
              showtimes={[st]}
              selectedShowtimeId={selectedStMap[st.movie_id] || st.id}
              onSelectShowtime={(id) =>
                setSelectedStMap((prev) => ({ ...prev, [st.movie_id]: id }))
              }
              onBookShowtime={(chosen) => navigate(`/book/${chosen.id}`)}
            />
          ))}
        </div>
      </section>
    </main>
  );
}
