<?php

namespace App\Http\Controllers\Api\Master;

use App\Http\Controllers\Controller;
use App\Models\PaymentPackage;
use App\Models\PaymentPackageItem;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class PaymentPackageController extends Controller
{
    /**
     * List semua paket pembayaran
     */
    public function index(Request $request)
    {
        $packages = PaymentPackage::with('items')
            ->when($request->search, fn($q, $s) => $q->where('package_name', 'like', "%{$s}%"))
            ->when(isset($request->is_active), fn($q) => $q->where('is_active', filter_var($request->is_active, FILTER_VALIDATE_BOOLEAN)))
            ->latest()
            ->paginate($request->get('per_page', 15));

        return response()->json(['status' => 'success', 'data' => $packages]);
    }

    /**
     * Buat paket baru beserta items
     */
    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'package_code'          => 'required|string|max:30|unique:payment_packages,package_code',
            'package_name'          => 'required|string|max:150',
            'description'           => 'nullable|string',
            'academic_year'         => 'nullable|string|max:20',
            'semester'              => 'nullable|string|max:50',
            'is_active'             => 'boolean',
            'items'                     => 'required|array|min:1',
            'items.*.transaction_item_id' => 'required_unless:items.*.category,saku|nullable|exists:transaction_items,id',
            'items.*.item_name'         => 'required|string|max:150',
            'items.*.category'          => 'required|in:pendidikan,asrama,konsumsi,kesehatan,saku,lainnya',
            'items.*.amount'              => 'required|numeric|min:0',
            'items.*.is_saku'             => 'boolean',
            'items.*.billing_frequency'   => 'nullable|in:monthly,once,yearly',
            'items.*.target_period'       => 'nullable|string|max:10',
        ]);

        if ($validator->fails()) {
            return response()->json(['status' => 'error', 'errors' => $validator->errors()], 422);
        }

        return DB::transaction(function () use ($request) {
            $package = PaymentPackage::create([
                'package_code'  => $request->package_code,
                'package_name'  => $request->package_name,
                'description'   => $request->description,
                'academic_year' => $request->academic_year,
                'semester'      => $request->semester,
                'is_active'     => $request->get('is_active', true),
                'total_amount'  => 0,
                'saku_amount'   => 0,
            ]);

            foreach ($request->items as $item) {
                $isSaku = (bool) ($item['is_saku'] ?? ($item['category'] === 'saku'));
                $freq = $item['billing_frequency'] ?? 'monthly';
                $package->items()->create([
                    'transaction_item_id' => !empty($item['transaction_item_id']) ? $item['transaction_item_id'] : null,
                    'item_name'           => $item['item_name'],
                    'category'            => $item['category'],
                    'amount'              => $item['amount'],
                    'is_saku'             => $isSaku,
                    'billing_frequency'   => $freq,
                    'target_period'       => $freq === 'monthly' ? null : ($item['target_period'] ?? null),
                ]);
            }

            $package->recalculateTotals();

            return response()->json([
                'status'  => 'success',
                'message' => 'Paket pembayaran berhasil dibuat.',
                'data'    => $package->load('items'),
            ], 201);
        });
    }

    /**
     * Detail paket beserta items
     */
    public function show(string $id)
    {
        $package = PaymentPackage::with(['items', 'paymentRecords' => fn($q) => $q->latest()->limit(10)])
            ->findOrFail($id);

        return response()->json(['status' => 'success', 'data' => $package]);
    }

    /**
     * Update paket dan items-nya
     */
    public function update(Request $request, string $id)
    {
        $package = PaymentPackage::findOrFail($id);

        $validator = Validator::make($request->all(), [
            'package_code'      => 'sometimes|string|max:30|unique:payment_packages,package_code,' . $id,
            'package_name'      => 'sometimes|string|max:150',
            'description'       => 'nullable|string',
            'academic_year'     => 'nullable|string|max:20',
            'semester'          => 'nullable|string|max:50',
            'is_active'         => 'sometimes|boolean',
            'items'                       => 'sometimes|array|min:1',
            'items.*.id'                  => 'nullable|integer',
            'items.*.transaction_item_id' => 'required_unless:items.*.category,saku|nullable|exists:transaction_items,id',
            'items.*.item_name'           => 'required_with:items|string|max:150',
            'items.*.category'            => 'required_with:items|in:pendidikan,asrama,konsumsi,kesehatan,saku,lainnya',
            'items.*.amount'              => 'required_with:items|numeric|min:0',
            'items.*.is_saku'             => 'boolean',
            'items.*.billing_frequency'   => 'nullable|in:monthly,once,yearly',
            'items.*.target_period'       => 'nullable|string|max:10',
        ]);

        if ($validator->fails()) {
            return response()->json(['status' => 'error', 'errors' => $validator->errors()], 422);
        }

        try {
            return DB::transaction(function () use ($request, $package) {
                $package->update($request->only([
                    'package_code', 'package_name', 'description',
                    'academic_year', 'semester', 'is_active',
                ]));

                if ($request->has('items')) {
                    $existingItems = $package->items()->get()->keyBy('id');
                    $keptIds = [];

                    foreach ($request->items as $item) {
                        $matched = null;
                        if (!empty($item['id']) && $existingItems->has((int) $item['id'])) {
                            $candidateId = (int) $item['id'];
                            if (!in_array($candidateId, $keptIds, true)) {
                                $matched = $existingItems->get($candidateId);
                            }
                        }

                        $trxItemId = !empty($item['transaction_item_id']) ? (int) $item['transaction_item_id'] : null;

                        if ($matched === null) {
                            $matched = $existingItems->first(function ($existing) use ($keptIds, $trxItemId, $item) {
                                if (in_array($existing->id, $keptIds, true)) {
                                    return false;
                                }
                                if ($trxItemId !== null && (int) $existing->transaction_item_id === $trxItemId) {
                                    return true;
                                }
                                return $existing->item_name === ($item['item_name'] ?? null)
                                    && $existing->category === ($item['category'] ?? null);
                            });
                        }

                        $isSaku = (bool) ($item['is_saku'] ?? ($item['category'] === 'saku'));
                        $freq = $item['billing_frequency'] ?? 'monthly';
                        $payload = [
                            'transaction_item_id' => $trxItemId,
                            'item_name'           => $item['item_name'],
                            'category'            => $item['category'],
                            'amount'              => $item['amount'],
                            'is_saku'             => $isSaku,
                            'billing_frequency'   => $freq,
                            'target_period'       => $freq === 'monthly' ? null : ($item['target_period'] ?? null),
                        ];

                        if ($matched !== null) {
                            $matched->update($payload);
                            $keptIds[] = $matched->id;
                        } else {
                            $created = $package->items()->create($payload);
                            $keptIds[] = $created->id;
                        }
                    }

                    $toDeleteIds = $existingItems->keys()->diff($keptIds)->values();
                    if ($toDeleteIds->isNotEmpty()) {
                        $package->items()->whereIn('id', $toDeleteIds)->delete();
                    }

                    $package->recalculateTotals();
                }

                return response()->json([
                    'status' => 'success',
                    'message' => 'Paket berhasil diperbarui.',
                    'data'    => $package->load('items'),
                ]);
            });
        } catch (\Illuminate\Database\QueryException $e) {
            if ((string) $e->getCode() === '23000') {
                return response()->json([
                    'status'  => 'error',
                    'message' => 'Item paket yang sudah memiliki riwayat pembayaran tidak dapat dihapus sebelum migrasi database dijalankan.',
                ], 409);
            }
            throw $e;
        }
    }

    /**
     * Hapus paket (hanya jika belum ada transaksi pembayaran)
     */
    public function destroy(string $id)
    {
        $package = PaymentPackage::findOrFail($id);

        if ($package->paymentRecords()->exists()) {
            return response()->json([
                'status'  => 'error',
                'message' => 'Paket tidak dapat dihapus karena sudah terdapat riwayat pembayaran.',
            ], 409);
        }

        $package->delete();

        return response()->json(['status' => 'success', 'message' => 'Paket berhasil dihapus.']);
    }

    public function export()
    {
        return \Maatwebsite\Excel\Facades\Excel::download(new \App\Exports\Master\PaymentPackageExport, 'laporan_paket_pembayaran_' . date('Y-m-d_H-i-s') . '.xlsx');
    }

    public function backup()
    {
        return \Maatwebsite\Excel\Facades\Excel::download(new \App\Exports\Master\PaymentPackageBackupExport, 'backup_paket_pembayaran_' . date('Y-m-d_H-i-s') . '.csv', \Maatwebsite\Excel\Excel::CSV);
    }

    public function downloadTemplate()
    {
        return \Maatwebsite\Excel\Facades\Excel::download(new \App\Exports\Master\PaymentPackageTemplateExport, 'template_paket_pembayaran.xlsx');
    }

    public function import(\Illuminate\Http\Request $request)
    {
        $request->validate(['file' => 'required|file|mimes:xlsx,xls,csv|max:10240']);
        $import = new \App\Imports\Master\PaymentPackageImport();
        \Maatwebsite\Excel\Facades\Excel::import($import, $request->file('file'));
        $success = $import->getSuccessCount();
        $fail = $import->getFailureCount();
        return response()->json([
            'status' => 'success',
            'message' => "Import selesai: $success berhasil, $fail gagal.",
            'data' => [
                'success_count' => $success,
                'failure_count' => $fail,
                'errors' => $import->getErrors()
            ]
        ]);
    }
}
