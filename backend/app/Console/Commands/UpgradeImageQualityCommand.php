<?php

namespace App\Console\Commands;

use App\Modules\Place\Models\PlaceImage;
use Illuminate\Console\Command;

class UpgradeImageQualityCommand extends Command
{
    protected $signature = 'places:upgrade-images {--resolution=1600 : Desired image width (e.g. 1600 or 1920)}';

    protected $description = 'Upgrade all Google Places photo URLs from low-res 408px thumbnails to ultra-HD 1600px/1920px master photos';

    public function handle(): int
    {
        $res = (int) $this->option('resolution');
        if ($res <= 0) {
            $res = 1600;
        }

        $this->info("Scanning place images for low-resolution Google Photos URLs...");

        $images = PlaceImage::where('image_path', 'like', '%googleusercontent.com%')
            ->orWhere('image_path', 'like', '%ggpht.com%')
            ->get();

        $count = $images->count();
        $this->info("Found {$count} Google photo records. Upgrading to {$res}px high-definition master URLs...");

        $bar = $this->output->createProgressBar($count);
        $bar->start();

        $upgraded = 0;
        foreach ($images as $img) {
            $original = $img->image_path;

            // Pattern matches =w408-h306-k-no, =w426-h240, =s400, etc.
            $hdUrl = preg_replace('/=(w\d+.*|s\d+.*)$/', "=w{$res}-k-no", $original);

            if ($hdUrl !== $original) {
                $img->update(['image_path' => $hdUrl]);
                $upgraded++;
            }

            $bar->advance();
        }

        $bar->finish();
        $this->newLine(2);
        $this->info("✓ Successfully upgraded {$upgraded} / {$count} images to {$res}px Ultra-HD resolution!");

        return Command::SUCCESS;
    }
}
