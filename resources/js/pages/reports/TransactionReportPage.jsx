import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    FileSpreadsheet,
    Printer,
    Search,
    Loader2,
    ChevronLeft,
    ChevronRight,
    RotateCcw,
    Receipt,
    Wallet,
    TrendingUp,
    Layers,
} from 'lucide-react';
import {
    useGetTransactionReportQuery,
    useLazyGetTransactionReportQuery,
} from '../../store/reportApi';
import { useGetProductsQuery } from '../../store/productApi';
import { useGetTransactionTypesQuery } from '../../store/transactionTypeApi';
import { printTransactionReportPdf } from '../../utils/reportPdf';
import { toast } from 'react-toastify';

const PAYMENT_CATEGORIES = [
    { id: 'all', label: 'Semua Jenis' },
    { id: 'koperasi', label: 'Koperasi & Dapur' },
    { id: 'pembayaran_paket', label: 'Pembayaran Paket' },
    { id: 'topup', label: 'Top-Up / Setor' },
    { id: 'penarikan', label: 'Tarik Tunai' },
    { id: 'transfer', label: 'Transfer' },
];

const getDefaultStartDate = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-01`;
};

const getTodayDate = () => new Date().toISOString().slice(0, 10);

const TransactionReportPage = () => {
    const [startDate, setStartDate] = useState(getDefaultStartDate);
    const [endDate, setEndDate] = useState(getTodayDate);
    const [paymentCategory, setPaymentCategory] = useState('all');
    const [transactionTypeId, setTransactionTypeId] = useState('');
    const [productId, setProductId] = useState('');
    const [status, setStatus] = useState('success');
    const [channel, setChannel] = useState('all');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);

    const { data: productsRes } = useGetProductsQuery();
    const products = useMemo(() => {
        const raw = productsRes?.data?.data || productsRes?.data || [];
        return Array.isArray(raw) ? raw : [];
    }, [productsRes]);

    const { data: trxTypesRes } = useGetTransactionTypesQuery({ per_page: 100 });
    const trxTypes = useMemo(() => {
        const raw = trxTypesRes?.data?.data || trxTypesRes?.data || [];
        return Array.isArray(raw) ? raw : [];
    }, [trxTypesRes]);

    const queryParams = useMemo(
        () => ({
            page,
            per_page: 25,
            start_date: startDate || undefined,
            end_date: endDate || undefined,
            payment_category: paymentCategory !== 'all' ? paymentCategory : undefined,
            transaction_type_id: transactionTypeId || undefined,
            product_id: productId || undefined,
            status: status !== 'all' ? status : undefined,
            channel: channel !== 'all' ? channel : undefined,
            search: search.trim() || undefined,
        }),
        [page, startDate, endDate, paymentCategory, transactionTypeId, productId, status, channel, search]
    );

    const { data: res, isLoading, isFetching } = useGetTransactionReportQuery(queryParams);
    const [fetchAllTransactions, { isFetching: isGeneratingPdf }] = useLazyGetTransactionReportQuery();

    const transactions = res?.data?.data || [];
    const meta = res?.data || {};
    const summary = res?.summary || {
        total_transactions: 0,
        total_amount: 0,
        average_amount: 0,
        breakdown_by_product: [],
        breakdown_by_type: [],
    };

    const formatIDR = (val) =>
        new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            minimumFractionDigits: 0,
        }).format(val || 0);

    const formatDateTime = (val) => {
        if (!val) return '-';
        const d = new Date(String(val).replace(' ', 'T'));
        if (Number.isNaN(d.getTime())) return val;
        return new Intl.DateTimeFormat('id-ID', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        }).format(d);
    };

    const handleResetFilters = () => {
        setStartDate(getDefaultStartDate());
        setEndDate(getTodayDate());
        setPaymentCategory('all');
        setTransactionTypeId('');
        setProductId('');
        setStatus('success');
        setChannel('all');
        setSearch('');
        setPage(1);
    };

    const handleDownloadExcel = () => {
        const token = localStorage.getItem('token');
        const params = new URLSearchParams();
        if (token) params.append('token', token);
        if (startDate) params.append('start_date', startDate);
        if (endDate) params.append('end_date', endDate);
        if (paymentCategory !== 'all') params.append('payment_category', paymentCategory);
        if (transactionTypeId) params.append('transaction_type_id', transactionTypeId);
        if (productId) params.append('product_id', productId);
        if (status !== 'all') params.append('status', status);
        if (channel !== 'all') params.append('channel', channel);
        if (search.trim()) params.append('search', search.trim());
        window.open(`/api/reports/transactions/export?${params.toString()}`, '_blank');
    };

    const handlePrintPdf = async () => {
        try {
            const allRes = await fetchAllTransactions({
                ...queryParams,
                page: undefined,
                per_page: undefined,
                all: 1,
            }).unwrap();

            const allRows = Array.isArray(allRes?.data) ? allRes.data : (allRes?.data?.data || []);
            const selectedProd = products.find((p) => String(p.id) === String(productId));
            const selectedType = trxTypes.find((t) => String(t.id) === String(transactionTypeId));
            const selectedCategory = PAYMENT_CATEGORIES.find((c) => c.id === paymentCategory);

            const paymentLabel = selectedType
                ? selectedType.name
                : selectedCategory?.label || 'Semua Jenis';

            printTransactionReportPdf(allRows, allRes?.summary || summary, {
                startDate,
                endDate,
                paymentLabel,
                productName: selectedProd?.product_name,
                status,
            });
        } catch (err) {
            toast.error('Gagal membuat PDF: ' + (err?.data?.message || err?.message || 'Terjadi kesalahan'));
        }
    };

    const startNumber = ((meta.current_page || 1) - 1) * (meta.per_page || 25);

    const statusBadgeClass = (st) => {
        switch (String(st).toLowerCase()) {
            case 'success':
                return 'bg-emerald-100 text-emerald-700';
            case 'pending':
                return 'bg-amber-100 text-amber-700';
            case 'reversed':
                return 'bg-slate-200 text-slate-700';
            default:
                return 'bg-rose-100 text-rose-700';
        }
    };

    return (
        <div className="bg-white border border-gray-200 rounded-md p-4 space-y-4 shadow-none">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                <div>
                    <h2 className="text-base font-bold text-gray-800">Laporan Transaksi</h2>
                    <p className="text-xs text-gray-500">
                        Filter transaksi berdasarkan jenis pembayaran (Koperasi, Paket, Top-Up, Tarik Tunai, Transfer) dan program / produk (mis. Tibyan, Kubar)
                    </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={handleDownloadExcel}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-semibold transition-colors"
                    >
                        <FileSpreadsheet size={14} />
                        Export Excel
                    </button>
                    <button
                        type="button"
                        onClick={handlePrintPdf}
                        disabled={isGeneratingPdf}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-md text-xs font-semibold transition-colors"
                    >
                        {isGeneratingPdf ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
                        {isGeneratingPdf ? 'Membuat PDF...' : 'Cetak PDF'}
                    </button>
                </div>
            </div>

            {/* Quick Category Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
                {PAYMENT_CATEGORIES.map((cat) => {
                    const active = paymentCategory === cat.id;
                    return (
                        <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                                setPaymentCategory(cat.id);
                                setTransactionTypeId('');
                                setPage(1);
                            }}
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                                active
                                    ? 'bg-blue-600 text-white border-blue-600'
                                    : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                            }`}
                        >
                            {cat.label}
                        </button>
                    );
                })}
            </div>

            {/* Filter Bar */}
            <div className="bg-gray-50 border border-gray-200 rounded-md p-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <div>
                        <label className="block text-[10px] font-semibold text-gray-500 uppercase mb-1">Tanggal Mulai</label>
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => {
                                setStartDate(e.target.value);
                                setPage(1);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                        />
                    </div>
                    <div>
                        <label className="block text-[10px] font-semibold text-gray-500 uppercase mb-1">Tanggal Akhir</label>
                        <input
                            type="date"
                            value={endDate}
                            onChange={(e) => {
                                setEndDate(e.target.value);
                                setPage(1);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                        />
                    </div>
                    <div>
                        <label className="block text-[10px] font-semibold text-gray-500 uppercase mb-1">Program / Produk</label>
                        <select
                            value={productId}
                            onChange={(e) => {
                                setProductId(e.target.value);
                                setPage(1);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                        >
                            <option value="">Semua Program / Produk</option>
                            {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.product_name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-[10px] font-semibold text-gray-500 uppercase mb-1">Jenis Transaksi Spesifik</label>
                        <select
                            value={transactionTypeId}
                            onChange={(e) => {
                                setTransactionTypeId(e.target.value);
                                setPage(1);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                        >
                            <option value="">Semua Jenis Transaksi</option>
                            {trxTypes.map((t) => (
                                <option key={t.id} value={t.id}>
                                    {t.name} ({t.code})
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
                    <div className="lg:col-span-2">
                        <label className="block text-[10px] font-semibold text-gray-500 uppercase mb-1">Pencarian</label>
                        <div className="relative">
                            <Search className="w-4 h-4 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder="Cari No. Ref, Nama Santri, Rekening, Outlet, atau Keterangan..."
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setPage(1);
                                }}
                                className="w-full pl-8 pr-3 py-1.5 bg-white border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block text-[10px] font-semibold text-gray-500 uppercase mb-1">Status</label>
                        <select
                            value={status}
                            onChange={(e) => {
                                setStatus(e.target.value);
                                setPage(1);
                            }}
                            className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                        >
                            <option value="success">Sukses</option>
                            <option value="all">Semua Status</option>
                            <option value="pending">Pending</option>
                            <option value="reversed">Reversed</option>
                            <option value="failed">Gagal</option>
                        </select>
                    </div>
                    <div className="flex items-center gap-2">
                        <select
                            value={channel}
                            onChange={(e) => {
                                setChannel(e.target.value);
                                setPage(1);
                            }}
                            className="flex-1 px-2.5 py-1.5 bg-white border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                        >
                            <option value="all">Semua Channel</option>
                            <option value="koperasi">Koperasi</option>
                            <option value="teller">Teller</option>
                            <option value="bank_transfer">Bank Transfer</option>
                            <option value="midtrans">Midtrans</option>
                            <option value="system">System</option>
                        </select>
                        <button
                            type="button"
                            onClick={handleResetFilters}
                            title="Reset Filter"
                            className="px-2.5 py-1.5 bg-white hover:bg-gray-100 text-gray-600 border border-gray-300 rounded-md text-xs font-semibold flex items-center gap-1 shrink-0"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reset
                        </button>
                    </div>
                </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-md">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-gray-500 uppercase">
                        <span>Total Transaksi</span>
                        <Receipt className="w-4 h-4 text-gray-400" />
                    </div>
                    <div className="text-lg font-bold text-gray-800 mt-1">
                        {summary.total_transactions.toLocaleString('id-ID')}
                    </div>
                </div>
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-md">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-blue-700 uppercase">
                        <span>Total Nominal</span>
                        <Wallet className="w-4 h-4 text-blue-600" />
                    </div>
                    <div className="text-lg font-bold text-blue-800 mt-1">
                        {formatIDR(summary.total_amount)}
                    </div>
                </div>
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700 uppercase">
                        <span>Rata-rata Transaksi</span>
                        <TrendingUp className="w-4 h-4 text-emerald-600" />
                    </div>
                    <div className="text-lg font-bold text-emerald-800 mt-1">
                        {formatIDR(summary.average_amount)}
                    </div>
                </div>
                <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-md">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-700 uppercase">
                        <span>Program / Produk</span>
                        <Layers className="w-4 h-4 text-indigo-600" />
                    </div>
                    <div className="text-lg font-bold text-indigo-800 mt-1">
                        {(summary.breakdown_by_product || []).length} Program
                    </div>
                </div>
            </div>

            {/* Breakdown per Program / Produk */}
            {(summary.breakdown_by_product || []).length > 0 && (
                <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-gray-500 uppercase tracking-wide">
                        Ringkasan per Program / Produk (klik untuk memfilter)
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {summary.breakdown_by_product.map((item) => {
                            const isSelected =
                                item.product_id != null && String(productId) === String(item.product_id);
                            return (
                                <button
                                    key={`${item.product_id ?? 'other'}-${item.product_name}`}
                                    type="button"
                                    onClick={() => {
                                        if (item.product_id == null) return;
                                        setProductId(isSelected ? '' : String(item.product_id));
                                        setPage(1);
                                    }}
                                    className={`px-3 py-2 rounded-md border text-left transition-colors ${
                                        isSelected
                                            ? 'bg-indigo-600 text-white border-indigo-600'
                                            : 'bg-white text-gray-800 border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/40'
                                    }`}
                                >
                                    <div className="text-xs font-bold">{item.product_name}</div>
                                    <div className={`text-[11px] font-mono font-semibold ${isSelected ? 'text-indigo-100' : 'text-indigo-700'}`}>
                                        {formatIDR(item.total_amount)} • {item.count} trx
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Table */}
            <div className="border border-gray-200 rounded-md overflow-x-auto">
                <table className="w-full text-xs text-left">
                    <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 uppercase text-[11px]">
                        <tr>
                            <th className="px-3 py-2.5 text-center w-10">No</th>
                            <th className="px-3 py-2.5">Tanggal</th>
                            <th className="px-3 py-2.5">No. Referensi</th>
                            <th className="px-3 py-2.5">Jenis Pembayaran</th>
                            <th className="px-3 py-2.5">Program / Produk</th>
                            <th className="px-3 py-2.5">Sumber &amp; Tujuan</th>
                            <th className="px-3 py-2.5">Keterangan / Outlet</th>
                            <th className="px-3 py-2.5 text-center">Status</th>
                            <th className="px-3 py-2.5 text-right">Nominal</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {isLoading ? (
                            <tr>
                                <td colSpan="9" className="px-3 py-8 text-center text-gray-500">
                                    <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-blue-600" />
                                    Memuat data laporan transaksi...
                                </td>
                            </tr>
                        ) : transactions.length === 0 ? (
                            <tr>
                                <td colSpan="9" className="px-3 py-8 text-center text-gray-500">
                                    Tidak ada transaksi yang sesuai dengan filter yang dipilih.
                                </td>
                            </tr>
                        ) : (
                            transactions.map((trx, idx) => (
                                <tr key={trx.id} className="hover:bg-gray-50">
                                    <td className="px-3 py-2 text-center text-gray-500">
                                        {startNumber + idx + 1}
                                    </td>
                                    <td className="px-3 py-2 font-mono text-[11px] text-gray-700 whitespace-nowrap">
                                        {formatDateTime(trx.created_at)}
                                    </td>
                                    <td className="px-3 py-2 font-mono font-semibold whitespace-nowrap">
                                        <Link
                                            to={`/transaksi/${trx.id}`}
                                            className="text-blue-600 hover:text-blue-800 hover:underline"
                                        >
                                            {trx.reference_number || trx.id}
                                        </Link>
                                    </td>
                                    <td className="px-3 py-2">
                                        <div className="font-semibold text-gray-800">
                                            {trx.payment_type_label || trx.transaction_type_name || 'Transaksi Umum'}
                                        </div>
                                        <div className="text-[10px] text-gray-400 uppercase font-semibold">
                                            {trx.channel || '-'}
                                        </div>
                                    </td>
                                    <td className="px-3 py-2">
                                        <span className="inline-flex px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10px] font-bold">
                                            {trx.product_name || 'Lainnya'}
                                        </span>
                                    </td>
                                    <td className="px-3 py-2 text-[11px] text-gray-700">
                                        <div>
                                            <span className="text-gray-400">Dari:</span>{' '}
                                            <span className="font-semibold">
                                                {trx.source_account_name || trx.source_account || 'Kas / Eksternal'}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-gray-400">Ke:</span>{' '}
                                            <span className="font-semibold">
                                                {trx.destination_account_name || trx.destination_account || 'Kas / Eksternal'}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-3 py-2 text-[11px] text-gray-600 max-w-[240px]">
                                        {trx.outlet_name && (
                                            <div className="font-semibold text-emerald-700">{trx.outlet_name}</div>
                                        )}
                                        <div className="truncate" title={trx.description || ''}>
                                            {trx.description || '-'}
                                        </div>
                                    </td>
                                    <td className="px-3 py-2 text-center">
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${statusBadgeClass(trx.status)}`}>
                                            {trx.status || '-'}
                                        </span>
                                    </td>
                                    <td className="px-3 py-2 text-right font-mono font-bold text-gray-900 whitespace-nowrap">
                                        {formatIDR(trx.amount)}
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Pagination */}
            {meta.last_page > 1 && (
                <div className="flex items-center justify-between text-xs text-gray-600 pt-1">
                    <div>
                        Halaman <span className="font-semibold">{meta.current_page}</span> dari{' '}
                        <span className="font-semibold">{meta.last_page}</span> ({meta.total} transaksi)
                        {isFetching && <Loader2 className="w-3.5 h-3.5 animate-spin inline ml-2 text-blue-600" />}
                    </div>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            disabled={meta.current_page <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            className="px-2.5 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 flex items-center gap-1"
                        >
                            <ChevronLeft className="w-3.5 h-3.5" />
                            Sebelumnya
                        </button>
                        <button
                            type="button"
                            disabled={meta.current_page >= meta.last_page}
                            onClick={() => setPage((p) => p + 1)}
                            className="px-2.5 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 flex items-center gap-1"
                        >
                            Berikutnya
                            <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default TransactionReportPage;
