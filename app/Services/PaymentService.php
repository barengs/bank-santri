<?php

namespace App\Services;

use App\Models\Account;
use App\Models\AccountMovement;
use App\Models\PaymentPackage;
use App\Models\PaymentRecord;
use App\Models\PaymentRecordItem;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PaymentService
{
    /**
     * Proses pembayaran paket untuk santri.
     * Mengurangi saldo untuk item non-saku, dan mengalokasikan kembali porsi saku.
     */
    public function processPayment(string $accountNumber, int $packageId, ?int $topUpRequestId = null, ?string $notes = null)
    {
        return DB::transaction(function () use ($accountNumber, $packageId, $topUpRequestId, $notes) {
            $account = Account::where('account_number', $accountNumber)
                ->lockForUpdate()->firstOrFail();
            $package = PaymentPackage::with('items')->findOrFail($packageId);

            if ($account->status !== 'AKTIF') {
                throw new \Exception('Rekening tidak aktif.');
            }

            if (!$package->is_active) {
                throw new \Exception('Paket tidak aktif.');
            }

            // Cegah pembayaran ganda untuk paket yang sama
            $alreadyPaid = PaymentRecord::where('account_number', $accountNumber)
                ->where('package_id', $packageId)
                ->where('status', 'paid')
                ->exists();
            if ($alreadyPaid) {
                throw new \Exception('Paket pembayaran ini sudah dilunasi.');
            }

            $nonSakuItems = $package->items->where('is_saku', false);
            $sakuItems    = $package->items->where('is_saku', true);
            $nonSakuTotal = $nonSakuItems->sum('amount');
            $sakuTotal    = $sakuItems->sum('amount');
            $totalNeeded  = $package->total_amount;

            if ($account->balance < $totalNeeded) {
                throw new \Exception("Saldo tidak mencukupi. Dibutuhkan Rp " . number_format((float) $totalNeeded, 0, ',', '.') . ", saldo tersedia Rp " . number_format((float) $account->balance, 0, ',', '.'));
            }

            $ref = 'PAY-' . date('Ymd') . '-' . strtoupper(Str::random(8));

            // 1. Catat Payment Record (Internal Bank Santri)
            $record = PaymentRecord::create([
                'account_number'    => $account->account_number,
                'package_id'        => $package->id,
                'top_up_request_id' => $topUpRequestId,
                'reference_number'  => $ref,
                'total_amount'      => $nonSakuTotal,
                'saku_allocated'    => $sakuTotal,
                'status'            => 'paid',
                'paid_at'           => now(),
                'processed_by'      => auth('api')->id(),
                'notes'             => $notes,
            ]);

            // Catat detail item & Proses Transaksi Per Item
            foreach ($package->items as $item) {
                PaymentRecordItem::create([
                    'payment_record_id'   => $record->id,
                    'package_item_id'     => $item->id,
                    'transaction_item_id' => $item->transaction_item_id,
                    'item_name'           => $item->item_name,
                    'category'            => $item->category,
                    'amount'              => $item->amount,
                    'is_saku'             => $item->is_saku,
                ]);

                // Jika bukan saku, buat transaksi accounting terpisah per item
                if (!$item->is_saku && $item->amount > 0) {
                    // Wajib terkoneksi ke Master Rincian Transaksi (Enforced by Controller/UI)
                    if ($item->transactionItem) {
                        app(\App\Services\AccountingService::class)->recordPackageItemTransaction(
                            $item->transactionItem,
                            $item->amount,
                            $account->account_number,
                            $item->transactionItem->destination_account,
                            "Pembayaran {$item->item_name} [{$ref}]",
                            'system',
                            ['reference_number' => $ref . '-' . $item->id]
                        );
                    }
                }
            }

            // Otomatis alokasikan ke tagihan santri jika ada tagihan yang belum lunas (FIFO)
            app(\App\Services\BillingService::class)->allocatePaymentFifo(
                $account->account_number,
                $record->id,
                (float) $package->total_amount
            );

            return $record;
        });
    }

    /**
     * Proses pembayaran paket langsung dari setoran tunai/transfer (tanpa mengendap di saldo santri).
     * Item non-saku langsung dikirim ke destination_account masing-masing item;
     * hanya item is_saku yang dikreditkan ke rekening santri.
     */
    public function processDirectPackagePayment(
        string $accountNumber,
        int $packageId,
        string $channel = 'teller',
        ?int $topUpRequestId = null,
        ?string $notes = null,
        ?string $referenceNumber = null
    ): PaymentRecord {
        return DB::transaction(function () use ($accountNumber, $packageId, $channel, $topUpRequestId, $notes, $referenceNumber) {
            $account = Account::where('account_number', $accountNumber)
                ->lockForUpdate()->firstOrFail();
            $package = PaymentPackage::with('items.transactionItem')->findOrFail($packageId);

            if ($account->status !== 'AKTIF') {
                throw new \Exception('Rekening santri tidak aktif.');
            }

            if (!$package->is_active) {
                throw new \Exception('Paket pembayaran tidak aktif.');
            }

            $nonSakuItems = $package->items->where('is_saku', false);
            $sakuItems    = $package->items->where('is_saku', true);
            $nonSakuTotal = $nonSakuItems->sum('amount');
            $sakuTotal    = $sakuItems->sum('amount');

            $ref = $referenceNumber ?: ('PAY-' . date('Ymd') . '-' . strtoupper(Str::random(8)));

            $record = PaymentRecord::create([
                'account_number'    => $account->account_number,
                'package_id'        => $package->id,
                'top_up_request_id' => $topUpRequestId,
                'reference_number'  => $ref,
                'total_amount'      => $nonSakuTotal,
                'saku_allocated'    => $sakuTotal,
                'status'            => 'paid',
                'paid_at'           => now(),
                'processed_by'      => auth('api')->id(),
                'notes'             => $notes,
            ]);

            foreach ($package->items as $item) {
                PaymentRecordItem::create([
                    'payment_record_id'   => $record->id,
                    'package_item_id'     => $item->id,
                    'transaction_item_id' => $item->transaction_item_id,
                    'item_name'           => $item->item_name,
                    'category'            => $item->category,
                    'amount'              => $item->amount,
                    'is_saku'             => $item->is_saku,
                ]);

                if ((float) $item->amount <= 0) {
                    continue;
                }

                if ($item->is_saku) {
                    // Porsi uang saku dikreditkan ke saldo rekening tabungan santri
                    $before = $account->balance;
                    $account->balance += (float) $item->amount;
                    $account->save();

                    $txSaku = \App\Models\Transaction::create([
                        'id'                  => Str::uuid(),
                        'transaction_type_id' => null,
                        'source_account'      => null,
                        'destination_account' => $account->account_number,
                        'reference_number'    => $ref . '-SAKU-' . $item->id,
                        'amount'              => (float) $item->amount,
                        'description'         => "Porsi Uang Saku Paket {$package->package_name} [{$ref}]",
                        'status'              => 'success',
                        'channel'             => $channel,
                        'akad_type'           => 'wadiah',
                    ]);

                    AccountMovement::create([
                        'account_number' => $account->account_number,
                        'transaction_id' => $txSaku->id,
                        'amount'         => (float) $item->amount,
                        'type'           => 'credit',
                        'balance_before' => $before,
                        'balance_after'  => $account->balance,
                        'description'    => $txSaku->description,
                    ]);

                    \App\Models\TransactionLedger::create([
                        'transaction_id' => $txSaku->id,
                        'coa_code'       => '1101',
                        'debit'          => (float) $item->amount,
                        'credit'         => 0,
                        'description'    => $txSaku->description,
                    ]);

                    \App\Models\TransactionLedger::create([
                        'transaction_id' => $txSaku->id,
                        'coa_code'       => '2100',
                        'debit'          => 0,
                        'credit'         => (float) $item->amount,
                        'description'    => $txSaku->description,
                    ]);
                } elseif ($item->transactionItem) {
                    // Item non-saku langsung disalurkan dari kas setoran (source=null) ke destination_account
                    app(\App\Services\AccountingService::class)->recordPackageItemTransaction(
                        $item->transactionItem,
                        (float) $item->amount,
                        null,
                        $item->transactionItem->destination_account,
                        "Pembayaran {$item->item_name} ({$package->package_name}) [{$ref}]",
                        $channel,
                        ['reference_number' => $ref . '-' . $item->id]
                    );
                }
            }

            return $record;
        });
    }
}
