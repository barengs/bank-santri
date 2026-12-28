import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

// Helper: Format Rupiah
const formatIDR = (amount) => {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0
    }).format(amount || 0);
};

// Helper: Format Date
const formatDate = (dateString) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
    });
};

// Common PDF Header Generator
const generateBankSantriHeader = (doc, reportTitle, periodSubtitle) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(30, 58, 138); // Blue-900
    doc.text('BAITUL MAAL SANTRI', 14, 20);
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139); // Slate-500
    doc.text('Sistem Perbankan & Keuangan Pesantren', 14, 26);
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42); // Slate-900
    doc.text(reportTitle.toUpperCase(), 14, 38);
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105); // Slate-600
    doc.text(periodSubtitle, 14, 44);
    
    // Dicetak pada
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184); // Slate-400
    const now = new Date();
    doc.text(`Waktu Cetak: ${now.toLocaleDateString('id-ID')} ${now.toLocaleTimeString('id-ID')}`, doc.internal.pageSize.getWidth() - 14, 20, { align: 'right' });
    
    // Divider line
    doc.setDrawColor(203, 213, 225); // Slate-300
    doc.setLineWidth(0.5);
    doc.line(14, 48, doc.internal.pageSize.getWidth() - 14, 48);
    
    return 54; // Return Y position after header
};

// Common Footer Page Numbers
const generatePageNumbers = (doc) => {
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(
            `Halaman ${i} dari ${pageCount} | Baitul Maal Santri - Hak Cipta © ${new Date().getFullYear()}`,
            doc.internal.pageSize.getWidth() / 2,
            doc.internal.pageSize.getHeight() - 10,
            { align: 'center' }
        );
    }
};

/**
 * 1. JURNAL UMUM PDF
 */
export const printJournalPdf = (entries, dateRange, meta) => {
    const doc = new jsPDF('landscape');
    
    const periodText = dateRange?.start_date && dateRange?.end_date 
        ? `Periode: ${formatDate(dateRange.start_date)} s/d ${formatDate(dateRange.end_date)}`
        : 'Periode: Seluruh Riwayat';
        
    let startY = generateBankSantriHeader(doc, 'JURNAL UMUM (JOURNAL ENTRIES)', periodText);
    
    const tableBody = (entries || []).map(entry => [
        new Date(entry.transaction?.created_at).toLocaleDateString('id-ID') + '\n' + new Date(entry.transaction?.created_at).toLocaleTimeString('id-ID', {hour:'2-digit', minute:'2-digit'}),
        entry.transaction?.reference_number || '-',
        entry.description,
        `${entry.coa?.account_name || entry.coa?.coa_name || ''}\n(${entry.coa_code})`,
        entry.debit > 0 ? formatIDR(entry.debit) : '-',
        entry.credit > 0 ? formatIDR(entry.credit) : '-'
    ]);
    
    autoTable(doc, {
        startY,
        head: [['Waktu', 'No Referensi', 'Keterangan', 'Akun (COA)', 'Debit', 'Kredit']],
        body: tableBody,
        theme: 'grid',
        headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold', halign: 'center' },
        styles: { fontSize: 8, cellPadding: 3, valign: 'middle' },
        columnStyles: {
            0: { cellWidth: 30, halign: 'center' },
            1: { cellWidth: 35, fontStyle: 'bold' },
            2: { cellWidth: 'auto' },
            3: { cellWidth: 45 },
            4: { cellWidth: 35, halign: 'right', fontStyle: 'bold' },
            5: { cellWidth: 35, halign: 'right', fontStyle: 'bold' }
        },
        alternateRowStyles: { fillColor: [248, 250, 252] }
    });
    
    generatePageNumbers(doc);
    doc.save(`Jurnal_Umum_Bank_Santri_${Date.now()}.pdf`);
};

/**
 * 2. NERACA SALDO (TRIAL BALANCE) PDF
 */
