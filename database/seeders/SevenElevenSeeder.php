<?php

namespace Database\Seeders;

use App\Models\Food;
use Illuminate\Database\Seeder;

/**
 * 7-Eleven Malaysia foods with published nutrition values, per 116 g piece. 7-Eleven's own site gives none, so these come
 * from Open Food Facts (barcodes 9555577401145, 9555577401190 and 9555577401206, read on 29 December 2026).
 * Safe to run again: foods that already exist are left as they are.
 */
class SevenElevenSeeder extends Seeder
{
    public function run(): void
    {
        $foods = [
            ['Onigiri Tuna Mayo', 179, 4.2, 33.8, 3.0],
            ['Onigiri Chicken Teriyaki', 175, 6.4, 34.0, 1.5],
            ['Onigiri Salmon Teriyaki', 188, 5.8, 32.6, 3.7],
        ];

        foreach ($foods as [$name, $calories, $protein, $carbs, $fat]) {
            Food::firstOrCreate(['name' => $name, 'brand' => '7-Eleven'], [
                'source' => 'off', 'unit' => 'g', 'basis_amount' => 116, 'serving_size' => 116, 'package_size' => 116,
                'calories' => $calories, 'protein' => $protein, 'carbs' => $carbs, 'fat' => $fat,
            ]);
        }
    }
}
