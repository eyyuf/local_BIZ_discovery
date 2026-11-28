#!/usr/bin/env python3
"""
Senior Google Maps Deep Scraper for Local Business Discovery Platform
- Forces English locale (?hl=en&gl=et) so Ethiopian IP doesn't switch UI to Amharic-only
- Resilient headless Playwright crawler with single-session reuse across batch queries
- Distance-aware deduplication (allows chain branches in different neighborhoods)
- Ultra-HD 1600px image resolution upgrade
- Full operating hours extraction (expanded table + aria-label fallback)
- Outputs exact JSON schema for Laravel's `places:import-scraped` command
"""

import argparse
import json
import math
import os
import re
import subprocess
import sys
from typing import Dict, List, Optional, Tuple
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(line_buffering=True)

try:
    from playwright.sync_api import sync_playwright, Page
except ImportError:
    print("❌ Playwright is not installed. Run: pip install playwright && python -m playwright install chromium")
    sys.exit(1)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STORAGE_DIR = os.path.join(BASE_DIR, "backend", "storage", "app")
STORAGE_JSON_PATH = os.path.join(STORAGE_DIR, "scraped_places.json")

PRESETS = {
    "bole_cafes": "cafes and coffee shops in Bole Addis Ababa",
    "kazanchis_restaurants": "restaurants in Kazanchis Addis Ababa",
    "piazza_bakeries": "bakeries and pastry in Piazza Addis Ababa",
    "sarbet_lounges": "lounges and bars in Sarbet Addis Ababa",
    "bishoftu_resorts": "resorts and hotels in Bishoftu Debre Zeyit",
    "hawassa_hotels": "hotels and resorts in Hawassa Lake",
    "cmc_dining": "restaurants and cafes in CMC Addis Ababa",
}

EXCLUDED_CATEGORIES = {
    "bank", "atm", "hospital", "pharmacy", "clinic", "school", "university",
    "college", "church", "mosque", "gas station", "fuel", "auto repair",
    "car wash", "government office", "police", "post office", "supermarket",
    "grocery store", "hardware store", "electronics store", "clothing store",
    "hair salon", "barber shop", "beauty salon", "real estate agency",
    "travel agency", "corporate office", "apartment building", "bus station",
}

FAST_FOOD_KEYWORDS = (
    "fast food", "burger", "hamburger", "pizza", "sandwich",
    "fried chicken", "takeout", "shawarma", "snack", "diner", "hot dog",
)


def force_english_url(url: str) -> str:
    """Appends hl=en&gl=et to Google Maps URLs to ensure consistent English extraction."""
    parsed = urlparse(url)
    qs = parse_qs(parsed.query)
    qs["hl"] = ["en"]
    qs["gl"] = ["et"]
    new_query = urlencode(qs, doseq=True)
    return urlunparse(parsed._replace(query=new_query))


def load_existing_places(file_path: str) -> Tuple[List[dict], List[Tuple[str, float, float]]]:
    """Loads existing places as (raw_list, [(normalized_title, lat, lng), ...]) for deduplication."""
    if not os.path.exists(file_path):
        return [], []

    try:
        with open(file_path, "r", encoding="utf-8") as f:
            data = json.load(f)
            if not isinstance(data, list):
                return [], []

            known = []
            for item in data:
                title = (item.get("title") or "").strip().lower()
                loc = item.get("location") or {}
                lat, lng = loc.get("lat"), loc.get("lng")
                if title and lat is not None and lng is not None:
                    known.append((title, float(lat), float(lng)))

            return data, known
    except Exception as e:
        print(f"⚠️ Warning: Could not read existing file: {e}")
        return [], []


def is_duplicate(title: str, lat: float, lng: float, known: List[Tuple[str, float, float]]) -> bool:
    """Checks if a place with the same name exists within ~150 meters."""
    norm_title = title.strip().lower()
    for k_title, k_lat, k_lng in known:
        if k_title == norm_title and abs(k_lat - lat) < 0.0015 and abs(k_lng - lng) < 0.0015:
            return True
    return False


def extract_coordinates_from_url(url: str) -> Tuple[Optional[float], Optional[float]]:
    """Extracts latitude and longitude from Google Maps URL format."""
    match3d = re.search(r'!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)', url)
    if match3d:
        return float(match3d.group(1)), float(match3d.group(2))

    match = re.search(r'@(-?\d+\.\d+),(-?\d+\.\d+)', url)
    if match:
        return float(match.group(1)), float(match.group(2))

    return None, None


