import React, { useState, useEffect } from 'react';
import {
    Printer,
    Usb,
    Bluetooth,
    CheckCircle2,
    Unplug,
    Loader2,
} from 'lucide-react';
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

const PrinterSettingPage = () => {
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

    return (
        <div className="bg-white border border-gray-200 rounded-md p-4 space-y-4 shadow-none">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                <div>
                    <h2 className="text-base font-bold text-gray-800">Pengaturan Printer Thermal (POS)</h2>
                    <p className="text-xs text-gray-500">
                        Konfigurasi permanen &amp; sinkronisasi printer struk untuk Top-Up Tunai dan Kasir Koperasi
                    </p>
                </div>
                <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border self-start sm:self-auto ${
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

            <div className="border border-gray-200 rounded-md p-4 space-y-4">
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
                            Pilih <strong>Printer Sistem / Driver OS</strong> jika muncul error USB <em>Access denied</em>.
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

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-gray-100">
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
    );
};

export default PrinterSettingPage;
