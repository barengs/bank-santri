<?php

namespace App\Console\Commands;

use App\Services\BillingService;
use Illuminate\Console\Command;

class GenerateBillsCommand extends Command
{
    protected $signature = 'bills:generate 
                            {--period= : Periode tagihan format YYYY-MM (misal: 2026-05)} 
                            {--package= : ID paket pembayaran (PaymentPackage ID)} 
                            {--due-date= : Tanggal jatuh tempo (YYYY-MM-DD)}';

    protected $description = 'Terbitkan tagihan paket bulanan untuk seluruh santri aktif dengan snapshot harga paket';

    public function handle(BillingService $billingService): int
    {
        $period = $this->option('period') ?? now()->format('Y-m');
        $packageId = $this->option('package');
        $dueDate = $this->option('due-date');

        $packageIds = $packageId
            ? [(int) $packageId]
            : \App\Models\PaymentPackage::where('is_active', true)
                ->whereIn('semester', ['1_bulan', '1 bulan', '1'])
                ->where('package_name', 'not like', '%pendaftaran%')
                ->whereHas('paymentRecords', fn($q) => $q->where('status', 'paid'))
                ->pluck('id')
                ->all();

        if (empty($packageIds)) {
            $this->info('Tidak ada paket pembayaran aktif dengan peserta awal untuk diterbitkan tagihannya.');
            return self::SUCCESS;
        }

        $this->info("Memulai pembuatan tagihan untuk periode {$period}...");

        try {
            $totalCreated = 0;
            $totalSkipped = 0;
            $totalValue = 0;

            foreach ($packageIds as $pkgId) {
                $result = $billingService->generateBills(
                    $period,
                    (int) $pkgId,
                    $dueDate,
                    null // null for CLI
                );
                $totalCreated += $result['created'];
                $totalSkipped += $result['skipped'];
                $totalValue += $result['total_value'];
            }

            $this->info("Selesai! Dibuat: {$totalCreated}, Dilewati: {$totalSkipped}, Total: Rp " . number_format($totalValue, 0, ',', '.'));
            return self::SUCCESS;
        } catch (\Exception $e) {
            $this->error("Gagal: " . $e->getMessage());
            return self::FAILURE;
        }
    }
}
