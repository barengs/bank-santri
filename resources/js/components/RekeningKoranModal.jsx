import React, { useEffect, useState } from 'react';
import { X, Printer, FileText, Loader2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { useLazyGetRekeningKoranDataQuery } from '../store/accountApi';
import { printRekeningKoranPdf } from '../utils/reportPdf';

const toLocalDateInput = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const getDefaultStartDate = () => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return toLocalDateInput(d);
};

const RekeningKoranModal = ({
    isOpen,
    onClose,
    accountNumber,
    customerName,
    initialStartDate = '',
    initialEndDate = '',
    defaultFilterType = 'date_range',
}) => {
    const [filterType, setFilterType] = useState(defaultFilterType); // 'month' | 'date_range'
    const [reportMode, setReportMode] = useState('detail'); // 'detail' | 'daily'
    const now = new Date();
    const [selectedMonth, setSelectedMonth] = useState((now.getMonth() + 1).toString());
    const [selectedYear, setSelectedYear] = useState(now.getFullYear().toString());

    const [startDate, setStartDate] = useState(getDefaultStartDate);
    const [endDate, setEndDate] = useState(() => toLocalDateInput(new Date()));
    const [isGenerating, setIsGenerating] = useState(false);

    const [fetchRekeningKoranData] = useLazyGetRekeningKoranDataQuery();

    useEffect(() => {
        if (!isOpen) return;

        if (initialStartDate || initialEndDate) {
            setFilterType('date_range');
            setStartDate(initialStartDate || getDefaultStartDate());
            setEndDate(initialEndDate || toLocalDateInput(new Date()));
        } else {
            setFilterType(defaultFilterType || 'date_range');
            setStartDate(getDefaultStartDate());
            setEndDate(toLocalDateInput(new Date()));
        }
    }, [isOpen, initialStartDate, initialEndDate, defaultFilterType]);

    if (!isOpen) return null;

    const applyPreset = (preset) => {
        const today = new Date();
        const start = new Date(today);
        if (preset === 'today') {
            setStartDate(toLocalDateInput(today));
            setEndDate(toLocalDateInput(today));
            return;
        }
        if (preset === '7d') {
            start.setDate(today.getDate() - 6);
        } else if (preset === '30d') {
            start.setDate(today.getDate() - 29);
        } else if (preset === 'month') {
            start.setDate(1);
        }
        setStartDate(toLocalDateInput(start));
        setEndDate(toLocalDateInput(today));
    };

    const handlePrint = async (e) => {
        e.preventDefault();
        if (!accountNumber) {
            toast.error('Nomor rekening tidak ditemukan.');
            return;
        }

        const params = { mode: reportMode };
        if (filterType === 'month') {
            params.month = selectedMonth;
            params.year = selectedYear;
        } else {
            if (!startDate || !endDate) {
                toast.error('Silakan pilih tanggal mulai dan tanggal akhir.');
                return;
            }
            if (startDate > endDate) {
                toast.error('Tanggal akhir tidak boleh lebih awal dari tanggal mulai.');
                return;
            }
            params.start_date = startDate;
            params.end_date = endDate;
        }

        setIsGenerating(true);
        try {
            const res = await fetchRekeningKoranData({ accountNumber, ...params }).unwrap();
            const payload = res?.data;
            if (!payload) {
                toast.error('Data rekening koran kosong atau tidak valid.');
                return;
            }

            printRekeningKoranPdf(payload);

            if (payload.auto_switched_to_daily) {
                toast.info('Mutasi melebihi 10.000 baris, otomatis diringkas ke Rekap Harian.');
            } else {
                toast.success('Rekening koran PDF berhasil dibuat.');
            }
            onClose();
        } catch (err) {
            toast.error(err?.data?.message || 'Gagal mengambil data rekening koran.');
        } finally {
            setIsGenerating(false);
        }
    };

    const months = [
        { value: '1', label: 'Januari' },
        { value: '2', label: 'Februari' },
        { value: '3', label: 'Maret' },
        { value: '4', label: 'April' },
        { value: '5', label: 'Mei' },
        { value: '6', label: 'Juni' },
        { value: '7', label: 'Juli' },
        { value: '8', label: 'Agustus' },
        { value: '9', label: 'September' },
        { value: '10', label: 'Oktober' },
        { value: '11', label: 'November' },
        { value: '12', label: 'Desember' },
    ];

    const currentYear = new Date().getFullYear();
    const years = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1];

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-lg shadow-xl border border-gray-200 w-full max-w-md overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-gray-50/50">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 bg-blue-50 text-blue-600 rounded-md">
                            <FileText className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-gray-900">Cetak Rekening Koran</h3>
                            <p className="text-xs text-gray-500 font-mono">
                                {accountNumber} {customerName ? `• ${customerName}` : ''}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-600 p-1 rounded-md transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handlePrint} className="p-5 space-y-4">
                    {/* Filter Type Tabs */}
                    <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-2">
                            Pilih Mode Filter Periode
                        </label>
                        <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 rounded-md">
                            <button
                                type="button"
                                onClick={() => setFilterType('date_range')}
                                className={`py-1.5 text-xs font-semibold rounded transition-colors ${
                                    filterType === 'date_range'
                                        ? 'bg-white text-blue-700 shadow-sm'
                                        : 'text-gray-600 hover:text-gray-900'
                                }`}
                            >
                                Rentang Tanggal
                            </button>
                            <button
                                type="button"
                                onClick={() => setFilterType('month')}
                                className={`py-1.5 text-xs font-semibold rounded transition-colors ${
                                    filterType === 'month'
                                        ? 'bg-white text-blue-700 shadow-sm'
                                        : 'text-gray-600 hover:text-gray-900'
                                }`}
                            >
                                Per Bulan
                            </button>
                        </div>
                    </div>

                    {filterType === 'month' ? (
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">
                                    Bulan
                                </label>
                                <select
                                    value={selectedMonth}
                                    onChange={(e) => setSelectedMonth(e.target.value)}
                                    className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                                >
                                    {months.map((m) => (
                                        <option key={m.value} value={m.value}>
                                            {m.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">
                                    Tahun
                                </label>
                                <select
                                    value={selectedYear}
                                    onChange={(e) => setSelectedYear(e.target.value)}
                                    className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                                >
                                    {years.map((y) => (
                                        <option key={y} value={y.toString()}>
                                            {y}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-2.5">
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 mb-1">
                                        Dari Tanggal
                                    </label>
                                    <input
                                        type="date"
                                        value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)}
                                        className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 mb-1">
                                        Sampai Tanggal
                                    </label>
                                    <input
                                        type="date"
                                        min={startDate || undefined}
                                        value={endDate}
                                        onChange={(e) => setEndDate(e.target.value)}
                                        className="w-full px-3 py-1.5 border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                                        required
                                    />
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {[
                                    { id: 'today', label: 'Hari Ini' },
                                    { id: '7d', label: '7 Hari' },
                                    { id: '30d', label: '30 Hari' },
                                    { id: 'month', label: 'Bulan Ini' },
                                ].map((preset) => (
                                    <button
                                        key={preset.id}
                                        type="button"
                                        onClick={() => applyPreset(preset.id)}
                                        className="px-2.5 py-1 text-[11px] font-semibold text-gray-600 bg-gray-100 hover:bg-blue-50 hover:text-blue-700 rounded border border-gray-200 transition-colors"
                                    >
                                        {preset.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Mode Tampilan Rekening Koran */}
                    <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-2">
                            Format Laporan
                        </label>
                        <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 rounded-md">
                            <button
                                type="button"
                                onClick={() => setReportMode('detail')}
                                className={`py-1.5 text-xs font-semibold rounded transition-colors ${
                                    reportMode === 'detail'
                                        ? 'bg-white text-blue-700 shadow-sm'
                                        : 'text-gray-600 hover:text-gray-900'
                                }`}
                            >
                                Rincian Transaksi
                            </button>
                            <button
                                type="button"
                                onClick={() => setReportMode('daily')}
                                className={`py-1.5 text-xs font-semibold rounded transition-colors ${
                                    reportMode === 'daily'
                                        ? 'bg-white text-blue-700 shadow-sm'
                                        : 'text-gray-600 hover:text-gray-900'
                                }`}
                            >
                                Rekap Harian
                            </button>
                        </div>
                    </div>

                    <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-md">
                        <p className="text-[11px] text-blue-800 leading-relaxed">
                            PDF dibuat langsung di browser Anda menggunakan data resmi pembukuan Baitul Maal Santri (memuat saldo awal, mutasi debit/kredit, saldo akhir, dan pengesahan).
                        </p>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={isGenerating}
                            className="px-3.5 py-1.5 border border-gray-300 rounded-md text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={isGenerating}
                            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm disabled:opacity-60"
                        >
                            {isGenerating ? (
                                <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    Membuat PDF...
                                </>
                            ) : (
                                <>
                                    <Printer className="w-3.5 h-3.5" />
                                    Cetak PDF
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default RekeningKoranModal;
