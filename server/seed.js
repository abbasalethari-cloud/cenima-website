import { config } from './config.js';
import { hashPassword } from './security.js';

function addDaysISO(baseDate, days) {
  const d = new Date(baseDate);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function ensureOwnerAccount(db) {
  if (!config.ownerEmail || !config.ownerPassword || config.ownerPassword.length < 8) {
    return false;
  }
  const existing = db.prepare('SELECT id, role FROM users WHERE email = ?').get(config.ownerEmail);
  if (existing) {
    if (existing.role !== 'owner') {
      db.prepare(`UPDATE users SET role = 'owner', token_version = token_version + 1 WHERE id = ?`).run(existing.id);
    }
    return true;
  }
  db.prepare(
    `INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'owner')`
  ).run(config.ownerEmail, config.ownerName || 'Cinema Owner', hashPassword(config.ownerPassword));
  return true;
}

/**
 * Seeds only the cinema infrastructure (branches, halls, and empty weekly schedules).
 * Movies, showtimes, and vouchers start completely EMPTY by default so only Admin/Owner adds them.
 */
export function seedIfEmpty(db) {
  const branchCount = db.prepare('SELECT COUNT(*) AS c FROM branches').get().c;
  if (branchCount === 0) {
    const insertBranch = db.prepare(
      'INSERT INTO branches (code, name_en, name_ar, city, timezone) VALUES (?, ?, ?, ?, ?)'
    );
    const b1 = insertBranch.run('BGW-MANSOUR', 'Mansour Cinema Hub', 'بغداد - سينما المنصور', 'Baghdad', config.timezone).lastInsertRowid;
    const b2 = insertBranch.run('BSR-TIME', 'Basra Promenade Cinema', 'البصرة - سينما تايمز', 'Basra', config.timezone).lastInsertRowid;

    const insertHall = db.prepare(`
      INSERT INTO halls (branch_id, name_en, name_ar, tier, rows_json, seats_per_row, vip_rows_json, cleaning_minutes, vip_surcharge_cents, features_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertHall.run(
      b1,
      'Platinum Hall 1',
      'صالة بلاتينيوم 1',
      'platinum',
      JSON.stringify(['A', 'B', 'C', 'D', 'E', 'F']),
      10,
      JSON.stringify(['E', 'F']),
      25,
      500000,
      JSON.stringify([
        { icon: 'bx-chair', text: 'Luxury Leather Recliners', text_ar: 'مقاعد جلدية فاخرة' },
        { icon: 'bx-volume-full', text: 'Dolby Atmos 3D Sound', text_ar: 'صوت دولبي أتموس' },
        { icon: 'bx-dish', text: 'In-Seat Service', text_ar: 'خدمة ضيافة للمقعد' },
      ])
    );

    insertHall.run(
      b1,
      'Gold Hall 2',
      'صالة جولد 2',
      'gold',
      JSON.stringify(['A', 'B', 'C', 'D', 'E', 'F']),
      10,
      JSON.stringify(['E', 'F']),
      20,
      400000,
      JSON.stringify([
        { icon: 'bx-expand-alt', text: 'Extra Legroom Comfort', text_ar: 'مساحة أرجل إضافية' },
        { icon: 'bx-tv', text: '4K Laser Projection', text_ar: 'عرض ليزر 4K' },
      ])
    );

    insertHall.run(
      b2,
      'Silver Hall 1',
      'صالة سيلفر 1',
      'silver',
      JSON.stringify(['A', 'B', 'C', 'D', 'E', 'F']),
      10,
      JSON.stringify(['E', 'F']),
      15,
      300000,
      JSON.stringify([
        { icon: 'bx-happy', text: 'Cozy Standard Seating', text_ar: 'مقاعد مريحة' },
        { icon: 'bx-purchase-tag', text: 'Best Value Tickets', text_ar: 'أفضل قيمة للتذكرة' },
      ])
    );
  }

  const scheduleCount = db.prepare('SELECT COUNT(*) AS c FROM weekly_schedules').get().c;
  if (scheduleCount === 0) {
    const today = new Date();
    const thisWeekStart = addDaysISO(today, 0);
    const thisWeekEnd = addDaysISO(today, 6);
    const nextWeekStart = addDaysISO(today, 7);
    const nextWeekEnd = addDaysISO(today, 13);

    const insertSchedule = db.prepare(`
      INSERT INTO weekly_schedules (title, week_start_date, week_end_date, status)
      VALUES (?, ?, ?, 'published')
    `);
    insertSchedule.run('This Week Program', thisWeekStart, thisWeekEnd);
    insertSchedule.run('Next Week Program', nextWeekStart, nextWeekEnd);
  }

  // Bootstrap Owner account if configured via OWNER_EMAIL / OWNER_PASSWORD
  ensureOwnerAccount(db);

  // Optional bootstrap admin ONLY if explicitly provided via environment variables
  if (process.env.ADMIN_BOOTSTRAP_EMAIL && process.env.ADMIN_BOOTSTRAP_PASSWORD) {
    db.prepare(
      `INSERT OR IGNORE INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'admin')`
    ).run(
      process.env.ADMIN_BOOTSTRAP_EMAIL.trim().toLowerCase(),
      process.env.ADMIN_BOOTSTRAP_NAME || 'Cinema Admin',
      hashPassword(process.env.ADMIN_BOOTSTRAP_PASSWORD)
    );
  }
}
