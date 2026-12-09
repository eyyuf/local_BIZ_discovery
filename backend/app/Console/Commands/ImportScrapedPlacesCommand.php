<?php

namespace App\Console\Commands;

use App\Modules\Discovery\Models\Category;
use App\Modules\Identity\Models\User;
use App\Modules\Place\Models\OperatingHour;
use App\Modules\Place\Models\Place;
use App\Modules\Place\Models\PlaceImage;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ImportScrapedPlacesCommand extends Command
{
    protected $signature = 'places:import-scraped {file? : Path to scraped JSON file}';

    protected $description = 'Import scraped Addis Ababa places from Apify / Google Maps JSON export into places database';

    public function handle(): int
    {
        $defaultPath = file_exists(database_path('data/scraped_places.json'))
            ? database_path('data/scraped_places.json')
            : storage_path('app/scraped_places.json');

        $filePath = $this->argument('file') ?: $defaultPath;

        if (!file_exists($filePath)) {
            $this->error("File not found at: {$filePath}");
            return Command::FAILURE;
        }

        $this->info("Loading scraped data from: {$filePath}");
        $content = file_get_contents($filePath);
        $items = json_decode($content, true);

        if (!is_array($items) || empty($items)) {
            $this->error('Invalid or empty JSON data in file.');
            return Command::FAILURE;
        }

        $this->info("Found " . count($items) . " places in JSON. Setting up categories...");
        $categories = $this->setupCategories();

        // Ensure system curator user exists as placeholder owner for unclaimed scraped places
        $systemUser = User::firstOrCreate(
            ['email' => 'curator@maed.et'],
            [
                'name'              => "Ma'ed Directory Curator",
                'password'          => bcrypt(Str::random(32)),
                'role'              => 'admin',
                'email_verified_at' => now(),
            ]
        );

        // Preload existing places into memory to eliminate N+1 lookups on remote databases
        $existingPlaces = Place::all(['id', 'slug', 'name', 'latitude', 'longitude']);
        $existingBySlug = [];
        $existingByName = [];
        foreach ($existingPlaces as $place) {
            $existingBySlug[$place->slug] = $place;
            $existingByName[$place->name][] = $place;
        }

        $now = now()->toDateTimeString();
        $imported = 0;
        $updated = 0;
        $skipped = 0;

        $placeRowsBySlug = [];
        $metaBySlug = [];

        foreach ($items as $item) {
            if (!empty($item['permanentlyClosed'])) {
                $skipped++;
                continue;
            }

            $lat = isset($item['location']['lat']) ? (float)$item['location']['lat'] : null;
            $lng = isset($item['location']['lng']) ? (float)$item['location']['lng'] : null;

            if ($lat === null || $lng === null || $lat < 3.0 || $lat > 15.0 || $lng < 33.0 || $lng > 48.0) {
                $skipped++;
                continue;
            }

            $title = trim($item['title'] ?? '');
            if (empty($title)) {
                $skipped++;
                continue;
            }

            $categoryKey = $this->resolveCategoryKey($item);
            $targetCategory = $categories[$categoryKey] ?? $categories['restaurants'];

            $baseSlug = Str::slug($title) ?: 'spot';
            $slugHash = substr(md5($title . $lat . $lng), 0, 6);
            $slug = Str::limit($baseSlug, 50, '') . '-' . $slugHash;

            $address = trim($item['address'] ?? '');
            if (empty($address)) {
                $street = trim($item['street'] ?? '');
                $address = $street ? "{$street}, Addis Ababa, Ethiopia" : 'Addis Ababa, Ethiopia';
            }

            $phone = !empty($item['phone']) ? Str::limit(trim($item['phone']), 250, '') : null;
            $website = !empty($item['website']) && filter_var($item['website'], FILTER_VALIDATE_URL)
                ? Str::limit($item['website'], 250, '')
                : null;

            $desc = $item['ownerDescription'] ?? $item['subTitle'] ?? null;
            if (empty($desc)) {
                $neighborhood = $item['neighborhood'] ?? 'Addis Ababa';
                $score = !empty($item['totalScore']) ? $item['totalScore'] . '★' : 'Authentic';
                $desc = "{$title} is a popular spot located in {$neighborhood}, Addis Ababa. Rated {$score} by local diners.";
            }

            $matched = $this->matchExistingPlace($slug, $title, $lat, $lng, $existingBySlug, $existingByName);
            $targetSlug = $matched ? $matched->slug : $slug;

            if (!isset($placeRowsBySlug[$targetSlug])) {
                if ($matched) {
                    $updated++;
                } else {
                    $imported++;
                }
            }

            $placeRowsBySlug[$targetSlug] = [
                'slug'                => $targetSlug,
                'user_id'             => $systemUser->id,
                'name'                => Str::limit($title, 250, ''),
                'description'         => $desc,
                'address'             => Str::limit($address, 250, ''),
                'latitude'            => $lat,
                'longitude'           => $lng,
                'phone'               => $phone,
                'website'             => $website,
                'is_active'           => true,
                'is_verified'         => false,
                'verification_status' => 'unverified',
                'created_at'          => $now,
                'updated_at'          => $now,
            ];

            $imageUrl = $item['imageUrl'] ?? null;
            if (!empty($imageUrl) && filter_var($imageUrl, FILTER_VALIDATE_URL)) {
                if (str_contains($imageUrl, 'googleusercontent.com') || str_contains($imageUrl, 'ggpht.com')) {
                    $imageUrl = preg_replace('/=(w\d+.*|s\d+.*)$/', '=w1600-k-no', $imageUrl);
                }
            } else {
                $imageUrl = null;
            }

            $metaBySlug[$targetSlug] = [
                'category_id' => $targetCategory->id,
                'image_url'   => $imageUrl,
                'hours'       => !empty($item['openingHours']) && is_array($item['openingHours'])
                    ? $item['openingHours']
                    : [],
            ];
        }

        $placeRows = array_values($placeRowsBySlug);
        $this->info('Upserting ' . count($placeRows) . ' places in batches...');

        foreach (array_chunk($placeRows, 300) as $chunk) {
            Place::upsert(
                $chunk,
                ['slug'],
                ['name', 'description', 'address', 'latitude', 'longitude', 'phone', 'website', 'is_active', 'updated_at']
            );
        }

        // Populate PostGIS spatial geography points cleanly in bulk
        $slugs = array_keys($placeRowsBySlug);
        foreach (array_chunk($slugs, 500) as $slugChunk) {
            $placeholders = implode(',', array_fill(0, count($slugChunk), '?'));
            DB::statement(
                "UPDATE places SET location = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography "
                . "WHERE slug IN ({$placeholders}) AND latitude IS NOT NULL AND longitude IS NOT NULL",
                $slugChunk
            );
        }

        // Resolve place IDs for child table associations
        $idBySlug = [];
        foreach (array_chunk($slugs, 500) as $slugChunk) {
            $pairs = Place::whereIn('slug', $slugChunk)->pluck('id', 'slug')->all();
            foreach ($pairs as $s => $id) {
                $idBySlug[$s] = (int) $id;
            }
        }

        $this->syncCategories($idBySlug, $metaBySlug);
        $this->syncCoverImages($idBySlug, $metaBySlug, $now);
        $this->syncOperatingHours($idBySlug, $metaBySlug, $now);

        $this->newLine();
        $this->info("================ IMPORT SUMMARY ================");
        $this->info("✓ Newly Imported: {$imported} places");
        $this->info("✓ Updated:        {$updated} places");
        $this->info("⚠ Skipped:        {$skipped} places (closed or missing coordinates)");
        $this->info("✓ Total in DB:    " . Place::count() . " places");
        $this->info("===============================================");

        return Command::SUCCESS;
    }

    protected function matchExistingPlace(
        string $slug,
        string $title,
        float $lat,
        float $lng,
        array $existingBySlug,
        array $existingByName
    ): ?Place {
        if (isset($existingBySlug[$slug])) {
            return $existingBySlug[$slug];
        }

        foreach ($existingByName[$title] ?? [] as $candidate) {
            if ($candidate->latitude === null || $candidate->longitude === null) {
                continue;
            }
            if (
                abs((float)$candidate->latitude - $lat) <= 0.0005 &&
                abs((float)$candidate->longitude - $lng) <= 0.0005
            ) {
                return $candidate;
            }
        }

        return null;
    }

    protected function syncCategories(array $idBySlug, array $metaBySlug): void
    {
        $pivotRows = [];
        foreach ($metaBySlug as $slug => $meta) {
            if (!isset($idBySlug[$slug])) {
                continue;
            }
            $pivotRows[] = [
                'category_id' => $meta['category_id'],
                'place_id'    => $idBySlug[$slug],
            ];
        }

        foreach (array_chunk($pivotRows, 500) as $chunk) {
            DB::table('category_place')->insertOrIgnore($chunk);
        }
    }

    protected function syncCoverImages(array $idBySlug, array $metaBySlug, string $now): void
    {
        $placeIds = array_values($idBySlug);
        $existingCovers = [];
        foreach (array_chunk($placeIds, 500) as $idChunk) {
            $rows = PlaceImage::where('is_cover', true)
                ->whereIn('place_id', $idChunk)
                ->get(['id', 'place_id', 'image_path']);
            foreach ($rows as $row) {
                $existingCovers[(int)$row->place_id] = $row;
            }
        }

        $imagesToInsert = [];
        foreach ($metaBySlug as $slug => $meta) {
            if (empty($meta['image_url']) || !isset($idBySlug[$slug])) {
                continue;
            }

            $placeId = $idBySlug[$slug];
            if (isset($existingCovers[$placeId])) {
                if ($existingCovers[$placeId]->image_path !== $meta['image_url']) {
                    PlaceImage::where('id', $existingCovers[$placeId]->id)->update([
                        'image_path' => $meta['image_url'],
                        'updated_at' => $now,
                    ]);
                }
                continue;
            }

            $imagesToInsert[] = [
                'place_id'      => $placeId,
                'image_path'    => $meta['image_url'],
                'is_cover'      => true,
                'display_order' => 0,
                'created_at'    => $now,
                'updated_at'    => $now,
            ];
        }

        foreach (array_chunk($imagesToInsert, 400) as $chunk) {
            PlaceImage::insert($chunk);
        }
    }

    protected function syncOperatingHours(array $idBySlug, array $metaBySlug, string $now): void
    {
        $hoursByKey = [];
        foreach ($metaBySlug as $slug => $meta) {
            if (empty($meta['hours']) || !isset($idBySlug[$slug])) {
                continue;
            }

            $placeId = $idBySlug[$slug];
            foreach ($this->parseOpeningHoursRows($placeId, $meta['hours'], $now) as $row) {
                $hoursByKey[$placeId . ':' . $row['day_of_week']] = $row;
            }
        }

        $hourRows = array_values($hoursByKey);
        foreach (array_chunk($hourRows, 500) as $chunk) {
            OperatingHour::upsert(
                $chunk,
                ['place_id', 'day_of_week'],
                ['opens_at', 'closes_at', 'is_closed', 'updated_at']
            );
        }
    }

    protected function parseOpeningHoursRows(int $placeId, array $rawHours, string $now): array
    {
        $dayMap = [
            'sunday'    => 0,
            'monday'    => 1,
            'tuesday'   => 2,
            'wednesday' => 3,
            'thursday'  => 4,
            'friday'    => 5,
            'saturday'  => 6,
        ];

        $rows = [];
        foreach ($rawHours as $entry) {
            $dayName = strtolower(trim($entry['day'] ?? ''));
            if (!isset($dayMap[$dayName])) {
                continue;
            }

            $dayNum = $dayMap[$dayName];
            $hoursStr = trim($entry['hours'] ?? '');

            if (empty($hoursStr) || str_contains(strtolower($hoursStr), 'closed')) {
                $rows[] = [
                    'place_id'    => $placeId,
                    'day_of_week' => $dayNum,
                    'opens_at'    => null,
                    'closes_at'   => null,
                    'is_closed'   => true,
                    'created_at'  => $now,
                    'updated_at'  => $now,
                ];
                continue;
            }

            if (str_contains(strtolower($hoursStr), 'open 24 hours') || str_contains(strtolower($hoursStr), '24 hours')) {
                $rows[] = [
                    'place_id'    => $placeId,
                    'day_of_week' => $dayNum,
                    'opens_at'    => '00:00:00',
                    'closes_at'   => '23:59:59',
                    'is_closed'   => false,
                    'created_at'  => $now,
                    'updated_at'  => $now,
                ];
                continue;
            }

            $hoursStr = str_replace(["\u{202F}", "\u{00A0}"], ' ', $hoursStr);
            $parts = preg_split('/ to |–|-/i', $hoursStr);

            if (count($parts) === 2) {
                try {
                    $rows[] = [
                        'place_id'    => $placeId,
                        'day_of_week' => $dayNum,
                        'opens_at'    => Carbon::parse(trim($parts[0]))->format('H:i:s'),
                        'closes_at'   => Carbon::parse(trim($parts[1]))->format('H:i:s'),
                        'is_closed'   => false,
                        'created_at'  => $now,
                        'updated_at'  => $now,
                    ];
                } catch (\Throwable) {
                    // Ignore unparseable individual day format
                }
            }
        }

        return $rows;
    }

    /**
     * Map Google Maps categories and search terms to our internal category models.
     */
    protected function resolveCategoryKey(array $item): string
    {
        $raw = strtolower(
            ($item['categoryName'] ?? '') . ' ' .
            implode(' ', (array)($item['categories'] ?? [])) . ' ' .
            ($item['title'] ?? '')
        );

        if (str_contains($raw, 'cafe') || str_contains($raw, 'coffee') || str_contains($raw, 'espresso') || str_contains($raw, 'tea')) {
            return 'cafes';
        }

        if (str_contains($raw, 'bar') || str_contains($raw, 'lounge') || str_contains($raw, 'pub') || str_contains($raw, 'club') || str_contains($raw, 'cocktail') || str_contains($raw, 'brewery')) {
            return 'bars-nightlife';
        }

        if (str_contains($raw, 'bakery') || str_contains($raw, 'pastry') || str_contains($raw, 'cake') || str_contains($raw, 'dessert')) {
            return 'bakeries';
        }

        if (str_contains($raw, 'traditional') || str_contains($raw, 'ethiopian') || str_contains($raw, 'habesha') || str_contains($raw, 'injera') || str_contains($raw, 'cultural')) {
            return 'traditional-food';
        }

        if (str_contains($raw, 'fast food') || str_contains($raw, 'burger') || str_contains($raw, 'pizza') || str_contains($raw, 'sandwich')) {
            return 'fast-food';
        }

        if (str_contains($raw, 'juice') || str_contains($raw, 'smoothie')) {
            return 'juice-smoothies';
        }

        return 'restaurants';
    }

    /**
     * Ensure internal categories exist.
     */
    protected function setupCategories(): array
    {
        $root = Category::updateOrCreate(
            ['slug' => 'food-drink'],
            [
                'name'      => 'Food & Drink',
                'icon'      => 'utensils',
                'parent_id' => null,
                'is_active' => true,
            ]
        );

        $definitions = [
            'restaurants'       => ['name' => 'Restaurants', 'icon' => 'utensils'],
            'cafes'             => ['name' => 'Cafes & Coffee', 'icon' => 'coffee'],
            'bars-nightlife'    => ['name' => 'Bars & Lounges', 'icon' => 'wine'],
            'bakeries'          => ['name' => 'Bakeries & Pastries', 'icon' => 'croissant'],
            'traditional-food'  => ['name' => 'Traditional Ethiopian', 'icon' => 'utensils-crossed'],
            'fast-food'         => ['name' => 'Fast Food & Bites', 'icon' => 'pizza'],
            'juice-smoothies'   => ['name' => 'Juice & Smoothies', 'icon' => 'cup-soda'],
        ];

        $categories = [];
        foreach ($definitions as $slug => $def) {
            $categories[$slug] = Category::updateOrCreate(
                ['slug' => $slug],
                [
                    'name'      => $def['name'],
                    'icon'      => $def['icon'],
                    'parent_id' => $root->id,
                    'is_active' => true,
                ]
            );
        }

        return $categories;
    }
}
