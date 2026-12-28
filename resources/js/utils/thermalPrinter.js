// Utility untuk mencetak struk ke Printer Thermal POS (ESC/POS & Driver OS)
// Mendukung koneksi: Driver OS (Browser), WebUSB, Web Serial (COM), dan Web Bluetooth (BLE)

const BLE_PRINTER_SERVICES = [
    '000018f0-0000-1000-8000-00805f9b34fb', // Standard BLE Thermal Printer
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // Star / Xprinter / Generic
    '0000ff00-0000-1000-8000-00805f9b34fb', // Common Chinese POS
    '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC / Microchip BLE
    '0000ae30-0000-1000-8000-00805f9b34fb', // Generic BLE
];

const BLE_WRITE_CHARACTERISTICS = [
    '00002af1-0000-1000-8000-00805f9b34fb',
    'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
    '0000ff02-0000-1000-8000-00805f9b34fb',
    '49535343-8841-43f4-a8d4-ecbe34729bb3',
    '0000ae01-0000-1000-8000-00805f9b34fb',
];

const PAPER_WIDTH_KEY = 'bms_pos_paper_width';
const AUTO_PRINT_KEY = 'bms_pos_auto_print';
const PRINTER_SETTINGS_KEY = 'bms_pos_printer_settings';

const DEFAULT_SETTINGS = {
    mode: 'browser', // 'browser' | 'usb' | 'serial' | 'bluetooth'
    paperWidth: 58,
    autoPrint: false,
    baudRate: 9600,
    deviceName: '',
    usbVendorId: null,
    usbProductId: null,
};

export const getPrinterSettings = () => {
    try {
        const raw = localStorage.getItem(PRINTER_SETTINGS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return {
            ...DEFAULT_SETTINGS,
            ...parsed,
            paperWidth: parsed.paperWidth === 80 || localStorage.getItem(PAPER_WIDTH_KEY) === '80' ? 80 : 58,
            autoPrint:
                parsed.autoPrint !== undefined
                    ? Boolean(parsed.autoPrint)
                    : localStorage.getItem(AUTO_PRINT_KEY) === '1',
        };
    } catch {
        return { ...DEFAULT_SETTINGS };
    }
};

export const savePrinterSettings = (partial) => {
    const next = { ...getPrinterSettings(), ...partial };
    localStorage.setItem(PRINTER_SETTINGS_KEY, JSON.stringify(next));
    localStorage.setItem(PAPER_WIDTH_KEY, String(next.paperWidth === 80 ? 80 : 58));
    localStorage.setItem(AUTO_PRINT_KEY, next.autoPrint ? '1' : '0');

    // Jika mode 'browser', langsung aktifkan status terhubung ke Driver OS
    if (next.mode === 'browser') {
        connectionState = {
            connected: true,
            type: 'browser',
            name: next.deviceName || 'Printer Sistem (Driver OS)',
            device: null,
            characteristic: null,
            usbEndpoint: null,
            usbInterface: null,
            serialPort: null,
        };
        notifyListeners();
    }
    return next;
};

let connectionState = {
    connected: false,
    type: null, // 'browser' | 'bluetooth' | 'usb' | 'serial' | null
    name: '',
    device: null,
    characteristic: null,
    usbEndpoint: null,
    usbInterface: null,
    serialPort: null,
};

const listeners = new Set();

const notifyListeners = () => {
    const snapshot = getPrinterState();
    listeners.forEach((cb) => cb(snapshot));
};

export const getPrinterState = () => ({
    connected: connectionState.connected,
    type: connectionState.type,
    name: connectionState.name,
});

export const subscribePrinterState = (callback) => {
    listeners.add(callback);
    callback(getPrinterState());
    return () => listeners.delete(callback);
};

export const getPaperWidth = () => getPrinterSettings().paperWidth;

export const setPaperWidth = (width) => {
    savePrinterSettings({ paperWidth: width === 80 ? 80 : 58 });
};

export const getAutoPrint = () => getPrinterSettings().autoPrint;

export const setAutoPrint = (enabled) => {
    savePrinterSettings({ autoPrint: Boolean(enabled) });
};

export const isBluetoothSupported = () =>
    typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);

