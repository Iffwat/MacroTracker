<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

/** The app has one owner: the first visit creates the account, after that it is login only. */
class OwnerController extends Controller
{
    public function showSetup(): View|RedirectResponse
    {
        return User::exists() ? redirect()->route('login') : view('auth.setup');
    }

    public function setup(Request $request): RedirectResponse
    {
        abort_if(User::exists(), 403);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'email' => ['required', 'email', 'max:255'],
            'password' => ['required', 'confirmed', Password::min(8)],
        ]);

        Auth::login(User::create($data), remember: true);
        $request->session()->regenerate();

        return redirect()->route('goals.edit');
    }

    public function showLogin(): View|RedirectResponse
    {
        return User::exists() ? view('auth.login') : redirect()->route('setup');
    }

    public function login(Request $request): RedirectResponse
    {
        $credentials = $request->validate(['email' => ['required', 'email'], 'password' => ['required', 'string']]);

        if (! Auth::attempt($credentials, remember: true)) {
            throw ValidationException::withMessages(['email' => 'That email and password do not match.']);
        }

        $request->session()->regenerate();

        return redirect()->intended(route('diary'));
    }

    public function logout(Request $request): RedirectResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login');
    }
}
