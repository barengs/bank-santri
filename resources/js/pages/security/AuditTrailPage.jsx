import React, { useEffect, useMemo, useState } from 'react';
import DataTable from '../../components/DataTable';
import { useGetActivityLogsQuery } from '../../store/securityApi';
import {
    RefreshCw,
    RotateCcw,
    Eye,
    X,
    CheckCircle2,
    AlertTriangle,
    XCircle,
    Activity,
} from 'lucide-react';

const METHOD_BADGE_CLASSES = {
    GET: 'bg-sky-50 text-sky-700 border-sky-200',
    POST: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    PUT: 'bg-amber-50 text-amber-700 border-amber-200',
    PATCH: 'bg-amber-50 text-amber-700 border-amber-200',
    DELETE: 'bg-rose-50 text-rose-700 border-rose-200',
    CLI: 'bg-slate-100 text-slate-700 border-slate-300',
};

const EVENT_BADGE_CLASSES = {
    created: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    updated: 'bg-amber-50 text-amber-700 border-amber-200',
    deleted: 'bg-rose-50 text-rose-700 border-rose-200',
    login: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    logout: 'bg-slate-100 text-slate-700 border-slate-300',
    login_failed: 'bg-rose-50 text-rose-700 border-rose-200',
    token_refresh: 'bg-blue-50 text-blue-700 border-blue-200',
    token_refresh_failed: 'bg-rose-50 text-rose-700 border-rose-200',
    viewed: 'bg-sky-50 text-sky-700 border-sky-200',
    export: 'bg-violet-50 text-violet-700 border-violet-200',
    print: 'bg-violet-50 text-violet-700 border-violet-200',
    backup: 'bg-purple-50 text-purple-700 border-purple-200',
    import: 'bg-teal-50 text-teal-700 border-teal-200',
    reverse: 'bg-orange-50 text-orange-700 border-orange-200',
    verify: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    reject: 'bg-rose-50 text-rose-700 border-rose-200',
    activate: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    rotate_key: 'bg-orange-50 text-orange-700 border-orange-200',
    sync_menus: 'bg-blue-50 text-blue-700 border-blue-200',
    sync_permissions: 'bg-blue-50 text-blue-700 border-blue-200',
    sync_roles: 'bg-blue-50 text-blue-700 border-blue-200',
};

