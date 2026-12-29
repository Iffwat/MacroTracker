<?php

namespace App\Http\Controllers;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class GoalController extends Controller
{
    public function edit(): View
    {
        return view('goals');
    }

    public function update(Request $request): RedirectResponse
    {
        $request->user()->update($request->validate([
            'goal_calories' => ['nullable', 'numeric', 'gt:0', 'max:20000'],
            'goal_protein' => ['nullable', 'numeric', 'gt:0', 'max:2000'],
            'goal_carbs' => ['nullable', 'numeric', 'gt:0', 'max:2000'],
            'goal_fat' => ['nullable', 'numeric', 'gt:0', 'max:2000'],
            'budget_amount' => ['nullable', 'numeric', 'gt:0', 'max:1000000'],
            'budget_period' => ['required', 'in:day,week,month'],
        ]));

        return redirect()->route('diary')->with('status', 'Goals saved.');
    }
}
