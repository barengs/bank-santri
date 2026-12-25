<?php

namespace App\Models;

use App\Support\AuditContext;
use Illuminate\Support\Facades\Schema;
use Spatie\Activitylog\Models\Activity;

class ActivityLog extends Activity
{
    private static bool $httpColumnsVerified = false;

    protected $casts = [
        'properties'  => 'collection',
        'status_code' => 'integer',
    ];

    public static function hasHttpContextColumns(): bool
    {
        if (self::$httpColumnsVerified) {
            return true;
        }

        $instance = new static();
        $hasColumn = Schema::connection($instance->getConnectionName())
            ->hasColumn($instance->getTable(), 'http_method');

        if ($hasColumn && !app()->runningUnitTests()) {
            self::$httpColumnsVerified = true;
        }

        return $hasColumn;
    }

    protected static function booted(): void
    {
        static::creating(function (ActivityLog $activity) {
            if (self::hasHttpContextColumns()) {
                if (AuditContext::isActive()) {
                    $ctx = AuditContext::get();
                    $activity->http_method = $activity->http_method ?: $ctx['http_method'];
                    $activity->url         = $activity->url ?: $ctx['url'];
                    $activity->ip_address  = $activity->ip_address ?: $ctx['ip_address'];
                    $activity->user_agent  = $activity->user_agent ?: $ctx['user_agent'];
                } else {
                    $activity->http_method = $activity->http_method ?: 'CLI';
                    $activity->status      = $activity->status ?: 'success';
                }
            } else {
                unset(
                    $activity->http_method,
                    $activity->status_code,
                    $activity->status,
                    $activity->url,
                    $activity->ip_address,
                    $activity->user_agent
                );
            }

            if (empty($activity->causer_id) && auth('api')->check()) {
                $user = auth('api')->user();
                if ($user) {
                    $activity->causer_type = $user->getMorphClass();
                    $activity->causer_id   = (string) $user->getKey();
                }
            }
        });
    }
}
