import dacresLaneImg from '../assets/images/world_dacres_lane_1798391091822.jpg';
import collegeStreetImg from '../assets/images/world_college_street_1798391091863.jpg';
import newMarketImg from '../assets/images/world_new_market_1798391092028.jpg';
import parkStreetImg from '../assets/images/world_park_street_1798391092356.jpg';
import gariahatImg from '../assets/images/world_gariahat_1798391092585.jpg';
import northKolkataImg from '../assets/images/world_north_kolkata_1798391093719.jpg';
import { LocationId } from '../game/types';

/** Bundled 1990s Kolkata world preview illustrations (client-only imports for Vite dist bundling). */
export const WORLD_ARTWORK: Partial<Record<LocationId, string>> = {
  dacres_lane: dacresLaneImg,
  college_street: collegeStreetImg,
  new_market: newMarketImg,
  park_street: parkStreetImg,
  gariahat: gariahatImg,
  bidhan_sarani: northKolkataImg,
};
