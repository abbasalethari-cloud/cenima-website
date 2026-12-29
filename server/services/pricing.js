import { config } from '../config.js';

export function evaluatePromoCode({
  db,
  promoCodeStr,
  showtime,
  seatCount,
  subtotalCents,
  cardBrand,
  issuerBank,
  userId,
}) {
  if (!promoCodeStr || !promoCodeStr.trim()) {
    return { valid: true, promo: null, discountCents: 0 };
  }

  const code = promoCodeStr.trim().toUpperCase();
  const promo = db
    .prepare('SELECT * FROM promo_codes WHERE code = ? COLLATE NOCASE')
    .get(code);

  if (!promo || !promo.is_active) {
    return { valid: false, errorCode: 'INVALID_CODE', message: 'الكود غير صالح' };
  }

  const now = new Date();
  if (now < new Date(promo.starts_at_utc) || now > new Date(promo.ends_at_utc)) {
    return { valid: false, errorCode: 'EXPIRED_CODE', message: 'انتهت صلاحية الكود' };
  }

  if (promo.currency !== showtime.currency) {
    return {
      valid: false,
      errorCode: 'CURRENCY_MISMATCH',
      message: 'لا ينطبق هذا الكود على عملة العرض',
    };
  }

  if (promo.current_uses >= promo.max_total_uses) {
    return {
      valid: false,
      errorCode: 'USAGE_LIMIT_REACHED',
      message: 'تم الوصول للحد الأقصى لاستخدام هذا الكود',
    };
  }

  if (userId) {
    const userUses = db
      .prepare(
        `SELECT COUNT(*) AS c FROM bookings WHERE user_id = ? AND promo_code_id = ? AND status IN ('confirmed', 'pending')`
      )
      .get(userId, promo.id).c;
    if (userUses >= promo.max_uses_per_user) {
      return {
        valid: false,
        errorCode: 'USER_LIMIT_REACHED',
        message: 'لقد استنفدت الحد المسموح لاستخدام هذا الكود',
      };
    }
  }

  if (seatCount < promo.min_tickets || subtotalCents < promo.min_order_cents) {
    return {
      valid: false,
      errorCode: 'MIN_REQUIREMENT_NOT_MET',
      message: 'الطلب لا يستوفي الحد الأدنى لتطبيق الكود',
    };
  }

  if (promo.applicable_showtime_ids_json) {
    const ids = JSON.parse(promo.applicable_showtime_ids_json);
    if (Array.isArray(ids) && ids.length > 0 && !ids.includes(showtime.id)) {
      return {
        valid: false,
        errorCode: 'NOT_APPLICABLE_SHOWTIME',
        message: 'الكود لا ينطبق على هذا العرض',
      };
    }
  }

  if (promo.applicable_days_json) {
    const days = JSON.parse(promo.applicable_days_json);
    const dayName = new Date(showtime.show_date + 'T12:00:00Z').toLocaleDateString('en-US', {
      weekday: 'long',
      timeZone: 'UTC',
    });
    if (Array.isArray(days) && days.length > 0 && !days.includes(dayName)) {
      return {
        valid: false,
        errorCode: 'NOT_APPLICABLE_DAY',
        message: 'الكود لا ينطبق على هذا اليوم',
      };
    }
  }

  if (promo.eligible_card_brands_json) {
    const brands = JSON.parse(promo.eligible_card_brands_json).map((b) => b.toLowerCase());
    if (brands.length > 0) {
      if (!cardBrand || !brands.includes(cardBrand.toLowerCase())) {
        return {
          valid: false,
          errorCode: 'CARD_NOT_ELIGIBLE',
          message: 'هذا الكود غير متاح لنوع البطاقة المستخدمة',
        };
      }
    }
  }

  if (promo.eligible_issuer_banks_json) {
    const banks = JSON.parse(promo.eligible_issuer_banks_json).map((b) => b.toUpperCase());
    if (banks.length > 0) {
      if (!issuerBank || !banks.includes(issuerBank.toUpperCase())) {
        return {
          valid: false,
          errorCode: 'BANK_NOT_ELIGIBLE',
          message: 'هذا الكود غير متاح للبنك المصدر للبطاقة',
        };
      }
    }
  }

  let discountCents = 0;
  if (promo.benefit_type === 'percent_discount') {
    discountCents = Math.floor((subtotalCents * promo.value_int) / 100);
  } else if (promo.benefit_type === 'fixed_discount') {
    discountCents = Math.min(subtotalCents, promo.value_int);
  } else if (promo.benefit_type === 'fixed_price') {
    const targetTotal = promo.value_int * seatCount;
    discountCents = Math.max(0, subtotalCents - targetTotal);
  }

  return { valid: true, promo, discountCents };
}

export function calculateServerPricing({
  db,
  showtime,
  hall,
  seatIds,
  promoCodeStr,
  cardBrand,
  issuerBank,
  userId,
}) {
  const rows = JSON.parse(hall.rows_json);
  const vipRows = JSON.parse(hall.vip_rows_json);
  const validSeatSet = new Set();

  for (const r of rows) {
    for (let n = 1; n <= hall.seats_per_row; n++) {
      validSeatSet.add(`${r}${n}`);
    }
  }

  const uniqueSeats = [...new Set(seatIds)];
  if (uniqueSeats.length === 0 || uniqueSeats.length > 10) {
    throw Object.assign(new Error('Invalid seat count (1 to 10 allowed)'), { status: 400 });
  }

  const seatItems = uniqueSeats.map((seatId) => {
    if (!validSeatSet.has(seatId)) {
      throw Object.assign(new Error(`Invalid seat identifier: ${seatId}`), { status: 400 });
    }
    const rowLetter = seatId.charAt(0);
    const isVip = vipRows.includes(rowLetter);
    const priceCents = showtime.base_price_cents + (isVip ? hall.vip_surcharge_cents : 0);
    return { seatId, isVip, priceCents };
  });

  const subtotalCents = seatItems.reduce((sum, s) => sum + s.priceCents, 0);

  const promoResult = evaluatePromoCode({
    db,
    promoCodeStr,
    showtime,
    seatCount: seatItems.length,
    subtotalCents,
    cardBrand,
    issuerBank,
    userId,
  });

  if (!promoResult.valid) {
    throw Object.assign(new Error(promoResult.message), {
      status: 400,
      errorCode: promoResult.errorCode,
    });
  }

  const discountCents = promoResult.discountCents;
  const taxableCents = Math.max(0, subtotalCents - discountCents);
  const taxCents = Math.round(taxableCents * config.taxRate);
  const totalCents = taxableCents + taxCents;

  return {
    seatItems,
    subtotalCents,
    discountCents,
    taxCents,
    totalCents,
    currency: showtime.currency,
    promo: promoResult.promo,
  };
}
