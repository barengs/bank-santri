import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Clock,
    ExternalLink,
    FileText,
    ImageOff,
    Loader2,
    X,
} from 'lucide-react';
import {
    useGetTopUpRequestsQuery,
    useVerifyTopUpMutation,
    useRejectTopUpMutation,
} from '../../store/topUpApi';
import DataTable from '../../components/DataTable';
import { toast } from 'react-toastify';

const getProofUrl = (row) => {
    if (row?.payment_proof_url) return row.payment_proof_url;
    if (row?.id) return `/api/main/top-up/${row.id}/proof`;
    return null;
};

const fetchProofBlob = async (proofUrl, signal) => {
    const requestWithToken = (token) =>
        fetch(proofUrl, {
            method: 'GET',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            signal,
        });

    let token = localStorage.getItem('token');
    let response = await requestWithToken(token);

    if (response.status === 401) {
        const refreshRes = await fetch('/api/auth/refresh', {
            method: 'POST',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            signal,
        });

        if (refreshRes.ok) {
            const refreshData = await refreshRes.json().catch(() => null);
            if (refreshData?.access_token) {
                token = refreshData.access_token;
                localStorage.setItem('token', token);
                response = await requestWithToken(token);
            }
        }
    }

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    const blob = await response.blob();
    const mimeType = blob.type || response.headers.get('content-type') || 'application/octet-stream';
    return {
        url: URL.createObjectURL(blob),
        mimeType,
    };
};

const ProofThumbnail = ({ row, onOpen }) => {
    const proofUrl = getProofUrl(row);
    const [state, setState] = useState({ status: 'idle', url: null, mimeType: '' });

    useEffect(() => {
        if (!proofUrl || !row?.payment_proof) {
            setState({ status: 'empty', url: null, mimeType: '' });
            return;
        }

        const controller = new AbortController();
        let objectUrl = null;
        setState({ status: 'loading', url: null, mimeType: '' });

        fetchProofBlob(proofUrl, controller.signal)
            .then((res) => {
                if (controller.signal.aborted) {
                    URL.revokeObjectURL(res.url);
                    return;
                }
                objectUrl = res.url;
                setState({ status: 'ready', url: res.url, mimeType: res.mimeType });
            })
            .catch((err) => {
                if (err.name === 'AbortError' || controller.signal.aborted) return;
                setState({ status: 'error', url: null, mimeType: '' });
            });

        return () => {
            controller.abort();
            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }
        };
    }, [proofUrl, row?.payment_proof]);

    if (!row?.payment_proof) {
        return <span className="text-gray-400 text-xs">-</span>;
    }

    const isPdf = state.mimeType.includes('pdf');

    return (
        <button
            type="button"
            onClick={(e) => {
                e.stopPropagation();
                onOpen(row);
            }}
            className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-800 text-xs font-medium text-left"
        >
            <div className="w-9 h-9 bg-gray-50 rounded border border-gray-200 flex items-center justify-center overflow-hidden shrink-0">
                {state.status === 'loading' && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-400" />
                )}
                {state.status === 'ready' && isPdf && (
                    <div className="flex flex-col items-center justify-center text-rose-600">
                        <FileText className="w-3.5 h-3.5" />
                        <span className="text-[8px] font-bold leading-none mt-0.5">PDF</span>
                    </div>
                )}
                {state.status === 'ready' && !isPdf && (
                    <img
                        src={state.url}
                        alt="Bukti Transfer"
                        className="w-full h-full object-cover"
                    />
                )}
                {state.status === 'error' && (
                    <ImageOff className="w-3.5 h-3.5 text-rose-400" />
                )}
            </div>
            <span className={state.status === 'error' ? 'text-rose-600' : ''}>
                {state.status === 'error' ? 'Gagal muat' : 'Lihat'}
            </span>
        </button>
    );
};