def upgrade_photo_resolution(url: str) -> str:
    """Upgrades thumbnail Google user content photos to 1600px ultra-HD."""
    if not url:
        return ""
    if "googleusercontent.com" in url or "ggpht.com" in url:
        return re.sub(r'=(w\d+.*|s\d+.*)$', '=w1600-k-no', url)
    return url


def extract_opening_hours(page: Page) -> List[dict]:
    """Extracts opening hours from Google Maps panel using table rows and aria-label fallbacks."""
    opening_hours = []
    seen_days = set()

    try:
        # Click the collapsed hours header if present so all 7 days render
        expander = page.locator('div[aria-expanded="false"][jsaction*="openhours"]').first
        if expander.count() > 0:
            try:
                expander.click(timeout=1500)
                page.wait_for_timeout(250)
            except Exception:
                pass

        # Strategy 1: Parse visible table rows
        tables = page.locator("table").all()
        for table in tables:
            rows = table.locator("tr").all()
            for row in rows:
                tds = row.locator("td").all()
                if len(tds) >= 2:
                    day_str = tds[0].inner_text().strip()
                    hours_str = tds[1].inner_text().strip()
                    if day_str and hours_str and day_str.lower() not in seen_days:
                        if any(d in day_str.lower() for d in ("mon", "tue", "wed", "thu", "fri", "sat", "sun")):
                            seen_days.add(day_str.lower())
                            opening_hours.append({"day": day_str, "hours": hours_str})

        # Strategy 2: Parse aria-label from Copy open hours button (contains full schedule string)
        if len(opening_hours) <= 1:
            copy_btn = page.locator('[aria-label*="Copy open hours"]').first
            if copy_btn.count() > 0:
                aria = copy_btn.get_attribute("aria-label") or ""
                # Format: "Saturday, 6:30 AM to 8:30 PM; Sunday, 7 AM to 8 PM, Copy open hours"
                cleaned = re.sub(r',?\s*Copy open hours$', '', aria, flags=re.IGNORECASE)
                for chunk in cleaned.split(";"):
                    parts = [p.strip() for p in chunk.split(",", 1)]
                    if len(parts) == 2 and parts[0] and parts[1]:
                        d_key = parts[0].lower()
                        if d_key not in seen_days and any(
                            d in d_key for d in ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
                        ):
                            seen_days.add(d_key)
                            opening_hours.append({"day": parts[0], "hours": parts[1]})
    except Exception:
        pass

    return opening_hours


def is_relevant_food_place(category: str, title: str) -> bool:
    """Filters out obviously non-food/drink venues like banks, clinics, or schools."""
    cat_lower = category.strip().lower()
    if cat_lower in EXCLUDED_CATEGORIES:
        return False
    for bad in EXCLUDED_CATEGORIES:
        if cat_lower == bad or cat_lower.startswith(bad + " "):
            return False
    return True


