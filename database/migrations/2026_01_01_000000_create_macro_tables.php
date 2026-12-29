<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->decimal('goal_calories', 8, 2)->nullable();
            $table->decimal('goal_protein', 8, 2)->nullable();
            $table->decimal('goal_carbs', 8, 2)->nullable();
            $table->decimal('goal_fat', 8, 2)->nullable();
        });

        Schema::create('foods', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120);
            $table->string('brand', 120)->nullable();
            $table->string('source', 10)->default('manual');
            $table->string('unit', 2)->default('g');
            // The macros below are for this amount of the food, exactly as printed on the label.
            $table->decimal('basis_amount', 8, 2)->default(100);
            $table->decimal('calories', 8, 2);
            $table->decimal('protein', 8, 2);
            $table->decimal('carbs', 8, 2);
            $table->decimal('fat', 8, 2);
            $table->decimal('serving_size', 8, 2)->nullable();
            $table->timestamps();
        });

        Schema::create('entries', function (Blueprint $table) {
            $table->id();
            // Name and macros are copied, so editing or deleting a food never rewrites past days.
            $table->foreignId('food_id')->nullable()->constrained('foods')->nullOnDelete();
            $table->string('food_name', 120);
            $table->date('eaten_on')->index();
            $table->string('meal', 10);
            $table->decimal('amount', 8, 2);
            $table->string('unit', 2);
            $table->decimal('calories', 10, 2);
            $table->decimal('protein', 10, 2);
            $table->decimal('carbs', 10, 2);
            $table->decimal('fat', 10, 2);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('entries');
        Schema::dropIfExists('foods');
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn([
            'goal_calories', 'goal_protein', 'goal_carbs', 'goal_fat',
        ]));
    }
};
