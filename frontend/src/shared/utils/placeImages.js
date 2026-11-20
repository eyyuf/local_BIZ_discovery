import { getOptimizedImageUrl } from './cloudinary';

/**
 * Curated ultra-high-definition atmospheric photography by venue category.
 * Used when places lack authentic owner-uploaded photography or to enhance display.
 */
export const CATEGORY_ATMOSPHERE_PHOTOS = {
  cafes: [
    'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1600&q=85',
    'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1600&q=85',
  ],
  'traditional-food': [
    'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1600&q=85',
    'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1600&q=85',
  ],
  bakeries: [
    'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1600&q=85',
    'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=1600&q=85',
  ],
  'bars-nightlife': [
    'https://images.unsplash.com/photo-1572116469696-31de0f17cc34?auto=format&fit=crop&w=1600&q=85',
    'https://images.unsplash.com/photo-1550966871-3ed3cdb5ed0c?auto=format&fit=crop&w=1600&q=85',
    'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1600&q=85',
  ],
  'fast-food': [
    'https://images.unsplash.com/photo-1561758033-d89a9ad46330?auto=format&fit=crop&w=1600&q=85',
    'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1600&q=85',
  ],
  'juice-smoothies': [
    'https://images.unsplash.com/photo-1553530666-ba11a7da3888?auto=format&fit=crop&w=1600&q=85',
    'https://images.unsplash.com/photo-1505252585461-04db1eb84625?auto=format&fit=crop&w=1600&q=85',
  ],
  restaurants: [
    'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1600&q=85',
    'https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=1600&q=85',
  ],
};

/**
 * Standard neutral placeholder for places without photography.
 */
export const PLACE_PLACEHOLDER = '/assets/place-placeholder.svg';

/**
 * Detect the best category key for a place to select atmospheric photography.
 */
function resolveCategoryKey(place) {
  if (!place || typeof place !== 'object') return 'restaurants';

  // 1. Direct categories relation
  if (Array.isArray(place.categories) && place.categories.length > 0) {
    const slug = place.categories[0]?.slug || place.categories[0];
    if (typeof slug === 'string' && CATEGORY_ATMOSPHERE_PHOTOS[slug]) {
      return slug;
    }
  }

  // 2. Keyword detection in name or description
  const text = `${place.name || ''} ${place.description || ''}`.toLowerCase();
  if (text.includes('cafe') || text.includes('coffee') || text.includes('buna') || text.includes('espresso') || text.includes('macchiato')) {
    return 'cafes';
  }
  if (text.includes('bakery') || text.includes('pastry') || text.includes('cake') || text.includes('bread')) {
    return 'bakeries';
  }
  if (text.includes('bar') || text.includes('lounge') || text.includes('pub') || text.includes('cocktail') || text.includes('club')) {
    return 'bars-nightlife';
  }
  if (text.includes('injera') || text.includes('tibs') || text.includes('kitfo') || text.includes('traditional') || text.includes('habesha') || text.includes('doro')) {
    return 'traditional-food';
  }
  if (text.includes('burger') || text.includes('pizza') || text.includes('sandwich') || text.includes('fast food') || text.includes('fried chicken')) {
    return 'fast-food';
  }
  if (text.includes('juice') || text.includes('smoothie') || text.includes('spris')) {
    return 'juice-smoothies';
  }

  return 'restaurants';
}

/**
 * Retrieve verified photos for a place from database records / Cloudinary / Google.
 * If no authentic images exist, falls back to curated high-definition category photography.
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
    return CATEGORY_ATMOSPHERE_PHOTOS.restaurants;
  }

  // 1. If real uploaded images exist in place.images (from Cloudinary, Google Maps, or DB)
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
        if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://') && !rawUrl.startsWith('/') && !rawUrl.startsWith('data:')) {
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

  // 3. High-definition category-based atmosphere fallback (Curated HD Ethiopian ambiance)
  const catKey = resolveCategoryKey(placeOrSlug);
  return CATEGORY_ATMOSPHERE_PHOTOS[catKey] || CATEGORY_ATMOSPHERE_PHOTOS.restaurants;
}

/**
 * Convenience helper to get the primary photo for a place.
 */
export function getPlacePrimaryPhoto(placeOrSlug) {
  const photos = getPlacePhotos(placeOrSlug);
  return photos[0] || PLACE_PLACEHOLDER;
}
