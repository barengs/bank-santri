<?php

namespace App\Http\Controllers\Api\Main;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\AccountMovement;
use App\Models\Transaction;
use App\Models\TransactionLedger;
use App\Models\TransactionType;
use App\Services\AccountingService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class TransactionController extends Controller
{
    /**
     * List transaksi dengan filter
     */
    public function index(Request $request)
    {
        $user = auth('api')->user();
        $transactions = Transaction::with(['sourceAccount:account_number,customer_name,product_id', 'destinationAccount:account_number,customer_name,product_id', 'transactionType:id,name,code'])
            ->when($user && method_exists($user, 'getActiveProductId') && !$user->isGlobalProductScope(), function ($q) use ($user) {
                $activeProductId = $user->getActiveProductId();
                $q->where(function ($trxQ) use ($activeProductId) {
                    $trxQ->whereHas('sourceAccount', fn($aq) => $aq->where('product_id', $activeProductId))
                         ->orWhereHas('destinationAccount', fn($aq) => $aq->where('product_id', $activeProductId));
                });
            })
            ->when($request->account_number, function ($q, $an) {
                $q->where(function ($query) use ($an) {
                    $query->where('source_account', $an)
                          ->orWhere('destination_account', $an);
                });
            })
            ->when($request->status, fn($q, $s)  => $q->where('status', $s))
            ->when($request->channel, fn($q, $c) => $q->where('channel', $c))
            ->when($request->reference_number, fn($q, $r) => $q->where('reference_number', $r))
            ->when($request->search, function($q, $s) {
                $q->where(function($query) use ($s) {
                    $query->where('reference_number', 'like', "%{$s}%")
                          ->orWhere('description', 'like', "%{$s}%")
                          ->orWhere('amount', 'like', "%{$s}%");
                });
            })
            ->latest();

        $perPage = (int) $request->get('per_page', 10);
        $perPage = ($perPage <= 0) ? 10 : min($perPage, 500);
        $transactions = $transactions->paginate($perPage);

        // Flatten: tambah field _name agar frontend tidak perlu render object Eloquent
        $transactions->getCollection()->transform(function ($trx) {
            $trx->source_account_name      = $trx->sourceAccount?->customer_name;
            $trx->destination_account_name = $trx->destinationAccount?->customer_name;
            $trx->transaction_type_name    = $trx->transactionType?->name;
            // Buang relasi dari payload agar tidak ada object nested di response
            unset($trx->sourceAccount, $trx->destinationAccount, $trx->transactionType);
            return $trx;
        });

        return response()->json(['status' => 'success', 'data' => $transactions]);
    }

    public function show(string $id)
    {
        $transaction = Transaction::with(['ledgerEntries', 'sourceAccount', 'destinationAccount', 'transactionType'])
            ->findOrFail($id);

        $user = auth('api')->user();
        if ($user && method_exists($user, 'getActiveProductId') && !$user->isGlobalProductScope()) {
            $activeProductId = $user->getActiveProductId();
            $hasAccess = ($transaction->sourceAccount && $transaction->sourceAccount->product_id == $activeProductId)
                || ($transaction->destinationAccount && $transaction->destinationAccount->product_id == $activeProductId);

            if (!$hasAccess) {
                return response()->json([
                    'status'  => 'error',
                    'message' => 'Anda tidak memiliki hak akses untuk transaksi produk bank ini.',
                ], 403);
            }
        }

        return response()->json(['status' => 'success', 'data' => $transaction]);
    }

    /**
     * Store a generic transaction based on TransactionType rules.
     */
    public function store(Request $request)
    {
        $request->validate([
            'transaction_type_id' => 'required|exists:transaction_types,id',
            'amount'              => 'required|numeric|min:0',
            'source_account'      => 'nullable|exists:accounts,account_number',
            'destination_account' => 'nullable|exists:accounts,account_number',
            'description'         => 'nullable|string',
            'channel'             => 'nullable|string',
        ]);

        try {
            $type = TransactionType::findOrFail($request->transaction_type_id);

            $transaction = app(AccountingService::class)->recordTransaction(
                $type->code,
                $request->amount,
                $request->source_account,
                $request->destination_account,
                $request->description,
                $request->channel ?? 'teller'
            );

            return response()->json([
                'status'  => 'success',
                'message' => 'Transaksi berhasil diproses.',
                'data'    => $transaction,
            ], 201);
        } catch (\Exception $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Setoran tunai (Deposit) — akad Wadiah
     */
    public function cashDeposit(Request $request)
    {
        $request->validate([
            'account_number' => 'required|exists:accounts,account_number',
            'amount'         => 'required|numeric|min:1000',
            'description'    => 'nullable|string',
        ]);

        $user = auth('api')->user();
        if ($user && method_exists($user, 'getActiveProductId') && !$user->isGlobalProductScope()) {
            $destAcc = Account::where('account_number', $request->account_number)->first();
            if ($destAcc && $destAcc->product_id != $user->getActiveProductId()) {
                return response()->json([
                    'status'  => 'error',
                    'message' => 'Rekening tujuan bukan merupakan rekening produk binaan Anda.',
                ], 403);
            }
        }

        try {
            $typeCode = TransactionType::where('code', 'TOPUP-SANTRI')->exists() ? 'TOPUP-SANTRI' : 'CASH-DEP';

            $transaction = app(AccountingService::class)->recordTransaction(
                $typeCode,
                $request->amount,
                null,
                $request->account_number,
                $request->description ?? 'Setoran tunai',
                'teller'
            );

            $accountAfter = Account::with('product')->where('account_number', $request->account_number)->first();

            return response()->json([
                'status'  => 'success',
                'message' => 'Setoran tunai berhasil diproses.',
                'data'    => [
                    'transaction'    => $transaction,
                    'account'        => $accountAfter,
                    'balance_after'  => $accountAfter?->balance,
                ],
            ], 201);
        } catch (\Exception $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Penarikan tunai — akad Wadiah
     * KEBIJAKAN: Tanpa limit harian. Aturan penarikan tunai berlaku di
     * luar sistem (operasional teller). Sistem hanya memastikan saldo
     * tidak jatuh di bawah minimum_balance produk.
     */
    public function cashWithdrawal(Request $request)
    {
        $request->validate([
            'account_number' => 'required|exists:accounts,account_number',
            'amount'         => 'required|numeric|min:1000',
            'description'    => 'nullable|string',
        ]);

        try {
            $account = Account::with('product')->where('account_number', $request->account_number)->firstOrFail();

            $user = auth('api')->user();
            if ($user && method_exists($user, 'getActiveProductId') && !$user->isGlobalProductScope()) {
                if ($account->product_id != $user->getActiveProductId()) {
                    return response()->json([
                        'status'  => 'error',
                        'message' => 'Rekening bukan merupakan rekening produk binaan Anda.',
                    ], 403);
                }
            }

            if ($account->status !== 'AKTIF') {
                return response()->json([
                    'status'  => 'error',
                    'message' => "Rekening tidak aktif (Status: {$account->status})."
                ], 422);
            }

            // Guard saldo minimum — penarikan tidak boleh menghabiskan
            // saldo di bawah minimum_balance produk
            $minBalance    = (float) ($account->product->minimum_balance ?? 0);
            $balanceAfter  = (float) $account->balance - (float) $request->amount;

            if ($balanceAfter < $minBalance) {
                return response()->json([
                    'status'  => 'error',
                    'message' => 'Saldo tidak mencukupi. Saldo setelah penarikan harus menyisakan minimal Rp '
                        . number_format($minBalance, 0, ',', '.') . ' (saldo saat ini: Rp '
                        . number_format((float) $account->balance, 0, ',', '.') . ').',
                ], 422);
            }

            $typeCode = TransactionType::where('code', 'WDR-SANTRI')->exists() ? 'WDR-SANTRI' : 'CASH-WDR';

            $transaction = app(AccountingService::class)->recordTransaction(
                $typeCode,
                $request->amount,
                $request->account_number,
                null,
                $request->description ?? 'Penarikan tunai',
                'teller'
            );

            $accountAfter = Account::with('product')->where('account_number', $request->account_number)->first();

            return response()->json([
                'status'  => 'success',
                'message' => 'Penarikan tunai berhasil diproses.',
                'data'    => [
                    'transaction'    => $transaction,
                    'account'        => $accountAfter,
                    'balance_before' => $account->balance,
                    'balance_after'  => $accountAfter?->balance,
                ],
            ], 201);
        } catch (\Exception $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Transfer antar rekening santri — akad Wadiah
     */
    public function fundTransfer(Request $request)
    {
        $request->validate([
            'source_account'      => 'required|exists:accounts,account_number',
            'destination_account' => 'required|exists:accounts,account_number|different:source_account',
            'amount'              => 'required|numeric|min:1000',
            'description'         => 'nullable|string',
        ]);

        $user = auth('api')->user();
        if ($user && method_exists($user, 'getActiveProductId') && !$user->isGlobalProductScope()) {
            $srcAcc = Account::where('account_number', $request->source_account)->first();
            if ($srcAcc && $srcAcc->product_id != $user->getActiveProductId()) {
                return response()->json([
                    'status'  => 'error',
                    'message' => 'Rekening sumber bukan merupakan rekening produk binaan Anda.',
                ], 403);
            }
        }

        try {
            $transaction = app(AccountingService::class)->recordTransaction(
                'FUND-TRF', // Make sure this exists
                $request->amount,
                $request->source_account,
                $request->destination_account,
                $request->description ?? 'Transfer antar rekening',
                'system'
            );

            return response()->json([
                'status'  => 'success',
                'message' => 'Transfer antar rekening berhasil diproses.',
                'data'    => $transaction,
            ], 201);
        } catch (\Exception $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Riwayat transaksi per rekening
     */
    public function getByAccount(string $accountNumber, Request $request)
    {
        $query = AccountMovement::where('account_number', $accountNumber);

        if ($request->filled('start_date')) {
            $query->whereDate('created_at', '>=', $request->get('start_date'));
        }

        if ($request->filled('end_date')) {
            $query->whereDate('created_at', '<=', $request->get('end_date'));
        }

        $search = trim((string) $request->get('search', ''));
        if ($search !== '') {
            $query->where('description', 'like', "%{$search}%");
        }

        $movements = $query->latest()->paginate($request->get('per_page', 20));

        return response()->json(['status' => 'success', 'data' => $movements]);
    }

    /**
     * 7 hari terakhir per rekening
     */
    public function getLast7DaysTransactions(string $accountNumber)
    {
        $movements = AccountMovement::where('account_number', $accountNumber)
            ->where('created_at', '>=', now()->subDays(7))
            ->latest()->get();

        return response()->json(['status' => 'success', 'data' => $movements]);
    }

    /**
     * Reversal transaksi
     */
    public function reverseTransaction(Request $request, string $id)
    {
        $user = auth('api')->user();
        
        // Permission check: hanya user dengan permission transaction.reverse atau super admin
        if (!$user->hasRole('admin') && !$user->can('transaction.reverse')) {
            return response()->json([
                'status' => 'error',
                'message' => 'Anda tidak memiliki izin untuk melakukan reversal transaksi.'
            ], 403);
        }

        return DB::transaction(function () use ($id, $request) {
            $original = Transaction::findOrFail($id);

            if ($original->status === 'reversed') {
                return response()->json(['status' => 'error', 'message' => 'Transaksi sudah pernah di-reverse.'], 409);
            }

            $ref = 'REV-' . date('Ymd') . '-' . strtoupper(Str::random(8));

            // Buat jurnal reversal
            $reversal = Transaction::create([
                'id'                  => Str::uuid(),
                'source_account'      => $original->destination_account,
                'destination_account' => $original->source_account,
                'reference_number'    => $ref,
                'amount'              => $original->amount,
                'description'         => 'REVERSAL: ' . $original->reference_number . ' — ' . ($request->reason ?? ''),
                'status'              => 'success',
                'channel'             => 'system',
                'akad_type'           => $original->akad_type,
            ]);

            // Balik saldo hanya jika transaksi asli benar-benar memutasi saldo rekening
            // (transaksi tagihan / pending / REG-* tidak memiliki AccountMovement sehingga tidak boleh menambah saldo santri)
            $originalMovements = AccountMovement::where('transaction_id', $original->id)->get();

            foreach ($originalMovements as $movement) {
                $acc = Account::where('account_number', $movement->account_number)->lockForUpdate()->firstOrFail();
                $before = $acc->balance;

                if ($movement->type === 'debit') {
                    $acc->balance += $movement->amount;
                    $reversalType = 'credit';
                } else {
                    $acc->balance -= $movement->amount;
                    $reversalType = 'debit';
                }

                $acc->save();

                AccountMovement::create([
                    'account_number' => $acc->account_number,
                    'transaction_id' => $reversal->id,
                    'amount'         => $movement->amount,
                    'type'           => $reversalType,
                    'balance_before' => $before,
                    'balance_after'  => $acc->balance,
                    'description'    => $reversal->description,
                ]);
            }

            // Mirror Jurnal COA untuk Reversal (Debit jadi Kredit, Kredit jadi Debit)
            if ($original->ledgerEntries()->exists()) {
                foreach ($original->ledgerEntries as $entry) {
                    TransactionLedger::create([
                        'transaction_id' => $reversal->id,
                        'coa_code'       => $entry->coa_code,
                        'debit'          => $entry->credit,
                        'credit'         => $entry->debit,
                        'description'    => $reversal->description,
                    ]);
                }
            } else {
                app(AccountingService::class)->ensureLedgerEntries($reversal);
            }

            $original->update(['status' => 'reversed']);

            return response()->json([
                'status'  => 'success',
                'message' => 'Transaksi berhasil di-reverse.',
                'data'    => $reversal,
            ]);
        });
    }

    /**
     * Aktivasi / Konfirmasi transaksi pending (misal pembayaran pendaftaran)
     */
    public function activate(Request $request, string $id)
    {
        $transaction = Transaction::findOrFail($id);

        if ($transaction->status !== 'pending') {
            return response()->json(['status' => 'error', 'message' => 'Hanya transaksi pending yang bisa diaktivasi.'], 400);
        }

        try {
            DB::transaction(function () use ($transaction, $request) {
                if ($request->has('amount')) {
                    $transaction->amount = $request->amount;
                }

                $transaction->status = 'success';
                $transaction->save();

                // Pastikan jurnal umum (ledger COA) terisi dan seimbang dengan nominal terbaru
                app(AccountingService::class)->ensureLedgerEntries($transaction);

                // Hanya terapkan mutasi saldo jika ini bukan transaksi tagihan registrasi.
                // Transaksi REG-* adalah catatan pendapatan bank (jurnal COA),
                // bukan debit/kredit langsung ke rekening santri.
                // Pelunasan biaya pendaftaran terjadi saat top-up + PaymentService.
                $isRegistrationTrx = str_starts_with($transaction->reference_number ?? '', 'REG');

                if (!$isRegistrationTrx) {
                    app(AccountingService::class)->applyBalanceMovement($transaction);
                }
            });

            // Pemicu callback ke SMPT jika ini transaksi registrasi
            $isRegistrationTrx = str_starts_with($transaction->reference_number ?? '', 'REG');
            if ($isRegistrationTrx) {
                try {
                    $smptUrl = config('services.smpt.url');
                    $smptInternalKey = config('services.smpt.internal_key');
                    
                    Http::withHeaders([
                        'X-Internal-Key' => $smptInternalKey,
                        'Accept'         => 'application/json',
                    ])->post("{$smptUrl}/api/internal/transaction/activate-callback", [
                        'reference_number' => $transaction->reference_number,
                        'amount'           => $transaction->amount,
                    ]);
                } catch (\Exception $callbackEx) {
                    Log::error('Failed to notify SMPT on registration payment callback: ' . $callbackEx->getMessage());
                }
            }

            return response()->json([
                'status'  => 'success',
                'message' => 'Pembayaran berhasil dikonfirmasi.',
                'data'    => $transaction->load(['sourceAccount', 'destinationAccount']),
            ]);
        } catch (\Exception $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Store internal transaction from SMPT registration
     */
    public function storeInternal(Request $request) 
    {
        $request->validate([
            'transaction_type_id' => 'required|exists:transaction_types,id',
            'amount' => 'required|numeric',
            'source_account' => 'required|exists:accounts,account_number',
            'reference_number' => 'required|string',
            'channel' => 'required|string',
            'description' => 'required|string',
        ]);

        try {
            $type = TransactionType::findOrFail($request->transaction_type_id);

            $transaction = app(AccountingService::class)->recordTransaction(
                $type->code,
                $request->amount,
                $request->source_account,
                null, // destination_account
                $request->description,
                $request->channel,
                [
                    'reference_number' => $request->reference_number,
                    'status' => 'pending',
                ]
            );

            return response()->json([
                'status' => 'success',
                'data' => $transaction
            ], 201);
        } catch (\Exception $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Get transaction history for account via internal API.
     */
    public function getByAccountInternal(string $accountNumber, Request $request)
    {
        $query = AccountMovement::where('account_number', $accountNumber);

        if ($request->filled('start_date')) {
            $query->whereDate('created_at', '>=', $request->get('start_date'));
        }

        if ($request->filled('end_date')) {
            $query->whereDate('created_at', '<=', $request->get('end_date'));
        }

        $movements = $query
            ->latest()
            ->paginate($request->get('per_page', 20));

        return response()->json([
            'status' => 'success',
            'data' => $movements
        ]);
    }

    /**
     * Print Daftar Transaksi sebagai PDF.
     * Filter: account_number, status, channel, date_from, date_to, search
     */
    public function printPdf(Request $request)
    {
        $query = Transaction::with([
                'sourceAccount:account_number,customer_name',
                'destinationAccount:account_number,customer_name',
                'transactionType:id,name,code',
            ])
            ->when($request->account_number, function ($q, $an) {
                $q->where(function ($query) use ($an) {
                    $query->where('source_account', $an)
                          ->orWhere('destination_account', $an);
                });
            })
            ->when($request->status, fn($q, $s)  => $q->where('status', $s))
            ->when($request->channel, fn($q, $c) => $q->where('channel', $c))
            ->when($request->date_from, fn($q, $d) => $q->whereDate('created_at', '>=', $d))
            ->when($request->date_to,   fn($q, $d) => $q->whereDate('created_at', '<=', $d))
            ->when($request->search, function ($q, $s) {
                $q->where(function ($query) use ($s) {
                    $query->where('reference_number', 'like', "%{$s}%")
                          ->orWhere('description', 'like', "%{$s}%");
                });
            })
            ->orderBy('created_at', 'desc')
            ->limit(500); // batas agar PDF tidak terlalu besar

        $transactions = $query->get()->map(function ($trx) {
            $trx->source_account_name      = $trx->sourceAccount?->customer_name;
            $trx->destination_account_name = $trx->destinationAccount?->customer_name;
            $trx->transaction_type_name    = $trx->transactionType?->name;
            return $trx;
        });

        $pdf = \Barryvdh\DomPDF\Facade\Pdf::loadView('pdf.transactions', [
            'transactions' => $transactions,
            'filters'      => $request->only(['account_number', 'status', 'channel', 'date_from', 'date_to', 'search']),
            'generated_at' => now()->format('d M Y H:i:s'),
        ])->setPaper('a4', 'landscape');

        return $pdf->download('transaksi_' . now()->format('Y-m-d_H-i-s') . '.pdf');
    }

    /**
     * Print Bukti Transaksi tunggal sebagai PDF.
     */
    public function printDetailPdf(string $id)
    {
        $transaction = Transaction::with([
            'ledgerEntries',
            'sourceAccount',
            'destinationAccount',
            'transactionType',
        ])->findOrFail($id);

        $pdf = \Barryvdh\DomPDF\Facade\Pdf::loadView('pdf.transaction-detail', [
            'transaction'  => $transaction,
            'generated_at' => now()->format('d M Y H:i:s'),
        ])->setPaper([0, 0, 226.77, 453.54]); // thermal 80mm

        return $pdf->download('bukti_transaksi_' . $transaction->reference_number . '.pdf');
    }

    /**
     * Export Daftar Transaksi ke Excel.
     * Filter: account_number, status, channel, date_from, date_to, search
     */
    public function exportExcel(Request $request)
    {
        return \Maatwebsite\Excel\Facades\Excel::download(new \App\Exports\TransactionExport($request), 'laporan_transaksi_' . date('Y-m-d_H-i-s') . '.xlsx');
    }
}

