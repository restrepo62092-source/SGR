import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Download,
  FileCode2,
  FileText,
  Info,
  Printer,
  X,
} from 'lucide-react';
import {
  MANUAL_META,
  MANUAL_SECTIONS,
  MANUAL_SSEC_HEADER_LINE,
  downloadManualHtml,
  downloadManualMarkdown,
  printManualPdf,
} from '../lib/userManual';

interface ManualModalProps {
  open: boolean;
  onClose: () => void;
}

export const ManualModal: React.FC<ManualModalProps> = ({ open, onClose }) => {
  const [activeId, setActiveId] = useState<string>(MANUAL_SECTIONS[0].id);

  if (!open) return null;

  const activeSection = MANUAL_SECTIONS.find((s) => s.id === activeId) ?? MANUAL_SECTIONS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-5 py-4 text-white dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-800">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 id="manual-modal-title" className="text-sm font-bold tracking-tight sm:text-base">
                {MANUAL_META.title}
              </h2>
              <p className="text-[11px] text-slate-300">
                Versión {MANUAL_META.version} · Corte normativo local: {MANUAL_META.normativeCutoff}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={printManualPdf}
              className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100"
            >
              <Printer className="h-3.5 w-3.5" /> PDF / Imprimir
            </button>
            <button
              type="button"
              onClick={downloadManualHtml}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <FileCode2 className="h-3.5 w-3.5" /> HTML
            </button>
            <button
              type="button"
              onClick={downloadManualMarkdown}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
            >
              <FileText className="h-3.5 w-3.5" /> Markdown
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar manual"
              className="ml-1 rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Index sidebar */}
          <aside className="shrink-0 overflow-x-auto border-b border-slate-200 bg-slate-50 p-3 md:w-72 md:overflow-y-auto md:border-r md:border-b-0 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="mb-2 hidden px-2 text-[10px] font-bold tracking-wider text-slate-500 uppercase md:block dark:text-slate-400">
              Contenido del manual
            </div>
            <nav className="flex gap-1.5 md:flex-col">
              {MANUAL_SECTIONS.map((s) => {
                const isActive = s.id === activeSection.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveId(s.id)}
                    className={`flex shrink-0 items-start gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors md:w-full ${
                      isActive
                        ? 'bg-blue-900 font-semibold text-white dark:bg-blue-800'
                        : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-[10px] font-bold ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {s.number}
                    </span>
                    <span className="leading-snug">{s.title}</span>
                  </button>
                );
              })}
            </nav>

            <div className="mt-4 hidden rounded-lg border border-slate-200 bg-white p-3 text-[11px] text-slate-600 md:block dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <Download className="h-3.5 w-3.5 text-blue-900 dark:text-blue-400" />
                Descarga completa
              </div>
              Todos los botones superiores exportan el manual completo con las 8 secciones, portada institucional, índice y tabla de 22 columnas.
            </div>
          </aside>

          {/* Active section content */}
          <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">
            <div className="mb-4 flex items-center gap-2.5 border-b border-slate-200 pb-3 dark:border-slate-800">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-900 text-xs font-bold text-white">
                {activeSection.number}
              </span>
              <h3 className="text-base font-bold text-slate-900 sm:text-lg dark:text-white">
                {activeSection.title}
              </h3>
            </div>

            <p className="mb-4 text-sm font-medium leading-relaxed text-slate-800 dark:text-slate-200">
              {activeSection.summary}
            </p>

            {activeSection.paragraphs?.map((p, idx) => (
              <p
                key={idx}
                className="mb-3 text-xs leading-relaxed text-slate-600 sm:text-[13px] dark:text-slate-300"
              >
                {p}
              </p>
            ))}

            {activeSection.callout && (
              <div
                className={`my-4 flex items-start gap-2.5 rounded-lg border-l-4 p-3.5 text-xs leading-relaxed ${
                  activeSection.callout.kind === 'warn'
                    ? 'border-amber-600 bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200'
                    : 'border-blue-900 bg-blue-50 text-blue-950 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-200'
                }`}
              >
                {activeSection.callout.kind === 'warn' ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                ) : (
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-900 dark:text-blue-400" />
                )}
                <div>
                  <strong className="font-semibold">{activeSection.callout.title}: </strong>
                  {activeSection.callout.body}
                </div>
              </div>
            )}

            {activeSection.table && (
              <div className="my-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white dark:bg-slate-800">
                      {activeSection.table.headers.map((h) => (
                        <th key={h} className="px-3 py-2 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {activeSection.table.rows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-slate-900 dark:even:bg-slate-950/50"
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`px-3 py-2 align-top leading-relaxed ${
                              cIdx === 0
                                ? 'font-semibold text-slate-900 dark:text-white'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeSection.secondaryTable && (
              <div className="mt-5">
                {activeSection.secondaryHeading && (
                  <h4 className="mb-2 text-xs font-bold tracking-wide text-blue-900 uppercase dark:text-blue-400">
                    {activeSection.secondaryHeading}
                  </h4>
                )}
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-slate-900 text-white dark:bg-slate-800">
                        {activeSection.secondaryTable.headers.map((h) => (
                          <th key={h} className="px-3 py-2 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {activeSection.secondaryTable.rows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-slate-900 dark:even:bg-slate-950/50"
                        >
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-3 py-2 align-top leading-relaxed ${
                                cIdx === 0
                                  ? 'font-semibold text-slate-900 dark:text-white'
                                  : 'text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeSection.bullets && (
              <ul className="mt-4 list-disc space-y-2 pl-5 text-xs leading-relaxed text-slate-700 sm:text-[13px] dark:text-slate-300">
                {activeSection.bullets.map((b, idx) => (
                  <li key={idx}>{b}</li>
                ))}
              </ul>
            )}

            {activeSection.id === 'csv-xlsx' && (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="mb-1 text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  Orden fijo de las 22 columnas
                </div>
                <code className="block break-words font-mono text-[11px] text-slate-800 dark:text-slate-200">
                  {MANUAL_SSEC_HEADER_LINE}
                </code>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
