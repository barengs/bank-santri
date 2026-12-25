<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\LogOptions;
use Spatie\Activitylog\Traits\LogsActivity;

class PaymentRecordItem extends Model
{
    use LogsActivity;

    protected $fillable = [
        'payment_record_id',
        'package_item_id',
        'transaction_item_id',
        'item_name',
        'category',
        'amount',
        'is_saku',
    ];

    public function transactionItem()
    {
        return $this->belongsTo(TransactionItem::class);
    }

    protected $casts = [
        'amount'  => 'decimal:2',
        'is_saku' => 'boolean',
    ];

    public function paymentRecord()
    {
        return $this->belongsTo(PaymentRecord::class, 'payment_record_id');
    }

    // Activity Log
    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logFillable()
            ->logOnlyDirty()
            ->dontSubmitEmptyLogs()
            ->useLogName('payment');
    }
}
