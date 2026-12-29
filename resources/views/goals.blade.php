<x-layout title="Goals">
    <div>
        <h1>Goals and budget</h1>
        <p class="muted">Leave a box empty if you do not want to track that one.</p>
    </div>
    @php
        $choices = [
            'activity' => ['How active are you?', ['sitting' => 'Mostly sitting', 'light' => 'Light exercise, 1 to 3 days a week', 'moderate' => 'Exercise 3 to 5 days a week', 'hard' => 'Hard exercise 6 to 7 days a week']],
            'aim' => ['What is your aim?', ['lose' => 'Lose weight slowly', 'keep' => 'Keep my weight', 'gain' => 'Gain weight slowly']],
        ];
    @endphp
    <details class="panel" id="calculator" @if (! auth()->user()->goal_calories) open @endif>
        <summary class="link">Suggest goals for me</summary>
        <form class="stack" id="calculator-form">
            <div class="pair">
                <div class="field">
                    <label for="calc-sex">Sex</label>
                    <select class="input" id="calc-sex" name="sex">
                        <option value="">Choose</option>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                    </select>
                </div>
                @foreach (['age' => ['Age (18 or over)', 18, 100], 'weight' => ['Weight (kg)', 30, 300], 'height' => ['Height (cm)', 120, 230]] as $name => [$label, $min, $max])
                    <div class="field">
                        <label for="calc-{{ $name }}">{{ $label }}</label>
                        <input class="input" id="calc-{{ $name }}" name="{{ $name }}" type="number" step="any" min="{{ $min }}" max="{{ $max }}" inputmode="decimal">
                    </div>
                @endforeach
            </div>
            @foreach ($choices as $name => [$label, $options])
                <div class="field">
                    <label for="calc-{{ $name }}">{{ $label }}</label>
                    <select class="input" id="calc-{{ $name }}" name="{{ $name }}">
                        <option value="">Choose</option>
                        @foreach ($options as $value => $text)<option value="{{ $value }}">{{ $text }}</option>@endforeach
                    </select>
                </div>
            @endforeach
            <div id="suggestion" class="num" aria-live="polite" hidden>
                <div class="calories"><b>Suggested calories</b><strong data-suggest="calories"></strong></div>
                @foreach (['protein' => 'Protein', 'carbs' => 'Carbohydrate', 'fat' => 'Fat'] as $macro => $label)
                    <div class="row macro pt-2"><b>{{ $label }}</b><span><span data-suggest="{{ $macro }}"></span> g</span></div>
                @endforeach
                <p class="note warn mt-3" id="suggestion-note" hidden></p>
                <button class="btn wide mt-3">Use these numbers</button>
            </div>
            <p class="muted">An estimate for healthy adults, not medical advice. It does not fit pregnancy, breastfeeding or medical conditions. Your answers stay on this page and are not saved.</p>
        </form>
    </details>

    <form class="panel stack" id="goals-form" method="post" action="{{ route('goals.update') }}">
        @csrf @method('put')
        <h2>Each day</h2>
        <x-field name="goal_calories" label="Calories (kcal)" type="number" :value="auth()->user()->goal_calories" />
        <x-field name="goal_protein" label="Protein (g)" type="number" :value="auth()->user()->goal_protein" />
        <x-field name="goal_carbs" label="Carbohydrate (g)" type="number" :value="auth()->user()->goal_carbs" />
        <x-field name="goal_fat" label="Fat (g)" type="number" :value="auth()->user()->goal_fat" />
        <h2>Food budget</h2>
        <div class="pair">
            <x-field name="budget_amount" label="Limit ({{ config('app.currency') }})" type="number" :value="auth()->user()->budget_amount" />
            <div class="field">
                <label for="budget_period">For each</label>
                <select class="input" id="budget_period" name="budget_period">
                    @foreach (['day' => 'day', 'week' => 'week (from Monday)', 'month' => 'month'] as $period => $label)
                        <option value="{{ $period }}" @selected(old('budget_period', auth()->user()->budget_period ?? 'month') === $period)>{{ $label }}</option>
                    @endforeach
                </select>
            </div>
        </div>
        <p class="muted">The budget counts the estimated cost of what you eat, not what you pay at the shop.</p>
        <button class="btn wide">Save</button>
    </form>
    <form method="post" action="{{ route('logout') }}">@csrf<button class="link">Log out</button></form>
</x-layout>
