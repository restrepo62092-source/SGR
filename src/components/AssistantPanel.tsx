import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  Send,
  X,
  AlertTriangle,
  BookOpen,
  FileWarning,
  ShieldAlert,
  Loader2,
  Sparkles,
} from 'lucide-react';
import type { ChatMessage, RagCitation } from '../shared/types';
import { askNormativeAssistant } from '../lib/api';

interface AssistantPanelProps {
  open: boolean;
  onClose: () => void;
  projectSnapshot: Record<string, unknown> | null;
  projectLabel?: string;
  strictMode?: boolean;
  seedPrompt?: string;
  onConsumeSeedPrompt?: () => void;
}

const SUGGESTED_QUESTIONS = [
  '¿Cuáles son las condiciones de la prórroga de 6 meses antes de liberar recursos SGR?',
  '¿Cuál es la base legal para el tope del 50% en anticipos y adiciones?',
  '¿Cómo opera el bloqueo por concepto desfavorable de interventoría?',
  '¿Qué exige el corte mensual de los 15 primeros días en SSEC/GESPROY?',
];

export const AssistantPanel: React.FC<AssistantPanelProps> = ({
  open,
  onClose,
  projectSnapshot,
  projectLabel,
  strictMode = false,
  seedPrompt,
  onConsumeSeedPrompt,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      timestamp: new Date().toISOString(),
      content:
        'Soy el asistente normativo de SGR-Control Pro. Respondo con base en el corpus documental local indexado (corte normativo 2025-07-15) y el snapshot del proyecto seleccionado. Este módulo no mantiene sincronización en vivo con el Diario Oficial ni con SUIN-Juriscol; verifique siempre la vigencia posterior de normas en fuentes oficiales.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  useEffect(() => {
    if (open && seedPrompt) {
      setInput(seedPrompt);
      onConsumeSeedPrompt?.();
    }
  }, [open, seedPrompt, onConsumeSeedPrompt]);

  if (!open) return null;

  const handleSend = async (rawQuestion?: string) => {
    const question = (rawQuestion ?? input).trim();
    if (!question || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: question,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const result = await askNormativeAssistant({
        question,
        projectSnapshot,
        strictMode,
      });

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: result.answer,
        timestamp: new Date().toISOString(),
        citations: result.citations,
        retrievalMode: result.retrievalMode,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No fue posible consultar el asistente normativo.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content: message,
          timestamp: new Date().toISOString(),
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <aside
        className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        aria-label="Asistente Normativo RAG"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-3 text-white dark:border-slate-700 dark:bg-slate-950">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-800">
              <Bot className="h-4 w-4 text-blue-100" />
            </div>
            <div>
              <h2 className="text-sm font-semibold leading-tight">
                Asistente Normativo RAG Local
              </h2>
              <p className="text-[11px] text-slate-300">
                Corte corpus: 2025-07-15 · Sin Diario Oficial en vivo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
            aria-label="Cerrar asistente"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Context Bar */}
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-[11px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="leading-snug">
              Recuperación sobre PDFs locales y{' '}
              <span className="font-mono">docs/reglas_sgr.md</span>.{' '}
              <strong>Sin sincronización en vivo</strong> con Diario Oficial ni
              SUIN-Juriscol.
              {projectLabel ? (
                <span className="block text-slate-700 dark:text-slate-300">
                  Contexto activo: <strong>{projectLabel}</strong>
                </span>
              ) : null}
            </p>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50 p-4 dark:bg-slate-900/60">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                  msg.role === 'user'
                    ? 'bg-blue-900 text-white dark:bg-blue-800'
                    : msg.isError
                      ? 'border border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200'
                      : 'border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.content}</p>

                {msg.retrievalMode && (
                  <div className="mt-2 flex items-center gap-1.5 border-t border-slate-200/70 pt-2 text-[10px] font-medium text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    <Sparkles className="h-3 w-3" />
                    <span>
                      Modo:{' '}
                      {msg.retrievalMode === 'HYBRID_EMBEDDING'
                        ? 'Híbrido (Embeddings + Léxico)'
                        : 'Búsqueda léxica local (sin embeddings)'}
                    </span>
                  </div>
                )}
              </div>

              {msg.citations && msg.citations.length > 0 && (
                <div className="mt-2 w-[92%] space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <BookOpen className="h-3.5 w-3.5" />
                    Citas verificadas del corpus ({msg.citations.length})
                  </div>
                  {msg.citations.map((cit: RagCitation) => (
                    <div
                      key={cit.chunk_id}
                      className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs shadow-sm dark:border-slate-700 dark:bg-slate-800"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {cit.doc}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {cit.article}
                          {cit.page ? ` · pág. ${cit.page}` : ''}
                        </span>
                      </div>

                      {(cit.pending_2025 || cit.is_draft_warning) && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {cit.pending_2025 && (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
                              <ShieldAlert className="h-3 w-3" />
                              PENDIENTE VERIFICACIÓN 2025
                            </span>
                          )}
                          {cit.is_draft_warning && (
                            <span className="inline-flex items-center gap-1 rounded border border-orange-300 bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-800 dark:border-orange-700 dark:bg-orange-950/60 dark:text-orange-200">
                              <FileWarning className="h-3 w-3" />
                              BORRADOR (MGA julio 2015)
                            </span>
                          )}
                        </div>
                      )}

                      <blockquote className="mt-1.5 border-l-2 border-blue-800/40 pl-2 text-[11px] italic text-slate-600 dark:border-blue-400/50 dark:text-slate-300">
                        “{cit.verbatim_quote}”
                      </blockquote>
                      <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                        <span>
                          Versión {cit.version} · Corte {cit.cutoff_date}
                        </span>
                        <span>Relevancia: {(cit.score * 100).toFixed(0)}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-blue-800 dark:text-blue-400" />
              Consultando fragmentos indexados y redactando respuesta…
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Suggestions */}
        {messages.length <= 2 && (
          <div className="border-t border-slate-200 bg-white px-4 py-2.5 dark:border-slate-700 dark:bg-slate-900">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Consultas frecuentes
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  disabled={loading}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-left text-[11px] text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-700 dark:hover:bg-blue-950/50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="border-t border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="flex items-end gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              rows={2}
              placeholder="Ej.: ¿Cómo se calcula el tope de adiciones en SMMLV?"
              className="flex-1 resize-none rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-800/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 text-sm font-medium text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Consultar</span>
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
};
