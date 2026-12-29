@php
    $user = auth()->user();
    $labels = ['protein' => 'Protein', 'carbs' => 'Carbohydrate', 'fat' => 'Fat'];
    $left = $user->goal_calories ? round($user->goal_calories - $totals['calories']) : null;
    $dayName = match (true) { $day->isToday() => 'Today', $day->isYesterday() => 'Yesterday', default => $day->format('l') };
@endphp
<x-layout title="Diary">
    <div class="row">
        <a class="btn quiet" href="{{ route('diary', ['date' => $day->copy()->subDay()->toDateString()]) }}" aria-label="Previous day">&larr;</a>
        <div class="text-center">
            <h1>{{ $dayName }}</h1>
            <p class="muted">{{ $day->format('j F Y') }}</p>
        </div>
        <a class="btn quiet" href="{{ route('diary', ['date' => $day->copy()->addDay()->toDateString()]) }}" aria-label="Next day">&rarr;</a>
    </div>

    <section class="panel num" aria-label="Daily totals">
        <div class="calories">
            <div>
                <b>Calories</b>
                @if ($left !== null)
                    <p class="{{ $left < 0 ? 'over' : 'muted' }}">{{ number_format(abs($left)) }} {{ $left < 0 ? 'over' : 'left of' }} {{ number_format($user->goal_calories) }}</p>
                @endif
            </div>
            <strong>{{ number_format($totals['calories']) }}</strong>
        </div>
        @foreach ($labels as $macro => $label)
            @php $goal = $user->{"goal_$macro"}; @endphp
            <div class="macro">
                <div class="row">
                    <span><b>{{ $label }}</b> {{ round($totals[$macro], 1) }} g</span>
                    @if ($goal)
                        <span class="{{ $totals[$macro] > $goal ? 'over' : 'muted' }}">{{ round(abs($goal - $totals[$macro]), 1) }} g {{ $totals[$macro] > $goal ? 'over' : 'left of' }} {{ round($goal) }}</span>
                    @endif
                </div>
                @if ($goal)
                    <div class="bar"><span class="{{ $macro }}" style="width: {{ min(100, $totals[$macro] / $goal * 100) }}%"></span></div>
                @endif
            </div>
        @endforeach
        @unless ($user->goal_calories || $user->goal_protein || $user->goal_carbs || $user->goal_fat)
            <p class="muted">No goals set. <a class="link" href="{{ route('goals.edit') }}">Set daily goals</a> to see what is left.</p>
        @endunless
    </section>

    <section class="panel num" aria-label="Food cost">
        <div class="row">
            <h2>Food cost</h2>
            <strong class="text-xl"><x-money :of="$cost" /></strong>
        </div>
        @if ($budget)
            <div>
                <div class="row">
                    <span><x-money :of="$budget['spent']" /> {{ $budget['label'] }}</span>
                    <span class="{{ $budget['left'] < 0 ? 'over' : 'muted' }}"><x-money :of="abs($budget['left'])" /> {{ $budget['left'] < 0 ? 'over' : 'left of' }} {{ number_format($budget['limit'], 2) }}</span>
                </div>
                <div class="bar"><span class="{{ $budget['left'] < 0 ? 'over-bar' : 'calories-bar' }}" style="width: {{ min(100, $budget['spent'] / $budget['limit'] * 100) }}%"></span></div>
            </div>
        @else
            <p class="muted"><a class="link" href="{{ route('goals.edit') }}">Set a food budget</a> to see how much is left.</p>
        @endif
        @if ($unpriced)
            <p class="muted">Not counted: {{ $unpriced }} {{ Str::plural('item', $unpriced) }} on this day without a price and packet size.</p>
        @endif
    </section>

    <a class="btn wide" href="{{ route('foods.index', ['date' => $day->toDateString()]) }}">Add food</a>

    @forelse (array_intersect_key(\App\Models\Entry::MEALS, $meals->all()) as $key => $mealName)
        <section class="panel">
            <div class="row">
                <h2>{{ $mealName }}</h2>
                <span class="num font-semibold">{{ round($meals[$key]->sum('calories')) }} kcal</span>
            </div>
            <ul class="list">
                @foreach ($meals[$key] as $entry)
                    <li>
                        <div class="row">
                            <span class="name">{{ $entry->food_name }}</span>
                            <span class="num whitespace-nowrap">{{ round($entry->amount, 1) }} {{ $entry->unit }}</span>
                        </div>
                        <x-macros :of="$entry" />
                        @if ($entry->cost !== null)<p class="muted num"><x-money :of="$entry->cost" /></p>@endif
                        <details class="mt-1">
                            <summary class="link text-sm">Change</summary>
                            <div class="flex flex-wrap items-end gap-3 mt-2">
                                <form class="flex items-end gap-2" method="post" action="{{ route('entries.update', $entry) }}">
                                    @csrf @method('patch')
                                    <div class="field">
                                        <label for="amount-{{ $entry->id }}">Amount ({{ $entry->unit }})</label>
                                        <input class="input" style="width: 7rem" id="amount-{{ $entry->id }}" name="amount" type="number" step="any" min="0" inputmode="decimal" value="{{ $entry->amount }}" required>
                                    </div>
                                    <button class="btn quiet">Update</button>
                                </form>
                                <form method="post" action="{{ route('entries.destroy', $entry) }}">
                                    @csrf @method('delete')
                                    <button class="link danger min-h-11">Remove</button>
                                </form>
                            </div>
                        </details>
                    </li>
                @endforeach
            </ul>
        </section>
    @empty
        <p class="muted text-center">Nothing logged for this day yet.</p>
    @endforelse
    @error('amount')<p class="error">{{ $message }}</p>@enderror
</x-layout>