const ProofPreviewModal = ({ row, onClose, onVerify, onReject, isVerifying, isRejecting, formatIDR }) => {
    const proofUrl = getProofUrl(row);
    const [state, setState] = useState({ status: 'loading', url: null, mimeType: '' });

    useEffect(() => {
        if (!proofUrl) {
            setState({ status: 'error', url: null, mimeType: '' });
            return;
        }

        const controller = new AbortController();
        let objectUrl = null;
        setState({ status: 'loading', url: null, mimeType: '' });

        fetchProofBlob(proofUrl, controller.signal)
            .then((res) => {
                if (controller.signal.aborted) {
                    URL.revokeObjectURL(res.url);
                    return;
                }
                objectUrl = res.url;
                setState({ status: 'ready', url: res.url, mimeType: res.mimeType });
            })
            .catch((err) => {
                if (err.name === 'AbortError' || controller.signal.aborted) return;
                setState({ status: 'error', url: null, mimeType: '' });
            });

        return () => {
            controller.abort();
            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }
        };
    }, [proofUrl]);

    const handleOpenNewTab = () => {
        if (state.url) {
            window.open(state.url, '_blank', 'noopener,noreferrer');
            return;
        }
        const token = localStorage.getItem('token');
        if (proofUrl && token) {
            window.open(`${proofUrl}?token=${encodeURIComponent(token)}`, '_blank', 'noopener,noreferrer');
        }
    };

    const isPdf = state.mimeType.includes('pdf');

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            onClick={onClose}
        >
            <div
                className="bg-white rounded-md border border-gray-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                    <div>
                        <h3 className="text-sm font-bold text-gray-800">Preview Bukti Transfer</h3>
                        <p className="text-[11px] text-gray-500 font-mono">{row.payment_ref || `REQ #${row.id}`}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="px-4 py-3 bg-slate-50 border-b border-gray-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                        <span className="text-[10px] text-gray-400 block">Nasabah</span>
                        <span className="font-semibold text-gray-800">{row.account?.customer_name || 'N/A'}</span>
                        <span className="text-[10px] text-gray-500 font-mono block">{row.account_number}</span>
                    </div>
                    <div>
                        <span className="text-[10px] text-gray-400 block">Nominal</span>
                        <span className="font-bold text-gray-900">{formatIDR(row.amount)}</span>
                    </div>
                    <div>
                        <span className="text-[10px] text-gray-400 block">Paket</span>
                        <span className="font-medium text-gray-700">{row.package?.package_name || 'Top-Up Saldo'}</span>
                    </div>
                    <div>
                        <span className="text-[10px] text-gray-400 block">Catatan</span>
                        <span className="text-gray-700 break-words">{row.notes || '-'}</span>
                    </div>
                </div>

                <div className="flex-1 overflow-auto bg-gray-100 p-4 flex items-center justify-center min-h-[260px]">
                    {state.status === 'loading' && (
                        <div className="flex flex-col items-center gap-2 text-gray-500 text-xs">
                            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                            <span>Memuat bukti transfer...</span>
                        </div>
                    )}
                    {state.status === 'error' && (
                        <div className="flex flex-col items-center gap-2 text-rose-600 text-xs">
                            <ImageOff className="w-8 h-8" />
                            <span className="font-semibold">File bukti transfer gagal dimuat atau tidak ditemukan di server.</span>
                        </div>
                    )}
                    {state.status === 'ready' && isPdf && (
                        <iframe
                            src={state.url}
                            title="Preview PDF Bukti Transfer"
                            className="w-full h-[65vh] bg-white rounded border border-gray-200"
                        />
                    )}
                    {state.status === 'ready' && !isPdf && (
                        <img
                            src={state.url}
                            alt="Bukti Transfer"
                            className="max-h-[70vh] max-w-full object-contain rounded border border-gray-200 bg-white"
                        />
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 bg-white">
                    <button
                        type="button"
                        onClick={handleOpenNewTab}
                        disabled={!proofUrl}
                        className="inline-flex items-center gap-1.5 border border-gray-300 text-gray-700 hover:bg-gray-50 rounded px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Buka di Tab Baru
                    </button>

                    <div className="flex items-center gap-2">
                        {row.status === 'waiting_verification' && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => onVerify(row.id, true)}
                                    disabled={isVerifying}
                                    className="border border-emerald-400 bg-emerald-600 text-white hover:bg-emerald-700 rounded px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50"
                                >
                                    {isVerifying ? <Loader2 className="w-3 h-3 animate-spin inline" /> : 'Setujui'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onReject(row.id, true)}
                                    disabled={isRejecting}
                                    className="border border-rose-300 text-rose-700 hover:bg-rose-50 rounded px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50"
                                >
                                    {isRejecting ? <Loader2 className="w-3 h-3 animate-spin inline" /> : 'Tolak'}
                                </button>
                            </>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="border border-gray-300 text-gray-600 hover:bg-gray-50 rounded px-3 py-1.5 text-xs font-semibold transition-colors"
                        >
                            Tutup
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

const VerifikasiTopupPage = () => {
    const [page, setPage] = useState(1);
    const [status, setStatus] = useState('waiting_verification');
    const [search, setSearch] = useState('');
    const [previewRow, setPreviewRow] = useState(null);

    const { data: topUpRes, isLoading } = useGetTopUpRequestsQuery({
        page,
        status,
        per_page: 15,
        ...(search ? { search } : {}),
    });

    const [verify, { isLoading: isVerifying }] = useVerifyTopUpMutation();
    const [reject, { isLoading: isRejecting }] = useRejectTopUpMutation();

    const formatIDR = useCallback((amount) => {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            minimumFractionDigits: 0,
        }).format(amount || 0);
    }, []);

    const handleStatusChange = (nextStatus) => {
        setStatus(nextStatus);
        setPage(1);
    };

    const handleSearchChange = useCallback((val) => {
        setSearch(val);
        setPage(1);
    }, []);

    const handleVerify = useCallback(async (id, closeModal = false) => {
        if (window.confirm('Verifikasi dan tambahkan saldo ke rekening santri ini?')) {
            try {
                await verify({ id }).unwrap();
                toast.success('Top-up berhasil diverifikasi!');
                if (closeModal) setPreviewRow(null);
            } catch (err) {
                toast.error('Gagal verifikasi: ' + (err.data?.message || 'Terjadi kesalahan'));
            }
        }
    }, [verify]);

    const handleReject = useCallback(async (id, closeModal = false) => {
        const notes = window.prompt('Alasan penolakan?');
        if (notes !== null) {
            try {
                await reject({ id, notes }).unwrap();
                toast.success('Top-up berhasil ditolak.');
                if (closeModal) setPreviewRow(null);
            } catch (err) {
                toast.error('Gagal menolak: ' + (err.data?.message || 'Terjadi kesalahan'));
            }
        }
    }, [reject]);

    const columns = useMemo(() => [
        {
            accessorKey: 'account.customer_name',
            header: 'Nasabah',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-semibold text-gray-800 text-xs">{row.original.account?.customer_name || 'N/A'}</span>
                    <span className="text-[10px] text-gray-400 font-mono">{row.original.account_number}</span>
                </div>
            ),
        },
        {
            accessorKey: 'amount',
            header: 'Nominal',
            cell: ({ row }) => (
                <span className="font-bold text-gray-900 text-xs">
                    {formatIDR(row.original.amount)}
                </span>
            ),
        },
        {
            accessorKey: 'payment_proof',
            header: 'Bukti Transfer',
            cell: ({ row }) => (
                <ProofThumbnail row={row.original} onOpen={setPreviewRow} />
            ),
        },
        {
            accessorKey: 'created_at',
            header: 'Waktu Pengajuan',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="text-xs text-gray-700">{new Date(row.original.created_at).toLocaleDateString('id-ID')}</span>
                    <span className="text-[10px] text-gray-400">{new Date(row.original.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB</span>
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Aksi Verifikasi',
            cell: ({ row }) => (
                <div className="flex items-center gap-1.5">
                    {row.original.status === 'waiting_verification' ? (
                        <>
                            <button
                                onClick={() => handleVerify(row.original.id)}
                                disabled={isVerifying}
                                className="border border-emerald-400 text-emerald-700 hover:bg-emerald-50 rounded px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50"
                            >
                                {isVerifying ? <Loader2 className="w-3 h-3 animate-spin inline" /> : 'Setujui'}
                            </button>
                            <button
                                onClick={() => handleReject(row.original.id)}
                                disabled={isRejecting}
                                className="border border-rose-300 text-rose-700 hover:bg-rose-50 rounded px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50"
                            >
                                {isRejecting ? <Loader2 className="w-3 h-3 animate-spin inline" /> : 'Tolak'}
                            </button>
                        </>
                    ) : (
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${
                            row.original.status === 'success'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-gray-100 text-gray-600 border-gray-200'
                        }`}>
                            {row.original.status}
                        </span>
                    )}
                </div>
            ),
        },
    ], [formatIDR, handleVerify, handleReject, isVerifying, isRejecting]);

    return (
        <div className="bg-white border border-gray-200 rounded-md p-4 space-y-4 shadow-none">
            {/* Header & Status Toggle */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                <div>
                    <h2 className="text-base font-bold text-gray-800">Verifikasi Top-Up Saldo</h2>
                    <p className="text-xs text-gray-500">Persetujuan pengajuan setoran transfer bank dari wali santri</p>
                </div>

                <div className="inline-flex bg-gray-100 p-0.5 rounded-md text-xs">
                    <button
                        onClick={() => handleStatusChange('waiting_verification')}
                        className={`px-3 py-1 rounded text-xs font-semibold transition-all ${
                            status === 'waiting_verification' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        Menunggu Verifikasi
                    </button>
                    <button
                        onClick={() => handleStatusChange('success')}
                        className={`px-3 py-1 rounded text-xs font-semibold transition-all ${
                            status === 'success' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        Selesai Diverifikasi
                    </button>
                    <button
                        onClick={() => handleStatusChange('failed')}
                        className={`px-3 py-1 rounded text-xs font-semibold transition-all ${
                            status === 'failed' ? 'bg-white text-rose-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        Ditolak
                    </button>
                </div>
            </div>

            {/* Notice */}
            <div className="bg-amber-50 border border-amber-200 p-2.5 rounded-md flex items-start gap-2 text-xs text-amber-800">
                <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p>
                    Pastikan dana transfer telah masuk ke rekening giro/bank penampungan pesantren sebelum menyetujui (Approve) transaksi top-up.
                </p>
            </div>

            {/* Table */}
            <DataTable
                columns={columns}
                data={topUpRes?.data?.data || []}
                isLoading={isLoading}
                meta={topUpRes?.data}
                onPageChange={setPage}
                onSearchChange={handleSearchChange}
                placeholder="Cari nama nasabah, NIS, atau no. referensi..."
            />

            {/* Preview Modal */}
            {previewRow && (
                <ProofPreviewModal
                    row={previewRow}
                    onClose={() => setPreviewRow(null)}
                    onVerify={handleVerify}
                    onReject={handleReject}
                    isVerifying={isVerifying}
                    isRejecting={isRejecting}
                    formatIDR={formatIDR}
                />
            )}
        </div>
    );
};

export default VerifikasiTopupPage;
