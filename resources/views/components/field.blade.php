@props(['name', 'label', 'value' => null, 'type' => 'text'])
<div class="field" data-field="{{ $name }}">
    <label for="{{ $name }}">{{ $label }}</label>
    <input class="input" id="{{ $name }}" name="{{ $name }}" type="{{ $type }}"
        @if ($type === 'number') step="any" min="0" inputmode="decimal" @endif
        @if ($type !== 'password') value="{{ old($name, $value) }}" @endif
        @error($name) aria-invalid="true" aria-describedby="{{ $name }}-error" @enderror
        {{ $attributes }}>
    @error($name)<p class="error" id="{{ $name }}-error">{{ $message }}</p>@enderror
</div>