export const isUsbSupported = () =>
    typeof navigator !== 'undefined' && Boolean(navigator.usb);

export const isSerialSupported = () =>
    typeof navigator !== 'undefined' && Boolean(navigator.serial);

export const disconnectPrinter = async () => {
    try {
        if (connectionState.type === 'bluetooth' && connectionState.device?.gatt?.connected) {
            connectionState.device.gatt.disconnect();
        }
        if (connectionState.type === 'usb' && connectionState.device) {
            if (connectionState.usbInterface !== null) {
                await connectionState.device.releaseInterface(connectionState.usbInterface).catch(() => {});
            }
            await connectionState.device.close().catch(() => {});
        }
        if (connectionState.type === 'serial' && connectionState.serialPort) {
            await connectionState.serialPort.close().catch(() => {});
        }
    } finally {
        connectionState = {
            connected: false,
            type: null,
            name: '',
            device: null,
            characteristic: null,
            usbEndpoint: null,
            usbInterface: null,
            serialPort: null,
        };
        notifyListeners();
    }
};

export const connectBrowserPrinter = (customName = '') => {
    const label = customName || 'Printer Sistem (Driver OS)';
    savePrinterSettings({ mode: 'browser', deviceName: label });
    connectionState = {
        connected: true,
        type: 'browser',
        name: label,
        device: null,
        characteristic: null,
        usbEndpoint: null,
        usbInterface: null,
        serialPort: null,
    };
    notifyListeners();
    return getPrinterState();
};

export const connectBluetoothPrinter = async () => {
    if (!isBluetoothSupported()) {
        throw new Error('Browser tidak mendukung Web Bluetooth. Gunakan Chrome/Edge di HTTPS.');
    }

    await disconnectPrinter();

    const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: BLE_PRINTER_SERVICES,
    });

    device.addEventListener('gattserverdisconnected', () => {
        if (connectionState.device === device) {
            connectionState = {
                connected: false,
                type: null,
                name: '',
                device: null,
                characteristic: null,
                usbEndpoint: null,
                usbInterface: null,
                serialPort: null,
            };
            notifyListeners();
        }
    });

    const server = await device.gatt.connect();
    const services = await server.getPrimaryServices();

    let writableChar = null;
    for (const service of services) {
        const chars = await service.getCharacteristics();
        for (const uuid of BLE_WRITE_CHARACTERISTICS) {
            const match = chars.find((c) => c.uuid.toLowerCase() === uuid);
            if (match && (match.properties.write || match.properties.writeWithoutResponse)) {
                writableChar = match;
                break;
            }
        }
        if (writableChar) break;

        const fallback = chars.find(
            (c) => c.properties.write || c.properties.writeWithoutResponse
        );
        if (fallback) {
            writableChar = fallback;
            break;
        }
    }

    if (!writableChar) {
        device.gatt.disconnect();
        throw new Error('Characteristic cetak ESC/POS tidak ditemukan pada perangkat Bluetooth ini.');
    }

    const name = device.name || 'Printer Bluetooth';
    savePrinterSettings({ mode: 'bluetooth', deviceName: name });

    connectionState = {
        connected: true,
        type: 'bluetooth',
        name,
        device,
        characteristic: writableChar,
        usbEndpoint: null,
        usbInterface: null,
        serialPort: null,
    };
    notifyListeners();
    return getPrinterState();
};

