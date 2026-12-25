import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
    Search, 
    Download, 
    Printer, 
    Loader2, 
    ArrowUpRight, 
    ArrowDownLeft,
    FileText,
    Calendar,
    RotateCcw,
    Info
} from 'lucide-react';
import { useLazyGetAccountDetailQuery } from '../store/accountApi';
import { useGetAccountTransactionsQuery } from '../store/transactionApi';
import DataTable from '../components/DataTable';
import RekeningKoranModal from '../components/RekeningKoranModal';

const toLocalDateInput = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const MutasiPage = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const accountFromUrl = (searchParams.get('account') || searchParams.get('nis') || '').trim();
    const [accountNumber, setAccountNumber] = useState(accountFromUrl);
    const [searchQuery, setSearchQuery] = useState(accountFromUrl);
    const [tableSearch, setTableSearch] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [page, setPage] = useState(1);
    const [isKoranOpen, setIsKoranOpen] = useState(false);

    // API Hooks
    const [fetchAccount, { data: accountRes, isFetching: isFetchingAccount }] = useLazyGetAccountDetailQuery();

    useEffect(() => {
        if (accountFromUrl.length >= 4) {
            setSearchQuery(accountFromUrl);
            setAccountNumber(accountFromUrl);
            setPage(1);
            fetchAccount(accountFromUrl);
        }
    }, [accountFromUrl, fetchAccount]);
    const { data: transRes, isFetching: isFetchingTrans } = useGetAccountTransactionsQuery({
        accountNumber,
        page,
        per_page: 15,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        search: tableSearch.trim() || undefined,
    }, {
        skip: !accountNumber
    });

    const applyDatePreset = (preset) => {
        const today = new Date();
        const start = new Date(today);
        if (preset === 'today') {
            setStartDate(toLocalDateInput(today));
            setEndDate(toLocalDateInput(today));
        } else if (preset === '7d') {
            start.setDate(today.getDate() - 6);
            setStartDate(toLocalDateInput(start));
            setEndDate(toLocalDateInput(today));
        } else if (preset === '30d') {
            start.setDate(today.getDate() - 29);
            setStartDate(toLocalDateInput(start));
            setEndDate(toLocalDateInput(today));
        } else if (preset === 'month') {
            start.setDate(1);
            setStartDate(toLocalDateInput(start));
            setEndDate(toLocalDateInput(today));
        } else {
            setStartDate('');
            setEndDate('');
        }
        setPage(1);
    };

    const formatIDR = (amount) => {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            minimumFractionDigits: 0
        }).format(amount);
    };

    const handleSearch = (e) => {
        e.preventDefault();
        const trimmed = searchQuery.trim();
        if (trimmed.length >= 4) {
            setPage(1);
            setAccountNumber(trimmed);
            setSearchParams({ account: trimmed });
            fetchAccount(trimmed);
        }
    };

    const columns = useMemo(() => [
        {
            accessorKey: 'created_at',
            header: 'Waktu',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="text-xs font-semibold text-gray-800">{new Date(row.original.created_at).toLocaleDateString('id-ID')}</span>
                    <span className="text-[10px] text-gray-400">
                        {new Date(row.original.created_at).toLocaleTimeString('id-ID', { hour:'2-digit', minute:'2-digit' })} WIB
                    </span>
                </div>
            )
        },
        {
            accessorKey: 'description',
            header: 'Keterangan Transaksi',
            cell: ({ row }) => (
                <div className="flex flex-col max-w-sm">
                    <span className="text-xs text-gray-800 leading-snug">{row.original.description}</span>
                    <span className="text-[10px] font-mono text-gray-400 mt-0.5">
                        Ref: {row.original.reference_number || row.original.transaction_id?.substring(0, 12)}
                    </span>
                </div>
            )
        },
        {
            accessorKey: 'amount',
            header: 'Mutasi',
            cell: ({ row }) => (
                <div className={`flex items-center gap-1 font-semibold text-xs ${row.original.type === 'credit' ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {row.original.type === 'credit' ? <ArrowDownLeft className="w-3.5 h-3.5" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
                    {formatIDR(row.original.amount)}
                </div>
            )
        },
        {
            accessorKey: 'balance_after',
            header: 'Saldo Akhir',
            cell: ({ row }) => (
                <span className="font-semibold text-gray-900 text-xs">
                    {formatIDR(row.original.balance_after)}
                </span>
            )
        }
    ], []);

    const account = accountRes?.data;

    return (
        <div className="space-y-4">
            {/* Search and Action Bar */}
            <div className="bg-white border border-gray-200 rounded-md p-4 shadow-none space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h2 className="text-base font-bold text-gray-800">Mutasi Rekening Santri</h2>
                        <p className="text-xs text-gray-500">Cari dan cetak riwayat mutasi berdasarkan Nomor Rekening / NIS</p>
                    </div>
                    {account && (
                        <div className="flex items-center gap-2">
                            <button 
                                onClick={() => setIsKoranOpen(true)}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 transition-colors shadow-sm"
                            >
                                <Printer className="w-3.5 h-3.5" />
                                Cetak Rekening Koran
                            </button>
                        </div>
                    )}
                </div>

                <RekeningKoranModal 
                    isOpen={isKoranOpen}
                    onClose={() => setIsKoranOpen(false)}
                    accountNumber={account?.account_number || accountNumber}
                    customerName={account?.customer_name}
                    initialStartDate={startDate}
                    initialEndDate={endDate}
                    defaultFilterType="date_range"
                />

                <form onSubmit={handleSearch} className="flex gap-2">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input 
                            type="text" 
                            placeholder="Masukkan nomor rekening santri (NIS)..." 
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-9 pr-3 py-1.5 bg-white border border-gray-300 rounded-md focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-xs text-gray-800 placeholder-gray-400"
                        />
                    </div>
                    <button 
                        type="submit"
                        disabled={isFetchingAccount}
                        className="px-4 py-1.5 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                        {isFetchingAccount ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                        Cari Rekening
                    </button>
                </form>
            </div>

            {account ? (
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
                    {/* Account Info Sidebar */}
                    <div className="lg:col-span-1 space-y-3">
                        <div className="bg-white border border-gray-200 rounded-md p-4 shadow-none space-y-3">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-blue-600 text-white rounded-md flex items-center justify-center font-bold text-base shrink-0">
                                    {account.customer_name?.[0] || 'S'}
                                </div>
                                <div className="min-w-0">
                                    <h3 className="text-sm font-bold text-gray-800 truncate">{account.customer_name}</h3>
                                    <p className="text-xs text-gray-500 font-mono">{account.account_number}</p>
                                </div>
                            </div>
                            
                            <div className="pt-3 border-t border-gray-100 space-y-2.5">
                                <div>
                                    <p className="text-[11px] text-gray-400 uppercase tracking-wider font-semibold">Total Saldo</p>
                                    <p className="text-xl font-bold text-blue-600">{formatIDR(account.balance)}</p>
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div className="bg-gray-50 border border-gray-200 p-2 rounded">
                                        <p className="text-[10px] text-gray-400 uppercase">Produk</p>
                                        <p className="font-semibold text-gray-700 truncate">{account.product?.product_name || account.product?.name || 'TABUNGAN'}</p>
                                    </div>
                                    <div className="bg-gray-50 border border-gray-200 p-2 rounded">
                                        <p className="text-[10px] text-gray-400 uppercase">Status</p>
                                        <p className="font-semibold text-emerald-600 capitalize">{account.status}</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="bg-amber-50 border border-amber-200 p-3 rounded-md flex items-start gap-2.5">
                            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            <p className="text-xs text-amber-800 leading-relaxed">
                                Mutasi menampilkan seluruh pergerakan debit (tarik/koperasi) dan kredit (top-up/transfer).
                            </p>
                        </div>
                    </div>

                    {/* Mutation Table Card */}
                    <div className="lg:col-span-3 bg-white border border-gray-200 rounded-md p-4 shadow-none space-y-3">
                        <div className="bg-gray-50 border border-gray-200 rounded-md p-3 flex flex-col xl:flex-row xl:items-end justify-between gap-2.5">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
                                <div>
                                    <label className="flex items-center gap-1 text-[10px] font-semibold text-gray-500 uppercase mb-1">
                                        <Calendar className="w-3 h-3" />
                                        Dari Tanggal
                                    </label>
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
                                    <label className="flex items-center gap-1 text-[10px] font-semibold text-gray-500 uppercase mb-1">
                                        <Calendar className="w-3 h-3" />
                                        Sampai Tanggal
                                    </label>
                                    <input
                                        type="date"
                                        min={startDate || undefined}
                                        value={endDate}
                                        onChange={(e) => {
                                            setEndDate(e.target.value);
                                            setPage(1);
                                        }}
                                        className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                    />
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {[
                                    { id: 'today', label: 'Hari Ini' },
                                    { id: '7d', label: '7 Hari' },
                                    { id: '30d', label: '30 Hari' },
                                    { id: 'month', label: 'Bulan Ini' },
                                ].map((preset) => (
                                    <button
                                        key={preset.id}
                                        type="button"
                                        onClick={() => applyDatePreset(preset.id)}
                                        className="px-2.5 py-1.5 text-[11px] font-semibold text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 transition-colors"
                                    >
                                        {preset.label}
                                    </button>
                                ))}
                                {(startDate || endDate) && (
                                    <button
                                        type="button"
                                        onClick={() => applyDatePreset('reset')}
                                        className="px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 bg-white border border-rose-200 rounded-md hover:bg-rose-50 flex items-center gap-1 transition-colors"
                                    >
                                        <RotateCcw className="w-3 h-3" />
                                        Reset
                                    </button>
                                )}
                            </div>
                        </div>

                        <DataTable 
                            columns={columns}
                            data={transRes?.data?.data || []}
                            isLoading={isFetchingTrans}
                            meta={transRes?.data}
                            onPageChange={setPage}
                            onSearchChange={(val) => {
                                setTableSearch(val);
                                setPage(1);
                            }}
                            placeholder="Cari keterangan transaksi..."
                        />
                    </div>
                </div>
            ) : (
                <div className="bg-white border border-gray-200 rounded-md p-6 text-center space-y-2">
                    <FileText className="w-10 h-10 text-gray-300 mx-auto" />
                    <h3 className="text-sm font-bold text-gray-800">Cek Mutasi Tabungan</h3>
                    <p className="text-xs text-gray-500 max-w-sm mx-auto">
                        Ketik nomor NIS atau Scan kartu santri di kolom pencarian di atas untuk melihat riwayat mutasi saldo.
                    </p>
                </div>
            )}
        </div>
    );
};

export default MutasiPage;
