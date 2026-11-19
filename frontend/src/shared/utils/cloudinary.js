/**
 * Transform and optimize Cloudinary image URLs on the fly.
 *
 * @param {string} url - Original image URL
 * @param {Object} options - Transformation options
 * @param {number} [options.width] - Desired width in pixels
 * @param {number} [options.height] - Desired height in pixels
 * @param {string} [options.crop='fill'] - Crop mode ('fill', 'thumb', 'scale', 'fit')
 * @param {string} [options.gravity] - Gravity ('auto', 'face', 'center')
 * @returns {string} Optimized image URL with auto WebP/AVIF format and quality
 */
export function getOptimizedImageUrl(url, options = {}) {
  if (!url || typeof url !== 'string') return url;

  // 1. Google Places / Maps Usercontent Photos (Ultra-HD resolution)
  if (url.includes('googleusercontent.com') || url.includes('ggpht.com')) {
    const width = options.width || 1600;
    // Replace small thumbnails (=w408-..., =s400, etc.) with requested HD master width
    return url.replace(/=(w\d+.*|s\d+.*)$/, `=w${width}-k-no`);
  }

  // 2. Unsplash Photography (High resolution and quality)
  if (url.includes('images.unsplash.com')) {
    const width = options.width || 1600;
    const quality = options.quality === 'auto' ? 85 : (options.quality || 85);
    let optimized = url;
    if (/w=\d+/.test(optimized)) {
      optimized = optimized.replace(/w=\d+/, `w=${width}`);
    } else {
      optimized += `&w=${width}`;
    }
    if (/q=\d+/.test(optimized)) {
      optimized = optimized.replace(/q=\d+/, `q=${quality}`);
    } else {
      optimized += `&q=${quality}`;
    }
    return optimized;
  }

  // 3. Only apply transformations to Cloudinary URLs
  if (!url.includes('cloudinary.com') || !url.includes('/upload/')) {
    return url;
  }

  // Avoid duplicating transformations if already applied
  if (/\/upload\/[a-z]_[^/]+\//.test(url)) {
    return url;
  }

  const {
    width,
    height,
    crop = 'fill',
    gravity,
    quality = 'auto',
    format = 'auto',
  } = options;

  const transformations = [];

  if (width) transformations.push(`w_${width}`);
  if (height) transformations.push(`h_${height}`);
  if (width || height) transformations.push(`c_${crop}`);
  if (gravity) transformations.push(`g_${gravity}`);
  if (quality) transformations.push(`q_${quality}`);
  if (format) transformations.push(`f_${format}`);

  if (transformations.length === 0) return url;

  const transformString = transformations.join(',');

  return url.replace('/upload/', `/upload/${transformString}/`);
}

/**
 * Convenience helper for round user avatars with smart face cropping.
 */
export function getAvatarUrl(url, size = 150) {
  return getOptimizedImageUrl(url, {
    width: size,
    height: size,
    crop: 'thumb',
    gravity: 'face',
  });
}
