import React, { useState, useEffect } from 'react';
import { 
    Settings, 
    Save, 
    Loader2, 
    Building2, 
    CreditCard, 
    Globe, 
    Info,
    ShieldCheck,
    X,
    Printer,
    Usb,
    Bluetooth,
    CheckCircle2,
    Unplug
} from 'lucide-react';
import { useGetSettingsQuery, useUpdateSettingsMutation } from '../../store/settingApi';
import { toast } from 'react-toastify';
import {
    getPrinterSettings,
    savePrinterSettings,
    subscribePrinterState,
    connectBrowserPrinter,
    connectUsbPrinter,
    connectSerialPrinter,
    connectBluetoothPrinter,
    disconnectPrinter,
    syncSavedPrinter,
    printThermalReceipt,
    isUsbSupported,
    isSerialSupported,
    isBluetoothSupported,
} from '../../utils/thermalPrinter';

const SettingPage = () => {
    const { data: settingsRes, isLoading } = useGetSettingsQuery();
    const [updateSettings, { isLoading: isUpdating }] = useUpdateSettingsMutation();
    
    const [formData, setFormData] = useState([]);
    const [printerSettings, setPrinterSettings] = useState(() => getPrinterSettings());
    const [printerState, setPrinterState] = useState({ connected: false, type: null, name: '' });
    const [isConnectingPrinter, setIsConnectingPrinter] = useState(false);

    useEffect(() => {
        const unsub = subscribePrinterState(setPrinterState);
        syncSavedPrinter();
        return unsub;
    }, []);

    const handlePrinterSettingChange = (partial) => {
        const updated = savePrinterSettings(partial);
        setPrinterSettings(updated);
    };

    const handleConnectSelectedPrinter = async () => {
        setIsConnectingPrinter(true);
        try {
            if (printerSettings.mode === 'browser') {
                const state = connectBrowserPrinter(printerSettings.deviceName);
                toast.success(`Tersinkron ke ${state.name}`);
            } else if (printerSettings.mode === 'usb') {
                const state = await connectUsbPrinter();
                setPrinterSettings(getPrinterSettings());
                toast.success(`Printer USB terhubung: ${state.name}`);
            } else if (printerSettings.mode === 'serial') {
                const state = await connectSerialPrinter(printerSettings.baudRate);
                setPrinterSettings(getPrinterSettings());
                toast.success(`Printer Serial terhubung: ${state.name}`);
            } else if (printerSettings.mode === 'bluetooth') {
                const state = await connectBluetoothPrinter();
                setPrinterSettings(getPrinterSettings());
                toast.success(`Printer Bluetooth terhubung: ${state.name}`);
            }
        } catch (err) {
            if (err?.name !== 'NotFoundError') {
                toast.error(err?.message || 'Gagal menghubungkan printer');
            }
        } finally {
            setIsConnectingPrinter(false);
        }
    };

    const handleTestPrint = async () => {
        try {
            await printThermalReceipt(
                {
                    payment_ref: 'TEST-PRINT-001',
                    account_number: '1447000001',
                    customer_name: 'TES SINKRONISASI PRINTER',
                    package_name: 'Tes Cetak Struk POS',
                    amount: 50000,
                    balance_after: 150000,
                    description: `Mode: ${printerSettings.mode.toUpperCase()} (${printerSettings.paperWidth}mm)`,
                },
                'TES PRINTER POS'
            );
            toast.success('Perintah tes cetak dikirim ke printer!');
        } catch (err) {
            toast.error(err?.message || 'Gagal melakukan tes cetak');
        }
    };

    useEffect(() => {
        if (settingsRes?.data) {
            const flat = Object.values(settingsRes.data).flat();
            setFormData(flat);
        }
    }, [settingsRes]);

    const handleInputChange = (key, value) => {
        setFormData(prev => prev.map(s => s.key === key ? { ...s, value } : s));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            const settingsToUpdate = formData.map(s => ({ key: s.key, value: s.value }));
            await updateSettings(settingsToUpdate).unwrap();
            toast.success('Pengaturan berhasil disimpan');
        } catch (err) {
            toast.error(err.data?.message || 'Gagal menyimpan pengaturan');
        }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-48 text-gray-400">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600 mb-2" />
            </div>
        );
    }

    const grouped = formData.reduce((acc, curr) => {
        if (!acc[curr.group]) acc[curr.group] = [];
        acc[curr.group].push(curr);
        return acc;
    }, {});

    const getGroupIcon = (group) => {
        switch(group) {
            case 'pesantren': return Building2;
            case 'midtrans': return CreditCard;
            case 'koperasi': return Globe;
            default: return Settings;
        }
    };

    return (
        <div className="bg-white border border-gray-200 rounded-md p-4 space-y-4 shadow-none">
            <form onSubmit={handleSubmit} className="space-y-4">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                    <div>
                        <h2 className="text-base font-bold text-gray-800">Pengaturan Konfigurasi</h2>
                        <p className="text-xs text-gray-500">Konfigurasi parameter pesantren, integrasi Midtrans, dan koperasi</p>
                    </div>
                    <button 
                        type="submit"
                        disabled={isUpdating}
                        className="flex items-center justify-center gap-1.5 px-3.5 py-1.5 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50"
                    >
                        {isUpdating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        Simpan Pengaturan
                    </button>
                </div>

                <div className="space-y-4">
                    {Object.entries(grouped).map(([group, items]) => {
                        const Icon = getGroupIcon(group);
                        return (
                            <div key={group} className="border border-gray-200 rounded-md overflow-hidden">
                                <div className="px-3.5 py-2 bg-slate-50 border-b border-gray-200 flex items-center gap-2">
                                    <Icon className="w-4 h-4 text-blue-600" />
                                    <h3 className="font-bold text-gray-800 uppercase text-xs">
                                        {group.replace('_', ' ')}
                                    </h3>
                                </div>
                                
                                <div className="p-3.5 divide-y divide-gray-100">
                                    {items.map((item) => (
                                        <div key={item.key} className={`py-4 first:pt-2 last:pb-2 border-b last:border-0 border-gray-100 ${item.key === 'dapur_meal_sessions' || item.key === 'koperasi_daily_limit_tiers' ? 'block' : 'grid grid-cols-1 md:grid-cols-3 gap-4 items-center'}`}>
                                            <div className={item.key === 'dapur_meal_sessions' || item.key === 'koperasi_daily_limit_tiers' ? 'mb-3' : ''}>
                                                <label className="text-sm font-semibold text-gray-800 block">{item.label}</label>
                                                <span className="text-[10px] text-gray-400 font-mono">{item.key}</span>
                                                {item.key === 'dapur_meal_sessions' && (
                                                    <p className="text-xs text-gray-500 mt-1">Konfigurasi ini mengatur jadwal dan tarif makan santri secara dinamis di Dapur Umum.</p>
                                                )}
                                                {item.key === 'koperasi_daily_limit_tiers' && (
                                                    <p className="text-xs text-gray-500 mt-1">Konfigurasi limit belanja harian santri di koperasi berdasarkan rentang saldo mengendap.</p>
                                                )}
                                            </div>
                                            
                                            <div className={item.key === 'dapur_meal_sessions' || item.key === 'koperasi_daily_limit_tiers' ? '' : 'md:col-span-2'}>
                                                {item.key === 'koperasi_daily_limit_tiers' ? (
                                                    <div className="space-y-3">
                                                        <p className="text-xs text-gray-500">
                                                            Atur limit belanja harian koperasi berdasarkan saldo mengendap santri. 
                                                            Kosongkan kolom "Saldo Maks" untuk batas atas (tidak terbatas).
                                                        </p>
                                                        {(() => {
                                                            let tiers = [];
                                                            try {
                                                                tiers = JSON.parse(item.value || '[]');
                                                            } catch (e) {
                                                                tiers = [];
                                                            }
                                                            return (
                                                                <>
                                                                    <div className="overflow-x-auto">
                                                                        <table className="w-full text-xs border border-gray-200 rounded-md overflow-hidden">
                                                                            <thead className="bg-slate-50">
                                                                                <tr className="text-left text-gray-500 uppercase text-[10px] border-b border-gray-200">
                                                                                    <th className="px-3 py-2 font-bold">Saldo Minimum (Rp)</th>
                                                                                    <th className="px-3 py-2 font-bold">Saldo Maksimum (Rp)</th>
                                                                                    <th className="px-3 py-2 font-bold">Limit Belanja Harian (Rp)</th>
                                                                                    <th className="px-3 py-2 w-10"></th>
                                                                                </tr>
                                                                            </thead>
                                                                            <tbody className="divide-y divide-gray-100">
                                                                                {tiers.map((tier, idx) => (
                                                                                    <tr key={idx} className="bg-white">
                                                                                        <td className="px-3 py-2">
                                                                                            <input 
                                                                                                type="number" 
                                                                                                value={tier.min} 
                                                                                                onChange={(e) => {
                                                                                                    const newTiers = [...tiers]; 
                                                                                                    newTiers[idx].min = parseInt(e.target.value) || 0; 
                                                                                                    handleInputChange(item.key, JSON.stringify(newTiers));
                                                                                                }} 
                                                                                                className="w-full border border-gray-300 rounded px-2 py-1 text-xs font-mono" 
                                                                                            />
                                                                                        </td>
                                                                                        <td className="px-3 py-2">
                                                                                            <input 
                                                                                                type="number" 
                                                                                                value={tier.max ?? ''} 
                                                                                                placeholder="Tidak terbatas"
                                                                                                onChange={(e) => {
                                                                                                    const newTiers = [...tiers]; 
                                                                                                    newTiers[idx].max = e.target.value === '' ? null : parseInt(e.target.value); 
                                                                                                    handleInputChange(item.key, JSON.stringify(newTiers));
                                                                                                }} 
                                                                                                className="w-full border border-gray-300 rounded px-2 py-1 text-xs font-mono" 
                                                                                            />
                                                                                        </td>
                                                                                        <td className="px-3 py-2">
                                                                                            <input 
                                                                                                type="number" 
                                                                                                value={tier.limit} 
                                                                                                onChange={(e) => {
                                                                                                    const newTiers = [...tiers]; 
                                                                                                    newTiers[idx].limit = parseInt(e.target.value) || 0; 
                                                                                                    handleInputChange(item.key, JSON.stringify(newTiers));
                                                                                                }} 
                                                                                                className="w-full border border-gray-300 rounded px-2 py-1 text-xs font-mono" 
                                                                                            />
                                                                                        </td>
                                                                                        <td className="px-3 py-2 text-center">
                                                                                            <button 
                                                                                                type="button"
                                                                                                onClick={() => {
                                                                                                    const newTiers = [...tiers];
                                                                                                    newTiers.splice(idx, 1);
                                                                                                    handleInputChange(item.key, JSON.stringify(newTiers));
                                                                                                }}
                                                                                                className="text-rose-500 hover:text-rose-700"
                                                                                            >
                                                                                                <X className="w-3.5 h-3.5" />
                                                                                            </button>
                                                                                        </td>
                                                                                    </tr>
                                                                                ))}
                                                                            </tbody>
                                                                        </table>
                                                                    </div>
                                                                    <button 
                                                                        type="button" 
                                                                        onClick={() => {
                                                                            const newTiers = [...tiers, {min: 0, max: null, limit: 5000}];
                                                                            handleInputChange(item.key, JSON.stringify(newTiers));
                                                                        }}
                                                                        className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-medium rounded border border-gray-300 inline-flex items-center gap-1 mt-2"
                                                                    >
                                                                        + Tambah Tier Limit
                                                                    </button>
                                                                </>
                                                            );
                                                        })()}
                                                    </div>
                                                ) : item.key === 'dapur_meal_sessions' ? (
                                                    <div className="space-y-3">
                                                        {(() => {
                                                            let sessions = [];
                                                            try {
                                                                sessions = JSON.parse(item.value || '[]');
                                                            } catch (e) {
                                                                sessions = [];
                                                            }
                                                            return (
                                                                <>
                                                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                                                        {sessions.map((session, idx) => (
                                                                            <div key={idx} className="border border-gray-200 rounded p-3 bg-white relative">
                                                                                <button 
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        const newSessions = [...sessions];
                                                                                        newSessions.splice(idx, 1);
                                                                                        handleInputChange(item.key, JSON.stringify(newSessions));
                                                                                    }}
                                                                                    className="absolute top-2 right-2 text-rose-500 hover:text-rose-700"
                                                                                >
                                                                                    <X className="w-3.5 h-3.5" />
                                                                                </button>
                                                                                <div className="mb-2 pr-6">
                                                                                    <label className="text-[10px] font-bold text-gray-500 uppercase block">ID Sesi</label>
                                                                                    <input type="text" value={session.id} onChange={(e) => {
                                                                                        const newSess = [...sessions]; newSess[idx].id = e.target.value; handleInputChange(item.key, JSON.stringify(newSess));
                                                                                    }} className="w-full border border-gray-300 rounded px-2 py-1 text-xs" />
                                                                                </div>
                                                                                <div className="mb-2">
                                                                                    <label className="text-[10px] font-bold text-gray-500 uppercase block">Nama Sesi</label>
                                                                                    <input type="text" value={session.name} onChange={(e) => {
                                                                                        const newSess = [...sessions]; newSess[idx].name = e.target.value; handleInputChange(item.key, JSON.stringify(newSess));
                                                                                    }} className="w-full border border-gray-300 rounded px-2 py-1 text-xs" />
                                                                                </div>
                                                                                <div className="grid grid-cols-2 gap-2 mb-2">
                                                                                    <div>
                                                                                        <label className="text-[10px] font-bold text-gray-500 uppercase block">Jam Mulai</label>
                                                                                        <input type="time" value={session.start_time} onChange={(e) => {
                                                                                            const newSess = [...sessions]; newSess[idx].start_time = e.target.value; handleInputChange(item.key, JSON.stringify(newSess));
                                                                                        }} className="w-full border border-gray-300 rounded px-2 py-1 text-xs" />
                                                                                    </div>
                                                                                    <div>
                                                                                        <label className="text-[10px] font-bold text-gray-500 uppercase block">Jam Selesai</label>
                                                                                        <input type="time" value={session.end_time} onChange={(e) => {
                                                                                            const newSess = [...sessions]; newSess[idx].end_time = e.target.value; handleInputChange(item.key, JSON.stringify(newSess));
                                                                                        }} className="w-full border border-gray-300 rounded px-2 py-1 text-xs" />
                                                                                    </div>
                                                                                </div>
                                                                                <div className="mb-2">
                                                                                    <label className="text-[10px] font-bold text-gray-500 uppercase block">Tarif Per Porsi (Rp)</label>
                                                                                    <input type="number" value={session.price} onChange={(e) => {
                                                                                        const newSess = [...sessions]; newSess[idx].price = parseInt(e.target.value) || 0; handleInputChange(item.key, JSON.stringify(newSess));
                                                                                    }} className="w-full border border-gray-300 rounded px-2 py-1 text-xs" />
                                                                                </div>
                                                                                <div className="flex items-center gap-2 mt-3 pt-2 border-t border-gray-100">
                                                                                    <input type="checkbox" id={`active-${idx}`} checked={session.is_active} onChange={(e) => {
                                                                                        const newSess = [...sessions]; newSess[idx].is_active = e.target.checked; handleInputChange(item.key, JSON.stringify(newSess));
                                                                                    }} className="rounded text-blue-600 focus:ring-blue-500" />
                                                                                    <label htmlFor={`active-${idx}`} className="text-xs text-gray-700 cursor-pointer">Sesi Aktif</label>
                                                                                </div>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                    <button 
                                                                        type="button" 
                                                                        onClick={() => {
                                                                            const newSessions = [...sessions, {id: 'baru', name: 'Sesi Baru', start_time: '00:00', end_time: '23:59', price: 0, is_active: true}];
                                                                            handleInputChange(item.key, JSON.stringify(newSessions));
                                                                        }}
                                                                        className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-medium rounded border border-gray-300 inline-flex items-center gap-1 mt-2"
                                                                    >
                                                                        + Tambah Sesi Makan
                                                                    </button>
                                                                </>
                                                            );
                                                        })()}
                                                    </div>
                                                ) : item.key === 'dapur_prevent_double_tap' ? (
                                                    <select 
                                                        value={item.value} 
                                                        onChange={(e) => handleInputChange(item.key, e.target.value)}
                                                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-md text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                                    >
                                                        <option value="1">Ya, Cegah Santri Tap Dua Kali</option>
                                                        <option value="0">Tidak, Biarkan Santri Tap Berkali-kali</option>
                                                    </select>
                                                ) : item.key === 'dapur_max_transaction_amount' || item.key === 'koperasi_max_transaction_amount' ? (
                                                    <div className="relative">
                                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm font-semibold">Rp</span>
                                                        <input 
                                                            type="number"
                                                            value={item.value}
                                                            onChange={(e) => handleInputChange(item.key, e.target.value)}
                                                            placeholder="Contoh: 50000"
                                                            className="w-full pl-9 pr-3 py-2 bg-white border border-gray-300 rounded-md text-sm font-mono focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                                        />
                                                    </div>
                                                ) : (
                                                    <input 
                                                        type={item.is_secret ? 'password' : 'text'}
                                                        value={item.value === '••••••••' ? '' : item.value || ''}
                                                        placeholder={item.is_secret ? 'Biarkan kosong jika tidak diubah' : ''}
                                                        onChange={(e) => handleInputChange(item.key, e.target.value)}
                                                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-md text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                                    />
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </form>

            {/* Pengaturan Permanen & Sinkronisasi Printer Thermal POS */}
            <div className="border border-gray-200 rounded-md overflow-hidden mt-6">
                <div className="px-3.5 py-2.5 bg-slate-50 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <Printer className="w-4 h-4 text-blue-600" />
                        <div>
                            <h3 className="font-bold text-gray-800 uppercase text-xs">
                                Pengaturan & Sinkronisasi Printer Thermal (POS)
                            </h3>
                            <p className="text-[11px] text-gray-500">
                                Pengaturan tersimpan permanen di perangkat kasir ini untuk Top-Up Tunai & Koperasi.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                                printerState.connected
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-gray-100 text-gray-600 border-gray-200'
                            }`}
                        >
                            <span
                                className={`w-2 h-2 rounded-full ${
                                    printerState.connected ? 'bg-emerald-500' : 'bg-gray-400'
                                }`}
                            />
                            {printerState.connected ? `Terhubung: ${printerState.name}` : 'Belum Terhubung'}
                        </span>
                    </div>
                </div>

                <div className="p-4 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-1">
                            <label className="text-xs font-semibold text-gray-700 block">
                                Metode Koneksi Printer
                            </label>
                            <select
                                value={printerSettings.mode}
                                onChange={(e) => handlePrinterSettingChange({ mode: e.target.value })}
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                            >
                                <option value="browser">Printer Sistem / Driver OS (Rekomendasi)</option>
                                <option value="serial" disabled={!isSerialSupported()}>
                                    Web Serial / Port COM {!isSerialSupported() ? '(Tidak Didukung)' : ''}
                                </option>
                                <option value="usb" disabled={!isUsbSupported()}>
                                    WebUSB Direct ESC/POS {!isUsbSupported() ? '(Tidak Didukung)' : ''}
                                </option>
                                <option value="bluetooth" disabled={!isBluetoothSupported()}>
                                    Web Bluetooth (BLE) {!isBluetoothSupported() ? '(Tidak Didukung)' : ''}
                                </option>
                            </select>
                            <p className="text-[11px] text-gray-500">
                                Gunakan <strong>Printer Sistem / Driver OS</strong> jika muncul error USB <em>Access denied</em>.
                            </p>
                        </div>

                        <div className="space-y-1">
                            <label className="text-xs font-semibold text-gray-700 block">
                                Lebar Kertas Struk
                            </label>
                            <select
                                value={printerSettings.paperWidth}
                                onChange={(e) => handlePrinterSettingChange({ paperWidth: Number(e.target.value) })}
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                            >
                                <option value={58}>58 mm (Kertas Thermal Kecil)</option>
                                <option value={80}>80 mm (Kertas Thermal Lebar)</option>
                            </select>
                        </div>

                        {printerSettings.mode === 'serial' ? (
                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-gray-700 block">
                                    Baud Rate (Serial COM)
                                </label>
                                <select
                                    value={printerSettings.baudRate}
                                    onChange={(e) => handlePrinterSettingChange({ baudRate: Number(e.target.value) })}
                                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                                >
                                    <option value={9600}>9600 (Standar)</option>
                                    <option value={19200}>19200</option>
                                    <option value={38400}>38400</option>
                                    <option value={115200}>115200</option>
                                </select>
                            </div>
                        ) : (
                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-gray-700 block">
                                    Label / Nama Printer
                                </label>
                                <input
                                    type="text"
                                    value={printerSettings.deviceName || ''}
                                    onChange={(e) => handlePrinterSettingChange({ deviceName: e.target.value })}
                                    placeholder="Contoh: Epson TM-T82 / Kasir 1"
                                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-md text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                                />
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-gray-100">
                        <label className="inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={Boolean(printerSettings.autoPrint)}
                                onChange={(e) => handlePrinterSettingChange({ autoPrint: e.target.checked })}
                                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            <span>Otomatis cetak struk setelah transaksi berhasil (Auto-Print)</span>
                        </label>

                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={handleConnectSelectedPrinter}
                                disabled={isConnectingPrinter}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
                            >
                                {isConnectingPrinter ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : printerSettings.mode === 'bluetooth' ? (
                                    <Bluetooth className="w-3.5 h-3.5" />
                                ) : printerSettings.mode === 'usb' ? (
                                    <Usb className="w-3.5 h-3.5" />
                                ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                                Hubungkan &amp; Sinkronkan
                            </button>

                            <button
                                type="button"
                                onClick={handleTestPrint}
                                disabled={!printerState.connected && printerSettings.mode !== 'browser'}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white rounded-md text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                            >
                                <Printer className="w-3.5 h-3.5" />
                                Tes Cetak
                            </button>

                            {printerState.connected && printerState.type !== 'browser' && (
                                <button
                                    type="button"
                                    onClick={() => disconnectPrinter()}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 text-gray-700 border border-gray-300 rounded-md text-xs font-semibold hover:bg-gray-200"
                                >
                                    <Unplug className="w-3.5 h-3.5" />
                                    Putuskan
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SettingPage;
