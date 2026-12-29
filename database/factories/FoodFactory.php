<?php

namespace Database\Factories;

use App\Models\Food;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Food> */
class FoodFactory extends Factory
{
    public function definition(): array
    {
        return [
            'name' => 'Oat biscuits', 'brand' => 'Test', 'source' => 'manual', 'unit' => 'g', 'basis_amount' => 100,
            'calories' => 400, 'protein' => 10, 'carbs' => 60, 'fat' => 12, 'serving_size' => 30,
        ];
    }
}
