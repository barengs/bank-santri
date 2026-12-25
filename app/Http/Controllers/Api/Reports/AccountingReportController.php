<?php

namespace App\Http\Controllers\Api\Reports;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\Product;
use App\Models\TransactionItem;
use App\Models\TransactionLedger;
use App\Models\ChartOfAccount;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AccountingReportController extends Controller
{
    /**
     * Jurnal Umum - Semua entry buku besar (Double-Entry General Journal)
     */
    public function journal(Request $request)
    {
        $perPage   = (int) $request->get('per_page', 20);
        $perPage   = ($perPage <= 0) ? 20 : min($perPage, 500);
        $startDate = $request->get('start_date');
        $endDate   = $request->get('end_date');
        $search    = $request->get('search');

        $query = TransactionLedger::with(['transaction', 'coa'])
            ->join('transactions', 'transaction_ledgers.transaction_id', '=', 'transactions.id')
            ->select('transaction_ledgers.*')
            ->orderBy('transactions.created_at', 'desc');

        if (!empty($startDate)) {
            $query->whereDate('transactions.created_at', '>=', $startDate);
        }
        if (!empty($endDate)) {
            $query->whereDate('transactions.created_at', '<=', $endDate);
        }
        if (!empty($search)) {
            $query->where(function ($q) use ($search) {
                $q->where('transaction_ledgers.description', 'like', "%{$search}%")
                  ->orWhere('transaction_ledgers.coa_code', 'like', "%{$search}%")
                  ->orWhere('transactions.reference_number', 'like', "%{$search}%");
            });
        }

        return response()->json([
            'status' => 'success',
            'data'   => $query->paginate($perPage)
        ]);
    }

    /**
     * Neraca Saldo (Trial Balance)
     */
    public function trialBalance(Request $request)
    {
        $endDate = $request->get('end_date', now()->format('Y-m-d'));

        $ledgers = DB::table('transaction_ledgers')
            ->join('transactions', 'transaction_ledgers.transaction_id', '=', 'transactions.id')
            ->join('chart_of_accounts', 'transaction_ledgers.coa_code', '=', 'chart_of_accounts.coa_code')
            ->whereDate('transactions.created_at', '<=', $endDate)
            ->select(
                'chart_of_accounts.coa_code',
                'chart_of_accounts.account_name as coa_name',
                'chart_of_accounts.account_type',
                DB::raw('SUM(transaction_ledgers.debit) as total_debit'),
                DB::raw('SUM(transaction_ledgers.credit) as total_credit')
            )
            ->groupBy('chart_of_accounts.coa_code', 'chart_of_accounts.account_name', 'chart_of_accounts.account_type')
            ->orderBy('chart_of_accounts.coa_code')
            ->get();

        $data = $ledgers->map(function ($row) {
            $isDebitNormal = in_array(strtolower($row->account_type ?? ''), ['asset', 'expense']);
            $balance = $isDebitNormal
                ? ($row->total_debit - $row->total_credit)
                : ($row->total_credit - $row->total_debit);

            return [
                'coa_code'     => $row->coa_code,
                'coa_name'     => $row->coa_name,
                'account_type' => $row->account_type,
                'debit'        => (float) $row->total_debit,
                'credit'       => (float) $row->total_credit,
                'balance'      => (float) $balance,
            ];
        });

        return response()->json([
            'status' => 'success',
            'data'   => $data,
            'meta'   => [
                'total_debit'  => (float) $data->sum('debit'),
                'total_credit' => (float) $data->sum('credit'),
                'is_balanced'  => abs($data->sum('debit') - $data->sum('credit')) < 0.01,
            ]
        ]);
    }

    /**
     * Laporan Laba Rugi (Profit & Loss)
     */
    public function profitLoss(Request $request)
    {
        $startDate = $request->get('start_date', now()->startOfMonth()->format('Y-m-d'));
        $endDate   = $request->get('end_date', now()->format('Y-m-d'));

        $ledgers = DB::table('transaction_ledgers')
            ->join('transactions', 'transaction_ledgers.transaction_id', '=', 'transactions.id')
            ->join('chart_of_accounts', 'transaction_ledgers.coa_code', '=', 'chart_of_accounts.coa_code')
            ->whereBetween('transactions.created_at', [$startDate . ' 00:00:00', $endDate . ' 23:59:59'])
            ->whereIn('chart_of_accounts.account_type', ['revenue', 'expense'])
            ->select(
                'chart_of_accounts.account_type',
                'chart_of_accounts.coa_code',
                'chart_of_accounts.account_name as coa_name',
                DB::raw('SUM(transaction_ledgers.credit) as total_credit'),
                DB::raw('SUM(transaction_ledgers.debit) as total_debit')
            )
            ->groupBy('chart_of_accounts.account_type', 'chart_of_accounts.coa_code', 'chart_of_accounts.account_name')
            ->orderBy('chart_of_accounts.coa_code')
            ->get();

        $revenue = $ledgers->where('account_type', 'revenue')->map(function ($row) {
            return [
                'coa_code' => $row->coa_code,
                'coa_name' => $row->coa_name,
                'balance'  => (float) ($row->total_credit - $row->total_debit),
            ];
        })->values();

        $expense = $ledgers->where('account_type', 'expense')->map(function ($row) {
            return [
                'coa_code' => $row->coa_code,
                'coa_name' => $row->coa_name,
                'balance'  => (float) ($row->total_debit - $row->total_credit),
            ];
        })->values();

        $totalRevenue = (float) $revenue->sum('balance');
        $totalExpense = (float) $expense->sum('balance');

        return response()->json([
            'status' => 'success',
            'data'   => [
                'revenue'       => $revenue,
                'expense'       => $expense,
                'total_revenue' => $totalRevenue,
                'total_expense' => $totalExpense,
                'net_profit'    => $totalRevenue - $totalExpense,
            ]
        ]);
    }

    /**
     * Neraca (Balance Sheet)
     */
    public function balanceSheet(Request $request)
    {
        $endDate = $request->get('end_date', now()->format('Y-m-d'));

        $ledgers = DB::table('transaction_ledgers')
            ->join('transactions', 'transaction_ledgers.transaction_id', '=', 'transactions.id')
            ->join('chart_of_accounts', 'transaction_ledgers.coa_code', '=', 'chart_of_accounts.coa_code')
            ->whereDate('transactions.created_at', '<=', $endDate)
            ->whereIn('chart_of_accounts.account_type', ['asset', 'liability', 'equity'])
            ->select(
                'chart_of_accounts.account_type',
                'chart_of_accounts.coa_code',
                'chart_of_accounts.account_name as coa_name',
                DB::raw('SUM(transaction_ledgers.debit) as total_debit'),
                DB::raw('SUM(transaction_ledgers.credit) as total_credit')
            )
            ->groupBy('chart_of_accounts.account_type', 'chart_of_accounts.coa_code', 'chart_of_accounts.account_name')
            ->orderBy('chart_of_accounts.coa_code')
            ->get();

        $assets = $ledgers->where('account_type', 'asset')->map(function ($row) {
            return [
                'coa_code' => $row->coa_code,
                'coa_name' => $row->coa_name,
                'balance'  => (float) ($row->total_debit - $row->total_credit),
            ];
        })->values();

        $liabilities = $ledgers->where('account_type', 'liability')->map(function ($row) {
            return [
                'coa_code' => $row->coa_code,
                'coa_name' => $row->coa_name,
                'balance'  => (float) ($row->total_credit - $row->total_debit),
            ];
        })->values();

        $equity = $ledgers->where('account_type', 'equity')->map(function ($row) {
            return [
                'coa_code' => $row->coa_code,
                'coa_name' => $row->coa_name,
                'balance'  => (float) ($row->total_credit - $row->total_debit),
            ];
        })->values();

        // Hitung Laba (Rugi) Periode Berjalan dari pendapatan dan beban sampai endDate
        $plQuery = DB::table('transaction_ledgers')
            ->join('transactions', 'transaction_ledgers.transaction_id', '=', 'transactions.id')
            ->join('chart_of_accounts', 'transaction_ledgers.coa_code', '=', 'chart_of_accounts.coa_code')
            ->whereDate('transactions.created_at', '<=', $endDate)
            ->whereIn('chart_of_accounts.account_type', ['revenue', 'expense'])
            ->select(
                'chart_of_accounts.account_type',
                DB::raw('SUM(transaction_ledgers.credit) as total_credit'),
                DB::raw('SUM(transaction_ledgers.debit) as total_debit')
            )
            ->groupBy('chart_of_accounts.account_type')
            ->get();

        $revRow = $plQuery->where('account_type', 'revenue')->first();
        $expRow = $plQuery->where('account_type', 'expense')->first();
        $curRevenue = (float) (($revRow?->total_credit ?? 0) - ($revRow?->total_debit ?? 0));
        $curExpense = (float) (($expRow?->total_debit ?? 0) - ($expRow?->total_credit ?? 0));
        $currentEarnings = $curRevenue - $curExpense;

        if (abs($currentEarnings) > 0.001) {
            $equity->push([
                'coa_code' => '3999',
                'coa_name' => 'Laba (Rugi) Periode Berjalan',
                'balance'  => (float) $currentEarnings,
            ]);
        }

        $totalAssets = (float) $assets->sum('balance');
        $totalLiabilities = (float) $liabilities->sum('balance');
        $totalEquity = (float) $equity->sum('balance');
        $totalLiabAndEquity = $totalLiabilities + $totalEquity;

        return response()->json([
            'status' => 'success',
            'data'   => [
                'assets'                         => $assets,
                'liabilities'                    => $liabilities,
                'equity'                         => $equity,
                'total_assets'                   => $totalAssets,
                'total_liabilities'              => $totalLiabilities,
                'total_equity'                   => $totalEquity,
                'total_liabilities_and_equity'   => $totalLiabAndEquity,
                'is_balanced'                    => abs($totalAssets - $totalLiabAndEquity) < 1,
            ]
        ]);
    }

    /**
     * Buku Besar (General Ledger per Account)
     */
    public function generalLedger(Request $request)
    {
        // Default to Kas Utama if no COA code is provided
        $coaCode = $request->get('coa_code', '1101');
        $startDate = $request->get('start_date', now()->startOfMonth()->format('Y-m-d'));
        $endDate = $request->get('end_date', now()->format('Y-m-d'));

        $coa = ChartOfAccount::where('coa_code', $coaCode)->first();

        if (!$coa) {
            return response()->json([
                'status' => 'error',
                'message' => 'Akun COA tidak ditemukan'
            ], 404);
        }

        $isDebitNormal = in_array(strtolower($coa->account_type), ['asset', 'expense']);

        // Calculate Opening Balance (Saldo Awal) before start_date
        $openingQuery = DB::table('transaction_ledgers')
            ->join('transactions', 'transaction_ledgers.transaction_id', '=', 'transactions.id')
            ->where('transaction_ledgers.coa_code', $coaCode)
            ->whereDate('transactions.created_at', '<', $startDate)
            ->select(
                DB::raw('SUM(transaction_ledgers.debit) as total_debit'),
                DB::raw('SUM(transaction_ledgers.credit) as total_credit')
            )->first();

        $openingDebit = (float) ($openingQuery->total_debit ?? 0);
        $openingCredit = (float) ($openingQuery->total_credit ?? 0);
        
        $openingBalance = $isDebitNormal 
            ? ($openingDebit - $openingCredit)
            : ($openingCredit - $openingDebit);

        // Get Transactions within the period
        $entriesQuery = DB::table('transaction_ledgers')
            ->join('transactions', 'transaction_ledgers.transaction_id', '=', 'transactions.id')
            ->where('transaction_ledgers.coa_code', $coaCode)
            ->whereBetween('transactions.created_at', [$startDate . ' 00:00:00', $endDate . ' 23:59:59'])
            ->select(
                'transactions.created_at as date',
                'transactions.reference_number',
                'transaction_ledgers.description',
                'transaction_ledgers.debit',
                'transaction_ledgers.credit'
            )
            ->orderBy('transactions.created_at', 'asc')
            ->orderBy('transaction_ledgers.id', 'asc')
            ->get();

        $runningBalance = $openingBalance;
        $totalDebitPeriod = 0;
        $totalCreditPeriod = 0;

        $entries = $entriesQuery->map(function ($row) use (&$runningBalance, &$totalDebitPeriod, &$totalCreditPeriod, $isDebitNormal) {
            $debit = (float) $row->debit;
            $credit = (float) $row->credit;
            
            $totalDebitPeriod += $debit;
            $totalCreditPeriod += $credit;

            if ($isDebitNormal) {
                $runningBalance += ($debit - $credit);
            } else {
                $runningBalance += ($credit - $debit);
            }

            return [
                'date' => $row->date,
                'reference_number' => $row->reference_number,
                'description' => $row->description,
                'debit' => $debit,
                'credit' => $credit,
                'balance' => $runningBalance
            ];
        });

        return response()->json([
            'status' => 'success',
            'data' => [
                'account' => [
                    'coa_code' => $coa->coa_code,
                    'account_name' => $coa->account_name,
                    'account_type' => $coa->account_type,
                    'normal_balance' => $isDebitNormal ? 'Debit' : 'Kredit'
                ],
                'summary' => [
                    'opening_balance' => $openingBalance,
                    'total_debit_period' => $totalDebitPeriod,
                    'total_credit_period' => $totalCreditPeriod,
                    'closing_balance' => $runningBalance
                ],
                'entries' => $entries
            ]
        ]);
    }

    /**
     * Rekonsiliasi Tabungan Santri (Sub-ledger vs GL 2100)
     */
    public function savingsReconciliation(Request $request)
    {
        // 1. Get Sub-ledger (Total Saldo Nasabah di tabel accounts)
        $subLedgerTotal = (float) \App\Models\Account::sum('balance');
        $totalAccounts = \App\Models\Account::count();

        // 2. Get General Ledger for Tabungan Santri (COA 2100)
        $glQuery = DB::table('transaction_ledgers')
            ->where('coa_code', '2100')
            ->select(
                DB::raw('SUM(credit) as total_credit'),
                DB::raw('SUM(debit) as total_debit')
            )->first();
        
        $glCredit = (float) ($glQuery->total_credit ?? 0);
        $glDebit = (float) ($glQuery->total_debit ?? 0);
        
        // Tabungan Santri is Liability, normal balance is Credit
        $glTotal = $glCredit - $glDebit;

        $difference = round($subLedgerTotal - $glTotal, 2);

        return response()->json([
            'status' => 'success',
            'data' => [
                'sub_ledger' => [
                    'total_accounts' => $totalAccounts,
                    'total_balance' => $subLedgerTotal,
                    'last_updated' => now()->toDateTimeString()
                ],
                'general_ledger' => [
                    'coa_code' => '2100',
                    'coa_name' => 'Tabungan Santri',
                    'total_debit' => $glDebit,
                    'total_credit' => $glCredit,
                    'total_balance' => $glTotal
                ],
                'reconciliation' => [
                    'difference' => $difference,
                    'is_balanced' => abs($difference) < 0.01,
                    'status_message' => abs($difference) < 0.01 ? 'SINKRON' : 'TIDAK SINKRON (TERDAPAT SELISIH)'
                ]
            ]
        ]);
    }

    /**
     * Data Rekapitulasi Produk Bank & Rincian Transaksi
     */
    public function rekapitulasi(Request $request)
    {
        $productId = $request->get('product_id');
        $startDate = $request->get('start_date', now()->startOfMonth()->format('Y-m-d'));
        $endDate   = $request->get('end_date', now()->format('Y-m-d'));
        $category  = $request->get('category'); // all, or specific type
        $transactionItemId = $request->get('transaction_item_id');

        // 1. Rekapitulasi per Produk Bank
        $productsQuery = Product::withCount(['accounts as total_accounts' => function ($q) {
            $q->where('status', '!=', 'TUTUP');
        }])
        ->withSum('accounts as total_balance', 'balance');

        if (!empty($productId)) {
            $productsQuery->where('id', $productId);
        }

        $allProducts = $productsQuery->get();

        // Hitung mutasi kredit (masuk) dan debit (keluar) sekaligus per produk dengan GROUP BY (1 query cepat)
        $groupedMovementsQuery = DB::table('account_movements')
            ->join('accounts', 'account_movements.account_number', '=', 'accounts.account_number')
            ->leftJoin('transactions', 'account_movements.transaction_id', '=', 'transactions.id')
            ->whereBetween('account_movements.created_at', [$startDate . ' 00:00:00', $endDate . ' 23:59:59'])
            ->select(
                'accounts.product_id',
                DB::raw("SUM(CASE WHEN account_movements.type = 'credit' THEN account_movements.amount ELSE 0 END) as total_credit"),
                DB::raw("SUM(CASE WHEN account_movements.type = 'debit' THEN account_movements.amount ELSE 0 END) as total_debit")
            )
            ->groupBy('accounts.product_id');

        if (!empty($productId)) {
            $groupedMovementsQuery->where('accounts.product_id', $productId);
        }

        if (!empty($category) && $category !== 'all') {
            $groupedMovementsQuery->where('account_movements.type', $category);
        }

        $movementsStats = $this->applyTransactionItemFilter($groupedMovementsQuery, $transactionItemId)
            ->get()
            ->keyBy('product_id');

        $products = $allProducts->map(function ($p) use ($movementsStats) {
            $stat = $movementsStats->get($p->id);
            $p->total_credit = (float) ($stat->total_credit ?? 0);
            $p->total_debit  = (float) ($stat->total_debit ?? 0);
            $p->net_change   = $p->total_credit - $p->total_debit;
            return $p;
        });

        // 2. Rincian Transaksi / Mutasi
        $movementsQuery = DB::table('account_movements')
            ->join('accounts', 'account_movements.account_number', '=', 'accounts.account_number')
            ->join('products', 'accounts.product_id', '=', 'products.id')
            ->leftJoin('transactions', 'account_movements.transaction_id', '=', 'transactions.id')
            ->whereBetween('account_movements.created_at', [$startDate . ' 00:00:00', $endDate . ' 23:59:59'])
            ->select(
                'account_movements.id',
                'account_movements.created_at',
                'account_movements.account_number',
                'accounts.customer_name',
                'products.product_name',
                'products.id as product_id',
                'account_movements.type',
                'account_movements.amount',
                'account_movements.balance_before',
                'account_movements.balance_after',
                'account_movements.description',
                'transactions.reference_number',
                'transactions.channel'
            );

        if (!empty($productId)) {
            $movementsQuery->where('accounts.product_id', $productId);
        }

        if (!empty($category) && $category !== 'all') {
            $movementsQuery->where('account_movements.type', $category);
        }

        $movementsQuery = $this->applyTransactionItemFilter($movementsQuery, $transactionItemId);

        $perPage = (int) $request->get('per_page', 25);
        $perPage = ($perPage <= 0) ? 25 : min($perPage, 500);
        $transactionsList = $movementsQuery->orderBy('account_movements.created_at', 'desc')->paginate($perPage);

        return response()->json([
            'status' => 'success',
            'data'   => [
                'filters' => [
                    'product_id' => $productId,
                    'transaction_item_id' => $transactionItemId,
                    'start_date' => $startDate,
                    'end_date'   => $endDate,
                    'category'   => $category,
                ],
                'summary' => [
                    'total_accounts' => (int) $products->sum('total_accounts'),
                    'total_balance'  => (float) $products->sum('total_balance'),
                    'total_masuk'    => (float) $products->sum('total_credit'),
                    'total_keluar'   => (float) $products->sum('total_debit'),
                    'net_change'     => (float) $products->sum('net_change'),
                ],
                'products'     => $products,
                'transactions' => $transactionsList
            ]
        ]);
    }

    /**
     * Cetak PDF Rekapitulasi dengan Kolom Tanda Tangan Pejabat Bank
     */
    public function printRekapitulasi(Request $request)
    {
        $productId = $request->get('product_id');
        $startDate = $request->get('start_date', now()->startOfMonth()->format('Y-m-d'));
        $endDate   = $request->get('end_date', now()->format('Y-m-d'));
        $category  = $request->get('category');
        $transactionItemId = $request->get('transaction_item_id');

        $selectedProduct = $productId ? Product::find($productId) : null;
        $selectedTransactionItem = $transactionItemId ? TransactionItem::find($transactionItemId) : null;

        // Rekap per Produk
        $productsQuery = Product::withCount(['accounts as total_accounts' => function ($q) {
            $q->where('status', '!=', 'TUTUP');
        }])
        ->withSum('accounts as total_balance', 'balance');

        if (!empty($productId)) {
            $productsQuery->where('id', $productId);
        }

        $allProducts = $productsQuery->get();

        $groupedMovementsQuery = DB::table('account_movements')
            ->join('accounts', 'account_movements.account_number', '=', 'accounts.account_number')
            ->leftJoin('transactions', 'account_movements.transaction_id', '=', 'transactions.id')
            ->whereBetween('account_movements.created_at', [$startDate . ' 00:00:00', $endDate . ' 23:59:59'])
            ->select(
                'accounts.product_id',
                DB::raw("SUM(CASE WHEN account_movements.type = 'credit' THEN account_movements.amount ELSE 0 END) as total_credit"),
                DB::raw("SUM(CASE WHEN account_movements.type = 'debit' THEN account_movements.amount ELSE 0 END) as total_debit")
            )
            ->groupBy('accounts.product_id');

        if (!empty($productId)) {
            $groupedMovementsQuery->where('accounts.product_id', $productId);
        }

        if (!empty($category) && $category !== 'all') {
            $groupedMovementsQuery->where('account_movements.type', $category);
        }

        $movementsStats = $this->applyTransactionItemFilter($groupedMovementsQuery, $transactionItemId)
            ->get()
            ->keyBy('product_id');

        $products = $allProducts->map(function ($p) use ($movementsStats) {
            $stat = $movementsStats->get($p->id);
            $p->total_credit = (float) ($stat->total_credit ?? 0);
            $p->total_debit  = (float) ($stat->total_debit ?? 0);
            $p->net_change   = $p->total_credit - $p->total_debit;
            return $p;
        });

        // Rincian Transaksi (maksimal 300 untuk PDF)
        $movementsQuery = DB::table('account_movements')
            ->join('accounts', 'account_movements.account_number', '=', 'accounts.account_number')
            ->join('products', 'accounts.product_id', '=', 'products.id')
            ->leftJoin('transactions', 'account_movements.transaction_id', '=', 'transactions.id')
            ->whereBetween('account_movements.created_at', [$startDate . ' 00:00:00', $endDate . ' 23:59:59'])
            ->select(
                'account_movements.id',
                'account_movements.created_at',
                'account_movements.account_number',
                'accounts.customer_name',
                'products.product_name',
                'account_movements.type',
                'account_movements.amount',
                'account_movements.balance_before',
                'account_movements.balance_after',
                'account_movements.description',
                'transactions.reference_number'
            );

        if (!empty($productId)) {
            $movementsQuery->where('accounts.product_id', $productId);
        }

        if (!empty($category) && $category !== 'all') {
            $movementsQuery->where('account_movements.type', $category);
        }

        $movementsQuery = $this->applyTransactionItemFilter($movementsQuery, $transactionItemId);

        $transactions = $movementsQuery->orderBy('account_movements.created_at', 'desc')->limit(300)->get();

        $summary = [
            'total_accounts' => (int) $products->sum('total_accounts'),
            'total_balance'  => (float) $products->sum('total_balance'),
            'total_masuk'    => (float) $products->sum('total_credit'),
            'total_keluar'   => (float) $products->sum('total_debit'),
            'net_change'     => (float) $products->sum('net_change'),
        ];

        $pdf = \Barryvdh\DomPDF\Facade\Pdf::loadView('pdf.rekapitulasi', [
            'products'         => $products,
            'transactions'     => $transactions,
            'summary'          => $summary,
            'selectedProduct'  => $selectedProduct,
            'selectedTransactionItem' => $selectedTransactionItem,
            'category'         => $category,
            'startDate'        => $startDate,
            'endDate'          => $endDate,
            'generated_at'     => now()->translatedFormat('d F Y H:i:s'),
        ])->setPaper('a4', 'portrait');

        return $pdf->download('Rekapitulasi_BankSantri_' . date('Ymd_His') . '.pdf');
    }

    /**
     * Terapkan filter Rincian Transaksi (Master Transaction Item) pada query mutasi rekening.
     * Menggunakan strategi pencarian ganda (keyword deskripsi, payment_record_items, & transaction_rules)
     * untuk memastikan kecocokan mutlak meskipun ada perbedaan penulisan atau transaksi manual.
     */
    private function applyTransactionItemFilter($query, $transactionItemId)
    {
        if (empty($transactionItemId)) {
            return $query;
        }

        static $cachedMatchingTxIds = null;
        static $cachedKeywords = null;
        static $cachedItem = null;

        $item = TransactionItem::find($transactionItemId);

        if (!$item) {
            // ID tidak valid -> kosongkan laporan
            return $query->whereRaw('1 = 0');
        }

        if ($cachedItem === null || $cachedItem->id != $transactionItemId) {
            $cachedItem = $item;
            
            $keywords = [];
            $rawName = trim($item->item_name);
            $keywords[] = $rawName;

            if (str_contains($rawName, "'")) $keywords[] = str_replace("'", "’", $rawName);
            if (str_contains($rawName, "’")) $keywords[] = str_replace("’", "'", $rawName);

            if (str_contains($rawName, '(')) {
                $parts = explode('(', $rawName);
                $acronym = trim($parts[0]);
                if (mb_strlen($acronym) >= 2) $keywords[] = $acronym;
                $inside = trim(rtrim($parts[1] ?? '', ')'));
                if (mb_strlen($inside) >= 3) {
                    $keywords[] = $inside;
                    if (str_contains($inside, "'")) $keywords[] = str_replace("'", "’", $inside);
                    if (str_contains($inside, "’")) $keywords[] = str_replace("’", "'", $inside);
                }
            }

            $pkgNames = DB::table('payment_package_items')
                ->where('transaction_item_id', $item->id)
                ->pluck('item_name')->toArray();

            $recNames = DB::table('payment_record_items')
                ->where('transaction_item_id', $item->id)
                ->pluck('item_name')->toArray();

            foreach (array_merge($pkgNames, $recNames) as $alias) {
                $alias = trim($alias);
                if (mb_strlen($alias) >= 2) {
                    $keywords[] = $alias;
                }
            }

            if (stripos($rawName, 'saku') !== false) {
                $keywords[] = 'uang saku';
                $keywords[] = 'uang saku santri';
            }

            $cachedKeywords = array_values(array_unique(array_filter($keywords)));

            // Pre-calculate matching transaction IDs to avoid heavy correlated subqueries
            // C) Transaction rules
            $matchingTxIds = DB::table('transactions')
                ->join('transaction_rules as tr', 'tr.transaction_type_id', '=', 'transactions.transaction_type_id')
                ->where('tr.transaction_item_id', $item->id)
                ->pluck('transactions.id')->toArray();
            
            // B) Payment records
            $priRecords = DB::table('payment_record_items as pri')
                ->join('payment_records as pr', 'pr.id', '=', 'pri.payment_record_id')
                ->where('pri.transaction_item_id', $item->id)
                ->select('pr.reference_number as pr_ref', 'pri.package_item_id', 'pri.id as pri_id', 'pri.item_name')
                ->get();
            
            if ($priRecords->count() > 0) {
                $prRefs = $priRecords->pluck('pr_ref')->unique()->values()->toArray();
                $priByRef = $priRecords->groupBy('pr_ref');

                $txQuery = DB::table('transactions')->select('id', 'reference_number', 'description');
                $txQuery->where(function ($q) use ($priRecords) {
                    foreach ($priRecords as $pri) {
                        if (!empty($pri->package_item_id)) {
                            $q->orWhere('reference_number', $pri->pr_ref . '-' . $pri->package_item_id);
                        }
                        $q->orWhere('reference_number', $pri->pr_ref . '-' . $pri->pri_id);
                    }
                });

                $matchedTxs = $txQuery->get();
                $matchingTxIds = array_merge($matchingTxIds, $matchedTxs->pluck('id')->toArray());

                if (!empty($prRefs)) {
                    $prefixTxs = DB::table('transactions')->select('id', 'reference_number', 'description')
                        ->where(function ($q) use ($prRefs) {
                            foreach ($prRefs as $prRef) {
                                $q->orWhere('reference_number', 'like', $prRef . '-%');
                            }
                        })
                        ->get();

                    foreach ($prefixTxs as $tx) {
                        $matchedByPrefix = false;
                        foreach ($priByRef as $prRef => $priors) {
                            if (!str_starts_with($tx->reference_number, $prRef . '-')) {
                                continue;
                            }
                            foreach ($priors as $pri) {
                                if (stripos($tx->description ?? '', $pri->item_name) !== false) {
                                    $matchedByPrefix = true;
                                    break 2;
                                }
                            }
                        }
                        if ($matchedByPrefix) {
                            $matchingTxIds[] = $tx->id;
                        }
                    }
                }
            }
            
            $cachedMatchingTxIds = array_values(array_unique(array_filter($matchingTxIds)));
        }

        return $query->where(function ($q) use ($cachedKeywords, $cachedMatchingTxIds) {
            // Match descriptions and keywords
            $q->where(function ($descQuery) use ($cachedKeywords) {
                foreach ($cachedKeywords as $kw) {
                    $pattern = '%' . addcslashes(mb_strtolower($kw), '%_\\') . '%';
                    $descQuery->orWhereRaw('LOWER(COALESCE(account_movements.description, \'\')) LIKE ?', [$pattern])
                              ->orWhereRaw('LOWER(COALESCE(transactions.description, \'\')) LIKE ?', [$pattern]);
                }
            });

            // Match pre-calculated related transactions (rules & payment records)
            if (!empty($cachedMatchingTxIds)) {
                $q->orWhereIn('transactions.id', $cachedMatchingTxIds);
                $q->orWhereIn('account_movements.transaction_id', $cachedMatchingTxIds);
            }
        });
    }

    /**
     * Terapkan filter bersama untuk query Laporan Saldo Terkini Rekening.
     */
    private function applyAccountBalanceFilters($query, Request $request): void
    {
        $productId   = $request->get('product_id');
        $status      = $request->get('status');
        $accountType = $request->get('account_type', 'all');
        $search      = $request->get('search');

        $user = auth('api')->user();
        if ($user && method_exists($user, 'getActiveProductId') && !$user->isGlobalProductScope()) {
            $query->where('accounts.product_id', $user->getActiveProductId());
        } elseif (!empty($productId)) {
            $query->where('accounts.product_id', $productId);
        }

        if (!empty($status)) {
            $query->where('accounts.status', $status);
        }

        if ($accountType === 'santri') {
            $query->where('accounts.customer_id', '>', 0);
        } elseif ($accountType === 'instansi') {
            $query->where('accounts.customer_id', 0);
        }

        if (!empty($search)) {
            $query->where(function ($q) use ($search) {
                $q->where('accounts.account_number', 'like', "%{$search}%")
                  ->orWhere('accounts.customer_name', 'like', "%{$search}%");
            });
        }
    }

    /**
     * Query builder bersama untuk Laporan Saldo Terkini Semua Rekening.
     */
    private function buildAccountBalancesQuery(Request $request)
    {
        $lastMovements = DB::table('account_movements')
            ->select('account_number', DB::raw('MAX(created_at) as last_transaction_at'))
            ->groupBy('account_number');

        $query = DB::table('accounts')
            ->leftJoin('products', 'accounts.product_id', '=', 'products.id')
            ->leftJoinSub($lastMovements, 'lm', function ($join) {
                $join->on('accounts.account_number', '=', 'lm.account_number');
            })
            ->select(
                'accounts.account_number',
                'accounts.customer_id',
                'accounts.customer_name',
                'accounts.status',
                'accounts.balance',
                'products.product_name',
                'lm.last_transaction_at'
            );

        $this->applyAccountBalanceFilters($query, $request);

        return $query
            ->orderByRaw('CASE WHEN accounts.customer_id = 0 THEN 0 ELSE 1 END')
            ->orderBy('accounts.customer_name', 'asc');
    }

    /**
     * JSON preview Laporan Saldo Terkini Semua Rekening beserta tanggal transaksi terakhir.
     */
    public function accountBalances(Request $request)
    {
        $perPage = (int) $request->get('per_page', 25);

        $summaryQuery = DB::table('accounts');
        $this->applyAccountBalanceFilters($summaryQuery, $request);
        $summaryRow = $summaryQuery->selectRaw("
            COUNT(*) as total_accounts,
            COALESCE(SUM(balance), 0) as total_balance,
            COALESCE(SUM(CASE WHEN customer_id > 0 THEN 1 ELSE 0 END), 0) as santri_count,
            COALESCE(SUM(CASE WHEN customer_id > 0 THEN balance ELSE 0 END), 0) as santri_balance,
            COALESCE(SUM(CASE WHEN customer_id = 0 THEN 1 ELSE 0 END), 0) as instansi_count,
            COALESCE(SUM(CASE WHEN customer_id = 0 THEN balance ELSE 0 END), 0) as instansi_balance
        ")->first();

        $data = $request->boolean('all')
            ? $this->buildAccountBalancesQuery($request)->get()
            : $this->buildAccountBalancesQuery($request)->paginate($perPage)->withQueryString();

        return response()->json([
            'status'  => 'success',
            'summary' => [
                'total_accounts'   => (int) ($summaryRow->total_accounts ?? 0),
                'total_balance'    => (float) ($summaryRow->total_balance ?? 0),
                'santri_count'     => (int) ($summaryRow->santri_count ?? 0),
                'santri_balance'   => (float) ($summaryRow->santri_balance ?? 0),
                'instansi_count'   => (int) ($summaryRow->instansi_count ?? 0),
                'instansi_balance' => (float) ($summaryRow->instansi_balance ?? 0),
            ],
            'data' => $data,
        ]);
    }

    /**
     * Export Excel Laporan Saldo Terkini Semua Rekening.
     */
    public function exportAccountBalances(Request $request)
    {
        $accounts = $this->buildAccountBalancesQuery($request)->get();
        $filename = 'Laporan_Saldo_Terkini_Rekening_' . date('Ymd_His') . '.xlsx';

        return \Maatwebsite\Excel\Facades\Excel::download(
            new \App\Exports\AccountBalanceExport($accounts),
            $filename
        );
    }

    /**
     * Cetak PDF Laporan Saldo Terkini Semua Rekening.
     */
    public function printAccountBalances(Request $request)
    {
        @ini_set('memory_limit', '1024M');
        @set_time_limit(300);

        $accounts = $this->buildAccountBalancesQuery($request)->get();
        $productId = $request->get('product_id');
        $selectedProduct = $productId ? Product::find($productId) : null;
        $user = auth('api')->user();

        $summary = [
            'total_accounts'   => $accounts->count(),
            'total_balance'    => (float) $accounts->sum('balance'),
            'santri_count'     => $accounts->where('customer_id', '>', 0)->count(),
            'santri_balance'   => (float) $accounts->where('customer_id', '>', 0)->sum('balance'),
            'instansi_count'   => $accounts->where('customer_id', 0)->count(),
            'instansi_balance' => (float) $accounts->where('customer_id', 0)->sum('balance'),
        ];

        $pdf = \Barryvdh\DomPDF\Facade\Pdf::loadView('pdf.account_balances', [
            'accounts'        => $accounts,
            'summary'         => $summary,
            'selectedProduct' => $selectedProduct,
            'accountType'     => $request->get('account_type', 'all'),
            'status'          => $request->get('status'),
            'printed_by'      => $user?->name ?? 'Admin Bank',
            'generated_at'    => now()->translatedFormat('d F Y H:i:s'),
        ])->setPaper('a4', 'portrait');

        return $pdf->download('Laporan_Saldo_Terkini_Rekening_' . date('Ymd_His') . '.pdf');
    }

    /**
     * Terapkan filter bersama untuk Laporan Transaksi berdasarkan jenis pembayaran & program (produk).
     */
    private function applyTransactionReportFilters($query, Request $request): void
    {
        $user = auth('api')->user();
        $effectiveProductId = ($user && method_exists($user, 'getActiveProductId') && !$user->isGlobalProductScope())
            ? $user->getActiveProductId()
            : $request->get('product_id');

        if (!empty($effectiveProductId)) {
            $query->where(function ($q) use ($effectiveProductId) {
                $q->where('src_acc.product_id', $effectiveProductId)
                  ->orWhere('dst_acc.product_id', $effectiveProductId);
            });
        }

        $paymentCategory = $request->get('payment_category');
        if (!empty($paymentCategory) && $paymentCategory !== 'all') {
            if ($paymentCategory === 'koperasi') {
                $query->where(function ($q) {
                    $q->where('t.channel', 'koperasi')
                      ->orWhereIn('tt.code', ['COOP-BUY', 'COOP-MEAL'])
                      ->orWhere('t.reference_number', 'like', 'KOP-%')
                      ->orWhere('t.reference_number', 'like', 'DAPUR-%');
                });
            } elseif ($paymentCategory === 'pembayaran_paket') {
                $query->where(function ($q) {
                    $q->where('tt.category', 'fee')
                      ->orWhereIn('tt.code', ['BIAYA-REG', 'BIAYA-ANNUAL', 'BIAYA-MONTHLY'])
                      ->orWhere(function ($sub) {
                          $sub->whereNull('t.transaction_type_id')
                              ->where(function ($r) {
                                  $r->where('t.reference_number', 'like', 'PAY-%')
                                    ->orWhere('t.reference_number', 'like', 'PKG-%')
                                    ->orWhere('t.description', 'like', 'Pembayaran %');
                              });
                      });
                });
            } elseif ($paymentCategory === 'topup') {
                $query->where(function ($q) {
                    $q->where('tt.category', 'topup')
                      ->orWhereIn('tt.code', ['TOPUP-SANTRI', 'TOPUP-CASH', 'TOPUP-TRF', 'CASH-DEP'])
                      ->orWhere('t.reference_number', 'like', 'TOPUP-%')
                      ->orWhere('t.reference_number', 'like', 'CASH-%');
                });
            } elseif ($paymentCategory === 'penarikan') {
                $query->where(function ($q) {
                    $q->whereIn('tt.code', ['WDR-SANTRI', 'CASH-WDR'])
                      ->orWhere('t.reference_number', 'like', 'WDR-%');
                });
            } elseif ($paymentCategory === 'transfer') {
                $query->where(function ($q) {
                    $q->where('tt.category', 'transfer')
                      ->orWhere('tt.code', 'FUND-TRF')
                      ->orWhere('t.reference_number', 'like', 'TRF-%');
                });
            }
        }

        if ($request->filled('transaction_type_id')) {
            $query->where('t.transaction_type_id', $request->get('transaction_type_id'));
        }

        if ($request->filled('start_date')) {
            $query->whereDate('t.created_at', '>=', $request->get('start_date'));
        }

        if ($request->filled('end_date')) {
            $query->whereDate('t.created_at', '<=', $request->get('end_date'));
        }

        $status = $request->get('status');
        if (!empty($status) && $status !== 'all') {
            $query->where('t.status', $status);
        }

        $channel = $request->get('channel');
        if (!empty($channel) && $channel !== 'all') {
            $query->where('t.channel', $channel);
        }

        $search = trim((string) $request->get('search', ''));
        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('t.reference_number', 'like', "%{$search}%")
                  ->orWhere('t.description', 'like', "%{$search}%")
                  ->orWhere('t.source_account', 'like', "%{$search}%")
                  ->orWhere('t.destination_account', 'like', "%{$search}%")
                  ->orWhere('src_acc.customer_name', 'like', "%{$search}%")
                  ->orWhere('dst_acc.customer_name', 'like', "%{$search}%")
                  ->orWhere('kt.outlet_name', 'like', "%{$search}%");
            });
        }
    }

    /**
     * Base query builder bersama untuk Laporan Transaksi.
     */
    private function buildTransactionReportBaseQuery(Request $request)
    {
        $query = DB::table('transactions as t')
            ->leftJoin('transaction_types as tt', 't.transaction_type_id', '=', 'tt.id')
            ->leftJoin('accounts as src_acc', 't.source_account', '=', 'src_acc.account_number')
            ->leftJoin('products as src_prod', 'src_acc.product_id', '=', 'src_prod.id')
            ->leftJoin('accounts as dst_acc', 't.destination_account', '=', 'dst_acc.account_number')
            ->leftJoin('products as dst_prod', 'dst_acc.product_id', '=', 'dst_prod.id')
            ->leftJoin('koperasi_transactions as kt', 't.reference_number', '=', 'kt.reference_number')
            ->select(
                't.id',
                't.created_at',
                't.reference_number',
                't.amount',
                't.description',
                't.status',
                't.channel',
                't.source_account',
                't.destination_account',
                'src_acc.customer_name as source_account_name',
                'dst_acc.customer_name as destination_account_name',
                'tt.code as transaction_type_code',
                'tt.name as transaction_type_name',
                'tt.category as transaction_type_category',
                'kt.outlet_name',
                'kt.cashier_name',
                DB::raw("CASE
                    WHEN src_acc.customer_id > 0 AND src_prod.id IS NOT NULL THEN src_prod.id
                    WHEN dst_acc.customer_id > 0 AND dst_prod.id IS NOT NULL THEN dst_prod.id
                    ELSE COALESCE(src_prod.id, dst_prod.id)
                END as effective_product_id"),
                DB::raw("CASE
                    WHEN src_acc.customer_id > 0 AND src_prod.product_name IS NOT NULL THEN src_prod.product_name
                    WHEN dst_acc.customer_id > 0 AND dst_prod.product_name IS NOT NULL THEN dst_prod.product_name
                    ELSE COALESCE(src_prod.product_name, dst_prod.product_name, 'Lainnya')
                END as product_name")
            );

        $this->applyTransactionReportFilters($query, $request);

        return $query->orderBy('t.created_at', 'desc');
    }

    /**
     * Tentukan label jenis pembayaran yang ramah pengguna untuk satu baris transaksi.
     */
    private function resolvePaymentTypeLabel(object $row): string
    {
        if (!empty($row->transaction_type_name)) {
            return (string) $row->transaction_type_name;
        }
        $ref = (string) ($row->reference_number ?? '');
        if (str_starts_with($ref, 'PAY-') || str_starts_with($ref, 'PKG-')) {
            return 'Pembayaran Paket';
        }
        if (($row->channel ?? '') === 'koperasi' || str_starts_with($ref, 'KOP-') || str_starts_with($ref, 'DAPUR-')) {
            return 'Transaksi Koperasi';
        }
        if (str_starts_with($ref, 'TOPUP-') || str_starts_with($ref, 'CASH-')) {
            return 'Top-Up / Setoran';
        }
        if (str_starts_with($ref, 'WDR-')) {
            return 'Penarikan Tunai';
        }
        if (str_starts_with($ref, 'TRF-')) {
            return 'Transfer';
        }
        return 'Transaksi Umum';
    }

    /**
     * JSON API Laporan Transaksi dengan filter jenis pembayaran & program (produk).
     */
    public function transactionReport(Request $request)
    {
        $perPage = (int) $request->get('per_page', 25);
        $perPage = ($perPage <= 0) ? 25 : min($perPage, 200);

        $summaryRows = DB::table('transactions as t')
            ->leftJoin('transaction_types as tt', 't.transaction_type_id', '=', 'tt.id')
            ->leftJoin('accounts as src_acc', 't.source_account', '=', 'src_acc.account_number')
            ->leftJoin('products as src_prod', 'src_acc.product_id', '=', 'src_prod.id')
            ->leftJoin('accounts as dst_acc', 't.destination_account', '=', 'dst_acc.account_number')
            ->leftJoin('products as dst_prod', 'dst_acc.product_id', '=', 'dst_prod.id')
            ->leftJoin('koperasi_transactions as kt', 't.reference_number', '=', 'kt.reference_number')
            ->select(
                't.amount',
                't.channel',
                't.reference_number',
                'tt.name as transaction_type_name',
                DB::raw("CASE
                    WHEN src_acc.customer_id > 0 AND src_prod.id IS NOT NULL THEN src_prod.id
                    WHEN dst_acc.customer_id > 0 AND dst_prod.id IS NOT NULL THEN dst_prod.id
                    ELSE COALESCE(src_prod.id, dst_prod.id)
                END as effective_product_id"),
                DB::raw("CASE
                    WHEN src_acc.customer_id > 0 AND src_prod.product_name IS NOT NULL THEN src_prod.product_name
                    WHEN dst_acc.customer_id > 0 AND dst_prod.product_name IS NOT NULL THEN dst_prod.product_name
                    ELSE COALESCE(src_prod.product_name, dst_prod.product_name, 'Lainnya')
                END as product_name")
            );
        $this->applyTransactionReportFilters($summaryRows, $request);
        $allForSummary = $summaryRows->get();

        $totalTransactions = $allForSummary->count();
        $totalAmount = (float) $allForSummary->sum('amount');

        $breakdownByProduct = $allForSummary
            ->groupBy(fn ($r) => ($r->effective_product_id ?? 'other') . '|' . ($r->product_name ?? 'Lainnya'))
            ->map(function ($group) {
                $first = $group->first();
                return [
                    'product_id'   => $first->effective_product_id,
                    'product_name' => $first->product_name ?? 'Lainnya',
                    'count'        => $group->count(),
                    'total_amount' => (float) $group->sum('amount'),
                ];
            })
            ->sortByDesc('total_amount')
            ->values();

        $breakdownByType = $allForSummary
            ->groupBy(fn ($r) => $this->resolvePaymentTypeLabel($r))
            ->map(function ($group, $label) {
                return [
                    'type_label'   => $label,
                    'count'        => $group->count(),
                    'total_amount' => (float) $group->sum('amount'),
                ];
            })
            ->sortByDesc('total_amount')
            ->values();

        $baseQuery = $this->buildTransactionReportBaseQuery($request);
        if ($request->boolean('all')) {
            $data = $baseQuery->get()->map(function ($row) {
                $row->payment_type_label = $this->resolvePaymentTypeLabel($row);
                return $row;
            });
        } else {
            $data = $baseQuery->paginate($perPage)->withQueryString();
            $data->getCollection()->transform(function ($row) {
                $row->payment_type_label = $this->resolvePaymentTypeLabel($row);
                return $row;
            });
        }

        return response()->json([
            'status'  => 'success',
            'summary' => [
                'total_transactions'   => $totalTransactions,
                'total_amount'         => $totalAmount,
                'average_amount'       => $totalTransactions > 0 ? ($totalAmount / $totalTransactions) : 0,
                'breakdown_by_product' => $breakdownByProduct,
                'breakdown_by_type'    => $breakdownByType,
            ],
            'data' => $data,
        ]);
    }

    /**
     * Export Excel Laporan Transaksi sesuai filter aktif.
     */
    public function exportTransactionReport(Request $request)
    {
        $rows = $this->buildTransactionReportBaseQuery($request)->get()->map(function ($row) {
            $row->payment_type_label = $this->resolvePaymentTypeLabel($row);
            return $row;
        });

        $filename = 'Laporan_Transaksi_' . date('Ymd_His') . '.xlsx';

        return \Maatwebsite\Excel\Facades\Excel::download(
            new \App\Exports\TransactionReportExport($rows),
            $filename
        );
    }
}