const openUsbDevice = async (device) => {
    try {
        if (!device.opened) {
            await device.open();
        }
        if (device.configuration === null) {
            await device.selectConfiguration(1);
        }
    } catch (err) {
        const msg = String(err?.message || err || '');
        if (err?.name === 'SecurityError' || /access denied/i.test(msg)) {
            throw new Error(
                'Akses USB ditolak OS karena driver printer bawaan (Windows/CUPS) sedang mengunci port USB. Gunakan mode "Printer Sistem (Driver OS)" atau "Web Serial (COM)" di menu Pengaturan.'
            );
        }
        throw err;
    }

    let claimedInterface = null;
    let targetEndpoint = null;

    for (const iface of device.configuration.interfaces) {
        for (const alt of iface.alternates) {
            const outEp = alt.endpoints.find((ep) => ep.direction === 'out');
            if (outEp) {
                try {
                    await device.claimInterface(iface.interfaceNumber);
                    claimedInterface = iface.interfaceNumber;
                    targetEndpoint = outEp.endpointNumber;
                    break;
                } catch {
                    // Coba interface berikutnya jika interface ini dikunci driver lain
                }
            }
        }
        if (targetEndpoint !== null) break;
    }

    if (claimedInterface === null || targetEndpoint === null) {
        await device.close().catch(() => {});
        throw new Error(
            'Interface USB printer dikunci oleh driver OS (Access denied). Gunakan mode "Printer Sistem (Driver OS)" atau "Web Serial (COM)" di Pengaturan.'
        );
    }

    const name = device.productName || 'Printer USB';
    savePrinterSettings({
        mode: 'usb',
        deviceName: name,
        usbVendorId: device.vendorId,
        usbProductId: device.productId,
    });

    connectionState = {
        connected: true,
        type: 'usb',
        name,
        device,
        characteristic: null,
        usbEndpoint: targetEndpoint,
        usbInterface: claimedInterface,
        serialPort: null,
    };
    notifyListeners();
    return getPrinterState();
};

export const connectUsbPrinter = async () => {
    if (!isUsbSupported()) {
        throw new Error('Browser tidak mendukung WebUSB. Gunakan Chrome/Edge di HTTPS.');
    }

    await disconnectPrinter();

    const device = await navigator.usb
        .requestDevice({
            filters: [{ classCode: 0x07 }], // Printer class 0x07
        })
        .catch(async (err) => {
            if (err?.name === 'NotFoundError') throw err;
            return navigator.usb.requestDevice({ filters: [] });
        });

    return openUsbDevice(device);
};

export const connectSerialPrinter = async (baudRate) => {
    if (!isSerialSupported()) {
        throw new Error('Browser tidak mendukung Web Serial. Gunakan Chrome/Edge di HTTPS.');
    }

    await disconnectPrinter();

    const targetBaud = Number(baudRate || getPrinterSettings().baudRate || 9600);
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: targetBaud });

    const info = port.getInfo ? port.getInfo() : {};
    const name = info.usbVendorId ? `Printer Serial (${info.usbVendorId}:${info.usbProductId || ''})` : 'Printer Serial (COM)';
    savePrinterSettings({ mode: 'serial', baudRate: targetBaud, deviceName: name });

    connectionState = {
        connected: true,
        type: 'serial',
        name,
        device: null,
        characteristic: null,
        usbEndpoint: null,
        usbInterface: null,
        serialPort: port,
    };
    notifyListeners();
    return getPrinterState();
};

/**
 * Sinkronisasi otomatis dengan printer yang sudah disimpan di Pengaturan (tanpa popup jika izin sudah ada).
 */
export const syncSavedPrinter = async () => {
    const settings = getPrinterSettings();

    if (settings.mode === 'browser') {
        return connectBrowserPrinter(settings.deviceName);
    }

    if (settings.mode === 'usb' && isUsbSupported() && !connectionState.connected) {
        try {
            const devices = await navigator.usb.getDevices();
            const match =
                devices.find(
                    (d) =>
                        settings.usbVendorId &&
                        d.vendorId === settings.usbVendorId &&
                        d.productId === settings.usbProductId
                ) || devices[0];
            if (match) {
                return await openUsbDevice(match);
            }
        } catch {
            // Biarkan manual connect jika OS menolak
        }
    }

    if (settings.mode === 'serial' && isSerialSupported() && !connectionState.connected) {
        try {
            const ports = await navigator.serial.getPorts();
            if (ports[0]) {
                const port = ports[0];
                if (!port.readable && !port.writable) {
                    await port.open({ baudRate: settings.baudRate || 9600 });
                }
                connectionState = {
                    connected: true,
                    type: 'serial',
                    name: settings.deviceName || 'Printer Serial (COM)',
                    device: null,
                    characteristic: null,
                    usbEndpoint: null,
                    usbInterface: null,
                    serialPort: port,
                };
                notifyListeners();
                return getPrinterState();
            }
        } catch {
            // Biarkan manual connect
        }
    }

    return getPrinterState();
};