const STATUS_META = {
    success: {
        label: 'Success',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    failed: {
        label: 'Failed',
        className: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    error: {
        label: 'Error',
        className: 'bg-rose-50 text-rose-700 border-rose-200',
    },
};

const formatValue = (val) => {
    if (val === null || val === undefined) return <span className="text-gray-400 italic">null</span>;
    if (typeof val === 'boolean') return val ? 'true' : 'false';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
};

const getShortClass = (type) => {
    if (!type) return null;
    const parts = String(type).split('\\');
    return parts[parts.length - 1];
};

const StatusBadge = ({ status, statusCode }) => {
    const normalized = (status || (statusCode >= 500 ? 'error' : statusCode >= 400 ? 'failed' : 'success')).toLowerCase();
    const meta = STATUS_META[normalized] || {
        label: status || '-',
        className: 'bg-gray-50 text-gray-700 border-gray-200',
    };

    return (
        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${meta.className}`}>
            {statusCode ? <span>{statusCode}</span> : null}
            <span>{meta.label}</span>
        </span>
    );
};

const AuditDetailModal = ({ log, onClose }) => {
    const props = log?.properties || {};
    const oldData = props.old && typeof props.old === 'object' ? props.old : null;
    const newData = props.attributes && typeof props.attributes === 'object' ? props.attributes : null;
    const hasDiff = Boolean(oldData || newData);

    const diffKeys = useMemo(() => {
        const keys = new Set([
            ...(oldData ? Object.keys(oldData) : []),
            ...(newData ? Object.keys(newData) : []),
        ]);
        return Array.from(keys);
    }, [oldData, newData]);

    const extraProps = useMemo(() => {
        const clone = { ...props };
        delete clone.old;
        delete clone.attributes;
        return clone;
    }, [props]);

    if (!log) return null;

    const hasExtraProps = Object.keys(extraProps).length > 0;
    const methodClass = METHOD_BADGE_CLASSES[log.http_method] || 'bg-gray-100 text-gray-700 border-gray-200';
    const eventKey = log.event || log.description;
    const eventClass = EVENT_BADGE_CLASSES[eventKey] || 'bg-gray-50 text-gray-700 border-gray-200';

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={onClose}
        >
            <div
                className="bg-white rounded-md border border-gray-200 shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between bg-slate-50">
                    <div>
                        <h3 className="text-sm font-bold text-gray-800">Detail Log Audit #{log.id}</h3>
                        <p className="text-xs text-gray-500 mt-0.5">{log.description}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded text-gray-500 hover:bg-gray-200 hover:text-gray-800 transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-4 overflow-y-auto space-y-4 text-xs">
                    {/* Metadata Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 bg-slate-50/70 border border-gray-200 rounded-md p-3">
                        <div>
                            <div className="text-[10px] font-semibold uppercase text-gray-400">Waktu</div>
                            <div className="text-gray-800 font-medium mt-0.5">
                                {new Date(log.created_at).toLocaleString('id-ID')}
                            </div>
                        </div>
                        <div>
                            <div className="text-[10px] font-semibold uppercase text-gray-400">Pelaku</div>
                            <div className="text-gray-800 font-medium mt-0.5">
                                {log.causer?.name || 'System'}
                            </div>
                            <div className="text-[10px] text-gray-500">{log.causer?.email || '-'}</div>
                        </div>
                        <div>
                            <div className="text-[10px] font-semibold uppercase text-gray-400">Modul & Aksi</div>
                            <div className="flex flex-wrap items-center gap-1 mt-1">
                                <span className="px-1.5 py-0.5 bg-gray-100 text-gray-700 rounded text-[10px] font-semibold uppercase border border-gray-200">
                                    {(log.log_name || 'default').replace(/_/g, ' ')}
                                </span>
                                {log.event && (
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase border ${eventClass}`}>
                                        {log.event.replace(/_/g, ' ')}
                                    </span>
                                )}
                            </div>
                        </div>
                        <div>
                            <div className="text-[10px] font-semibold uppercase text-gray-400">Method & Status</div>
                            <div className="flex flex-wrap items-center gap-1 mt-1">
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border ${methodClass}`}>
                                    {log.http_method || '-'}
                                </span>
                                <StatusBadge status={log.status} statusCode={log.status_code} />
                            </div>
                        </div>
                        <div>
                            <div className="text-[10px] font-semibold uppercase text-gray-400">IP Address</div>
                            <div className="text-gray-800 font-mono mt-0.5">{log.ip_address || '-'}</div>
                        </div>
                        <div>
                            <div className="text-[10px] font-semibold uppercase text-gray-400">Subject</div>
                            <div className="text-gray-800 font-mono mt-0.5">
                                {log.subject_type ? `${getShortClass(log.subject_type)} #${log.subject_id}` : '-'}
                            </div>
                        </div>
                        <div className="sm:col-span-2 md:col-span-3">
                            <div className="text-[10px] font-semibold uppercase text-gray-400">Endpoint / URL</div>
                            <div className="text-gray-800 font-mono break-all mt-0.5">{log.url || '-'}</div>
                        </div>
                        {log.user_agent && (
                            <div className="sm:col-span-2 md:col-span-3">
                                <div className="text-[10px] font-semibold uppercase text-gray-400">User Agent</div>
                                <div className="text-gray-600 break-all mt-0.5 text-[11px]">{log.user_agent}</div>
                            </div>
                        )}
                        {log.batch_uuid && (
                            <div className="sm:col-span-2 md:col-span-3">
                                <div className="text-[10px] font-semibold uppercase text-gray-400">Batch UUID</div>
                                <div className="text-gray-600 font-mono text-[11px] mt-0.5">{log.batch_uuid}</div>
                            </div>
                        )}
                    </div>

                    {/* Before / After Diff */}
                    {hasDiff && diffKeys.length > 0 && (
                        <div>
                            <h4 className="text-xs font-bold text-gray-700 mb-2">Perubahan Data (Before / After)</h4>
                            <div className="border border-gray-200 rounded-md overflow-hidden">
                                <table className="w-full text-left border-collapse">
                                    <thead className="bg-slate-50 border-b border-gray-200">
                                        <tr>
                                            <th className="px-3 py-2 text-[10px] font-semibold uppercase text-gray-600 w-1/4">Field</th>
                                            <th className="px-3 py-2 text-[10px] font-semibold uppercase text-rose-600 w-3/8">Sebelum (Old)</th>
                                            <th className="px-3 py-2 text-[10px] font-semibold uppercase text-emerald-700 w-3/8">Sesudah (New)</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {diffKeys.map((key) => {
                                            const oldVal = oldData ? oldData[key] : undefined;
                                            const newVal = newData ? newData[key] : undefined;
                                            const changed = JSON.stringify(oldVal) !== JSON.stringify(newVal);
                                            return (
                                                <tr key={key} className={changed ? 'bg-amber-50/30' : ''}>
                                                    <td className="px-3 py-1.5 font-mono text-[11px] font-semibold text-gray-700 align-top">
                                                        {key}
                                                    </td>
                                                    <td className="px-3 py-1.5 font-mono text-[11px] text-rose-700 break-all align-top">
                                                        {oldData && key in oldData ? formatValue(oldVal) : '-'}
                                                    </td>
                                                    <td className="px-3 py-1.5 font-mono text-[11px] text-emerald-700 break-all align-top">
                                                        {newData && key in newData ? formatValue(newVal) : '-'}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Extra Properties */}
                    {hasExtraProps && (
                        <div>
                            <h4 className="text-xs font-bold text-gray-700 mb-2">Konteks & Payload Tambahan</h4>
                            <pre className="bg-slate-900 text-slate-100 rounded-md p-3 text-[11px] overflow-x-auto max-h-64 font-mono">
                                {JSON.stringify(extraProps, null, 2)}
                            </pre>
                        </div>
                    )}

                    {!hasDiff && !hasExtraProps && (
                        <div className="text-center py-4 text-gray-400 text-xs">
                            Tidak ada payload atau perubahan atribut tambahan.
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-4 py-2.5 border-t border-gray-200 bg-slate-50 flex justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-3 py-1.5 bg-white border border-gray-300 rounded-md text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                        Tutup
                    </button>
                </div>
            </div>
        </div>
    );
};

const AuditTrailPage = () => {
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(20);
    const [searchInput, setSearchInput] = useState('');
    const [search, setSearch] = useState('');
    const [logName, setLogName] = useState('');
    const [httpMethod, setHttpMethod] = useState('');
    const [status, setStatus] = useState('');
    const [event, setEvent] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [selectedLog, setSelectedLog] = useState(null);

    useEffect(() => {
        const timer = setTimeout(() => {
            setSearch(searchInput.trim());
            setPage(1);
        }, 350);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const { data: logsRes, isLoading, isFetching, refetch } = useGetActivityLogsQuery({
        page,
        per_page: perPage,
        search,
        log_name: logName,
        http_method: httpMethod,
        status,
        event,
        start_date: startDate,
        end_date: endDate,
    });

    const summary = logsRes?.summary || {
        total: logsRes?.data?.total || 0,
        success: 0,
        failed: 0,
        error: 0,
    };
    const filterOptions = logsRes?.filters || {
        log_names: [],
        events: [],
        methods: [],
    };

    const hasActiveFilter = Boolean(logName || httpMethod || status || event || startDate || endDate || searchInput);

    const handleResetFilters = () => {
        setLogName('');
        setHttpMethod('');
        setStatus('');
        setEvent('');
        setStartDate('');
        setEndDate('');
        setSearchInput('');
        setSearch('');
        setPage(1);
    };

    const columns = [
        {
            header: 'WAKTU',
            accessorKey: 'created_at',
            cell: ({ row }) => {
                const dateObj = new Date(row.original.created_at);
                return (
                    <div className="flex flex-col whitespace-nowrap">
                        <span className="text-xs font-semibold text-gray-800">
                            {dateObj.toLocaleString('id-ID')}
                        </span>
                        <span className="text-[10px] text-gray-400">
                            {dateObj.toLocaleDateString('id-ID', { weekday: 'long' })}
                        </span>
                    </div>
                );
            },
        },
        {
            header: 'ADMIN / PELAKU',
            accessorKey: 'causer.name',
            cell: ({ row }) => (
                <div className="flex items-center gap-2 min-w-[140px]">
                    <div className="w-7 h-7 rounded bg-gray-100 flex items-center justify-center text-gray-600 font-bold text-xs shrink-0">
                        {row.original.causer?.name?.[0] || 'S'}
                    </div>
                    <div className="flex flex-col">
                        <span className="text-xs font-semibold text-gray-800">
                            {row.original.causer?.name || 'System'}
                        </span>
                        <span className="text-[10px] text-gray-400">
                            {row.original.causer?.email || '-'}
                        </span>
                        {row.original.ip_address && (
                            <span className="text-[10px] font-mono text-gray-400">
                                {row.original.ip_address}
                            </span>
                        )}
                    </div>
                </div>
            ),
        },
        {
            header: 'MODUL & AKSI',
            accessorKey: 'log_name',
            cell: ({ row }) => {
                const mod = (row.original.log_name || 'default').replace(/_/g, ' ');
                const evt = row.original.event || '';
                const evtClass = EVENT_BADGE_CLASSES[evt] || 'text-gray-700 bg-gray-50 border-gray-200';
                return (
                    <div className="flex flex-col items-start gap-1">
                        <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-[10px] font-semibold uppercase border border-gray-200 whitespace-nowrap">
                            {mod}
                        </span>
                        {evt && (
                            <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border whitespace-nowrap ${evtClass}`}>
                                {evt.replace(/_/g, ' ')}
                            </span>
                        )}
                    </div>
                );
            },
        },
        {
            header: 'METHOD & STATUS',
            accessorKey: 'http_method',
            cell: ({ row }) => {
                const method = row.original.http_method || '-';
                const methodClass = METHOD_BADGE_CLASSES[method] || 'bg-gray-100 text-gray-700 border-gray-200';
                return (
                    <div className="flex flex-col items-start gap-1">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border whitespace-nowrap ${methodClass}`}>
                            {method}
                        </span>
                        <StatusBadge status={row.original.status} statusCode={row.original.status_code} />
                    </div>
                );
            },
        },
        {
            header: 'DESKRIPSI & ENDPOINT',
            accessorKey: 'description',
            cell: ({ row }) => {
                const shortSubject = getShortClass(row.original.subject_type);
                return (
                    <div className="max-w-sm space-y-0.5">
                        <div className="text-xs font-medium text-gray-800 line-clamp-2">
                            {row.original.description}
                        </div>
                        {row.original.url && (
                            <div className="text-[10px] font-mono text-gray-500 truncate" title={row.original.url}>
                                {row.original.url}
                            </div>
                        )}
                        {shortSubject && (
                            <div className="text-[10px] font-mono text-indigo-600">
                                {shortSubject} #{row.original.subject_id}
                            </div>
                        )}
                    </div>
                );
            },
        },
        {
            header: 'DETAIL',
            id: 'properties',
            cell: ({ row }) => {
                const props = row.original.properties || {};
                const hasDiff = Boolean(props.attributes || props.old);
                const changedCount = hasDiff
                    ? new Set([
                        ...Object.keys(props.old || {}),
                        ...Object.keys(props.attributes || {}),
                    ]).size
                    : 0;

                return (
                    <div className="flex items-center justify-between gap-2">
                        <div className="text-[10px] text-gray-500 whitespace-nowrap">
                            {hasDiff ? (
                                <span className="text-amber-700 font-medium">{changedCount} atribut</span>
                            ) : props.response_message ? (
                                <span className="text-rose-600 truncate max-w-[110px] inline-block" title={props.response_message}>
                                    {props.response_message}
                                </span>
                            ) : (
                                <span className="text-gray-300">-</span>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setSelectedLog(row.original);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-gray-200 bg-white text-[11px] font-medium text-gray-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-colors shrink-0"
                        >
                            <Eye className="w-3 h-3" />
                            <span>Detail</span>
                        </button>
                    </div>
                );
            },
        },
    ];

    const extraFilters = (
        <div className="flex flex-wrap items-center gap-2">
            <select
                value={logName}
                onChange={(e) => {
                    setLogName(e.target.value);
                    setPage(1);
                }}
                className="px-2 py-1.5 bg-white border border-gray-300 rounded-md text-xs text-gray-700 focus:outline-none focus:border-blue-500"
            >
                <option value="">Semua Modul</option>
                {filterOptions.log_names.map((item) => (
                    <option key={item} value={item}>
                        {item.replace(/_/g, ' ')}
                    </option>
                ))}
            </select>

            <select
                value={httpMethod}
                onChange={(e) => {
                    setHttpMethod(e.target.value);
                    setPage(1);
                }}
                className="px-2 py-1.5 bg-white border border-gray-300 rounded-md text-xs text-gray-700 focus:outline-none focus:border-blue-500"
            >
                <option value="">Semua Method</option>
                {(filterOptions.methods.length > 0 ? filterOptions.methods : ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'CLI']).map((m) => (
                    <option key={m} value={m}>
                        {m}
                    </option>
                ))}
            </select>

            <select
                value={status}
                onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                }}
                className="px-2 py-1.5 bg-white border border-gray-300 rounded-md text-xs text-gray-700 focus:outline-none focus:border-blue-500"
            >
                <option value="">Semua Status</option>
                <option value="success">Success (2xx/3xx)</option>
                <option value="failed">Failed (4xx)</option>
                <option value="error">Error (5xx)</option>
            </select>

            <select
                value={event}
                onChange={(e) => {
                    setEvent(e.target.value);
                    setPage(1);
                }}
                className="px-2 py-1.5 bg-white border border-gray-300 rounded-md text-xs text-gray-700 focus:outline-none focus:border-blue-500"
            >
                <option value="">Semua Aksi</option>
                {filterOptions.events.map((evt) => (
                    <option key={evt} value={evt}>
                        {evt.replace(/_/g, ' ')}
                    </option>
                ))}
            </select>

            <input
                type="date"
                value={startDate}
                onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                }}
                title="Tanggal mulai"
                className="px-2 py-1.5 bg-white border border-gray-300 rounded-md text-xs text-gray-700 focus:outline-none focus:border-blue-500"
            />
            <span className="text-xs text-gray-400">s/d</span>
            <input
                type="date"
                value={endDate}
                onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                }}
                title="Tanggal selesai"
                className="px-2 py-1.5 bg-white border border-gray-300 rounded-md text-xs text-gray-700 focus:outline-none focus:border-blue-500"
            />

            {hasActiveFilter && (
                <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-gray-300 bg-white text-xs font-medium text-gray-600 hover:bg-gray-50 transition-colors"
                >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                </button>
            )}
        </div>
    );

    return (
        <div className="bg-white border border-gray-200 rounded-md p-4 space-y-4 shadow-none">
            {/* Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                <div>
                    <h2 className="text-base font-bold text-gray-800">Audit Trail & Log Aktivitas</h2>
                    <p className="text-xs text-gray-500">
                        Rekam jejak seluruh aktivitas API, perubahan data, login/logout, metode HTTP, dan status respons
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-md text-xs font-semibold text-slate-700">
                        <Activity className="w-3.5 h-3.5" />
                        Total: {summary.total}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 border border-emerald-200 rounded-md text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Sukses: {summary.success}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 border border-amber-200 rounded-md text-xs font-semibold text-amber-700">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Gagal 4xx: {summary.failed}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-rose-50 border border-rose-200 rounded-md text-xs font-semibold text-rose-700">
                        <XCircle className="w-3.5 h-3.5" />
                        Error 5xx: {summary.error}
                    </span>
                    <button
                        type="button"
                        onClick={() => refetch()}
                        disabled={isFetching}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-gray-300 rounded-md text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            <DataTable
                columns={columns}
                data={logsRes?.data?.data || []}
                isLoading={isLoading || isFetching}
                meta={logsRes?.data}
                onPageChange={setPage}
                perPage={perPage}
                onPerPageChange={(val) => {
                    setPerPage(val);
                    setPage(1);
                }}
                onSearchChange={setSearchInput}
                onRowClick={(row) => setSelectedLog(row)}
                extraFilters={extraFilters}
                placeholder="Cari deskripsi, URL, user, IP, atau kode status..."
            />

            <AuditDetailModal
                log={selectedLog}
                onClose={() => setSelectedLog(null)}
            />
        </div>
    );
};

export default AuditTrailPage;
