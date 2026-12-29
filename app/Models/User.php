<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;

#[Fillable(['name', 'email', 'password', 'goal_calories', 'goal_protein', 'goal_carbs', 'goal_fat', 'budget_amount', 'budget_period'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'goal_calories' => 'float',
            'goal_protein' => 'float',
            'goal_carbs' => 'float',
            'goal_fat' => 'float',
            'budget_amount' => 'float',
        ];
    }

    /**
     * Food budget for the day, week or month that contains $day, or null when none is set.
     *
     * @return array{limit: float, spent: float, left: float, label: string}|null
     */
    public function budgetFor(Carbon $day): ?array
    {
        if (! $this->budget_amount) {
            return null;
        }

        [$start, $end, $label] = match ($this->budget_period) {
            'day' => [$day, $day, $day->isToday() ? 'today' : 'that day'],
            'week' => [$day->copy()->startOfWeek(Carbon::MONDAY), $day->copy()->endOfWeek(Carbon::SUNDAY), $day->isCurrentWeek() ? 'this week' : 'that week'],
            default => [$day->copy()->startOfMonth(), $day->copy()->endOfMonth(), $day->isCurrentMonth() ? 'this month' : 'in '.$day->format('F Y')],
        };
        $spent = (float) Entry::whereBetween('eaten_on', [$start->toDateString(), $end->toDateString()])->sum('cost');

        return ['limit' => $this->budget_amount, 'spent' => $spent, 'left' => round($this->budget_amount - $spent, 2), 'label' => $label];
    }
}
