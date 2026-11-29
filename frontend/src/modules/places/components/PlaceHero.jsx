import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Home,
  Share2,
  ChevronLeft,
  ChevronRight,
  Navigation,
  Phone,
  MessageCircle,
  Bookmark,
  Check,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { BookmarkButton } from '@/modules/bookmarks/components/BookmarkButton';
import { PLACE_PLACEHOLDER } from '@/shared/utils/placeImages';
import { getOperatingStatus } from '@/shared/utils/operatingHours';
import { VerifiedBadge } from '@/shared/components/VerifiedBadge';

export function PlaceHero({
  place,
  photos = [],
  activePhotoIndex = 0,
  onPhotoChange,
  onOpenClaimModal,
}) {
  const navigate = useNavigate();
  const [copiedShare, setCopiedShare] = useState(false);

  const totalPhotos = photos.length > 0 ? photos.length : 1;
  const currentPhoto = photos[activePhotoIndex] || photos[0];

  const handlePrevPhoto = () => {
    if (totalPhotos <= 1) return;
    const nextIndex = (activePhotoIndex - 1 + totalPhotos) % totalPhotos;
    onPhotoChange(nextIndex);
  };

  const handleNextPhoto = () => {
    if (totalPhotos <= 1) return;
    const nextIndex = (activePhotoIndex + 1) % totalPhotos;
    onPhotoChange(nextIndex);
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: place?.name || 'Local Spot ET',
          url: window.location.href,
        });
        return;
      } catch (e) {
        // Fallback to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch (e) {
      // Ignored
    }
  };

  const handleDirections = () => {
    if (place?.latitude && place?.longitude) {
      window.open(
        `https://www.google.com/maps/dir/?api=1&destination=${place.latitude},${place.longitude}`,
        '_blank'
      );
    } else if (place?.address) {
      window.open(
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.address)}`,
        '_blank'
      );
    }
  };

  const handleWhatsApp = () => {
    if (place?.phone) {
      const cleanPhone = place.phone.replace(/[^0-9]/g, '');
      window.open(`https://wa.me/${cleanPhone}`, '_blank');
    }
  };

  const neighborhood =
    place?.address?.split(',')?.slice(-2)?.join(',')?.trim() || 'Addis Ababa';
  const operatingStatus = getOperatingStatus(place);

  return (
    <div className="relative w-full h-[520px] sm:h-[580px] lg:h-[640px] overflow-hidden bg-[#151513] select-none">
      {/* 1. Ambient Blurred Backdrop (Provides depth, fills wide screens, eliminates pixelation artifacts) */}
      <div
        className="absolute inset-0 bg-cover bg-center filter blur-3xl scale-110 opacity-60 pointer-events-none transition-all duration-700"
        style={{ backgroundImage: `url(${currentPhoto})` }}
      />

      {/* 2. Master Ultra-HD Hero Image */}
      <img
        src={currentPhoto}
        alt={place?.name || 'Place atmosphere'}
        width="1600"
        height="640"
        className="relative w-full h-full object-cover object-center transition-all duration-700 ease-out z-10"
        loading="eager"
        decoding="async"
        fetchPriority="high"
        onError={(e) => {
          e.currentTarget.onerror = null;
          e.currentTarget.src = PLACE_PLACEHOLDER;
        }}
      />

      {/* 3. Cinematic Vignette (Preserves photo richness while keeping text readable) */}
      <div className="absolute inset-0 z-20 bg-gradient-to-t from-[#0D0D0C] via-[#0D0D0C]/40 to-transparent pointer-events-none" />
      <div className="absolute inset-0 z-20 bg-gradient-to-b from-black/60 via-transparent to-transparent pointer-events-none" />

      {/* Top Floating Controls */}
      <div className="absolute top-6 inset-x-0 z-30 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        {/* Left: Back & Home */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-white/20 bg-black/45 backdrop-blur-md text-xs font-semibold text-white hover:border-white hover:bg-black/70 transition active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <Link
            to="/"
            aria-label="Home"
            className="w-8 h-8 rounded-full border border-white/20 bg-black/45 backdrop-blur-md text-white hover:border-white hover:bg-black/70 flex items-center justify-center transition active:scale-95"
          >
            <Home className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Right: Share & Photo Counter */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            aria-label="Share spot"
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-white/20 bg-black/45 backdrop-blur-md text-xs font-semibold text-white hover:border-white hover:bg-black/70 transition active:scale-95 cursor-pointer"
          >
            {copiedShare ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </>
            )}
          </button>

          {totalPhotos > 1 && (
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-white/20 bg-black/45 backdrop-blur-md text-xs font-mono text-[#AAA69C]">
              <button
                type="button"
                onClick={handlePrevPhoto}
                aria-label="Previous photo"
                className="hover:text-white p-0.5 transition"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] px-1 text-white">
                {activePhotoIndex + 1} / {totalPhotos}
              </span>
              <button
                type="button"
                onClick={handleNextPhoto}
                aria-label="Next photo"
                className="hover:text-white p-0.5 transition"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Content Overlay */}
      <div className="absolute bottom-8 inset-x-0 z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
        {/* Title & Verification Status */}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-tight text-border-letters font-display max-w-4xl">
            {place?.name}
          </h1>
          {Boolean(place?.is_verified) ? (
            <VerifiedBadge size="lg" />
          ) : place?.verification_status === 'pending' || place?.is_claim_pending ? (
            <span className="px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-xs font-semibold flex items-center gap-1.5 shadow-sm">
              <Clock className="w-3.5 h-3.5 animate-pulse" />
              <span>Verification Pending</span>
            </span>
          ) : onOpenClaimModal ? (
            <button
              type="button"
              onClick={onOpenClaimModal}
              className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#F5F2EA] border border-white/20 text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 cursor-pointer backdrop-blur-md shadow-sm"
              title="Claim official ownership of this listing"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
              <span>Claim Spot</span>
            </button>
          ) : null}
        </div>

        {/* Status & Location line */}
        <div className="flex items-center gap-3 text-xs sm:text-sm font-medium">
          {operatingStatus.tone === 'open' && (
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold text-xs">
              Open Now
            </span>
          )}
          {operatingStatus.tone === 'closed' && (
            <span className="px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30 font-semibold text-xs">
              {operatingStatus.label}
            </span>
          )}
          {operatingStatus.tone === 'neutral' && (
            <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[#AAA69C] border border-white/15 font-semibold text-xs">
              {operatingStatus.label}
            </span>
          )}
          <span className="text-[#AAA69C]">{neighborhood}</span>
        </div>

        {/* Action Dock (Directions, Call, WhatsApp, Save Spot) */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={handleDirections}
            className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-black text-xs font-bold hover:bg-[#F5F2EA] active:scale-95 transition shadow-lg cursor-pointer"
          >
            <Navigation className="w-3.5 h-3.5 fill-black" />
            <span>Directions</span>
          </button>

          {place?.phone && (
            <a
              href={`tel:${place.phone}`}
              className="flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/25 bg-black/45 backdrop-blur-md text-white text-xs font-semibold hover:border-white hover:bg-black/70 active:scale-95 transition"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Call {place.phone}</span>
            </a>
          )}

          {place?.phone && (
            <button
              type="button"
              onClick={handleWhatsApp}
              className="flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/25 bg-black/45 backdrop-blur-md text-white text-xs font-semibold hover:border-white hover:bg-black/70 active:scale-95 transition cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
              <span>WhatsApp</span>
            </button>
          )}

          <div className="inline-flex">
            <BookmarkButton
              placeId={place?.id}
              initialBookmarked={Boolean(place?.is_bookmarked)}
              className="px-4 py-2.5 !w-auto !rounded-full text-xs font-semibold flex items-center gap-2"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default PlaceHero;

