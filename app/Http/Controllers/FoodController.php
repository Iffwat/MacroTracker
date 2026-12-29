<?php

namespace App\Http\Controllers;

use App\Models\Entry;
use App\Models\Food;
use App\Services\FoodLookup;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class FoodController extends Controller
{
    /** Saved foods, the ones eaten most recently first. */
    public function index(Request $request): View
    {
        $search = $request->string('q')->trim()->limit(120, '')->value();
        $like = '%'.addcslashes($search, '%_\\').'%';

        return view('foods.index', [
            'search' => $search,
            'foods' => Food::withMax('entries', 'eaten_on')
                ->when($search !== '', fn ($query) => $query->whereAny(['name', 'brand'], 'like', $like))
                ->orderByDesc('entries_max_eaten_on')->orderByDesc('id')
                ->paginate(30)->withQueryString(),
        ]);
    }

    /** Fields can arrive prefilled in the query string from an online lookup. */
    public function create(Request $request): View
    {
        return view('foods.form', [
            'food' => new Food(array_filter($request->only((new Food)->getFillable()), 'is_scalar')),
            'scan' => $request->routeIs('foods.scan'),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $food = Food::create($this->validated($request));

        return redirect()->route('foods.show', $food)->with('status', "{$food->name} saved to your foods.");
    }

    public function show(Request $request, Food $food): View
    {
        $request->validate(['date' => ['nullable', 'date_format:Y-m-d']]);

        $date = $request->query('date') ?: today()->toDateString();

        return view('foods.show', [
            'food' => $food,
            'budget' => $request->user()->budgetFor(Carbon::parse($date)),
            'amount' => $food->entries()->latest('id')->value('amount') ?? $food->serving_size ?? $food->basis_amount,
            'date' => $date,
            'meal' => Entry::mealForNow(),
        ]);
    }

    public function edit(Food $food): View
    {
        return view('foods.form', ['food' => $food, 'scan' => false]);
    }

    public function update(Request $request, Food $food): RedirectResponse
    {
        $food->update($this->validated($request));

        // Meals logged before the price was known get their cost now. Known costs are left alone.
        $food->entries()->whereNull('cost')->where('unit', $food->unit)->get()
            ->each(fn (Entry $entry) => $entry->update(['cost' => $food->costFor($entry->amount)]));

        return redirect()->route('foods.show', $food)->with('status', "{$food->name} updated.");
    }

    public function destroy(Food $food): RedirectResponse
    {
        $food->delete();

        return redirect()->route('foods.index')->with('status', "{$food->name} deleted. Past diary entries are kept.");
    }

    public function lookup(Request $request, FoodLookup $lookup): View
    {
        $query = $request->validate(['q' => ['nullable', 'string', 'max:80']])['q'] ?? '';

        return view('foods.lookup', ['query' => $query, ...($query !== '' ? $lookup->search($query) : ['results' => [], 'unavailable' => []])]);
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'brand' => ['nullable', 'string', 'max:120'],
            'source' => ['required', Rule::in(array_keys(Food::SOURCES))],
            'unit' => ['required', Rule::in(['g', 'ml'])],
            'basis_amount' => ['required', 'numeric', 'gt:0', 'max:5000'],
            'calories' => ['required', 'numeric', 'min:0', 'max:50000'],
            'protein' => ['required', 'numeric', 'min:0', 'max:5000'],
            'carbs' => ['required', 'numeric', 'min:0', 'max:5000'],
            'fat' => ['required', 'numeric', 'min:0', 'max:5000'],
            'serving_size' => ['nullable', 'numeric', 'gt:0', 'max:5000'],
            'price' => ['nullable', 'numeric', 'min:0', 'max:99999'],
            'package_size' => ['nullable', 'numeric', 'gt:0', 'max:100000'],
        ]);
    }
}
