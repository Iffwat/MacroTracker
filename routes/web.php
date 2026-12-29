<?php

use App\Http\Controllers\DiaryController;
use App\Http\Controllers\FoodController;
use App\Http\Controllers\GoalController;
use App\Http\Controllers\OwnerController;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('/setup', [OwnerController::class, 'showSetup'])->name('setup');
    Route::post('/setup', [OwnerController::class, 'setup']);
    Route::get('/login', [OwnerController::class, 'showLogin'])->name('login');
    Route::post('/login', [OwnerController::class, 'login'])->middleware('throttle:6,1');
});

Route::middleware('auth')->group(function () {
    Route::post('/logout', [OwnerController::class, 'logout'])->name('logout');

    Route::get('/', [DiaryController::class, 'index'])->name('diary');
    Route::post('/foods/{food}/entries', [DiaryController::class, 'store'])->name('entries.store');
    Route::patch('/entries/{entry}', [DiaryController::class, 'update'])->name('entries.update');
    Route::delete('/entries/{entry}', [DiaryController::class, 'destroy'])->name('entries.destroy');

    Route::get('/foods/scan', [FoodController::class, 'create'])->name('foods.scan');
    Route::get('/foods/lookup', [FoodController::class, 'lookup'])->middleware('throttle:30,1')->name('foods.lookup');
    Route::resource('foods', FoodController::class);

    Route::get('/goals', [GoalController::class, 'edit'])->name('goals.edit');
    Route::put('/goals', [GoalController::class, 'update'])->name('goals.update');
});
