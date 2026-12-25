<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\LogOptions;
use Spatie\Activitylog\Traits\LogsActivity;

class KoperasiMerchant extends Model
{
    use LogsActivity;

    protected $fillable = [
        'name',
        'account_number',
        'api_key_hash',
        'is_active',
        'notes',
        'last_used_at',
        'created_by',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'last_used_at' => 'datetime',
    ];

    protected $hidden = [
        'api_key_hash',
    ];

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function account()
    {
        return $this->belongsTo(Account::class, 'account_number', 'account_number');
    }

    // Activity Log (exclude api_key_hash & last_used_at untuk keamanan dan hindari noise)
    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logFillable()
            ->logExcept(['api_key_hash', 'last_used_at'])
            ->logOnlyDirty()
            ->dontSubmitEmptyLogs()
            ->useLogName('koperasi');
    }
}