const sendRawBytes = async (bytes) => {
    if (!connectionState.connected) {
        throw new Error('Printer POS belum terhubung.');
    }

    if (connectionState.type === 'bluetooth') {
        const char = connectionState.characteristic;
        if (!connectionState.device?.gatt?.connected) {
            await disconnectPrinter();
            throw new Error('Koneksi Bluetooth printer terputus. Silakan hubungkan ulang.');
        }

        const chunkSize = 20;
        for (let i = 0; i < bytes.length; i += chunkSize) {
            const chunk = bytes.slice(i, i + chunkSize);
            if (char.properties.writeWithoutResponse && char.writeValueWithoutResponse) {
                await char.writeValueWithoutResponse(chunk);
            } else {
                await char.writeValue(chunk);
            }
            await new Promise((r) => setTimeout(r, 15));
        }
        return;
    }

    if (connectionState.type === 'usb') {
        await connectionState.device.transferOut(connectionState.usbEndpoint, bytes);
        return;
    }

    if (connectionState.type === 'serial') {
        const writer = connectionState.serialPort?.writable?.getWriter();
        if (!writer) {
            throw new Error('Port Serial printer tidak siap menulis data.');
        }
        try {
            await writer.write(bytes);
        } finally {
            writer.releaseLock();
        }
    }
};

const formatIDR = (val) =>
    'Rp ' + new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 }).format(val || 0);

const padPair = (left, right, width) => {
    const l = String(left || '');
    const r = String(right || '');
    const space = width - l.length - r.length;
    if (space >= 1) {
        return l + ' '.repeat(space) + r;
    }
    return `${l}\n${' '.repeat(Math.max(0, width - r.length))}${r}`;
};

const wrapText = (text, width) => {
    const str = String(text || '');
    if (str.length <= width) return [str];
    const lines = [];
    for (let i = 0; i < str.length; i += width) {
        lines.push(str.slice(i, i + width));
    }
    return lines;
};

export const buildEscPosReceipt = (data, title = 'BUKTI SETORAN TUNAI', paperMm = 58) => {
    const width = paperMm === 80 ? 48 : 32;
    const divider = '-'.repeat(width);
    const encoder = new TextEncoder();
    const chunks = [];

    const pushBytes = (...arr) => chunks.push(new Uint8Array(arr));
    const pushText = (str) => chunks.push(encoder.encode(str + '\n'));

    pushBytes(0x1b, 0x40);
    pushBytes(0x1b, 0x61, 0x01);
    pushBytes(0x1b, 0x45, 0x01);
    pushText('BAITUL MAAL SANTRI');
    pushBytes(0x1b, 0x45, 0x00);
    pushText('E-PANYEPPEN');
    pushText(title.toUpperCase());
    pushText(divider);

    pushBytes(0x1b, 0x61, 0x00);
    const nowStr = new Date().toLocaleString('id-ID', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    pushText(padPair('Tanggal', nowStr, width));
    pushText(padPair('Ref', data.payment_ref || data.reference_number || '-', width));
    pushText(padPair('NIS/Rek', data.account_number || '-', width));

    wrapText(`Nama: ${(data.customer_name || '-').toUpperCase()}`, width).forEach(pushText);

    if (data.package_name || data.type) {
        wrapText(`Jenis: ${data.package_name || data.type}`, width).forEach(pushText);
    }

    pushText(divider);
    pushBytes(0x1b, 0x45, 0x01);
    pushText(padPair('TOTAL', formatIDR(data.amount || data.total_amount), width));
    pushBytes(0x1b, 0x45, 0x00);

    if (data.balance_after !== undefined && data.balance_after !== null) {
        pushText(padPair('Saldo Akhir', formatIDR(data.balance_after), width));
    }

    if (data.description) {
        pushText(divider);
        wrapText(`Ket: ${data.description}`, width).forEach(pushText);
    }

    pushText(divider);
    pushBytes(0x1b, 0x61, 0x01);
    pushText('Terima Kasih');
    pushText('Simpan struk sebagai bukti sah');

    pushBytes(0x1b, 0x64, 0x04);
    pushBytes(0x1d, 0x56, 0x42, 0x00);

    const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
    const result = new Uint8Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
        result.set(c, offset);
        offset += c.length;
    }
    return result;
};

