<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['food_id', 'food_name', 'eaten_on', 'meal', 'amount', 'unit', 'calories', 'protein', 'carbs', 'fat', 'cost'])]
class Entry extends Model
{
    public const MEALS = ['breakfast' => 'Breakfast', 'lunch' => 'Lunch', 'dinner' => 'Dinner', 'snack' => 'Snacks'];

    protected function casts(): array
    {
        return array_fill_keys(['amount', 'cost', ...Food::MACROS], 'float');
    }

    public function food(): BelongsTo
    {
        return $this->belongsTo(Food::class);
    }

    public static function mealForNow(): string
    {
        return match (true) {
            now()->hour < 4 => 'snack',
            now()->hour < 11 => 'breakfast',
            now()->hour < 16 => 'lunch',
            now()->hour < 18 => 'snack',
            now()->hour < 22 => 'dinner',
            default => 'snack',
        };
    }
}
