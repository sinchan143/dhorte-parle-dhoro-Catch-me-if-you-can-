import { LocationConfig, StreetSurfaceStyle } from '../types';

/**
 * Continuous parametric road centerline for authentic meandering Kolkata streets.
 * Supports sweeping urban bends, narrow food-lane bottlenecks, wide market crossings,
 * and junction detection — with invisible adaptive 3-lane gameplay coordinates.
 */
export interface RoadSample {
  s: number;
  x: number;
  dx: number; // dx/ds slope
  yaw: number; // Y-rotation for objects aligned down the street (-Z forward)
  halfWidth: number;
  laneSpan: number;
  junctionFactor: number; // 0 = street corridor, 1 = open cross-street junction
  isCrossingTrams: boolean;
}

export const SEGMENT_LEN = 12;
export const SEGMENTS_VISIBLE = 15; // 180m continuous curved vista ahead

export function sampleRoad(s: number, loc: LocationConfig): RoadSample {
  const amp = loc.curveStrength;

  // Smooth urban meandering bends (real old Kolkata street curvature — never a straight box highway)
  const f1 = 0.0185;
  const f2 = 0.0087;
  const x =
    Math.sin(s * f1) * amp * 1.45 +
    Math.sin(s * f2 + 0.9) * amp * 1.15 -
    Math.sin(0.9) * amp * 1.15; // Start centered near x=0 at s=0

  const dx =
    Math.cos(s * f1) * f1 * amp * 1.45 +
    Math.cos(s * f2 + 0.9) * f2 * amp * 1.15;

  // For local -Z heading toward +X when dx > 0, Y rotation = -atan(dx/ds)
  const yaw = -Math.atan(dx);

  // Real cross-street junctions periodically every ~72m (segment index % 6 === 3)
  const cycle = ((s % 72) + 72) % 72;
  const distToJunc = Math.abs(cycle - 36);
  const junctionFactor =
    distToJunc < 13 ? 0.5 + 0.5 * Math.cos((distToJunc / 13) * Math.PI) : 0;

  // Subtle organic width breathing (narrow alley <-> wider eating spot <-> open junction)
  const widthWave = Math.sin(s * 0.036 + 0.4) * 0.32;
  const halfWidth = Math.max(
    2.9,
    loc.baseHalfWidth + widthWave + junctionFactor * 1.55,
  );

  // Invisible 3-lane movement zones scale smoothly to actual physical road width!
  const laneSpan = Math.min(2.62, Math.max(1.78, halfWidth * 0.62));

  // Dacres Lane gets authentic crossing tram tracks at its Esplanade Row East junction only
  const isCrossingTrams =
    !loc.hasTrams && loc.id === 'dacres_lane' && junctionFactor > 0.65;

  return {
    s,
    x,
    dx,
    yaw,
    halfWidth,
    laneSpan,
    junctionFactor,
    isCrossingTrams,
  };
}

/** Returns invisible lane lateral offset from the street centerline at distance s. */
export function getLaneOffset(lane: number, s: number, loc: LocationConfig): number {
  const sample = sampleRoad(s, loc);
  if (lane === 0) return -sample.laneSpan;
  if (lane === 2) return sample.laneSpan;
  return 0;
}

/** Human-readable geographical sub-label for the current segment along the street */
export function getStreetLandmarkLabel(s: number, loc: LocationConfig): string {
  const sample = sampleRoad(s, loc);
  if (loc.id === 'dacres_lane') {
    if (sample.junctionFactor > 0.58) {
      return Math.floor(s / 72) % 2 === 0
        ? 'Esplanade Row East Crossing'
        : 'Waterloo Street Junction';
    }
    return 'Dacres Lane · James Hickey Sarani';
  }
  if (loc.id === 'college_street') {
    return sample.junctionFactor > 0.58
      ? 'College Square Crossing'
      : 'College Street · Boi Para';
  }
  if (loc.id === 'new_market') {
    return sample.junctionFactor > 0.58
      ? 'Lindsay Street Junction'
      : 'New Market · Hogg Market Arcade';
  }
  if (loc.id === 'zakaria_street') {
    return sample.junctionFactor > 0.58
      ? 'Rabindra Sarani Crossing'
      : 'Zakaria Street · Nakhoda Food Lane';
  }
  if (loc.id === 'gariahat') {
    return sample.junctionFactor > 0.58
      ? 'Gariahat More Crossing'
      : 'Gariahat Market · Rashbehari';
  }
  if (loc.id === 'park_street') {
    return sample.junctionFactor > 0.58
      ? 'Chowringhee Crossing'
      : 'Park Street Promenade';
  }
  return sample.junctionFactor > 0.58
    ? 'Hatibagan Crossing'
    : 'Bidhan Sarani · Cornwallis St';
}

export function getSurfaceForJunction(base: StreetSurfaceStyle, junctionFactor: number): StreetSurfaceStyle {
  if (junctionFactor > 0.7) return 'market_paved';
  return base;
}