def scrape_place_details(
    page: Page,
    place_url: str,
    neighborhood: Optional[str] = None,
    category_hint: Optional[str] = None,
) -> Optional[dict]:
    """Navigates to place URL (forced English) and extracts all deep fields."""
    try:
        en_url = force_english_url(place_url)
        page.goto(en_url, timeout=18000, wait_until="domcontentloaded")

        title_el = page.locator("h1").first
        title_el.wait_for(state="visible", timeout=7000)
        page.wait_for_timeout(300)

        title = title_el.inner_text().strip()
        if not title:
            return None

        # Extract coordinates (prefer !3d!4d exact pin coords over viewport @lat,lng)
        lat, lng = extract_coordinates_from_url(en_url)
        if lat is None or lng is None:
            lat, lng = extract_coordinates_from_url(page.url)
        if lat is None or lng is None:
            for _ in range(4):
                page.wait_for_timeout(350)
                lat, lng = extract_coordinates_from_url(page.url)
                if lat is not None and lng is not None:
                    break
        if lat is None or lng is None:
            return None

        # Validate Addis Ababa / Ethiopia bounds
        if not (3.0 <= lat <= 15.0 and 33.0 <= lng <= 48.0):
            return None

        # Category
        category = "Restaurant"
        cat_btn = page.locator('button[jsaction*="category"]').first
        if cat_btn.count() > 0:
            cat_text = cat_btn.inner_text().strip()
            if cat_text:
                category = cat_text

        if not is_relevant_food_place(category, title):
            return None

        categories = [category]
        if category_hint == "fast-food":
            cat_title_lower = f"{category} {title}".lower()
            if any(k in cat_title_lower for k in FAST_FOOD_KEYWORDS) and "fast food" not in cat_title_lower:
                categories.append("Fast food")
        elif category_hint == "cafes":
            if "cafe" not in category.lower() and "coffee" not in category.lower():
                if any(k in title.lower() for k in ("cafe", "coffee", "buna", "roast", "tea", "bakery")):
                    categories.append("Cafe")

        # Rating & Reviews
        rating = 0.0
        reviews_count = 0
        rating_el = page.locator('div[jsaction*="pane.rating"] span[aria-hidden="true"]').first
        if rating_el.count() > 0:
            try:
                rating = float(rating_el.inner_text().strip().replace(",", "."))
            except ValueError:
                pass

        reviews_el = page.locator('button[jsaction*="pane.rating"] span:has-text("(")').first
        if reviews_el.count() > 0:
            raw_rev = (
                reviews_el.inner_text()
                .strip()
                .replace("(", "")
                .replace(")", "")
                .replace(",", "")
                .replace(" ", "")
            )
            if raw_rev.isdigit():
                reviews_count = int(raw_rev)

        # Address
        address = ""
        addr_btn = page.locator('button[data-item-id="address"]').first
        if addr_btn.count() > 0:
            address = addr_btn.inner_text().strip()

        # Enrich address with neighborhood if Google only gave a Plus Code or generic city
        if neighborhood:
            if not address:
                address = f"{neighborhood}, Addis Ababa, Ethiopia"
            elif neighborhood.lower() not in address.lower():
                address = f"{address} ({neighborhood})"

        # Phone
        phone = ""
        phone_btn = page.locator('button[data-item-id*="phone"]').first
        if phone_btn.count() > 0:
            phone = phone_btn.inner_text().strip()

        # Website
        website = ""
        web_btn = page.locator('a[data-item-id="authority"]').first
        if web_btn.count() > 0:
            website = web_btn.get_attribute("href") or ""

        # High-Res Photo
        image_url = ""
        hero_btn = page.locator('button[jsaction*="heroHeaderImage"]').first
        if hero_btn.count() > 0:
            img = hero_btn.locator("img").first
            if img.count() > 0:
                raw_src = img.get_attribute("src") or ""
                if not raw_src.startswith("data:image") and "streetviewpixels" not in raw_src:
                    image_url = upgrade_photo_resolution(raw_src)

        # Opening Hours
        opening_hours = extract_opening_hours(page)

        return {
            "title": title,
            "subTitle": title,
            "categoryName": category,
            "categories": categories,
            "address": address or "Addis Ababa, Ethiopia",
            "neighborhood": neighborhood or "Addis Ababa",
            "city": "Addis Ababa",
            "countryCode": "ET",
            "phone": phone,
            "website": website,
            "location": {"lat": lat, "lng": lng},
            "totalScore": rating,
            "reviewsCount": reviews_count,
            "imageUrl": image_url,
            "openingHours": opening_hours,
            "permanentlyClosed": False,
        }

    except Exception:
        return None