const printThermalViaBrowser = (data, title = 'BUKTI SETORAN TUNAI', paperMm = 58) => {
    const nowStr = new Date().toLocaleString('id-ID', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: ${paperMm}mm auto; margin: 2mm; }
  body {
    width: ${paperMm - 4}mm;
    margin: 0;
    padding: 0;
    font-family: 'Courier New', Courier, monospace;
    font-size: 11px;
    line-height: 1.35;
    color: #000;
  }
  .center { text-align: center; }
  .bold { font-weight: bold; }
  .divider { border-top: 1px dashed #000; margin: 5px 0; }
  .row { display: flex; justify-content: space-between; gap: 6px; }
</style>
</head>
<body>
  <div class="center bold">BAITUL MAAL SANTRI</div>
  <div class="center">E-PANYEPPEN</div>
  <div class="center">${String(title).toUpperCase()}</div>
  <div class="divider"></div>
  <div class="row"><span>Tanggal</span><span>${nowStr}</span></div>
  <div class="row"><span>Ref</span><span>${data.payment_ref || data.reference_number || '-'}</span></div>
  <div class="row"><span>NIS/Rek</span><span>${data.account_number || '-'}</span></div>
  <div>Nama: ${(data.customer_name || '-').toUpperCase()}</div>
  ${data.package_name || data.type ? `<div>Jenis: ${data.package_name || data.type}</div>` : ''}
  <div class="divider"></div>
  <div class="row bold"><span>TOTAL</span><span>${formatIDR(data.amount || data.total_amount)}</span></div>
  ${data.balance_after !== undefined && data.balance_after !== null ? `<div class="row"><span>Saldo Akhir</span><span>${formatIDR(data.balance_after)}</span></div>` : ''}
  ${data.description ? `<div class="divider"></div><div>Ket: ${data.description}</div>` : ''}
  <div class="divider"></div>
  <div class="center">Terima Kasih</div>
  <div class="center">Simpan struk sebagai bukti sah</div>
</body>
</html>`;

    const doc = iframe.contentWindow?.document;
    if (!doc) {
        document.body.removeChild(iframe);
        throw new Error('Gagal menyiapkan halaman cetak browser.');
    }
    doc.open();
    doc.write(html);
    doc.close();

    setTimeout(() => {
        try {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
        } finally {
            setTimeout(() => {
                if (iframe.parentNode) document.body.removeChild(iframe);
            }, 1500);
        }
    }, 150);
};

export const printThermalReceipt = async (receiptData, title = 'BUKTI SETORAN TUNAI') => {
    const settings = getPrinterSettings();
    if (!connectionState.connected && settings.mode === 'browser') {
        connectBrowserPrinter(settings.deviceName);
    }

    if (connectionState.type === 'browser') {
        printThermalViaBrowser(receiptData, title, settings.paperWidth);
        return;
    }

    const bytes = buildEscPosReceipt(receiptData, title, settings.paperWidth);
    await sendRawBytes(bytes);
};
