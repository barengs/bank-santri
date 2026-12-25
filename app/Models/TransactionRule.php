<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\LogOptions;
use Spatie\Activitylog\Traits\LogsActivity;

class TransactionRule extends Model
{
    use LogsActivity;

    protected $fillable = [
        'transaction_type_id',
        'transaction_item_id',
        'coa_code',
        'entry_type',
        'value_mode',
        'fixed_amount',
        'description',
    ];

    public function transactionType()
    {
        return $this->belongsTo(TransactionType::class);
    }

    public function coa()
    {
        return $this->belongsTo(ChartOfAccount::class, 'coa_code', 'coa_code');
    }

    public function transactionItem()
    {
        return $this->belongsTo(TransactionItem::class);
    }

    // Activity Log
    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logFillable()
            ->logOnlyDirty()
            ->dontSubmitEmptyLogs()
            ->useLogName('master_data');
    }
}
