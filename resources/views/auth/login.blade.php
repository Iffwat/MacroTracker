<x-layout title="Log in">
    <h1>Macro Tracker</h1>
    <form class="panel stack" method="post">
        @csrf
        <x-field name="email" label="Email" type="email" autocomplete="username" required />
        <x-field name="password" label="Password" type="password" autocomplete="current-password" required />
        <button class="btn wide">Log in</button>
    </form>
</x-layout>
