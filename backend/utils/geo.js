// Haversine distance in kilometres between two WGS84 points.
function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Check whether a buyer is inside a seller's service radius.
 * GeoJSON on User is [lng, lat]. Missing coords → skip (ok: true, skipped).
 */
function checkServiceRadius(buyerLocation, seller) {
  const b = buyerLocation?.coordinates;
  const s = seller?.location?.coordinates;
  if (!Array.isArray(b) || b.length !== 2 || !Array.isArray(s) || s.length !== 2) {
    return { ok: true, skipped: true };
  }
  const [bLng, bLat] = b;
  const [sLng, sLat] = s;
  if (
    ![bLat, bLng, sLat, sLng].every((n) => Number.isFinite(n))
  ) {
    return { ok: true, skipped: true };
  }

  const distanceKm = haversineKm(bLat, bLng, sLat, sLng);
  const radiusKm = Number(seller.serviceRadiusKm) > 0 ? Number(seller.serviceRadiusKm) : 5;
  const rounded = Math.round(distanceKm * 10) / 10;

  if (distanceKm > radiusKm) {
    return {
      ok: false,
      skipped: false,
      distanceKm: rounded,
      radiusKm,
      message: `This seller only delivers within ${radiusKm} km. You are about ${rounded} km away.`,
    };
  }
  return { ok: true, skipped: false, distanceKm: rounded, radiusKm };
}

module.exports = { haversineKm, checkServiceRadius };