def dist_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Haversine distance in kilometers."""
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    )
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def collect_place_links_for_query(
    page: Page,
    query: str,
    target_links: int,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    zoom: float = 15.5,
) -> List[str]:
    """Searches Google Maps (GPS-pinned if lat/lng provided) and scrolls feed to collect ordered links."""
    encoded_q = query.replace(" ", "+")
    if lat is not None and lng is not None:
        raw_url = f"https://www.google.com/maps/search/{encoded_q}/@{lat},{lng},{zoom}z"
    else:
        raw_url = f"https://www.google.com/maps/search/{encoded_q}"
    search_url = force_english_url(raw_url)
    page.goto(search_url, timeout=25000, wait_until="domcontentloaded")
    page.wait_for_timeout(1800)

    # Handle consent dialog if present
    try:
        consent_btn = page.locator('button:has-text("Accept all"), button:has-text("I agree")').first
        if consent_btn.count() > 0:
            consent_btn.click()
            page.wait_for_timeout(800)
    except Exception:
        pass

    # If Google redirected directly to a single place page
    if "/maps/place/" in page.url and page.locator('div[role="feed"]').count() == 0:
        return [page.url]

    feed = page.locator('div[role="feed"]').first
    try:
        feed.wait_for(state="attached", timeout=6000)
    except Exception:
        return []

    ordered_urls = []
    seen = set()
    max_scrolls = max(5, (target_links // 4) + 3)
    stagnant_rounds = 0

    for _ in range(max_scrolls):
        prev_count = len(ordered_urls)
        cards = page.locator('div[role="feed"] a[href*="/maps/place/"]').all()
        for card in cards:
            href = card.get_attribute("href")
            if href and "/maps/place/" in href:
                # Strip unstable query params to deduplicate links cleanly
                base_href = href.split("?")[0]
                if base_href not in seen:
                    seen.add(base_href)
                    ordered_urls.append(href)

        if len(ordered_urls) >= target_links:
            break

        # Stop early if end of list message appears
        end_marker = page.locator('span:has-text("reached the end of the list")').first
        if end_marker.count() > 0:
            break

        if len(ordered_urls) == prev_count:
            stagnant_rounds += 1
            if stagnant_rounds >= 2:
                break
        else:
            stagnant_rounds = 0

        try:
            feed.evaluate("el => el.scrollBy(0, 1400)")
            page.wait_for_timeout(1000)
        except Exception:
            break

    return ordered_urls


def run_batch_scraper(
    jobs: List[dict],
    limit_per_job: int = 12,
    auto_import: bool = False,
    archive_file: str = STORAGE_JSON_PATH,
    batch_file: Optional[str] = None,
):
    """
    Executes one or multiple search jobs inside a single Playwright browser session.
    Each job is a dict: {"query": "...", "neighborhood": "...", "category_hint": "..."}
    """
    print("=" * 64)
    print("🚀 SENIOR GOOGLE MAPS DEEP SCRAPER (BATCH ENGINE)")
    print(f"📋 Jobs queued: {len(jobs)} | Max new places per job: {limit_per_job}")
    print("=" * 64)

    existing_data, known = load_existing_places(archive_file)
    print(f"📦 Loaded {len(existing_data)} existing places into memory for deduplication.")

    all_new_places = []
    visited_urls = set()

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=[
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-dev-shm-usage",
                "--disable-blink-features=AutomationControlled",
            ],
        )
        context = browser.new_context(
            viewport={"width": 1440, "height": 900},
            locale="en-US",
            extra_http_headers={"Accept-Language": "en-US,en;q=0.9"},
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
            ),
        )
        page = context.new_page()

        for job_idx, job in enumerate(jobs, start=1):
            query = job["query"]
            neighborhood = job.get("neighborhood")
            category_hint = job.get("category_hint")
            center_lat = job.get("lat")
            center_lng = job.get("lng")
            zoom = job.get("zoom", 15.5)
            max_dist = job.get("max_distance_km")

            print(f"\n🌐 [{job_idx}/{len(jobs)}] Searching: '{query}' (Area: {neighborhood or 'General'})")
            links = collect_place_links_for_query(
                page, query, target_links=limit_per_job * 2, lat=center_lat, lng=center_lng, zoom=zoom
            )
            print(f"   🔍 Discovered {len(links)} place links. Extracting details...")

            job_added = 0
            for link in links:
                if job_added >= limit_per_job:
                    break

                base_link = link.split("?")[0]
                if base_link in visited_urls:
                    continue

                # Fast coordinate pre-filter straight from Google Maps href (!3d...!4d...)
                if max_dist and center_lat is not None and center_lng is not None:
                    link_lat, link_lng = extract_coordinates_from_url(link)
                    if link_lat is not None and link_lng is not None:
                        if dist_km(center_lat, center_lng, link_lat, link_lng) > max_dist:
                            continue

                visited_urls.add(base_link)

                details = scrape_place_details(
                    page,
                    link,
                    neighborhood=neighborhood,
                    category_hint=category_hint,
                )
                if not details:
                    continue

                lat = details["location"]["lat"]
                lng = details["location"]["lng"]
                if max_dist and center_lat is not None and center_lng is not None:
                    if dist_km(center_lat, center_lng, lat, lng) > max_dist:
                        print(f"   📍 Out of neighborhood range skipped: {details['title']}")
                        continue

                if is_duplicate(details["title"], lat, lng, known):
                    print(f"   ⏭️ Duplicate skipped: {details['title']}")
                    continue

                known.append((details["title"].strip().lower(), lat, lng))
                all_new_places.append(details)
                job_added += 1

                photo_tag = "📸" if details.get("imageUrl") else "no-img"
                hours_tag = f"⏰{len(details.get('openingHours', []))}d"
                print(
                    f"   ✅ [{job_added}/{limit_per_job}] {details['title']} "
                    f"| {details['categoryName']} | {photo_tag} | {hours_tag}"
                )

            # Incremental checkpoint after each job so progress is never lost
            if batch_file and all_new_places:
                os.makedirs(os.path.dirname(batch_file), exist_ok=True)
                with open(batch_file, "w", encoding="utf-8") as f:
                    json.dump(all_new_places, f, indent=2, ensure_ascii=False)

        browser.close()

    print("\n" + "=" * 64)
    print(f"📊 SUMMARY: Scraped {len(all_new_places)} brand new unique places!")
    print("=" * 64)

    if not all_new_places:
        print("ℹ️ No new unique places found (all discovered places were already in archive).")
        return

    # Save dedicated batch file if specified (so Laravel imports ONLY new rows cleanly)
    import_target = archive_file
    if batch_file:
        os.makedirs(os.path.dirname(batch_file), exist_ok=True)
        with open(batch_file, "w", encoding="utf-8") as f:
            json.dump(all_new_places, f, indent=2, ensure_ascii=False)
        print(f"📦 Batch JSON saved at: {batch_file} ({len(all_new_places)} new places)")
        import_target = batch_file

    # Always append new places to master archive JSON
    combined = existing_data + all_new_places
    os.makedirs(os.path.dirname(archive_file), exist_ok=True)
    with open(archive_file, "w", encoding="utf-8") as f:
        json.dump(combined, f, indent=2, ensure_ascii=False)
    print(f"💾 Master archive updated: {archive_file} (Total: {len(combined)} places)")

    if auto_import:
        backend_dir = os.path.join(BASE_DIR, "backend")
        print(f"\n⚡ Running Laravel Artisan Importer on {os.path.basename(import_target)}...")
        cmd = ["php", "artisan", "places:import-scraped", import_target]
        res = subprocess.run(cmd, cwd=backend_dir)
        if res.returncode == 0:
            print("🎉 Laravel successfully imported all new places into PostgreSQL!")
        else:
            print("⚠️ Laravel import finished with non-zero exit code.")


def main():
    parser = argparse.ArgumentParser(
        description="Senior Google Maps Deep Scraper for Local Business Discovery Platform"
    )
    parser.add_argument("--query", "-q", type=str, help="Search query (e.g. 'cafes in Bole Addis Ababa')")
    parser.add_argument("--preset", "-p", choices=list(PRESETS.keys()), help="Predefined search preset")
    parser.add_argument("--batch-file", type=str, help="Path to JSON file containing a list of job dicts")
    parser.add_argument("--neighborhood", type=str, help="Optional neighborhood name for --query")
    parser.add_argument("--limit", "-l", type=int, default=15, help="Max new unique places per query")
    parser.add_argument("--import-now", action="store_true", help="Run `php artisan places:import-scraped` after scrape")
    parser.add_argument("--output", "-o", type=str, default=STORAGE_JSON_PATH, help="Master archive JSON file path")
    parser.add_argument("--batch-out", type=str, help="Write only newly scraped items to this batch JSON file")

    args = parser.parse_args()

    jobs = []
    if args.batch_file:
        with open(args.batch_file, "r", encoding="utf-8") as f:
            jobs = json.load(f)
    elif args.preset:
        jobs = [{"query": PRESETS[args.preset]}]
    elif args.query:
        jobs = [{"query": args.query, "neighborhood": args.neighborhood}]

    if not jobs:
        print("💡 No query specified. Choose a preset or pass --query:")
        for k, v in PRESETS.items():
            print(f"   --preset {k:<22} -> '{v}'")
        print("\nExample: python scripts/scrape_places.py --preset bole_cafes --limit 10 --import-now")
        sys.exit(0)

    run_batch_scraper(
        jobs=jobs,
        limit_per_job=args.limit,
        auto_import=args.import_now,
        archive_file=args.output,
        batch_file=args.batch_out,
    )


if __name__ == "__main__":
    main()
