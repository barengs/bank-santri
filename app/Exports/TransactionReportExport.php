<?php

namespace App\Exports;

use Illuminate\Support\Collection;
use Maatwebsite\Excel\Concerns\FromCollection;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMapping;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

class TransactionReportExport implements FromCollection, WithHeadings, WithMapping, WithTitle, WithStyles, ShouldAutoSize
{
    protected Collection $transactions;
    protected int $rowNumber = 0;

    public function __construct(Collection $transactions)
    {
        $this->transactions = $transactions;
    }

    public function collection(): Collection
    {
        return $this->transactions;
    }

    public function headings(): array
    {
        return [
            'No',
            'Tanggal & Waktu',
            'No. Referensi',
            'Jenis Pembayaran',
            'Program / Produk',
            'Rekening Sumber',
            'Rekening Tujuan',
            'Channel',
            'Outlet / Keterangan',
            'Status',
            'Nominal (Rp)',
        ];
    }

    public function map($trx): array
    {
        $this->rowNumber++;
        $src = trim(($trx->source_account ?? '') . (!empty($trx->source_account_name) ? ' - ' . $trx->source_account_name : ''));
        $dst = trim(($trx->destination_account ?? '') . (!empty($trx->destination_account_name) ? ' - ' . $trx->destination_account_name : ''));
        $noteParts = array_filter([
            $trx->outlet_name ?? null,
            $trx->description ?? null,
        ]);

        return [
            $this->rowNumber,
            $trx->created_at ? \Carbon\Carbon::parse($trx->created_at)->format('Y-m-d H:i:s') : '-',
            (string) ($trx->reference_number ?? '-'),
            $trx->payment_type_label ?? $trx->transaction_type_name ?? 'Transaksi Umum',
            $trx->product_name ?? 'Lainnya',
            $src !== '' ? $src : '-',
            $dst !== '' ? $dst : '-',
            strtoupper((string) ($trx->channel ?? '-')),
            !empty($noteParts) ? implode(' | ', $noteParts) : '-',
            strtoupper((string) ($trx->status ?? '-')),
            (float) ($trx->amount ?? 0),
        ];
    }

    public function title(): string
    {
        return 'Laporan Transaksi';
    }

    public function styles(Worksheet $sheet): array
    {
        $lastRow = $this->transactions->count() + 1;
        if ($lastRow >= 2) {
            $sheet->getStyle("K2:K{$lastRow}")
                ->getNumberFormat()
                ->setFormatCode('#,##0');
        }

        return [
            1 => ['font' => ['bold' => true]],
        ];
    }
}
