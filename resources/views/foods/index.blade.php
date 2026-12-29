<x-layout title="Foods">
    <h1>Your foods</h1>
    <form class="flex gap-2" role="search">
        @if (request('date'))<input type="hidden" name="date" value="{{ request('date') }}">@endif
        <input class="input" type="search" name="q" value="{{ $search }}" placeholder="Name or brand" aria-label="Search your foods">
        <button class="btn">Search</button>
    </form>

    @if ($foods->isNotEmpty())
        <section class="panel">
            <ul class="list">
                @foreach ($foods as $food)
                    <li>
                        <a class="block" href="{{ route('foods.show', ['food' => $food, 'date' => request('date')]) }}">
                            <span class="name">{{ $food->name }}</span>
                            @if ($food->brand)<span class="muted">{{ $food->brand }}</span>@endif
                            <span class="muted block">Per {{ $food->basis_amount }} {{ $food->unit }}</span>
                            <x-macros :of="$food" />
                            @if ($food->price !== null)<span class="muted block num">Price <x-money :of="$food->price" />@if ($food->package_size) for {{ $food->package_size }} {{ $food->unit }}@endif</span>@endif
                        </a>
                    </li>
                @endforeach
            </ul>
        </section>
        {{ $foods->links('pagination::simple-tailwind') }}
    @elseif ($search !== '')
        <p>No saved food matches &ldquo;{{ $search }}&rdquo;.</p>
    @else
        <p>No foods saved yet. Add your first one below, then pick it from here next time.</p>
    @endif

    <section class="panel stack">
        <h2>Add a new food</h2>
        <a class="btn wide" href="{{ route('foods.scan') }}">Scan a packaging label</a>
        <a class="btn quiet wide" href="{{ route('foods.lookup', array_filter(['q' => $search])) }}">Look up online</a>
        <a class="btn quiet wide" href="{{ route('foods.create', array_filter(['name' => $search])) }}">Type it in</a>
    </section>
</x-layout>
