// terminator.js
// Self-contained day/night terminator math for a Leaflet map.
// Pure JavaScript: NO React, NO Leaflet, NO npm deps.
//
// It computes the subsolar point (where the Sun is directly overhead) and the
// great circle 90 degrees away from it, which is the day/night boundary
// (the "terminator"). It also builds a closed ring covering the night
// hemisphere so a parent component can shade it with an L.polygon.
//
// All math uses standard low-precision astronomical approximations
// (Meeus-style): solar declination, equation of time, and GMST. Accuracy is
// on the order of a fraction of a degree, which is plenty for map shading.
//
// --- tiny self-check (do NOT run Date.now at import time) ---
// subsolarPoint(new Date(Date.UTC(2025, 5, 21, 0, 0, 0))).lat  // ~ +23.4
//   (northern summer solstice -> Sun overhead near the Tropic of Cancer)
// subsolarPoint(new Date(Date.UTC(2025, 11, 21, 0, 0, 0))).lat // ~ -23.4
//   (northern winter solstice -> Sun overhead near the Tropic of Capricorn)

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

// Wrap a longitude into the (-180, 180] range.
function wrapLon(lon) {
  let x = ((lon + 180) % 360 + 360) % 360 - 180;
  if (x === -180) x = 180;
  return x;
}

// Julian Day (UT) for a JS Date. 2451545.0 is J2000.0 (2000-01-01 12:00 UT).
function julianDay(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

/**
 * subsolarPoint(date) -> { lat, lon }
 * The geographic point on Earth where the Sun is directly overhead.
 *
 * lat  == solar declination (degrees, + north)
 * lon  == where local apparent solar time equals noon (degrees, + east)
 */
export function subsolarPoint(date) {
  const jd = julianDay(date);
  const d = jd - 2451545.0; // days since J2000.0

  // --- Sun's apparent ecliptic longitude (low precision) ---
  const g = (357.529 + 0.98560028 * d) * DEG; // mean anomaly
  const q = 280.459 + 0.98564736 * d; // mean longitude (deg)
  // apparent ecliptic longitude, corrected for equation of center
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * DEG;

  // --- obliquity of the ecliptic ---
  const e = (23.439 - 0.00000036 * d) * DEG;

  // --- solar declination -> subsolar latitude ---
  const declination = Math.asin(Math.sin(e) * Math.sin(L)) * RAD;

  // --- right ascension (radians), kept in same quadrant as L ---
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) * RAD;

  // --- Greenwich Mean Sidereal Time (degrees) ---
  const gmst = (280.46061837 + 360.98564736629 * d) % 360;

  // Subsolar longitude: the Sun sits where GMST rotated by its hour angle
  // lands. Hour angle at Greenwich = GMST - RA, so subsolar lon = RA - GMST.
  const lon = wrapLon(ra - gmst);

  return { lat: declination, lon };
}

/**
 * terminatorPolygon(date, samples = 360) -> Array<[lat, lon]>
 * Points tracing the great circle exactly 90 degrees from the subsolar point.
 * This great circle IS the day/night boundary (the terminator).
 *
 * We build it by rotating a unit vector 90 deg away from the subsolar
 * direction around the subsolar axis, sampling `samples` bearings.
 */
export function terminatorPolygon(date, samples = 360) {
  const sun = subsolarPoint(date);
  const phi = sun.lat * DEG; // subsolar latitude
  const lam = sun.lon * DEG; // subsolar longitude
  const ring = [];

  // For a great circle at angular distance 90deg from the subsolar point,
  // every point on it satisfies: the dot product with the sun vector is 0.
  // Parameterize by bearing/azimuth `t` from 0..360 using the standard
  // "destination point given distance and bearing" formula with distance=90deg.
  const dist = 90 * DEG;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinDist = Math.sin(dist); // = 1
  const cosDist = Math.cos(dist); // = 0

  for (let i = 0; i <= samples; i++) {
    const brng = (i / samples) * 2 * Math.PI;
    const lat = Math.asin(
      sinPhi * cosDist + cosPhi * sinDist * Math.cos(brng)
    );
    const lon =
      lam +
      Math.atan2(
        Math.sin(brng) * sinDist * cosPhi,
        cosDist - sinPhi * Math.sin(lat)
      );
    ring.push([lat * RAD, wrapLon(lon * RAD)]);
  }
  return ring;
}

/**
 * nightSideRing(date, samples = 360) -> Array<[lat, lon]>
 * A closed ring of [lat, lon] enclosing the NIGHT hemisphere, suitable for a
 * shaded Leaflet polygon.
 *
 * Strategy: sample the terminator latitude at every longitude across the full
 * -180..180 span, then close the polygon along the pole that is currently in
 * darkness. When the subsolar point is in the northern hemisphere, the SOUTH
 * pole is dark (and vice-versa), so we cap the ring at that pole.
 */
export function nightSideRing(date, samples = 360) {
  const sun = subsolarPoint(date);
  const phi = sun.lat * DEG;
  const lam = sun.lon * DEG;

  // The terminator latitude as a function of longitude:
  // points 90deg from the sun satisfy tan(lat) = -cos(lon - sunLon)/tan(phi).
  // Guard against phi == 0 (equinox) where tan(phi) -> 0.
  const tanPhi = Math.tan(phi);
  const latAt = (lonDeg) => {
    const dl = lonDeg * DEG - lam;
    if (Math.abs(tanPhi) < 1e-9) return 0; // equinox: terminator on meridians
    return Math.atan(-Math.cos(dl) / tanPhi) * RAD;
  };

  const ring = [];
  // Walk west -> east tracing the terminator.
  for (let i = 0; i <= samples; i++) {
    const lon = -180 + (360 * i) / samples;
    ring.push([latAt(lon), lon]);
  }

  // Cap along the dark pole. Sun north -> south pole dark, else north pole dark.
  const darkPole = sun.lat >= 0 ? -90 : 90;
  ring.push([darkPole, 180]);
  ring.push([darkPole, -180]);
  // Close back to the start.
  ring.push(ring[0]);

  return ring;
}
