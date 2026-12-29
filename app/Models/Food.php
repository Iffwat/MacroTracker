<?php

namespace App\Models;

use Database\Factories\FoodFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['name', 'brand', 'source', 'unit', 'basis_amount', 'calories', 'protein', 'carbs', 'fat', 'serving_size', 'price', 'package_size'])]
class Food extends Model
{
    /** @use HasFactory<FoodFactory> */
    use HasFactory;

    public const MACROS = ['calories', 'protein', 'carbs', 'fat'];

    public const SOURCES = [
        'manual' => 'Typed in',
        'label' => 'Label photo',
        'usda' => 'USDA',
        'off' => 'Open Food Facts',
    ];

    protected $table = 'foods';

    protected $attributes = ['source' => 'manual', 'unit' => 'g', 'basis_amount' => 100];

    protected function casts(): array
    {
        return array_fill_keys(['basis_amount', 'serving_size', 'price', 'package_size', ...self::MACROS], 'float');
    }

    public function entries(): HasMany
    {
        return $this->hasMany(Entry::class);
    }

    /** Estimated cost of an amount, or null when the price or packet size is unknown. */
    public function costFor(float $amount): ?float
    {
        return $this->price === null || ! $this->package_size
            ? null
            : round($this->price * $amount / $this->package_size, 2);
    }

    /** @return array<string, float> */
    public function macrosFor(float $amount): array
    {
        return collect(self::MACROS)
            ->mapWithKeys(fn (string $macro) => [$macro => round($this->$macro * $amount / $this->basis_amount, 2)])
            ->all();
    }
}
