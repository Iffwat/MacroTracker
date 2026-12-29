<x-layout :title="$food->name">
    <div>
        <h1>{{ $food->name }}</h1>
        <p class="muted">{{ collect([$food->brand, \App\Models\Food::SOURCES[$food->source] ?? null])->filter()->join(', ') }}</p>
    </div>

    <form class="panel stack" id="log-form" method="post" action="{{ route('entries.store', $food) }}"
        data-food="{{ json_encode($food->only(['basis_amount', 'serving_size', 'calories', 'protein', 'carbs', 'fat', 'price', 'package_size'])) }}"
        data-currency="{{ config('app.currency') }}" @if ($budget) data-left="{{ $budget['left'] }}" data-label="{{ $budget['label'] }}" data-day="{{ $date }}" @endif>
        @csrf
        <div class="pair">
            <x-field name="amount" label="How much" type="number" :value="$amount" required />
            <div class="field">
                <label for="measure">Measured in</label>
                <select class="input" id="measure" name="measure">
                    <option value="unit">{{ $food->unit }}</option>
                    @if ($food->serving_size)
                        <option value="serving" @selected(old('measure') === 'serving')>servings of {{ $food->serving_size }} {{ $food->unit }}</option>
                    @endif
                </select>
            </div>
            <div class="field">
                <label for="meal">Meal</label>
                <select class="input" id="meal" name="meal">
                    @foreach (\App\Models\Entry::MEALS as $key => $label)
                        <option value="{{ $key }}" @selected(old('meal', $meal) === $key)>{{ $label }}</option>
                    @endforeach
                </select>
            </div>
            <x-field name="eaten_on" label="Day" type="date" :value="$date" required />
        </div>

        <div class="num" aria-live="polite">
            <div class="calories"><b>Calories</b><strong data-out="calories">0</strong></div>
            @foreach (['protein' => 'Protein', 'carbs' => 'Carbohydrate', 'fat' => 'Fat'] as $macro => $label)
                <div class="row macro pt-2"><b>{{ $label }}</b><span><span data-out="{{ $macro }}">0</span> g</span></div>
            @endforeach
            @if ($food->costFor(1) !== null)
                <div class="row macro pt-2"><b>Estimated cost</b><span id="cost"></span></div>
            @endif
        </div>
        <p class="note warn" id="budget-note" role="status" hidden></p>
        <button class="btn wide">Add to diary</button>
    </form>

    <p class="muted">Saved as {{ round($food->calories, 1) }} kcal per {{ $food->basis_amount }} {{ $food->unit }}.@if ($food->price !== null) Price <x-money :of="$food->price" />@if ($food->package_size) for {{ $food->package_size }} {{ $food->unit }}@endif.@endif <a class="link" href="{{ route('foods.edit', $food) }}">Edit food</a></p>
    @if ($food->costFor(1) === null)
        <p class="muted">Add {{ $food->price === null ? 'a price and packet size' : 'the packet size' }} under Edit food to see what a portion costs.</p>
    @endif
</x-layout>
