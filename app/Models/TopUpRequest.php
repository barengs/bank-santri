<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\LogOptions;
use Spatie\Activitylog\Traits\LogsActivity;

class TopUpRequest extends Model
{
    use LogsActivity;

    protected $fillable = [
        'account_number',
        'payment_package_id',
        'student_id',        // ID di smpt (untuk referensi)
        'amount',
        'channel',           // cash | bank_transfer | midtrans
        'status',            // pending | waiting_verification | success | failed
        'payment_ref',       // order_id Midtrans / no. referensi transfer
        'payment_proof',     // path foto bukti transfer
        'addon_item_ids',    // array id transaction_items yang dipilih
        'requested_by_type', // wali | teller
        'verified_by',       // admin user_id
        'verified_at',
        'notes',
    ];

    protected $casts = [
        'amount'         => 'decimal:2',
        'addon_item_ids' => 'array',
        'verified_at'    => 'datetime',
    ];

    protected $appends = [
        'payment_proof_url',
    ];

    public function getPaymentProofUrlAttribute(): ?string
    {
        if (empty($this->payment_proof) || empty($this->id)) {
            return null;
        }

        return "/api/main/top-up/{$this->id}/proof";
    }

    public function account()
    {
        return $this->belongsTo(Account::class, 'account_number', 'account_number');
    }

    public function package()
    {
        return $this->belongsTo(PaymentPackage::class, 'payment_package_id');
    }

    // Activity Log
    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logFillable()
            ->logOnlyDirty()
            ->dontSubmitEmptyLogs()
            ->useLogName('top_up');
    }
}
