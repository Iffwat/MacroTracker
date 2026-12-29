<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The amount of food, in the food's own unit, that the price pays for.
        Schema::table('foods', fn (Blueprint $table) => $table->decimal('package_size', 8, 2)->nullable());
        // Null means the cost is unknown, which is not the same as free.
        Schema::table('entries', fn (Blueprint $table) => $table->decimal('cost', 10, 2)->nullable());
        Schema::table('users', function (Blueprint $table) {
            $table->decimal('budget_amount', 10, 2)->nullable();
            $table->string('budget_period', 5)->default('month');
        });
    }

    public function down(): void
    {
        Schema::table('foods', fn (Blueprint $table) => $table->dropColumn('package_size'));
        Schema::table('entries', fn (Blueprint $table) => $table->dropColumn('cost'));
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn(['budget_amount', 'budget_period']));
    }
};