export const printTrialBalancePdf = (data, meta, endDate) => {
    const doc = new jsPDF('portrait');
    
    const periodText = `Per Tanggal: ${formatDate(endDate)}`;
    let startY = generateBankSantriHeader(doc, 'NERACA SALDO (TRIAL BALANCE)', periodText);
    
    const isBalanced = Math.abs((meta?.total_debit || 0) - (meta?.total_credit || 0)) < 1;
    
    // Status box
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Ringkasan Total:', 14, startY + 4);
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Total Debit: ${formatIDR(meta?.total_debit)}`, 14, startY + 10);
    doc.text(`Total Kredit: ${formatIDR(meta?.total_credit)}`, 14, startY + 16);
    
    doc.setFont('helvetica', 'bold');
    if (isBalanced) {
        doc.setTextColor(5, 150, 105); // Emerald-600
        doc.text('Status: SEIMBANG (BALANCED)', 100, startY + 16);
    } else {
        doc.setTextColor(225, 29, 72); // Rose-600
        doc.text('Status: TIDAK SEIMBANG (UNBALANCED)', 100, startY + 16);
    }
    
    const tableBody = (data || []).map(row => [
        row.coa_code,
        row.coa_name,
        row.account_type || '-',
        row.debit > 0 ? formatIDR(row.debit) : '-',
        row.credit > 0 ? formatIDR(row.credit) : '-',
        formatIDR(row.balance)
    ]);
    
    autoTable(doc, {
        startY: startY + 22,
        head: [['Kode Akun', 'Nama Akun', 'Tipe', 'Debit', 'Kredit', 'Saldo Akhir']],
        body: tableBody,
        theme: 'grid',
        headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 8, cellPadding: 3 },
        columnStyles: {
            0: { halign: 'center', fontStyle: 'bold' },
            1: { cellWidth: 'auto' },
            2: { halign: 'center' },
            3: { halign: 'right' },
            4: { halign: 'right' },
            5: { halign: 'right', fontStyle: 'bold' }
        },
        foot: [['', 'TOTAL AKUMULASI', '', formatIDR(meta?.total_debit), formatIDR(meta?.total_credit), '']],
        footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' }
    });
    
    generatePageNumbers(doc);
    doc.save(`Neraca_Saldo_Bank_Santri_${endDate}.pdf`);
};

/**
 * 3. BUKU BESAR (GENERAL LEDGER) PDF
 */
export const printGeneralLedgerPdf = (accountInfo, entries, summary, dateRange) => {
    const doc = new jsPDF('portrait');
    
    const periodText = dateRange?.start_date && dateRange?.end_date 
        ? `Periode: ${formatDate(dateRange.start_date)} s/d ${formatDate(dateRange.end_date)}`
        : 'Periode: Seluruh Waktu';
        
    let startY = generateBankSantriHeader(doc, 'BUKU BESAR (GENERAL LEDGER)', periodText);
    
    // Account Info Box
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(14, startY, doc.internal.pageSize.getWidth() - 28, 24, 2, 2, 'FD');
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(`Akun: ${accountInfo?.code || ''} - ${accountInfo?.name || ''}`, 20, startY + 8);
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`Tipe Akun: ${accountInfo?.type || '-'}`, 20, startY + 14);
    doc.text(`Posisi Normal: ${accountInfo?.normal_balance?.toUpperCase() || '-'}`, 20, startY + 20);
    
    // Summary info on the right side of the box
    doc.setFont('helvetica', 'bold');
    doc.text('Ringkasan Saldo', 130, startY + 8);
    doc.setFont('helvetica', 'normal');
    doc.text(`Saldo Awal: ${formatIDR(summary?.opening_balance)}`, 130, startY + 14);
    doc.setFont('helvetica', 'bold');
    doc.text(`Saldo Akhir: ${formatIDR(summary?.closing_balance)}`, 130, startY + 20);
    
    const tableBody = (entries || []).map(e => [
        new Date(e.date).toLocaleDateString('id-ID'),
        e.reference_number || '-',
        e.description || '-',
        e.debit > 0 ? formatIDR(e.debit) : '-',
        e.credit > 0 ? formatIDR(e.credit) : '-',
        formatIDR(e.balance)
    ]);
    
    autoTable(doc, {
        startY: startY + 30,
        head: [['Tanggal', 'No Referensi', 'Keterangan', 'Debit', 'Kredit', 'Saldo Kumulatif']],
        body: tableBody,
        theme: 'grid',
        headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 8, cellPadding: 3 },
        columnStyles: {
            0: { halign: 'center' },
            1: { fontStyle: 'bold' },
            2: { cellWidth: 'auto' },
            3: { halign: 'right' },
            4: { halign: 'right' },
            5: { halign: 'right', fontStyle: 'bold' }
        }
    });
    
    generatePageNumbers(doc);
    doc.save(`Buku_Besar_${accountInfo?.code || 'Akun'}_${Date.now()}.pdf`);
};

/**
 * 4. LAPORAN LABA RUGI & NERACA PDF
 */
export const printFinancialStatementPdf = (type, data, dateRange) => {
    const doc = new jsPDF('portrait');
    
    const isPL = type === 'pl';
    const reportTitle = isPL ? 'LAPORAN LABA RUGI (PROFIT & LOSS)' : 'LAPORAN NERACA (BALANCE SHEET)';
    
    const periodText = isPL 
        ? `Periode: ${formatDate(dateRange.start_date)} s/d ${formatDate(dateRange.end_date)}`
        : `Per Tanggal: ${formatDate(dateRange.end_date)}`;
        
    let startY = generateBankSantriHeader(doc, reportTitle, periodText);
    
    if (isPL) {
        // --- LABA RUGI PENDAPATAN ---
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(30, 58, 138); // Blue 900
        doc.text('PENDAPATAN (REVENUE)', 14, startY + 6);
        
        let plStartY = startY + 10;
        const revenueBody = (data?.revenue?.accounts || []).map(acc => [
            `${acc.coa_code} - ${acc.coa_name}`, formatIDR(acc.balance)
        ]);
        
        autoTable(doc, {
            startY: plStartY,
            head: [['Akun Pendapatan', 'Nominal']],
            body: revenueBody,
            theme: 'grid',
            headStyles: { fillColor: [241, 245, 249], textColor: [30, 58, 138] },
            columnStyles: { 1: { halign: 'right' } },
            foot: [['Total Pendapatan', formatIDR(data?.revenue?.total || 0)]],
            footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold' }
        });
        
        plStartY = doc.lastAutoTable.finalY + 14;
        
        // --- LABA RUGI BEBAN ---
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(190, 18, 60); // Rose 700
        doc.text('BEBAN & BIAYA (EXPENSES)', 14, plStartY);
        
        const expenseBody = (data?.expense?.accounts || []).map(acc => [
            `${acc.coa_code} - ${acc.coa_name}`, formatIDR(acc.balance)
        ]);
        
        autoTable(doc, {
            startY: plStartY + 4,
            head: [['Akun Beban', 'Nominal']],
            body: expenseBody,
            theme: 'grid',
            headStyles: { fillColor: [254, 241, 242], textColor: [190, 18, 60] },
            columnStyles: { 1: { halign: 'right' } },
            foot: [['Total Beban', formatIDR(data?.expense?.total || 0)]],
            footStyles: { fillColor: [255, 228, 230], textColor: [15, 23, 42], fontStyle: 'bold' }
        });
        
        plStartY = doc.lastAutoTable.finalY + 14;
        
        // --- LABA BERSIH ---
        const netProfit = data?.net_profit || 0;
        const isProfit = netProfit >= 0;
        
        doc.setFillColor(isProfit ? 236 : 254, isProfit ? 253 : 242, isProfit ? 245 : 242);
        doc.setDrawColor(isProfit ? 167 : 253, isProfit ? 243 : 164, isProfit ? 208 : 175);
        doc.roundedRect(14, plStartY, doc.internal.pageSize.getWidth() - 28, 16, 2, 2, 'FD');
        
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.text(isProfit ? 'LABA BERSIH (NET PROFIT)' : 'RUGI BERSIH (NET LOSS)', 20, plStartY + 10);
        
        doc.setTextColor(isProfit ? 5 : 225, isProfit ? 150 : 29, isProfit ? 105 : 72);
        doc.text(formatIDR(Math.abs(netProfit)), doc.internal.pageSize.getWidth() - 20, plStartY + 10, { align: 'right' });
        
    } else {
        // --- NERACA ASET ---
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text('ASET (AKTIVA)', 14, startY + 6);
        
        let bsStartY = startY + 10;
        const assetBody = (data?.assets?.accounts || []).map(acc => [
            `${acc.coa_code} - ${acc.coa_name}`, formatIDR(acc.balance)
        ]);
        
        autoTable(doc, {
            startY: bsStartY,
            head: [['Akun Aset', 'Saldo']],
            body: assetBody,
            theme: 'grid',
            headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] },
            columnStyles: { 1: { halign: 'right' } },
            foot: [['Total Aset', formatIDR(data?.assets?.total || 0)]],
            footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold' }
        });
        
        bsStartY = doc.lastAutoTable.finalY + 14;
        
        // --- NERACA KEWAJIBAN & EKUITAS ---
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text('KEWAJIBAN & EKUITAS (PASIVA)', 14, bsStartY);
        
        const liabilityBody = (data?.liabilities?.accounts || []).map(acc => [
            `${acc.coa_code} - ${acc.coa_name} (Kewajiban)`, formatIDR(acc.balance)
        ]);
        const equityBody = (data?.equity?.accounts || []).map(acc => [
            `${acc.coa_code} - ${acc.coa_name} (Ekuitas)`, formatIDR(acc.balance)
        ]);
        
        autoTable(doc, {
            startY: bsStartY + 4,
            head: [['Akun Kewajiban & Ekuitas', 'Saldo']],
            body: [...liabilityBody, ...equityBody],
            theme: 'grid',
            headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] },
            columnStyles: { 1: { halign: 'right' } },
            foot: [['Total Kewajiban & Ekuitas', formatIDR((data?.liabilities?.total || 0) + (data?.equity?.total || 0))]],
            footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold' }
        });
        
        bsStartY = doc.lastAutoTable.finalY + 14;
        
        // --- BALANCE CHECK ---
        const totalAssets = data?.assets?.total || 0;
        const totalLiabilitiesEquity = (data?.liabilities?.total || 0) + (data?.equity?.total || 0);
        const isBalanced = Math.abs(totalAssets - totalLiabilitiesEquity) < 1;
        
        doc.setFillColor(isBalanced ? 236 : 254, isBalanced ? 253 : 242, isBalanced ? 245 : 242);
        doc.setDrawColor(isBalanced ? 167 : 253, isBalanced ? 243 : 164, isBalanced ? 208 : 175);
        doc.roundedRect(14, bsStartY, doc.internal.pageSize.getWidth() - 28, 12, 2, 2, 'FD');
        
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(isBalanced ? 5 : 225, isBalanced ? 150 : 29, isBalanced ? 105 : 72);
        doc.text(isBalanced ? 'STATUS: SEIMBANG (BALANCED)' : 'STATUS: TIDAK SEIMBANG (UNBALANCED)', 20, bsStartY + 8);
    }
    
    generatePageNumbers(doc);
    doc.save(`${isPL ? 'Laba_Rugi' : 'Neraca'}_Bank_Santri_${Date.now()}.pdf`);
};

/**
 * 5. REKONSILIASI TABUNGAN PDF (BERITA ACARA)
 */
export const printReconciliationPdf = (data) => {
    const doc = new jsPDF('portrait');
    
    const subLedger = data?.sub_ledger;
    const gl = data?.general_ledger;
    const recon = data?.reconciliation;
    const isBalanced = recon?.is_balanced;
    
    let startY = generateBankSantriHeader(doc, 'BERITA ACARA REKONSILIASI TABUNGAN', `Waktu Sinkronisasi Terakhir: ${formatDate(recon?.checked_at)}`);
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('HASIL REKONSILIASI (SUMMARY)', 14, startY + 6);
    
    autoTable(doc, {
        startY: startY + 10,
        head: [['Keterangan', 'Nominal']],
        body: [
            ['Total Saldo Nasabah (Sub-Ledger)', formatIDR(subLedger?.total_balance)],
            ['Saldo Buku Besar (GL 2100 Tabungan Santri)', formatIDR(gl?.balance)],
            ['Selisih (Difference)', formatIDR(recon?.difference)]
        ],
        theme: 'grid',
        headStyles: { fillColor: [30, 58, 138], textColor: 255 },
        columnStyles: { 
            0: { fontStyle: 'bold' },
            1: { halign: 'right', fontStyle: 'bold' } 
        }
    });
    
    let nextY = doc.lastAutoTable.finalY + 8;
    
    // Status box
    doc.setFillColor(isBalanced ? 236 : 254, isBalanced ? 253 : 242, isBalanced ? 245 : 242);
    doc.setDrawColor(isBalanced ? 167 : 253, isBalanced ? 243 : 164, isBalanced ? 208 : 175);
    doc.roundedRect(14, nextY, doc.internal.pageSize.getWidth() - 28, 14, 2, 2, 'FD');
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(isBalanced ? 5 : 225, isBalanced ? 150 : 29, isBalanced ? 105 : 72);
    doc.text(isBalanced ? 'STATUS: SEIMBANG (MATCHED)' : 'STATUS: SELISIH (UNMATCHED)', 20, nextY + 9);
    
    nextY += 24;
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('RINCIAN SUB-LEDGER NASABAH', 14, nextY);
    
    const accountsBody = (subLedger?.accounts || []).map(acc => [
        acc.account_number,
        acc.student?.first_name ? `${acc.student.first_name} ${acc.student.last_name || ''}`.trim() : '-',
        acc.status,
        formatIDR(acc.balance)
    ]);
    
    autoTable(doc, {
        startY: nextY + 4,
        head: [['Nomor Rekening', 'Nama Nasabah', 'Status', 'Saldo Tabungan']],
        body: accountsBody,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 3 },
        headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] },
        columnStyles: {
            0: { fontStyle: 'bold', halign: 'center' },
            2: { halign: 'center' },
            3: { halign: 'right', fontStyle: 'bold' }
        }
    });
    
    // Tanda Tangan
    nextY = doc.lastAutoTable.finalY + 20;
    
    // Pastikan ttd tidak terpotong ke halaman berikutnya
    if (nextY > doc.internal.pageSize.getHeight() - 40) {
        doc.addPage();
        nextY = 20;
    }
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    
    doc.text('Mengetahui,', 40, nextY, { align: 'center' });
    doc.text('Dibuat Oleh,', doc.internal.pageSize.getWidth() - 40, nextY, { align: 'center' });
    
    doc.text('___________________', 40, nextY + 25, { align: 'center' });
    doc.text('Manajer Keuangan', 40, nextY + 30, { align: 'center' });
    
    doc.text('___________________', doc.internal.pageSize.getWidth() - 40, nextY + 25, { align: 'center' });
    doc.text('Staf / Teller', doc.internal.pageSize.getWidth() - 40, nextY + 30, { align: 'center' });
    
    generatePageNumbers(doc);
    doc.save(`Rekonsiliasi_Tabungan_${Date.now()}.pdf`);
};

/**
 * 6. BUKTI TRANSAKSI (RECEIPT) PDF
 */
export const printReceiptPdf = (data, title = 'BUKTI TRANSAKSI') => {
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a5'
    });
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(15, 23, 42);
    doc.text('BAITUL MAAL SANTRI', doc.internal.pageSize.getWidth() / 2, 15, { align: 'center' });
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Sistem Perbankan & Keuangan Pesantren', doc.internal.pageSize.getWidth() / 2, 20, { align: 'center' });
    
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.5);
    doc.line(10, 24, doc.internal.pageSize.getWidth() - 10, 24);
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(title.toUpperCase(), doc.internal.pageSize.getWidth() / 2, 32, { align: 'center' });
    
    let currentY = 40;
    
    const addRow = (label, value, isBold = false) => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(100, 116, 139);
        doc.text(label, 15, currentY);
        
        doc.setFont('helvetica', isBold ? 'bold' : 'normal');
        doc.setTextColor(15, 23, 42);
        doc.text(value?.toString() || '-', doc.internal.pageSize.getWidth() - 15, currentY, { align: 'right' });
        currentY += 6;
    };
    
    addRow('Nomor Referensi', data.reference_number || data.payment_ref, true);
    addRow('Tanggal/Waktu', new Date(data.created_at || data.date || Date.now()).toLocaleString('id-ID'));
    addRow('Tipe Transaksi', data.transaction_type?.name || data.type || 'Manual');
    
    if (data.account_number) addRow('NIS / Rekening', data.account_number);
    if (data.customer_name) addRow('Nama Santri', data.customer_name);
    if (data.package_name) addRow('Paket / Pembayaran', data.package_name);
    if (data.status) addRow('Status', (data.status || '').toUpperCase(), true);
    
    currentY += 4;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(15, currentY, doc.internal.pageSize.getWidth() - 15, currentY);
    currentY += 8;
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('TOTAL NOMINAL', 15, currentY);
    
    doc.setFontSize(14);
    doc.text(formatIDR(data.amount || data.total_amount), doc.internal.pageSize.getWidth() - 15, currentY + 1, { align: 'right' });
    
    currentY += 8;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(15, currentY, doc.internal.pageSize.getWidth() - 15, currentY);
    currentY += 6;
    
    if (data.description) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        const splitText = doc.splitTextToSize(`Keterangan: ${data.description}`, doc.internal.pageSize.getWidth() - 30);
        doc.text(splitText, 15, currentY);
        currentY += (splitText.length * 4) + 4;
    }
    
    currentY += 10;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('Petugas Kasir / Teller', doc.internal.pageSize.getWidth() - 15, currentY, { align: 'right' });
    
    currentY += 15;
    doc.text('(_________________________)', doc.internal.pageSize.getWidth() - 15, currentY, { align: 'right' });
    
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text('Dokumen ini adalah bukti transaksi yang sah dan dicetak secara otomatis oleh sistem Baitul Maal Santri.', doc.internal.pageSize.getWidth() / 2, doc.internal.pageSize.getHeight() - 10, { align: 'center' });
    
    doc.save(`Kuitansi_${data.reference_number || data.payment_ref || Date.now()}.pdf`);
};

/**
 * 7. LAPORAN SALDO TERKINI SEMUA REKENING PDF
 */
export const printAccountBalancesPdf = (accounts, summary, filterInfo = {}) => {
    const doc = new jsPDF('portrait');

    const subtitleParts = [
        'Dokumen Acuan Mitigasi & Rekonsiliasi Saldo Nasabah',
        filterInfo.productName ? `Produk: ${filterInfo.productName}` : 'Semua Produk',
        filterInfo.accountTypeLabel || 'Semua Jenis',
        filterInfo.status ? `Status: ${filterInfo.status}` : 'Semua Status',
    ];

    let startY = generateBankSantriHeader(
        doc,
        'LAPORAN SALDO TERKINI SEMUA REKENING',
        subtitleParts.join(' • ')
    );

    // Ringkasan saldo
    autoTable(doc, {
        startY,
        head: [[
            'Total Rekening',
            'Total Saldo Keseluruhan',
            `Saldo Santri (${summary?.santri_count || 0})`,
            `Saldo Instansi (${summary?.instansi_count || 0})`
        ]],
        body: [[
            `${Number(summary?.total_accounts || 0).toLocaleString('id-ID')} Rekening`,
            formatIDR(summary?.total_balance || 0),
            formatIDR(summary?.santri_balance || 0),
            formatIDR(summary?.instansi_balance || 0),
        ]],
        theme: 'grid',
        headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85], fontSize: 7.5, halign: 'center' },
        bodyStyles: { fontSize: 8.5, fontStyle: 'bold', halign: 'center', textColor: [15, 23, 42] },
        margin: { left: 14, right: 14 },
    });

    const tableY = (doc.lastAutoTable?.finalY || startY + 18) + 6;

    const formatLastTx = (val) => {
        if (!val) return '-';
        const d = new Date(String(val).replace(' ', 'T'));
        if (Number.isNaN(d.getTime())) return String(val);
        return d.toLocaleDateString('id-ID', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        }) + ' ' + d.toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const tableBody = (accounts || []).map((acc, idx) => [
        idx + 1,
        acc.account_number || '-',
        acc.customer_name || '-',
        Number(acc.customer_id) === 0 ? 'Instansi' : 'Santri',
        acc.product_name || acc.product?.product_name || '-',
        acc.status || '-',
        formatIDR(acc.balance),
        formatLastTx(acc.last_transaction_at),
    ]);

    autoTable(doc, {
        startY: tableY,
        head: [[
            'No',
            'No. Rekening / NIS',
            'Nama Pemilik',
            'Jenis',
            'Produk Bank',
            'Status',
            'Saldo Terkini',
            'Tgl Transaksi Terakhir'
        ]],
        body: tableBody,
        foot: [[
            '', '', '', '', '',
            'TOTAL',
            formatIDR(summary?.total_balance || 0),
            ''
        ]],
        theme: 'grid',
        headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontSize: 7.5 },
        bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59] },
        footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8 },
        columnStyles: {
            0: { halign: 'center', cellWidth: 10 },
            1: { cellWidth: 26 },
            3: { halign: 'center', cellWidth: 16 },
            5: { halign: 'center', cellWidth: 16 },
            6: { halign: 'right', cellWidth: 28 },
            7: { halign: 'center', cellWidth: 28 },
        },
        margin: { left: 14, right: 14, bottom: 18 },
        showFoot: 'lastPage',
    });

    generatePageNumbers(doc);

    const timestamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
    doc.save(`Laporan_Saldo_Terkini_Rekening_${timestamp}.pdf`);
};

/**
 * 7. REKENING KORAN (DETAIL MUTASI / REKAP HARIAN) PDF - CLIENT SIDE
 */
export const printRekeningKoranPdf = (data) => {
    const doc = new jsPDF('portrait', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    const account = data?.account || {};
    const isInstansi = Number(account.customer_id || 0) === 0;
    const isDaily = data?.mode === 'daily';

    const formatTimestamp = (val) => {
        if (!val) return '-';
        const d = new Date(String(val).replace(' ', 'T'));
        if (Number.isNaN(d.getTime())) return String(val);
        return (
            d.toLocaleDateString('id-ID', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
            }) +
            ' ' +
            d.toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
            })
        );
    };

    const formatDateShort = (val) => {
        if (!val) return '-';
        const d = new Date(`${val}T00:00:00`);
        if (Number.isNaN(d.getTime())) return String(val);
        return d.toLocaleDateString('id-ID', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        });
    };

    // Header Dokumen
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(30, 58, 138);
    doc.text('BAITUL MAAL SANTRI', 14, 18);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Sistem Perbankan & Layanan Keuangan Santri Pesantren', 14, 23);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text('REKENING KORAN', pageWidth - 14, 17, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(data?.period_label || 'Seluruh Mutasi', pageWidth - 14, 22.5, { align: 'right' });

    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`Tanggal Cetak: ${data?.generated_at || '-'}`, pageWidth - 14, 27, { align: 'right' });

    doc.setDrawColor(30, 58, 138);
    doc.setLineWidth(0.7);
    doc.line(14, 30.5, pageWidth - 14, 30.5);

    // Info Rekening
    const akadText = String(account.akad_type || 'Wadiah');
    const akadLabel = akadText.charAt(0).toUpperCase() + akadText.slice(1);

    autoTable(doc, {
        startY: 34,
        body: [
            [
                isInstansi ? 'No. Rekening' : 'No. Rekening / NIS',
                account.account_number || '-',
                'Produk Tabungan',
                account.product_name || 'Tabungan Santri',
            ],
            [
                isInstansi ? 'Nama Instansi' : 'Nama Nasabah',
                account.customer_name || '-',
                'Akad Syariah',
                akadLabel,
            ],
            [
                'Status Rekening',
                account.status || 'AKTIF',
                'Jumlah Mutasi',
                `${Number(data?.total_count || 0).toLocaleString('id-ID')} transaksi`,
            ],
        ],
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2.2, textColor: [15, 23, 42], fillColor: [248, 250, 252] },
        columnStyles: {
            0: { cellWidth: 32, textColor: [100, 116, 139], fontStyle: 'normal' },
            1: { cellWidth: 60, fontStyle: 'bold' },
            2: { cellWidth: 32, textColor: [100, 116, 139], fontStyle: 'normal' },
            3: { cellWidth: 'auto', fontStyle: 'bold' },
        },
        margin: { left: 14, right: 14 },
    });

    let cursorY = (doc.lastAutoTable?.finalY || 56) + 5;

    if (isDaily) {
        doc.setFillColor(239, 246, 255);
        doc.setDrawColor(191, 219, 254);
        doc.rect(14, cursorY, pageWidth - 28, 10, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(30, 58, 138);
        doc.text(
            `Mode Rekapitulasi Harian: Menampilkan ringkasan per tanggal untuk ${Number(data?.total_count || 0).toLocaleString('id-ID')} transaksi.`,
            17,
            cursorY + 6.2
        );
        cursorY += 13;
    }

    const openingBalance = Number(data?.opening_balance || 0);
    const totalDebit = Number(data?.total_debit || 0);
    const totalCredit = Number(data?.total_credit || 0);
    const closingBalance = Number(data?.closing_balance ?? openingBalance);

    if (isDaily) {
        const dailyRows = Array.isArray(data?.daily_summaries) ? data.daily_summaries : [];
        const bodyRows = [
            [
                { content: '-', styles: { halign: 'center', fontStyle: 'bold', fillColor: [238, 242, 255] } },
                { content: 'SALDO AWAL PERIODE', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [238, 242, 255] } },
                { content: '-', styles: { halign: 'right', fillColor: [238, 242, 255] } },
                { content: '-', styles: { halign: 'right', fillColor: [238, 242, 255] } },
                { content: formatIDR(openingBalance), styles: { halign: 'right', fontStyle: 'bold', fillColor: [238, 242, 255] } },
            ],
            ...(dailyRows.length > 0
                ? dailyRows.map((day, idx) => [
                      idx + 1,
                      formatDateShort(day.movement_date),
                      `${Number(day.tx_count || 0).toLocaleString('id-ID')} trx`,
                      Number(day.total_debit) > 0 ? formatIDR(day.total_debit) : '-',
                      Number(day.total_credit) > 0 ? formatIDR(day.total_credit) : '-',
                      formatIDR(day.closing_balance),
                  ])
                : [
                      [
                          {
                              content: 'Tidak ada catatan transaksi pada rentang waktu yang dipilih.',
                              colSpan: 6,
                              styles: { halign: 'center', textColor: [148, 163, 184], cellPadding: 6 },
                          },
                      ],
                  ]),
        ];

        autoTable(doc, {
            startY: cursorY,
            head: [['No', 'Tanggal', 'Jml Transaksi', 'Total Debit (Keluar)', 'Total Kredit (Masuk)', 'Saldo Akhir Harian']],
            body: bodyRows,
            theme: 'grid',
            headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 7.5, fontStyle: 'bold' },
            styles: { fontSize: 7.5, cellPadding: 2.2, textColor: [30, 41, 59] },
            alternateRowStyles: { fillColor: [248, 250, 252] },
            columnStyles: {
                0: { halign: 'center', cellWidth: 10 },
                1: { cellWidth: 32 },
                2: { halign: 'center', cellWidth: 26 },
                3: { halign: 'right', textColor: [220, 38, 38] },
                4: { halign: 'right', textColor: [22, 163, 74] },
                5: { halign: 'right', fontStyle: 'bold' },
            },
            margin: { left: 14, right: 14, bottom: 18 },
        });
    } else {
        const movements = Array.isArray(data?.movements) ? data.movements : [];
        let running = openingBalance;

        const detailRows = movements.map((m, idx) => {
            const isCredit = m.type === 'credit';
            const amt = Number(m.amount || 0);
            const debitAmt = isCredit ? 0 : amt;
            const creditAmt = isCredit ? amt : 0;
            running = m.balance_after !== null && m.balance_after !== undefined
                ? Number(m.balance_after)
                : running + creditAmt - debitAmt;

            return [
                idx + 1,
                formatTimestamp(m.created_at),
                m.reference_number || '-',
                m.description || '-',
                debitAmt > 0 ? formatIDR(debitAmt) : '-',
                creditAmt > 0 ? formatIDR(creditAmt) : '-',
                formatIDR(running),
            ];
        });

        const bodyRows = [
            [
                { content: '-', styles: { halign: 'center', fontStyle: 'bold', fillColor: [238, 242, 255] } },
                { content: 'SALDO AWAL', colSpan: 3, styles: { fontStyle: 'bold', fillColor: [238, 242, 255] } },
                { content: '-', styles: { halign: 'right', fillColor: [238, 242, 255] } },
                { content: '-', styles: { halign: 'right', fillColor: [238, 242, 255] } },
                { content: formatIDR(openingBalance), styles: { halign: 'right', fontStyle: 'bold', fillColor: [238, 242, 255] } },
            ],
            ...(detailRows.length > 0
                ? detailRows
                : [
                      [
                          {
                              content: 'Tidak ada catatan transaksi pada rentang waktu yang dipilih.',
                              colSpan: 7,
                              styles: { halign: 'center', textColor: [148, 163, 184], cellPadding: 6 },
                          },
                      ],
                  ]),
        ];

        autoTable(doc, {
            startY: cursorY,
            head: [['No', 'Waktu', 'No. Referensi', 'Keterangan', 'Debit (Keluar)', 'Kredit (Masuk)', 'Saldo']],
            body: bodyRows,
            theme: 'grid',
            headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 7.2, fontStyle: 'bold' },
            styles: { fontSize: 7, cellPadding: 2, textColor: [30, 41, 59], overflow: 'linebreak' },
            alternateRowStyles: { fillColor: [248, 250, 252] },
            columnStyles: {
                0: { halign: 'center', cellWidth: 9 },
                1: { cellWidth: 25 },
                2: { cellWidth: 26 },
                3: { cellWidth: 'auto' },
                4: { halign: 'right', cellWidth: 25, textColor: [220, 38, 38] },
                5: { halign: 'right', cellWidth: 25, textColor: [22, 163, 74] },
                6: { halign: 'right', cellWidth: 27, fontStyle: 'bold' },
            },
            margin: { left: 14, right: 14, bottom: 18 },
        });
    }

    // Ringkasan Mutasi
    const summaryY = (doc.lastAutoTable?.finalY || cursorY + 20) + 6;
    autoTable(doc, {
        startY: summaryY,
        head: [['Saldo Awal', 'Total Kredit (Masuk)', 'Total Debit (Keluar)', 'Saldo Akhir']],
        body: [[
            formatIDR(openingBalance),
            formatIDR(totalCredit),
            formatIDR(totalDebit),
            formatIDR(closingBalance),
        ]],
        theme: 'grid',
        headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85], fontSize: 7.5, halign: 'center' },
        bodyStyles: { fontSize: 8.5, fontStyle: 'bold', halign: 'center', textColor: [15, 23, 42] },
        columnStyles: {
            1: { textColor: [22, 163, 74] },
            2: { textColor: [220, 38, 38] },
            3: { fillColor: [240, 253, 244], textColor: [22, 101, 52] },
        },
        margin: { left: 14, right: 14, bottom: 18 },
    });

    // Blok Tanda Tangan
    let sigY = (doc.lastAutoTable?.finalY || summaryY + 20) + 12;
    if (sigY > pageHeight - 45) {
        doc.addPage();
        sigY = 25;
    }

    const leftCenter = pageWidth * 0.27;
    const rightCenter = pageWidth * 0.73;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text('Mengetahui,', leftCenter, sigY, { align: 'center' });
    doc.text('Pemegang Rekening,', rightCenter, sigY, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.text('Customer Service / Teller', leftCenter, sigY + 4.5, { align: 'center' });
    doc.text(
        isInstansi ? 'Penanggung Jawab Instansi' : 'Santri / Wali Santri',
        rightCenter,
        sigY + 4.5,
        { align: 'center' }
    );

    doc.text('Petugas Baitul Maal Santri', leftCenter, sigY + 24, { align: 'center' });
    doc.text(account.customer_name || '-', rightCenter, sigY + 24, { align: 'center' });

    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.line(leftCenter - 26, sigY + 25.5, leftCenter + 26, sigY + 25.5);
    doc.line(rightCenter - 30, sigY + 25.5, rightCenter + 30, sigY + 25.5);

    generatePageNumbers(doc);

    const timestamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
    const safeAcc = String(account.account_number || 'rekening').replace(/[^a-zA-Z0-9_-]/g, '');
    doc.save(`Rekening_Koran_${safeAcc}_${timestamp}.pdf`);
};

/**
 * 8. LAPORAN TRANSAKSI (FILTER JENIS PEMBAYARAN & PROGRAM/PRODUK) PDF
 */
export const printTransactionReportPdf = (transactions, summary, filterInfo = {}) => {
    const doc = new jsPDF('landscape', 'mm', 'a4');

    const subtitleParts = [];
    if (filterInfo.startDate && filterInfo.endDate) {
        subtitleParts.push(`Periode: ${formatDate(filterInfo.startDate)} s/d ${formatDate(filterInfo.endDate)}`);
    } else if (filterInfo.startDate) {
        subtitleParts.push(`Mulai: ${formatDate(filterInfo.startDate)}`);
    } else if (filterInfo.endDate) {
        subtitleParts.push(`Sampai: ${formatDate(filterInfo.endDate)}`);
    } else {
        subtitleParts.push('Periode: Seluruh Waktu');
    }
    subtitleParts.push(`Jenis: ${filterInfo.paymentLabel || 'Semua Jenis'}`);
    subtitleParts.push(`Program/Produk: ${filterInfo.productName || 'Semua Program'}`);
    if (filterInfo.status && filterInfo.status !== 'all') {
        subtitleParts.push(`Status: ${String(filterInfo.status).toUpperCase()}`);
    }

    const startY = generateBankSantriHeader(
        doc,
        'LAPORAN TRANSAKSI PERBANKAN SANTRI',
        subtitleParts.join(' • ')
    );

    const byProduct = summary?.breakdown_by_product || [];
    const productSummaryText = byProduct.length > 0
        ? byProduct.map((p) => `${p.product_name}: ${formatIDR(p.total_amount)} (${p.count})`).join(' | ')
        : '-';

    autoTable(doc, {
        startY,
        head: [['Total Transaksi', 'Total Nominal', 'Rata-rata Transaksi', 'Ringkasan per Program / Produk']],
        body: [[
            `${Number(summary?.total_transactions || 0).toLocaleString('id-ID')} Transaksi`,
            formatIDR(summary?.total_amount || 0),
            formatIDR(summary?.average_amount || 0),
            productSummaryText,
        ]],
        theme: 'grid',
        headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85], fontSize: 7.5, halign: 'center' },
        bodyStyles: { fontSize: 8, fontStyle: 'bold', textColor: [15, 23, 42] },
        columnStyles: {
            0: { halign: 'center', cellWidth: 34 },
            1: { halign: 'right', cellWidth: 42 },
            2: { halign: 'right', cellWidth: 38 },
            3: { fontStyle: 'normal', fontSize: 7.5 },
        },
        margin: { left: 14, right: 14 },
    });

    const formatTxDate = (val) => {
        if (!val) return '-';
        const d = new Date(String(val).replace(' ', 'T'));
        if (Number.isNaN(d.getTime())) return String(val);
        return (
            d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
            ' ' +
            d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        );
    };

    const tableBody = (transactions || []).map((trx, idx) => {
        const src = trx.source_account
            ? `${trx.source_account}${trx.source_account_name ? ` (${trx.source_account_name})` : ''}`
            : '-';
        const dst = trx.destination_account
            ? `${trx.destination_account}${trx.destination_account_name ? ` (${trx.destination_account_name})` : ''}`
            : '-';
        const note = [trx.outlet_name, trx.description].filter(Boolean).join(' • ') || '-';

        return [
            idx + 1,
            formatTxDate(trx.created_at),
            trx.reference_number || '-',
            trx.payment_type_label || trx.transaction_type_name || 'Transaksi Umum',
            trx.product_name || 'Lainnya',
            `${src} -> ${dst}`,
            note,
            String(trx.status || '-').toUpperCase(),
            formatIDR(trx.amount),
        ];
    });

    autoTable(doc, {
        startY: (doc.lastAutoTable?.finalY || startY + 18) + 6,
        head: [[
            'No',
            'Tanggal',
            'No. Referensi',
            'Jenis Pembayaran',
            'Program / Produk',
            'Sumber -> Tujuan',
            'Keterangan',
            'Status',
            'Nominal',
        ]],
        body: tableBody,
        foot: [['', '', '', '', '', '', '', 'TOTAL', formatIDR(summary?.total_amount || 0)]],
        theme: 'grid',
        headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontSize: 7 },
        bodyStyles: { fontSize: 6.8, textColor: [30, 41, 59], valign: 'middle' },
        footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 7.8 },
        columnStyles: {
            0: { halign: 'center', cellWidth: 9 },
            1: { halign: 'center', cellWidth: 25 },
            2: { cellWidth: 32, fontStyle: 'bold' },
            3: { cellWidth: 28 },
            4: { cellWidth: 26 },
            5: { cellWidth: 48 },
            6: { cellWidth: 'auto' },
            7: { halign: 'center', cellWidth: 18 },
            8: { halign: 'right', cellWidth: 26, fontStyle: 'bold' },
        },
        margin: { left: 14, right: 14, bottom: 16 },
        showFoot: 'lastPage',
    });

    generatePageNumbers(doc);

    const timestamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
    doc.save(`Laporan_Transaksi_${timestamp}.pdf`);
};
