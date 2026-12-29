<x-layout title="Set up">
    <div>
        <h1>Set up your tracker</h1>
        <p class="muted">This creates the only account. You will use it to log in from your phone and PC.</p>
    </div>
    <form class="panel stack" method="post">
        @csrf
        <x-field name="name" label="Your name" autocomplete="name" required />
        <x-field name="email" label="Email" type="email" autocomplete="username" required />
        <x-field name="password" label="Password (at least 8 characters)" type="password" autocomplete="new-password" minlength="8" required />
        <x-field name="password_confirmation" label="Password again" type="password" autocomplete="new-password" required />
        <button class="btn wide">Create account</button>
    </form>
</x-layout>
