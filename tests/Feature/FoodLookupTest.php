<?php

namespace Tests\Feature;

use App\Services\FoodLookup;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class FoodLookupTest extends TestCase
{
    private const USDA = 'api.nal.usda.gov/*';

    private const OFF = 'search.openfoodfacts.org/*';

    protected function setUp(): void
    {
        parent::setUp();

        Http::preventStrayRequests();
    }

    public function test_it_maps_both_sources_with_usda_first(): void
    {
        config(['services.usda.key' => 'secret-key']);
        $this->fakeSources();

        $this->assertSame([
            'results' => [
                $this->food(['name' => 'Fried rice', 'source' => 'usda', 'calories' => 174.0, 'protein' => 4.1, 'carbs' => 33.5, 'fat' => 2.3]),
                $this->food(['name' => 'Milo', 'brand' => 'Nestle', 'calories' => 433.3, 'protein' => 10.0, 'carbs' => 66.7, 'fat' => 10.0, 'serving_size' => 30.0]),
            ],
            'unavailable' => [],
        ], $this->search('milo'));

        Http::assertSent(fn (Request $request) => $request->method() === 'POST'
            && $request->hasHeader('X-Api-Key', 'secret-key')
            && ! str_contains($request->url(), 'secret-key')
            && $request['query'] === 'milo'
            && $request['requireAllWords'] === true);
        Http::assertSent(fn (Request $request) => $request->method() === 'GET'
            && $request->hasHeader('User-Agent', 'MacroTracker/1.0')
            && $request['q'] === 'milo');
    }

    public function test_it_reads_units_servings_and_brands_from_packaged_foods(): void
    {
        $this->fakeSources(foods: [], hits: [
            $this->hit(['product_name' => 'Drink', 'brands' => ['xx:kampur-garden', 'xx:other'], 'serving_size' => '1 can (250 ml)', 'serving_quantity' => '250']),
            $this->hit(['product_name' => 'Curry', 'brands' => ["xx:What's Cooking?"], 'serving_size' => null, 'serving_quantity' => null]),
            $this->hit(['product_name' => 'Plain', 'brands' => null]),
        ]);

        [$drink, $curry, $plain] = $this->search('mixed')['results'];

        $this->assertSame(['Kampur Garden', 'ml', 250.0], [$drink['brand'], $drink['unit'], $drink['serving_size']]);
        $this->assertSame(["What's Cooking?", 'g', null], [$curry['brand'], $curry['unit'], $curry['serving_size']]);
        $this->assertNull($plain['brand']);
    }

    public function test_it_skips_incomplete_items_but_keeps_zero_values(): void
    {
        $noFat = $this->hit(['product_name' => 'No fat value']);
        unset($noFat['nutriments']['fat_100g']);
        $zeroFat = $this->hit(['product_name' => 'Zero fat']);
        $zeroFat['nutriments']['fat_100g'] = 0;
        $noEnergy = $this->usdaFood('No energy');
        array_pop($noEnergy['foodNutrients']);

        $this->fakeSources(
            foods: [$noEnergy, $this->usdaFood(''), ['description' => 'No nutrients']],
            hits: [$noFat, $this->hit(['product_name' => null]), ['product_name' => 'Bare'], $zeroFat],
        );

        $results = $this->search('milo')['results'];

        $this->assertSame(['Zero fat'], array_column($results, 'name'));
        $this->assertSame(0.0, $results[0]['fat']);
    }

    public function test_it_removes_duplicates_and_keeps_at_most_ten_packaged_foods(): void
    {
        $hits = array_map(fn (int $i) => $this->hit(['product_name' => "Milo $i"]), range(1, 12));
        $this->fakeSources(foods: [$this->usdaFood(), $this->usdaFood()], hits: [$hits[0], ...$hits]);

        $names = array_column($this->search('milo')['results'], 'name');

        $this->assertSame(['Fried rice', ...array_map(fn (int $i) => "Milo $i", range(1, 10))], $names);
    }

    public function test_one_failing_source_does_not_break_the_other(): void
    {
        Http::fake([
            self::USDA => Http::response(['error' => ['code' => 'OVER_RATE_LIMIT']], 429),
            self::OFF => Http::response(['hits' => [$this->hit()]]),
        ]);

        $found = $this->search('milo');

        $this->assertSame(['Milo'], array_column($found['results'], 'name'));
        $this->assertSame(['USDA FoodData Central'], $found['unavailable']);
    }

    public function test_it_reports_both_sources_when_neither_answers_properly(): void
    {
        Http::fake([
            self::USDA => Http::failedConnection(),
            self::OFF => Http::response('<html>Maintenance</html>'),
        ]);

        $this->assertSame(
            ['results' => [], 'unavailable' => ['USDA FoodData Central', 'Open Food Facts']],
            $this->search('milo'),
        );
    }

    public function test_it_caches_a_complete_search_for_seven_days_by_normalised_query(): void
    {
        $this->fakeSources();

        $first = $this->search('Fried  Rice');
        $this->travel(6)->days();
        $this->assertSame($first, $this->search(' fried rice? '));
        Http::assertSentCount(2);

        $this->travel(2)->days();
        $this->search('fried rice');
        Http::assertSentCount(4);
    }

    public function test_it_does_not_cache_when_a_source_failed(): void
    {
        Http::fake([
            self::USDA => Http::sequence()->pushStatus(500)->push(['foods' => [$this->usdaFood()]]),
            self::OFF => Http::response(['hits' => []]),
        ]);

        $this->assertSame(['USDA FoodData Central'], $this->search('fried rice')['unavailable']);

        $second = $this->search('fried rice');
        $this->assertSame([], $second['unavailable']);
        $this->assertCount(1, $second['results']);
    }

    public function test_a_blank_query_sends_nothing(): void
    {
        Http::fake();

        $this->assertSame(['results' => [], 'unavailable' => []], $this->search(' ?! '));
        Http::assertNothingSent();
    }

    private function search(string $query): array
    {
        return app(FoodLookup::class)->search($query);
    }

    private function fakeSources(?array $foods = null, ?array $hits = null): void
    {
        Http::fake([
            self::USDA => Http::response(['foods' => $foods ?? [$this->usdaFood()]]),
            self::OFF => Http::response(['hits' => $hits ?? [$this->hit()]]),
        ]);
    }

    private function usdaFood(string $name = 'Fried rice'): array
    {
        return ['description' => $name, 'foodNutrients' => [
            ['nutrientId' => 1003, 'value' => 4.07],
            ['nutrientId' => 1004, 'value' => 2.34],
            ['nutrientId' => 1005, 'value' => 33.5],
            ['nutrientId' => 1008, 'value' => 174],
        ]];
    }

    private function hit(array $overrides = []): array
    {
        return array_merge([
            'product_name' => 'Milo',
            'brands' => ['xx:nestle'],
            'serving_size' => '30g',
            'serving_quantity' => 30,
            'nutriments' => ['energy-kcal_100g' => 433.3333, 'proteins_100g' => 10, 'carbohydrates_100g' => 66.6667, 'fat_100g' => 10],
        ], $overrides);
    }

    private function food(array $values): array
    {
        return array_merge([
            'name' => '', 'brand' => null, 'source' => 'off', 'unit' => 'g', 'basis_amount' => 100,
            'calories' => 0.0, 'protein' => 0.0, 'carbs' => 0.0, 'fat' => 0.0, 'serving_size' => null,
        ], $values);
    }
}
