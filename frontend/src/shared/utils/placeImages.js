import { getOptimizedImageUrl } from './cloudinary';

/**
 * Standard neutral placeholder for places without photography.
 */
export const PLACE_PLACEHOLDER = '/assets/place-placeholder.svg';

/**
 * Check if a place has authentic, real photography (Google Maps, Cloudinary, or uploaded).
 * Returns false if it only has placeholder or empty images.
 *
 * @param {Object} place
 * @returns {boolean}
 */
export function hasRealPhotos(place) {
  if (!place || typeof place !== 'object') return false;

  // Check images relation array
  if (Array.isArray(place.images) && place.images.length > 0) {
    const hasValidImage = place.images.some((img) => {
      const rawUrl = typeof img === 'string' ? img : (img.image_url || img.url || img.image_path || '');
      return (
        rawUrl &&
        typeof rawUrl === 'string' &&
        !rawUrl.includes('place-placeholder') &&
        !rawUrl.includes('unsplash.com/photo-1561758033') // exclude generic stock burger
      );
    });
    if (hasValidImage) return true;
  }

  // Check cover_image string
  if (place.cover_image && typeof place.cover_image === 'string') {
    return (
      !place.cover_image.includes('place-placeholder') &&
      !place.cover_image.includes('unsplash.com/photo-1561758033')
    );
  }

  return false;
}

/**
 * Retrieve verified real photos for a place from database records / Cloudinary / Google.
 * If no authentic images exist, returns the clean neutral placeholder.
 *
 * @param {string|Object} placeOrSlug - Place object or image URL/slug
 * @returns {string[]} Array of real image URLs
 */
export function getPlacePhotos(placeOrSlug) {
  if (!placeOrSlug) return [PLACE_PLACEHOLDER];

  let uploadedImages = [];
  let coverImage = null;

  if (typeof placeOrSlug === 'object') {
    coverImage = placeOrSlug.cover_image || null;
    uploadedImages = placeOrSlug.images || [];
  } else if (typeof placeOrSlug === 'string') {
    // If a direct URL string was passed
    if (
      placeOrSlug.startsWith('http://') ||
      placeOrSlug.startsWith('https://') ||
      placeOrSlug.startsWith('/') ||
      placeOrSlug.startsWith('data:')
    ) {
      return [getOptimizedImageUrl(placeOrSlug, { width: 1600, quality: 'auto', format: 'auto' })];
    }
    return [PLACE_PLACEHOLDER];
  }

  // 1. If real uploaded images exist in place.images (from Google Maps, Cloudinary, or DB)
  if (Array.isArray(uploadedImages) && uploadedImages.length > 0) {
    const sorted = [...uploadedImages].sort((a, b) => {
      if (a.is_cover && !b.is_cover) return -1;
      if (!a.is_cover && b.is_cover) return 1;
      return (a.display_order ?? 0) - (b.display_order ?? 0);
    });

    const urls = sorted
      .map((img) => {
        const rawUrl = typeof img === 'string' ? img : (img.image_url || img.url || img.image_path || '');
        if (!rawUrl) return null;
        if (
          !rawUrl.startsWith('http://') &&
          !rawUrl.startsWith('https://') &&
          !rawUrl.startsWith('/') &&
          !rawUrl.startsWith('data:')
        ) {
          return `https://res.cloudinary.com/dyz25jsiq/image/upload/${rawUrl}`;
        }
        return getOptimizedImageUrl(rawUrl, { width: 1600, quality: 'auto', format: 'auto' });
      })
      .filter(Boolean);

    if (urls.length > 0) {
      return urls;
    }
  }

  // 2. If a single cover_image was provided on the place
  if (coverImage && typeof coverImage === 'string') {
    const optimized = getOptimizedImageUrl(coverImage, { width: 1600, quality: 'auto', format: 'auto' });
    if (optimized) {
      return [optimized];
    }
  }

  // 3. Neutral clean placeholder — no fake repeated stock photos!
  return [PLACE_PLACEHOLDER];
}

/**
 * Convenience helper to get the primary photo for a place.
 */
export function getPlacePrimaryPhoto(placeOrSlug) {
  const photos = getPlacePhotos(placeOrSlug);
  return photos[0] || PLACE_PLACEHOLDER;
}
