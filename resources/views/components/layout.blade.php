@props(['title'])
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#151816">
    <title>{{ $title }} | {{ config('app.name') }}</title>
    @fonts
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body>
    @auth
        <nav class="nav" aria-label="Main">
            <ul>
                @foreach (['diary' => 'Diary', 'foods.index' => 'Foods', 'foods.scan' => 'Scan', 'foods.lookup' => 'Look up', 'goals.edit' => 'Goals'] as $route => $label)
                    <li><a href="{{ route($route) }}" @if (request()->routeIs($route)) aria-current="page" @endif>{{ $label }}</a></li>
                @endforeach
            </ul>
        </nav>
    @endauth
    <main>
        @if (session('status'))
            <p class="note" role="status">{{ session('status') }}</p>
        @endif
        {{ $slot }}
    </main>
</body>
</html>
