<?php

namespace App\Http\Controllers;

use App\Models\Entry;
use App\Models\Food;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class DiaryController extends Controller
{
    public function index(Request $request): View
    {
        $request->validate(['date' => ['nullable', 'date_format:Y-m-d']]);
        $day = Carbon::parse($request->query('date') ?: today());
        $entries = Entry::whereDate('eaten_on', $day)->orderBy('id')->get();

        return view('diary', [
            'day' => $day,
            'meals' => $entries->groupBy('meal'),
            'cost' => $entries->sum('cost'),
            'unpriced' => $entries->whereNull('cost')->count(),
            'budget' => $request->user()->budgetFor($day),
            'totals' => collect(Food::MACROS)->mapWithKeys(fn ($macro) => [$macro => $entries->sum($macro)]),
        ]);
    }

    public function store(Request $request, Food $food): RedirectResponse
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'gt:0', 'max:10000'],
            'measure' => ['required', Rule::in($food->serving_size ? ['unit', 'serving'] : ['unit'])],
            'meal' => ['required', Rule::in(array_keys(Entry::MEALS))],
            'eaten_on' => ['required', 'date_format:Y-m-d'],
        ]);
        $amount = $data['measure'] === 'serving' ? $data['amount'] * $food->serving_size : (float) $data['amount'];

        if ($amount > 10000) {
            return back()->withInput()->withErrors(['amount' => "That comes to more than 10,000 {$food->unit}. Check the amount."]);
        }

        $food->entries()->create([
            'food_name' => $food->name,
            'eaten_on' => $data['eaten_on'],
            'meal' => $data['meal'],
            'amount' => $amount,
            'unit' => $food->unit,
            ...$food->macrosFor($amount),
            'cost' => $food->costFor($amount),
        ]);

        return redirect()->route('diary', ['date' => $data['eaten_on']])->with('status', "{$food->name} added.");
    }

    public function update(Request $request, Entry $entry): RedirectResponse
    {
        $amount = (float) $request->validate(['amount' => ['required', 'numeric', 'gt:0', 'max:10000']])['amount'];

        // Scale what was logged, so the entry keeps the values it had on that day.
        $scaled = collect(Food::MACROS)
            ->mapWithKeys(fn ($macro) => [$macro => round($entry->$macro * $amount / $entry->amount, 2)]);
        $cost = $entry->cost === null ? null : round($entry->cost * $amount / $entry->amount, 2);
        $entry->update(['amount' => $amount, 'cost' => $cost, ...$scaled]);

        return redirect()->route('diary', ['date' => $entry->eaten_on])->with('status', "{$entry->food_name} updated.");
    }

    public function destroy(Entry $entry): RedirectResponse
    {
        $entry->delete();

        return redirect()->route('diary', ['date' => $entry->eaten_on])->with('status', "{$entry->food_name} removed.");
    }
}
