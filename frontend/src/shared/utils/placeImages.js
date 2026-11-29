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
 * @param {Object} [options] - Image transformation options (width, height, size, quality, format)
 * @returns {string[]} Array of real image URLs
 */
export function getPlacePhotos(placeOrSlug, options = {}) {
  if (!placeOrSlug) return [PLACE_PLACEHOLDER];

  // Default width: 1600 for hero/detail, 600 for cards/listings
  const targetWidth = options.width || (options.size === 'hero' || options.size === 'detail' ? 1600 : 600);
  const transformOptions = {
    quality: 'auto',
    format: 'auto',
    crop: 'fill',
    ...options,
    width: targetWidth,
  };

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
      return [getOptimizedImageUrl(placeOrSlug, transformOptions)];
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
          return getOptimizedImageUrl(`https://res.cloudinary.com/dyz25jsiq/image/upload/${rawUrl}`, transformOptions);
        }
        return getOptimizedImageUrl(rawUrl, transformOptions);
      })
      .filter(Boolean);

    if (urls.length > 0) {
      return urls;
    }
  }

  // 2. If a single cover_image was provided on the place
  if (coverImage && typeof coverImage === 'string') {
    const optimized = getOptimizedImageUrl(coverImage, transformOptions);
    if (optimized) {
      return [optimized];
    }
  }

  // 3. Neutral clean placeholder — no fake repeated stock photos!
  return [PLACE_PLACEHOLDER];
}

/**
 * Convenience helper to get the primary photo for a place.
 *
 * @param {string|Object} placeOrSlug
 * @param {Object} [options]
 * @returns {string}
 */
export function getPlacePrimaryPhoto(placeOrSlug, options = {}) {
  const photos = getPlacePhotos(placeOrSlug, options);
  return photos[0] || PLACE_PLACEHOLDER;
}
