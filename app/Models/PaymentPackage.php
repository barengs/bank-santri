<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\Traits\LogsActivity;
use Spatie\Activitylog\LogOptions;

class PaymentPackage extends Model
{
    use HasFactory, LogsActivity;

    protected $fillable = [
        'package_code',
        'package_name',
        'description',
        'academic_year',
        'semester',
        'total_amount',
        'saku_amount',
        'is_active',
    ];

    protected $casts = [
        'total_amount' => 'decimal:2',
        'saku_amount'  => 'decimal:2',
        'is_active'    => 'boolean',
    ];

    public function items()
    {
        return $this->hasMany(PaymentPackageItem::class, 'package_id');
    }

    public function paymentRecords()
    {
        return $this->hasMany(PaymentRecord::class, 'package_id');
    }

    /**
     * Ambil item paket yang berlaku untuk periode tertentu (format YYYY-MM).
     * - monthly: selalu berlaku
     * - once: hanya berlaku jika YYYY-MM cocok dengan target_period
     * - yearly: hanya berlaku jika bulan (01-12) cocok dengan target_period
     */
    public function getItemsForPeriod(?string $billPeriod = null)
    {
        $period = $billPeriod ?: now()->format('Y-m');
        $month = strlen($period) >= 7 ? substr($period, 5, 2) : null;

        return $this->items->filter(function ($item) use ($period, $month) {
            $freq = $item->billing_frequency ?: 'monthly';
            if ($freq === 'monthly') {
                return true;
            }
            if ($freq === 'once') {
                return !empty($item->target_period) && $item->target_period === $period;
            }
            if ($freq === 'yearly') {
                return !empty($item->target_period) && $month !== null
                    && str_pad((string) ((int) $item->target_period), 2, '0', STR_PAD_LEFT) === $month;
            }
            return true;
        })->values();
    }

    /**
     * Re-compute total_amount dan saku_amount dari items (berdasarkan komponen rutin bulanan, atau seluruh item jika tidak ada item bulanan).
     */
    public function recalculateTotals(): void
    {
        $allItems = $this->items()->get();
        $this->setRelation('items', $allItems);
        $routineItems = $allItems->filter(fn($i) => ($i->billing_frequency ?: 'monthly') === 'monthly');
        $items = $routineItems->isNotEmpty() ? $routineItems : $allItems;
        $baseTotal = $items->sum('amount');
        
        $multiplier = 1.0;
        $semester = (string) $this->semester;
        if (in_array($semester, ['10', '10_bulan', '10bulan', '10 Bulan'])) {
            $multiplier = 10.0;
        } elseif (in_array($semester, ['5', '5_bulan', '5bulan', '5 Bulan'])) {
            $multiplier = 5.0;
        } elseif (in_array($semester, ['3', '3_bulan', '3bulan', '3 Bulan'])) {
            $multiplier = 3.0;
        } elseif (in_array($semester, ['6', '6_bulan', '6bulan', '6 Bulan'])) {
            $multiplier = 6.0;
        } elseif (in_array($semester, ['12', '12_bulan', '12bulan', '12 Bulan'])) {
            $multiplier = 12.0;
        } else {
            $multiplier = 1.0;
        }

        $this->total_amount = (string) ($baseTotal * $multiplier);
        $this->saku_amount  = (string) ($items->where('is_saku', true)->sum('amount') * $multiplier);
        $this->save();
    }

    // Activity Log
    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['package_name', 'total_amount', 'is_active'])
            ->logOnlyDirty()
            ->dontSubmitEmptyLogs()
            ->useLogName('payment_package');
    }
}
