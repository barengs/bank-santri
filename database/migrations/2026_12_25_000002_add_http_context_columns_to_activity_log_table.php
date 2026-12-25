<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $tableName = config('activitylog.table_name', 'activity_log');
        $connection = config('activitylog.database_connection');

        Schema::connection($connection)->table($tableName, function (Blueprint $table) use ($tableName, $connection) {
            if (!Schema::connection($connection)->hasColumn($tableName, 'http_method')) {
                $table->string('http_method', 10)->nullable()->after('event');
                $table->index('http_method', 'activity_log_http_method_idx');
            }

            if (!Schema::connection($connection)->hasColumn($tableName, 'status_code')) {
                $table->unsignedSmallInteger('status_code')->nullable()->after('http_method');
                $table->index('status_code', 'activity_log_status_code_idx');
            }

            if (!Schema::connection($connection)->hasColumn($tableName, 'status')) {
                $table->string('status', 20)->nullable()->after('status_code');
                $table->index('status', 'activity_log_status_idx');
            }

            if (!Schema::connection($connection)->hasColumn($tableName, 'url')) {
                $table->string('url', 500)->nullable()->after('status');
            }

            if (!Schema::connection($connection)->hasColumn($tableName, 'ip_address')) {
                $table->string('ip_address', 45)->nullable()->after('url');
            }

            if (!Schema::connection($connection)->hasColumn($tableName, 'user_agent')) {
                $table->string('user_agent', 500)->nullable()->after('ip_address');
            }

            $table->index('event', 'activity_log_event_idx');
            $table->index('created_at', 'activity_log_created_at_idx');
        });
    }

    public function down(): void
    {
        $tableName = config('activitylog.table_name', 'activity_log');
        $connection = config('activitylog.database_connection');

        Schema::connection($connection)->table($tableName, function (Blueprint $table) use ($tableName, $connection) {
            $table->dropIndex('activity_log_created_at_idx');
            $table->dropIndex('activity_log_event_idx');

            if (Schema::connection($connection)->hasColumn($tableName, 'status')) {
                $table->dropIndex('activity_log_status_idx');
            }
            if (Schema::connection($connection)->hasColumn($tableName, 'status_code')) {
                $table->dropIndex('activity_log_status_code_idx');
            }
            if (Schema::connection($connection)->hasColumn($tableName, 'http_method')) {
                $table->dropIndex('activity_log_http_method_idx');
            }

            $dropColumns = [];
            foreach (['http_method', 'status_code', 'status', 'url', 'ip_address', 'user_agent'] as $col) {
                if (Schema::connection($connection)->hasColumn($tableName, $col)) {
                    $dropColumns[] = $col;
                }
            }

            if (!empty($dropColumns)) {
                $table->dropColumn($dropColumns);
            }
        });
    }
};
