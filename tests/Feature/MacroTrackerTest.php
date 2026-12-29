<?php

namespace Tests\Feature;

use App\Models\Entry;
use App\Models\Food;
use App\Models\User;
use App\Services\FoodLookup;
use Database\Seeders\SevenElevenSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class MacroTrackerTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    private function log(Food $food, array $data = [])
    {
        return $this->post(route('entries.store', $food), [
            'amount' => 50, 'measure' => 'unit', 'meal' => 'lunch', 'eaten_on' => '2026-01-15', ...$data,
        ]);
    }

    public function test_first_visit_creates_the_only_account(): void
    {
        $this->get('/')->assertRedirect('/login');
        $this->get('/login')->assertRedirect('/setup');
        $this->get('/setup')->assertOk();

        $form = ['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'test-only-pass', 'password_confirmation' => 'test-only-pass'];
        $this->post('/setup', $form)->assertRedirect('/goals');
        $this->assertAuthenticated();

        $this->post('/logout')->assertRedirect('/login');
        $this->get('/setup')->assertRedirect('/login');
        $this->post('/setup', ['email' => 'other@example.com'] + $form)->assertForbidden();
        $this->assertSame(1, User::count());

        $this->post('/login', ['email' => 'owner@example.com', 'password' => 'wrong'])->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->post('/login', ['email' => 'owner@example.com', 'password' => 'test-only-pass'])->assertRedirect('/');
        $this->assertAuthenticated();
    }

    public function test_pages_need_a_login(): void
    {
        User::factory()->create();
        $food = Food::factory()->create();

        foreach (['/', '/foods', '/foods/scan', '/foods/lookup', "/foods/$food->id", '/goals'] as $url) {
            $this->get($url)->assertRedirect('/login');
        }
        $this->log($food)->assertRedirect('/login');
        $this->assertSame(0, Entry::count());
    }

    public function test_food_can_be_saved_picked_again_edited_and_deleted(): void
    {
        $this->actingAs(User::factory()->create());
        $data = ['name' => 'Milo', 'brand' => 'Nestle', 'source' => 'label', 'unit' => 'g', 'basis_amount' => 30, 'calories' => 123, 'protein' => 3.6, 'carbs' => 20, 'fat' => 3, 'serving_size' => 30];

        $this->post('/foods', $data)->assertRedirect('/foods/1');
        $this->get('/foods?q=mil')->assertOk()->assertSee('Milo');
        $this->get('/foods?q=%25')->assertOk()->assertDontSee('Milo');
        $this->get('/foods/1')->assertOk()->assertSee('Label photo');
        $this->get('/foods/1/edit')->assertOk();
        $this->put('/foods/1', ['name' => 'Milo 3in1'] + $data)->assertRedirect('/foods/1');
        $this->assertSame('Milo 3in1', Food::first()->name);

        $this->log(Food::first(), ['amount' => 60]);
        $this->delete('/foods/1')->assertRedirect('/foods');
        $this->assertDatabaseHas('entries', ['food_name' => 'Milo 3in1', 'food_id' => null, 'calories' => 246]);
    }

    public function test_bad_food_values_are_rejected(): void
    {
        $this->actingAs(User::factory()->create());
        $this->post('/foods', ['name' => '', 'source' => 'x', 'unit' => 'kg', 'basis_amount' => 0, 'calories' => -1, 'protein' => 'abc'])
            ->assertSessionHasErrors(['name', 'source', 'unit', 'basis_amount', 'calories', 'protein', 'carbs', 'fat']);
        $this->get('/foods/create?name[]=x&calories=12')->assertOk();
    }

    public function test_price_is_optional_and_shown_with_the_food(): void
    {
        $this->actingAs(User::factory()->create());
        $data = Food::factory()->raw();

        $this->post('/foods', $data)->assertRedirect('/foods/1');
        $this->assertNull(Food::first()->price);
        $this->get('/foods')->assertOk()->assertDontSee('RM ');

        $this->put('/foods/1', ['price' => '12.9'] + $data)->assertRedirect('/foods/1');
        $this->get('/foods')->assertSee('RM 12.90');
        $this->get('/foods/1')->assertSee('RM 12.90');
        $this->get('/foods/1/edit')->assertSee('value="12.9"', false);
        $this->put('/foods/1', ['price' => -1] + $data)->assertSessionHasErrors('price');
    }

    public function test_cost_comes_from_price_and_packet_size(): void
    {
        $this->actingAs(User::factory()->create());
        $food = Food::factory()->create(['price' => 9, 'package_size' => 300]);
        $this->log($food, ['amount' => 50]);
        $entry = Entry::first();
        $this->assertSame(1.5, $entry->cost);

        $food->update(['price' => 90]);
        $this->patch("/entries/$entry->id", ['amount' => 100]);
        $this->assertSame(3.0, $entry->refresh()->cost);
        $this->get('/?date=2026-01-15')->assertSee('RM 3.00')->assertSee('Set a food budget')->assertDontSee('Not counted');
    }

    public function test_adding_a_price_later_fills_only_unknown_costs(): void
    {
        $this->actingAs(User::factory()->create());
        $food = Food::factory()->create(['price' => 9]);
        $this->log($food, ['amount' => 50]);
        $this->assertNull(Entry::first()->cost);
        $this->get('/?date=2026-01-15')->assertSee('Not counted: 1 item');

        $data = Food::factory()->raw();
        $this->put("/foods/$food->id", ['price' => 9, 'package_size' => 300] + $data)->assertSessionHasNoErrors();
        $this->assertSame(1.5, Entry::first()->cost);
        $this->put("/foods/$food->id", ['price' => 18, 'package_size' => 300] + $data);
        $this->assertSame(1.5, Entry::first()->cost);
        $this->put("/foods/$food->id", ['price' => 18, 'package_size' => 0] + $data)->assertSessionHasErrors('package_size');
    }

    public function test_budget_covers_its_own_period(): void
    {
        $this->actingAs($user = User::factory()->create());
        $food = Food::factory()->create(['price' => 10, 'package_size' => 100]);
        // Thursday 15 January 2026, its Monday and Sunday, the Sunday before, and the next month.
        foreach (['2026-01-15', '2026-01-12', '2026-01-18', '2026-01-11', '2026-02-01'] as $day) {
            $this->log($food, ['amount' => 100, 'eaten_on' => $day]);
        }

        foreach (['day' => 10.0, 'week' => 30.0, 'month' => 40.0] as $period => $spent) {
            $this->put('/goals', ['budget_amount' => 25, 'budget_period' => $period])->assertRedirect('/');
            $budget = $user->refresh()->budgetFor(Carbon::parse('2026-01-15'));
            $this->assertSame([$spent, 25 - $spent], [$budget['spent'], $budget['left']]);
        }
        $this->get('/?date=2026-01-15')->assertSee('RM 40.00')->assertSee('in January 2026')->assertSee('over');
        $this->get("/foods/$food->id?date=2026-01-15")->assertOk()->assertSee('data-left="-15"', false);
        $this->put('/goals', ['budget_amount' => 25, 'budget_period' => 'year'])->assertSessionHasErrors('budget_period');
    }

    public function test_seven_eleven_foods_are_added_once_and_keep_edits(): void
    {
        $this->seed(SevenElevenSeeder::class);
        Food::first()->update(['price' => 3.8]);
        $this->seed(SevenElevenSeeder::class);

        $this->assertSame(3, Food::where('brand', '7-Eleven')->count());
        $this->assertSame(3.8, Food::first()->price);
    }

    public function test_diary_adds_up_a_day(): void
    {
        $this->actingAs(User::factory()->create(['goal_calories' => 2000, 'goal_protein' => 10]));
        $food = Food::factory()->create();

        $this->log($food)->assertRedirect('/?date=2026-01-15');
        $this->log($food, ['amount' => 2, 'measure' => 'serving', 'meal' => 'dinner']);
        $this->log($food, ['eaten_on' => '2026-01-16']);

        $entry = Entry::orderBy('id')->skip(1)->first();
        $this->assertSame([60.0, 240.0, 6.0, 36.0, 7.2], [$entry->amount, $entry->calories, $entry->protein, $entry->carbs, $entry->fat]);

        $this->get('/?date=2026-01-15')->assertOk()
            ->assertSee('1,560 left of 2,000')->assertSee('1 g over 10')->assertSee('Lunch')->assertSee('Dinner');
        $this->get('/?date=2026-01-20')->assertOk()->assertSee('Nothing logged');
    }

    public function test_past_entries_keep_their_values_when_a_food_changes(): void
    {
        $this->actingAs(User::factory()->create());
        $food = Food::factory()->create();
        $this->log($food);
        $food->update(['calories' => 999]);

        $entry = Entry::first();
        $this->assertSame(200.0, $entry->calories);
        $this->patch("/entries/$entry->id", ['amount' => 100]);
        $this->assertSame(400.0, $entry->refresh()->calories);
        $this->delete("/entries/$entry->id");
        $this->assertSame(0, Entry::count());
    }

    public function test_bad_log_input_is_rejected(): void
    {
        $this->actingAs(User::factory()->create());
        $food = Food::factory()->create(['serving_size' => null]);
        $this->log($food, ['amount' => 0, 'meal' => 'brunch', 'eaten_on' => 'soon', 'measure' => 'serving'])
            ->assertSessionHasErrors(['amount', 'meal', 'eaten_on', 'measure']);
    }

    public function test_goals_can_be_set_and_cleared(): void
    {
        $this->actingAs($user = User::factory()->create());
        $this->put('/goals', ['goal_calories' => 2100, 'goal_protein' => 120, 'goal_carbs' => null, 'goal_fat' => null, 'budget_amount' => null, 'budget_period' => 'month'])->assertRedirect('/');
        $this->assertSame([2100.0, 120.0, null], [$user->refresh()->goal_calories, $user->goal_protein, $user->goal_fat]);
        $this->get('/goals')->assertOk()->assertSee('2100');
    }

    public function test_lookup_result_prefills_the_food_form(): void
    {
        $this->actingAs(User::factory()->create());
        $this->mock(FoodLookup::class)->shouldReceive('search')->once()->with('fried rice')->andReturn([
            'results' => [['name' => 'Rice, fried', 'brand' => null, 'source' => 'usda', 'unit' => 'g', 'basis_amount' => 100, 'calories' => 174.0, 'protein' => 3.8, 'carbs' => 32.5, 'fat' => 3.2, 'serving_size' => null]],
            'unavailable' => ['Open Food Facts'],
        ]);
        $this->get('/foods/lookup?q=fried+rice')->assertOk()->assertSee('Rice, fried')->assertSee('Could not reach Open Food Facts');
        $this->get('/foods/create?name=Rice&source=usda&calories=174')->assertOk()->assertSee('value="174"', false)->assertSee('value="usda"', false);
    }
}
