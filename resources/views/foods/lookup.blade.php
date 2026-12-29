<x-layout title="Look up">
    <div>
        <h1>Look up a food</h1>
        <p class="muted">Cooked dishes come from USDA averages, so home cooking will differ. Packaged foods come from Open Food Facts.</p>
    </div>
    <form class="flex gap-2" role="search">
        <input class="input" type="search" name="q" value="{{ $query }}" placeholder="Chicken curry" aria-label="Food to look up" maxlength="80" required>
        <button class="btn">Search</button>
    </form>
    @error('q')<p class="error">{{ $message }}</p>@enderror

    @if ($unavailable)
        <p class="note warn">Could not reach {{ implode(' or ', $unavailable) }}. Try again in a while, or type the food in yourself.</p>
    @endif

    @if ($results)
        <section class="panel">
            <ul class="list">
                @foreach ($results as $result)
                    <li class="row">
                        <div class="min-w-0">
                            <span class="name">{{ $result['name'] }}</span>
                            <span class="muted block">{{ $result['brand'] ? $result['brand'].', ' : '' }}{{ \App\Models\Food::SOURCES[$result['source']] }}, per 100 {{ $result['unit'] }}</span>
                            <x-macros :of="$result" />
                        </div>
                        <a class="btn quiet" href="{{ route('foods.create', [...$result, 'name' => \Illuminate\Support\Str::limit($result['name'], 117)]) }}" aria-label="Use {{ $result['name'] }}">Use</a>
                    </li>
                @endforeach
            </ul>
        </section>
        <p>Not what you ate? <a class="link" href="{{ route('foods.create', ['name' => $query]) }}">Type it in yourself</a>.</p>
    @elseif ($query !== '' && ! $unavailable)
        <p>Nothing found for &ldquo;{{ $query }}&rdquo;. Try the English name or a simpler one, or <a class="link" href="{{ route('foods.create', ['name' => $query]) }}">type it in</a>.</p>
    @endif
</x-layout>
