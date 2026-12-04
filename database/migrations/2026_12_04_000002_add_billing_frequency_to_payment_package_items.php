<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_package_items', function (Blueprint $table) {
            $table->string('billing_frequency', 20)->default('monthly')->after('is_saku')
                ->comment('monthly = rutin bulanan, once = sekali di target_period (YYYY-MM), yearly = tahunan di bulan tertentu (01-12)');
            $table->string('target_period', 10)->nullable()->after('billing_frequency')
                ->comment('YYYY-MM untuk once, atau MM (01-12) untuk yearly');
        });
    }

    public function down(): void
    {
        Schema::table('payment_package_items', function (Blueprint $table) {
            $table->dropColumn(['billing_frequency', 'target_period']);
        });
    }
};
