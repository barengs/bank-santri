<?php

namespace App\Http\Controllers\Api\Main;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\TopUpRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;

class TopUpController extends Controller
{
    /**
     * List semua top-up request (admin)
     */
    public function index(Request $request)
    {
        $perPage = $request->get('per_page', 15);
        $status  = $request->get('status');
        $channel = $request->get('channel');
        $search  = trim((string) $request->get('search', ''));

        $query = TopUpRequest::with(['account', 'package'])->latest();

        if ($status)  $query->where('status', $status);
        if ($channel) $query->where('channel', $channel);
        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('account_number', 'like', "%{$search}%")
                  ->orWhere('payment_ref', 'like', "%{$search}%")
                  ->orWhere('notes', 'like', "%{$search}%")
                  ->orWhereHas('account', function ($aq) use ($search) {
                      $aq->where('customer_name', 'like', "%{$search}%");
                  });
            });
        }

        return response()->json([
            'status' => 'success',
            'data'   => $query->paginate($perPage),
        ]);
    }

    /**
     * Riwayat top-up per santri
     */
    public function byAccount(string $accountNumber)
    {
        $requests = TopUpRequest::where('account_number', $accountNumber)
            ->latest()->paginate(20);

        return response()->json(['status' => 'success', 'data' => $requests]);
    }

    /**
     * Top-up tunai oleh teller/admin (langsung berhasil)
     */
    public function cashTopUp(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'account_number'     => 'required|exists:accounts,account_number',
            'payment_package_id' => 'nullable|exists:payment_packages,id',
            'bill_ids'           => 'nullable|array',
            'bill_ids.*'         => 'integer|exists:bills,id',
            'addon_item_ids'     => 'nullable|array',
            'addon_item_ids.*'   => 'integer|exists:transaction_items,id',
            'amount'             => 'required|numeric|min:1000',
            'notes'              => 'nullable|string',
        ]);

        if ($validator->fails()) {
            return response()->json(['status' => 'error', 'errors' => $validator->errors()], 422);
        }

        // Jika input dari teller memiliki bill_ids (Artinya opsi Bayar Tagihan Paket dipilih)
        if ($request->has('bill_ids') && count($request->bill_ids) > 0) {
            try {
                $result = app(\App\Services\BillingService::class)->payBillsCash(
                    $request->account_number,
                    $request->bill_ids,
                    $request->notes,
                    auth('api')->id()
                );

                return response()->json([
                    'status'  => 'success',
                    'message' => 'Pembayaran tunai tagihan berhasil. Sisa tunggakan Rp ' . number_format((float) $result['remaining_arrears'], 0, ',', '.'),
                    'data'    => $result,
                ], 201);
            } catch (\Exception $e) {
                return response()->json(['status' => 'error', 'message' => $e->getMessage()], 422);
            }
        }

        // Jika tidak ada bill_ids: bedakan antara Pembayaran Paket/Add-on vs Top-Up Tabungan Biasa
        return DB::transaction(function () use ($request) {
            $ref = 'CASH-' . date('YmdHis') . rand(100, 999);
            $topUp = TopUpRequest::create([
                'account_number'     => $request->account_number,
                'payment_package_id' => $request->payment_package_id,
                'amount'             => $request->amount,
                'channel'            => 'cash',
                'status'             => 'success',
                'payment_ref'        => $ref,
                'verified_by'        => auth('api')->id(),
                'verified_at'        => now(),
                'notes'              => $request->notes,
            ]);

            $processedAddons = [];
            $allocatedAmount = 0.0;

            if ($request->payment_package_id) {
                $package = \App\Models\PaymentPackage::findOrFail($request->payment_package_id);
                $allocatedAmount += (float) $package->total_amount;

                app(\App\Services\PaymentService::class)->processDirectPackagePayment(
                    $request->account_number,
                    (int) $request->payment_package_id,
                    'teller',
                    $topUp->id,
                    $request->notes ?? "Pembayaran Paket {$package->package_name} [{$ref}]",
                    $ref
                );
            }

            // Proses item Add-on langsung ke rekening tujuan masing-masing item (tidak masuk saldo santri)
            if (!empty($request->addon_item_ids)) {
                $addonItems = \App\Models\TransactionItem::whereIn('id', $request->addon_item_ids)
                    ->where('is_active', true)
                    ->get();

                foreach ($addonItems as $addon) {
                    $addonAmt = (float) $addon->default_amount;
                    $allocatedAmount += $addonAmt;
                    app(\App\Services\AccountingService::class)->recordPackageItemTransaction(
                        $addon,
                        $addonAmt,
                        null,
                        $addon->destination_account,
                        "Biaya Add-On: {$addon->item_name} [{$ref}]",
                        'cash',
                        ['reference_number' => $ref . '-ADD' . $addon->id]
                    );
                    $processedAddons[] = [
                        'id'     => $addon->id,
                        'name'   => $addon->item_name,
                        'amount' => $addonAmt,
                    ];
                }
            }

            // Hanya jika tidak memilih paket/add-on (top-up murni), atau ada kelebihan setoran di atas total paket+addon,
            // baru dikreditkan ke saldo rekening santri.
            $remainingToTabungan = (!$request->payment_package_id && empty($request->addon_item_ids))
                ? (float) $request->amount
                : max(0.0, (float) $request->amount - $allocatedAmount);

            if ($remainingToTabungan > 0) {
                app(\App\Services\AccountingService::class)->recordTransaction(
                    'TOPUP-CASH',
                    $remainingToTabungan,
                    null,
                    $request->account_number,
                    $request->notes ?? ($allocatedAmount > 0 ? "Kelebihan pembayaran paket masuk tabungan [{$ref}]" : 'Top-up tunai via kasir'),
                    'cash',
                    ['reference_number' => $allocatedAmount > 0 ? ($ref . '-SAV') : $ref]
                );
            }

            return response()->json([
                'status'  => 'success',
                'message' => $request->payment_package_id
                    ? 'Pembayaran paket berhasil diproses ke rekening tujuan.'
                    : 'Top-up tunai berhasil.',
                'data'    => array_merge($topUp->toArray(), [
                    'addons' => $processedAddons,
                ]),
            ], 201);
        });
    }

    /**
     * Top-up via transfer bank — wali upload bukti
     */
    public function bankTransferTopUp(Request $request)
    {
        // Decode addon_item_ids if passed as JSON string (common in multipart forms)
        $addonItemIds = $request->input('addon_item_ids');
        if (is_string($addonItemIds)) {
            $decoded = json_decode($addonItemIds, true);
            if (is_array($decoded)) {
                $addonItemIds = $decoded;
                $request->merge(['addon_item_ids' => $addonItemIds]);
            }
        }

        $validator = Validator::make($request->all(), [
            'account_number'     => 'required|exists:accounts,account_number',
            'payment_package_id' => 'nullable|exists:payment_packages,id',
            'addon_item_ids'     => 'nullable|array',
            'addon_item_ids.*'   => 'integer|exists:transaction_items,id',
            'amount'             => 'required|numeric|min:10000',
            'payment_proof'      => 'required|file|mimes:jpeg,png,jpg,webp,pdf|max:5120',
            'notes'              => 'nullable|string',
            'requested_by_type'  => 'nullable|string|in:wali,teller',
        ]);

        if ($validator->fails()) {
            return response()->json(['status' => 'error', 'errors' => $validator->errors()], 422);
        }

        $proofPath = $request->file('payment_proof')->store('top-up-proofs', 'public');
        if (!$proofPath) {
            return response()->json([
                'status'  => 'error',
                'message' => 'Gagal menyimpan file bukti transfer di penyimpanan server.',
            ], 500);
        }

        $ref = 'TRF-' . date('YmdHis') . rand(100, 999);

        $topUp = TopUpRequest::create([
            'account_number'     => $request->account_number,
            'payment_package_id' => $request->payment_package_id,
            'student_id'         => $request->input('student_id'),
            'addon_item_ids'     => $addonItemIds,
            'requested_by_type'  => $request->input('requested_by_type', 'wali'),
            'amount'             => $request->amount,
            'channel'            => 'bank_transfer',
            'status'             => 'waiting_verification',
            'payment_ref'        => $ref,
            'payment_proof'      => $proofPath,
            'notes'              => $request->notes,
        ]);

        return response()->json([
            'status'  => 'success',
            'message' => 'Bukti transfer diterima. Menunggu verifikasi admin.',
            'data'    => $topUp,
        ], 201);
    }

    /**
     * Stream file bukti transfer secara aman (tidak bergantung pada symlink public/storage)
     */
    public function proof(int $id)
    {
        $topUp = TopUpRequest::findOrFail($id);

        if (empty($topUp->payment_proof)) {
            return response()->json([
                'status'  => 'error',
                'message' => 'Bukti transfer tidak ditemukan.',
            ], 404);
        }

        $rawPath = trim((string) $topUp->payment_proof);

        if (str_starts_with($rawPath, 'http://') || str_starts_with($rawPath, 'https://')) {
            return redirect()->away($rawPath);
        }

        $normalized = ltrim($rawPath, '/');
        if (str_starts_with($normalized, 'storage/')) {
            $normalized = substr($normalized, strlen('storage/'));
        } elseif (str_starts_with($normalized, 'public/')) {
            $normalized = substr($normalized, strlen('public/'));
        }

        if ($normalized === '' || str_contains($normalized, '..')) {
            return response()->json([
                'status'  => 'error',
                'message' => 'Bukti transfer tidak ditemukan.',
            ], 404);
        }

        $candidates = [
            ['disk' => 'public', 'path' => $normalized],
            ['disk' => 'local',  'path' => $normalized],
            ['disk' => 'local',  'path' => 'public/' . $normalized],
        ];

        foreach ($candidates as $candidate) {
            $disk = Storage::disk($candidate['disk']);
            if ($disk->exists($candidate['path'])) {
                $absolutePath = $disk->path($candidate['path']);
                $mimeType = $disk->mimeType($candidate['path']) ?: 'application/octet-stream';

                return response()->file($absolutePath, [
                    'Content-Type'        => $mimeType,
                    'Content-Disposition' => 'inline; filename="' . basename($candidate['path']) . '"',
                    'Cache-Control'       => 'private, max-age=3600',
                ]);
            }
        }

        return response()->json([
            'status'  => 'error',
            'message' => 'File bukti transfer tidak ditemukan di penyimpanan.',
        ], 404);
    }

    /**
     * Admin verifikasi top-up transfer bank
     */
    public function verify(Request $request, int $id)
    {
        $topUp = TopUpRequest::where('id', $id)
            ->where('status', 'waiting_verification')
            ->firstOrFail();

        return DB::transaction(function () use ($topUp, $request) {
            $topUp->update([
                'status'      => 'success',
                'verified_by' => auth('api')->id(),
                'verified_at' => now(),
                'notes'       => $request->notes ?? $topUp->notes,
            ]);

            try {
                $allocatedAmount = 0.0;

                if ($topUp->payment_package_id) {
                    $package = \App\Models\PaymentPackage::findOrFail($topUp->payment_package_id);
                    $allocatedAmount += (float) $package->total_amount;

                    app(\App\Services\PaymentService::class)->processDirectPackagePayment(
                        $topUp->account_number,
                        (int) $topUp->payment_package_id,
                        'bank_transfer',
                        $topUp->id,
                        $topUp->notes ?? "Pelunasan Paket {$package->package_name} via Transfer [{$topUp->payment_ref}]",
                        $topUp->payment_ref
                    );
                }

                // Proses item Add-on langsung ke rekening tujuan masing-masing item
                $processedAddons = [];
                if (!empty($topUp->addon_item_ids) && is_array($topUp->addon_item_ids)) {
                    $addonItems = \App\Models\TransactionItem::whereIn('id', $topUp->addon_item_ids)
                        ->where('is_active', true)
                        ->get();

                    foreach ($addonItems as $addon) {
                        $addonAmt = (float) $addon->default_amount;
                        $allocatedAmount += $addonAmt;
                        app(\App\Services\AccountingService::class)->recordPackageItemTransaction(
                            $addon,
                            $addonAmt,
                            null,
                            $addon->destination_account,
                            "Biaya Add-On: {$addon->item_name} [{$topUp->payment_ref}]",
                            'bank_transfer',
                            ['reference_number' => $topUp->payment_ref . '-ADD' . $addon->id]
                        );
                        $processedAddons[] = [
                            'id'     => $addon->id,
                            'name'   => $addon->item_name,
                            'amount' => $addonAmt,
                        ];
                    }
                }

                // Hanya sisa dana (atau top-up murni tanpa paket/add-on) yang masuk ke saldo rekening santri
                $remainingToTabungan = (!$topUp->payment_package_id && empty($topUp->addon_item_ids))
                    ? (float) $topUp->amount
                    : max(0.0, (float) $topUp->amount - $allocatedAmount);

                if ($remainingToTabungan > 0) {
                    app(\App\Services\AccountingService::class)->recordTransaction(
                        'TOPUP-TRF',
                        $remainingToTabungan,
                        null,
                        $topUp->account_number,
                        $topUp->notes ?? ($allocatedAmount > 0 ? "Kelebihan transfer paket masuk tabungan [{$topUp->payment_ref}]" : 'Top-up transfer bank terverifikasi'),
                        'bank_transfer',
                        ['reference_number' => $allocatedAmount > 0 ? ($topUp->payment_ref . '-SAV') : $topUp->payment_ref]
                    );
                }

                return response()->json([
                    'status'  => 'success',
                    'message' => $topUp->payment_package_id
                        ? 'Verifikasi transfer dan pembayaran paket ke rekening tujuan berhasil.'
                        : 'Top-up transfer berhasil diverifikasi.',
                    'data'    => $topUp,
                    'addons'  => $processedAddons,
                ]);

            } catch (\Exception $e) {
                return response()->json([
                    'status'  => 'error',
                    'message' => 'Verifikasi top-up gagal saat mencatat jurnal kas: ' . $e->getMessage(),
                ], 422);
            }
        });
    }

    /**
     * Riwayat top-up per santri (Internal API for SMPT proxy)
     */
    public function byAccountInternal(string $accountNumber, Request $request)
    {
        $perPage = $request->get('per_page', 20);
        $requests = TopUpRequest::with('package')
            ->where('account_number', $accountNumber)
            ->latest()
            ->paginate($perPage);

        return response()->json([
            'status' => 'success',
            'data'   => $requests
        ]);
    }

    /**
     * Admin tolak top-up yang sudah diajukan
     */
    public function reject(Request $request, int $id)
    {
        $topUp = TopUpRequest::where('id', $id)
            ->whereIn('status', ['waiting_verification', 'pending'])
            ->firstOrFail();

        $topUp->update([
            'status'      => 'failed',
            'verified_by' => auth('api')->id(),
            'verified_at' => now(),
            'notes'       => $request->notes ?? 'Ditolak oleh admin.',
        ]);

        return response()->json(['status' => 'success', 'message' => 'Top-up berhasil ditolak.', 'data' => $topUp]);
    }

    /**
     * Webhook Midtrans — stub, siap diaktifkan setelah konfigurasi Midtrans.
     * Validasi signature key akan ditambahkan saat integrasi penuh.
     */
    public function midtransWebhook(Request $request)
    {
        \Illuminate\Support\Facades\Log::info('Midtrans Webhook received', $request->all());

        // TODO: Implementasi penuh setelah konfigurasi Midtrans:
        // 1. Validasi signature: hash('sha512', $orderId . $statusCode . $grossAmount . $serverKey)
        // 2. Jika transaction_status === 'settlement' → verifikasi top-up terkait
        // 3. Update TopUpRequest status → success, update balance

        return response()->json(['status' => 'ok'], 200);
    }
}
