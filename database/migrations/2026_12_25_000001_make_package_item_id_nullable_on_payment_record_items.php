<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_record_items', function (Blueprint $table) {
            $table->dropForeign(['package_item_id']);
        });

        Schema::table('payment_record_items', function (Blueprint $table) {
            $table->unsignedBigInteger('package_item_id')->nullable()->change();
            $table->foreign('package_item_id')
                ->references('id')
                ->on('payment_package_items')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('payment_record_items', function (Blueprint $table) {
            $table->dropForeign(['package_item_id']);
        });

        Schema::table('payment_record_items', function (Blueprint $table) {
            $table->foreign('package_item_id')
                ->references('id')
                ->on('payment_package_items');
        });
    }
};
