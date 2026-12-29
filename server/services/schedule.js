export function hasOverlappingShowtime(
  db,
  { hallId, startUtc, endUtc, excludeShowtimeId = null }
) {
  let sql = `
    SELECT id, show_date, display_time_local, start_time_utc, end_time_utc
    FROM showtimes
    WHERE hall_id = ?
      AND status = 'active'
      AND start_time_utc < ?
      AND end_time_utc > ?
  `;
  const params = [hallId, endUtc, startUtc];

  if (excludeShowtimeId !== null) {
    sql += ' AND id != ?';
    params.push(excludeShowtimeId);
  }

  return db.prepare(sql).get(...params) || null;
}
