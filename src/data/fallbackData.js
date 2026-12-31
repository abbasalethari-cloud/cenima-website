export const fallbackBranches = [
  { id: 1, code: 'BGW-MANSOUR', name_en: 'Mansour Cinema Hub', name_ar: 'بغداد - سينما المنصور', city: 'Baghdad' },
  { id: 2, code: 'BSR-TIME', name_en: 'Basra Promenade Cinema', name_ar: 'البصرة - سينما تايمز', city: 'Basra' },
];

export const fallbackHalls = [
  {
    id: 1,
    branch_id: 1,
    name_en: 'Platinum Hall 1',
    name_ar: 'صالة بلاتينيوم 1',
    tier: 'platinum',
    rows: ['A', 'B', 'C', 'D', 'E', 'F'],
    seats_per_row: 10,
    vip_rows: ['E', 'F'],
    vip_surcharge_cents: 500000,
    features: ['Luxury Leather Recliners', 'Dolby Atmos 3D Sound', 'In-Seat Service'],
  },
  {
    id: 2,
    branch_id: 1,
    name_en: 'Gold Hall 2',
    name_ar: 'صالة جولد 2',
    tier: 'gold',
    rows: ['A', 'B', 'C', 'D', 'E', 'F'],
    seats_per_row: 10,
    vip_rows: ['E', 'F'],
    vip_surcharge_cents: 400000,
    features: ['Extra Legroom Comfort', '4K Laser Projection'],
  },
  {
    id: 3,
    branch_id: 2,
    name_en: 'Silver Hall 1',
    name_ar: 'صالة سيلفر 1',
    tier: 'silver',
    rows: ['A', 'B', 'C', 'D', 'E', 'F'],
    seats_per_row: 10,
    vip_rows: ['E', 'F'],
    vip_surcharge_cents: 300000,
    features: ['Cozy Standard Seating', 'Best Value Tickets'],
  },
];

// Movies start completely EMPTY by default. Only Admin/Owner adds movies.
export const fallbackMovies = [];

export function getDemoMovies() {
  return [];
}

export function saveDemoMovies() {
  // No-op: real persistence lives in local SQLite backend database.
}

export function getDemoShowtimes() {
  return [];
}

export function saveDemoShowtimes() {
  // No-op: real persistence lives in local SQLite backend database.
}

export function buildFallbackSchedule(week = 'this') {
  const offsetBase = week === 'next' ? 7 : 0;
  const today = new Date();
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + offsetBase + i);
    days.push({ date: d.toISOString().slice(0, 10), showtimeCount: 0 });
  }
  return {
    schedule: {
      id: week === 'next' ? 2 : 1,
      title: week === 'next' ? 'Next Week Program' : 'This Week Program',
      status: 'published',
    },
    days,
    showtimes: [],
  };
}
