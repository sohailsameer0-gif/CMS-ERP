import React, { useEffect, useState } from 'react';
import { Download, FileText, Printer, X } from 'lucide-react';
import { escapeHtml } from '../../services/calculations';

export interface PrintPreviewPayload {
  title: string;
  contentHtml: string;
  subtitle?: string;
  collegeName?: string;
  affiliation?: string;
  address?: string;
  generatedAt?: string;
}

export const PrintPreviewModal: React.FC<{
  defaultCollegeName?: string;
  defaultAffiliation?: string;
  defaultAddress?: string;
}> = ({
  defaultCollegeName = 'GOVERNMENT COLLEGE OF TECHNOLOGY PESHAWAR',
  defaultAffiliation = 'University of Engineering & Technology (UET) / KP-TEVTA',
  defaultAddress = 'Official Academic, Attendance & Accounts Record',
}) => {
  const [docData, setDocData] = useState<PrintPreviewPayload | null>(null);
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  useEffect(() => {
    const onOpenPrint = (evt: Event) => {
      const detail = (evt as CustomEvent<PrintPreviewPayload>).detail;
      if (!detail) return;
      evt.preventDefault();
      setPrintNotice(null);
      setDocData({
        ...detail,
        generatedAt: detail.generatedAt || new Date().toLocaleString('en-GB'),
      });
    };

    window.addEventListener('erp-open-print-preview', onOpenPrint);
    return () => window.removeEventListener('erp-open-print-preview', onOpenPrint);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && docData) setDocData(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [docData]);

  if (!docData) return null;

  const collegeName = docData.collegeName || defaultCollegeName;
  const affiliation = docData.affiliation || defaultAffiliation;
  const subtitle = docData.subtitle || docData.address || defaultAddress;

  const buildStandaloneHtml = (autoPrint: boolean) => `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(docData.title)} — ${escapeHtml(collegeName)}</title>
    <style>
      @page { size: A4; margin: 14mm; }
      * { box-sizing: border-box; }
      body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; padding: 28px; color: #0f172a; line-height: 1.45; max-width: 900px; margin: 0 auto; background: #fff; }
      .header-seal { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 20px; }
      .header-seal h1 { margin: 0; font-size: 19px; font-weight: 800; letter-spacing: 0.4px; }
      .header-seal h2 { margin: 4px 0; font-size: 12px; font-weight: 600; color: #475569; }
      .header-seal p { margin: 2px 0 0; font-size: 11px; color: #64748b; }
      .doc-title { margin: 0 0 14px; display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; }
      .doc-title h3 { margin: 0; font-size: 15px; font-weight: 800; color: #1e1b4b; text-transform: uppercase; }
      .doc-title span { font-size: 11px; color: #64748b; }
      table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 11.5px; font-variant-numeric: tabular-nums; }
      th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; vertical-align: top; }
      th { background: #f1f5f9; font-weight: 700; text-transform: uppercase; font-size: 10px; color: #334155; }
      tr { page-break-inside: avoid; }
      .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
      .badge-warn { color: #b45309; font-weight: 700; }
      .badge-danger { color: #b91c1c; font-weight: 700; }
      .badge-ok { color: #047857; font-weight: 700; }
      .footer { margin-top: 32px; display: flex; justify-content: space-between; font-size: 10.5px; color: #475569; border-top: 1px solid #cbd5e1; padding-top: 10px; }
      .print-toolbar { margin-bottom: 18px; padding: 10px 14px; background: #f1f5f9; border-radius: 10px; display: flex; justify-content: flex-end; gap: 8px; }
      .print-btn { background: #4f46e5; color: #fff; border: 0; padding: 8px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 12px; }
      @media print { body { padding: 0; } .no-print, .print-toolbar { display: none !important; } }
    </style>
  </head>
  <body>
    <div class="print-toolbar no-print">
      <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
    </div>
    <div class="header-seal">
      <h1>${escapeHtml(collegeName)}</h1>
      <h2>${escapeHtml(affiliation)}</h2>
      <p>${escapeHtml(subtitle)}</p>
    </div>
    <div class="doc-title">
      <h3>${escapeHtml(docData.title)}</h3>
      <span>Generated: ${escapeHtml(docData.generatedAt || '')}</span>
    </div>
    ${docData.contentHtml}
    <div class="footer">
      <div>Printed / Exported via College Management ERP · Powered by Sohail&apos;s Digital Solution</div>
      <div>Authorized Signatory / Department Stamp</div>
    </div>
    ${autoPrint ? `<script>window.onload=function(){setTimeout(function(){window.print();},150);}</script>` : ''}
  </body>
</html>`;

  const handleTriggerPrint = () => {
    setPrintNotice(null);
    let printed = false;

    // 1. Try direct window.print() using @media print CSS portal (#erp-print-portal)
    try {
      window.focus();
      window.print();
      printed = true;
    } catch {
      printed = false;
    }

    // 2. Also provide clear helpful hint if embedded preview iframe blocks native OS print dialog
    if (!printed) {
      setPrintNotice('Browser blocked direct dialog inside embedded iframe. Click "Download Print-Ready File" below and open it to print or Save as PDF.');
    } else {
      setPrintNotice('If your browser print/Save-to-PDF dialog did not appear inside this preview frame, click "Download Print-Ready File" to print or save as PDF directly.');
    }
  };

  const handleDownloadPrintableFile = () => {
    const html = buildStandaloneHtml(true);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = docData.title.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'ERP_Report';
    a.href = url;
    a.download = `${safeName}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setPrintNotice('Printable file downloaded! Open the downloaded file in your browser to print or Save as PDF.');
  };

  return (
    <div
      id="erp-print-portal"
      className="fixed inset-0 z-[90] bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      {/* Interactive Modal Toolbar (hidden during @media print) */}
      <div className="no-print w-full max-w-4xl bg-slate-900 text-white rounded-t-2xl px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 border border-slate-700 shadow-2xl">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
            <FileText size={17} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold truncate">{docData.title}</h3>
            <p className="text-[11px] text-slate-400 truncate">Official A4 Print &amp; Save-to-PDF Document Preview</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadPrintableFile}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download size={14} />
            <span>Download Print File</span>
          </button>

          <button
            type="button"
            onClick={handleTriggerPrint}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-indigo-600/30 transition-colors cursor-pointer"
          >
            <Printer size={14} />
            <span>Print / Save as PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setDocData(null)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Close Print Preview"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {printNotice && (
        <div className="no-print w-full max-w-4xl bg-amber-50 border-x border-amber-200 px-5 py-2.5 text-xs text-amber-950 font-medium flex items-center justify-between gap-3">
          <span>{printNotice}</span>
          <button
            type="button"
            onClick={() => setPrintNotice(null)}
            className="text-amber-700 hover:text-amber-950 font-bold shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Actual Printable A4 Document Sheet */}
      <div
        id="erp-print-sheet"
        className="w-full max-w-4xl bg-white text-slate-900 rounded-b-2xl shadow-2xl border border-slate-200 border-t-0 p-6 sm:p-10 max-h-[78vh] overflow-y-auto"
      >
        <div className="text-center border-b-2 border-slate-900 pb-4 mb-5">
          <h1 className="text-lg sm:text-xl font-extrabold tracking-wide uppercase text-slate-950">
            {collegeName}
          </h1>
          <h2 className="text-xs font-semibold text-slate-600 mt-1">{affiliation}</h2>
          <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2.5 mb-4">
          <h3 className="text-sm sm:text-base font-extrabold text-indigo-950 uppercase">{docData.title}</h3>
          <span className="text-[11px] text-slate-500">Generated: {docData.generatedAt}</span>
        </div>

        <div
          className="erp-print-content text-xs leading-relaxed"
          dangerouslySetInnerHTML={{ __html: docData.contentHtml }}
        />

        <div className="mt-8 pt-3 border-t border-slate-300 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>Printed / Exported via College Management ERP · Powered by Sohail&apos;s Digital Solution</span>
          <span className="font-semibold text-slate-700">Authorized Signatory / Department Stamp</span>
        </div>
      </div>
    </div>
  );
};
