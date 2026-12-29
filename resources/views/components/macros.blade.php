@props(['of'])
<p class="chips num">
    <span>{{ round($of['calories']) }} kcal</span>
    @foreach (['protein' => 'Protein', 'carbs' => 'Carbs', 'fat' => 'Fat'] as $macro => $label)
        <span><i style="background: var(--{{ $macro }})"></i>{{ $label }} {{ round($of[$macro], 1) }} g</span>
    @endforeach
</p>
