<?php

namespace App\Services;

use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * Looks foods up online: USDA FoodData Central (cooked dishes) first, then Open Food Facts (packaged foods).
 */
class FoodLookup
{
    private const USDA_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search';

    private const OFF_URL = 'https://search.openfoodfacts.org/search';

    private const OFF_FIELDS = 'code,product_name,brands,serving_quantity,serving_size,nutriments';

    private const LIMIT = 10;

    private const TIMEOUT = 10;

    /**
     * @return array{results: list<array{name: string, brand: ?string, source: string, unit: string, basis_amount: int, calories: float, protein: float, carbs: float, fat: float, serving_size: ?float}>, unavailable: list<string>}
     */
    public function search(string $query): array
    {
        $query = $this->normalise($query);

        if ($query === '') {
            return ['results' => [], 'unavailable' => []];
        }

        $cacheKey = 'food-lookup:'.md5($query);

        if ($cached = Cache::get($cacheKey)) {
            return $cached;
        }

        $responses = $this->fetch($query);
        $usda = $this->items($responses['usda'] ?? null, 'foods');
        $off = $this->items($responses['off'] ?? null, 'hits');

        $found = [
            'results' => [
                ...$this->tidy($usda, $this->fromUsda(...)),
                ...$this->tidy($off, $this->fromOpenFoodFacts(...)),
            ],
            'unavailable' => array_keys(array_filter([
                'USDA FoodData Central' => $usda === null,
                'Open Food Facts' => $off === null,
            ])),
        ];

        if ($found['unavailable'] === []) {
            Cache::put($cacheKey, $found, now()->addDays(7));
        }

        return $found;
    }

    /** Lower-cases the query and drops characters that both search engines treat as operators. */
    private function normalise(string $query): string
    {
        return Str::squish(preg_replace('/[^\pL\pM\pN\'&%.,]+/u', ' ', Str::lower($query)) ?? '');
    }

    /** The USDA key travels in a header, so it can never show up in a URL or a connection error. */
    private function fetch(string $query): array
    {
        return Http::pool(fn (Pool $pool) => [
            $pool->as('usda')->timeout(self::TIMEOUT)->acceptJson()
                ->withHeaders(['X-Api-Key' => config('services.usda.key')])
                ->post(self::USDA_URL, [
                    'query' => $query,
                    'pageSize' => self::LIMIT,
                    'requireAllWords' => true,
                    'dataType' => ['Survey (FNDDS)', 'SR Legacy'],
                ]),
            $pool->as('off')->timeout(self::TIMEOUT)->acceptJson()
                ->withUserAgent('MacroTracker/1.0')
                ->get(self::OFF_URL, ['q' => $query, 'page_size' => 20, 'fields' => self::OFF_FIELDS]),
        ]);
    }

    /** The list under $key, or null when the source failed. */
    private function items(mixed $response, string $key): ?array
    {
        $items = $response instanceof Response && $response->successful() ? $response->json($key) : null;

        return is_array($items) ? $items : null;
    }

    private function tidy(?array $items, callable $map): array
    {
        return collect($items)->map($map)->filter()->unique(fn (array $food) => serialize($food))->take(self::LIMIT)->values()->all();
    }

    private function fromUsda(array $food): ?array
    {
        $nutrients = array_column($food['foodNutrients'] ?? [], 'value', 'nutrientId');

        return $this->food('usda', $food['description'] ?? null, [
            'calories' => $nutrients[1008] ?? null,
            'protein' => $nutrients[1003] ?? null,
            'carbs' => $nutrients[1005] ?? null,
            'fat' => $nutrients[1004] ?? null,
        ]);
    }

    private function fromOpenFoodFacts(array $product): ?array
    {
        $nutriments = $product['nutriments'] ?? [];
        $serving = $product['serving_quantity'] ?? null;

        return $this->food('off', $product['product_name'] ?? null, [
            'calories' => $nutriments['energy-kcal_100g'] ?? null,
            'protein' => $nutriments['proteins_100g'] ?? null,
            'carbs' => $nutriments['carbohydrates_100g'] ?? null,
            'fat' => $nutriments['fat_100g'] ?? null,
        ],
            brand: $this->brand($product['brands'] ?? null),
            unit: preg_match('/\d\s*ml\b/i', $product['serving_size'] ?? '') ? 'ml' : 'g',
            servingSize: is_numeric($serving) && $serving > 0 ? round((float) $serving, 1) : null,
        );
    }

    /** Null when the name or any macro is missing: incomplete foods are skipped, never guessed. */
    private function food(string $source, mixed $name, array $macros, ?string $brand = null, string $unit = 'g', ?float $servingSize = null): ?array
    {
        $name = Str::squish(is_string($name) ? $name : '');

        if ($name === '' || array_filter($macros, is_numeric(...)) !== $macros) {
            return null;
        }

        return [
            'name' => $name,
            'brand' => $brand,
            'source' => $source,
            'unit' => $unit,
            'basis_amount' => 100,
            ...array_map(fn ($value) => round((float) $value, 1), $macros),
            'serving_size' => $servingSize,
        ];
    }

    /** Turns ["xx:kampur-garden"] into "Kampur Garden"; names that already have capitals are kept as they are. */
    private function brand(mixed $brands): ?string
    {
        $brand = Str::squish(preg_replace('/^[a-z]{2}:/', '', (string) collect($brands)->first()));

        if ($brand === Str::lower($brand)) {
            $brand = Str::title(str_replace('-', ' ', $brand));
        }

        return $brand === '' ? null : $brand;
    }
}
