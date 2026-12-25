<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\LogOptions;
use Spatie\Activitylog\Traits\LogsActivity;

class PaymentPackageItem extends Model
{
    use LogsActivity;

    protected $fillable = [
        'package_id',
        'transaction_item_id',
        'item_name',
        'category',
        'amount',
        'is_saku',
        'billing_frequency',
        'target_period',
    ];

    public function transactionItem()
    {
        return $this->belongsTo(TransactionItem::class);
    }

    protected $casts = [
        'amount'  => 'decimal:2',
        'is_saku' => 'boolean',
    ];

    public function package()
    {
        return $this->belongsTo(PaymentPackage::class, 'package_id');
    }

    // Activity Log
    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logFillable()
            ->logOnlyDirty()
            ->dontSubmitEmptyLogs()
            ->useLogName('payment_package');
    }
}
