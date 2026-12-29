@php $heading = $food->exists ? 'Edit food' : ($scan ? 'Scan a label' : 'New food'); @endphp
<x-layout :title="$heading">
    <h1>{{ $heading }}</h1>

    @if ($scan)
        <section class="panel" id="scan">
            <p>Fill the photo with the nutrition table, flat and in good light. The photo is read on your device and is not stored.</p>
            <input class="sr-only" type="file" accept="image/*" id="label-photo">
            <label class="btn wide" for="label-photo" id="label-button">Take or choose a photo</label>
            <progress id="scan-progress" max="1" value="0" aria-label="Reading the label" hidden></progress>
            <p id="scan-status" role="status"></p>
            <details id="scan-details" hidden>
                <summary class="link text-sm">Show the text that was read</summary>
                <pre id="scan-text"></pre>
            </details>
        </section>
    @endif

    <form class="panel stack" id="food-form" method="post" action="{{ $food->exists ? route('foods.update', $food) : route('foods.store') }}">
        @csrf
        @if ($food->exists) @method('put') @endif
        <input type="hidden" name="source" value="{{ old('source', $scan ? 'label' : $food->source) }}">

        <x-field name="name" label="Food name" :value="$food->name" required maxlength="120" />
        <x-field name="brand" label="Brand (optional)" :value="$food->brand" maxlength="120" />

        <div class="pair">
            <x-field name="basis_amount" label="Values are for" type="number" :value="$food->basis_amount" required />
            <div class="field" data-field="unit">
                <label for="unit">Unit</label>
                <select class="input" id="unit" name="unit">
                    @foreach (['g' => 'grams (g)', 'ml' => 'millilitres (ml)'] as $unit => $label)
                        <option value="{{ $unit }}" @selected(old('unit', $food->unit) === $unit)>{{ $label }}</option>
                    @endforeach
                </select>
                @error('unit')<p class="error">{{ $message }}</p>@enderror
            </div>
        </div>
        <div class="pair">
            <x-field name="calories" label="Calories (kcal)" type="number" :value="$food->calories" required />
            <x-field name="protein" label="Protein (g)" type="number" :value="$food->protein" required />
            <x-field name="carbs" label="Carbohydrate (g)" type="number" :value="$food->carbs" required />
            <x-field name="fat" label="Total fat (g)" type="number" :value="$food->fat" required />
        </div>
        <x-field name="serving_size" label="One serving in g or ml (optional)" type="number" :value="$food->serving_size" />
        <div class="pair">
            <x-field name="price" label="Price ({{ config('app.currency') }}, optional)" type="number" :value="$food->price" />
            <x-field name="package_size" label="Packet size (g or ml)" type="number" :value="$food->package_size" />
        </div>
        <p class="muted">With both, the app can estimate what each portion costs. For a ready-made meal, use the weight of the whole meal.</p>
        <p class="note warn" id="energy-check" role="status" hidden></p>
        <button class="btn wide">Save food</button>
    </form>

    @if ($food->exists)
        <form method="post" action="{{ route('foods.destroy', $food) }}" data-confirm="Delete {{ $food->name }} from your foods? Past diary entries are kept.">
            @csrf @method('delete')
            <button class="link danger">Delete this food</button>
        </form>
    @endif
</x-layout>
