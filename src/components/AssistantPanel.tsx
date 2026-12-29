import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { BookOpen, Send, X } from 'lucide-react';
import { ChatMessage, Project, Role } from '../shared/types';
import { askAssistant } from '../lib/api';

interface AssistantPanelProps {
  open: boolean;
  onClose: () => void;
  role: Role;
  project?: Project;
}

const QUICK_PROMPTS = [
  '¿Cuándo aplica la liberación automática de 6 meses?',
  '¿Cómo se clasifica TCPI = 1.02 en SGR-Control Pro?',
  '¿Por qué EVM se calcula solo sobre ac_devengado_obra?',
  '¿Qué artículos del Acuerdo Único CR están pendientes de verificación 2025?',
  '¿Por qué el Manual MGA 2015 es borrador no definitivo?',
];

function renderSafeInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px] text-slate-800 dark:bg-slate-700 dark:text-slate-100"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function SafeMessageBody({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-xs leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-800 dark:bg-blue-400" />
              <span>{renderSafeInline(line.slice(2))}</span>
            </div>
          );
        }
        if (line.startsWith('### ') || line.startsWith('## ')) {
          return (
            <p key={idx} className="pt-1 font-semibold text-slate-900 dark:text-slate-100">
              {renderSafeInline(line.replace(/^#{2,3}\s+/, ''))}
            </p>
          );
        }
        return <p key={idx}>{renderSafeInline(line)}</p>;
      })}
    </div>
  );
}

export default function AssistantPanel({ open, onClose, role, project }: AssistantPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      timestamp: new Date().toISOString(),
      content:
        'Consultorio normativo fundamentado exclusivamente en `/docs/reglas_sgr.md` (v2.0, corte 2026-12-28). Recuerde que los artículos del Acuerdo Único CR (4.2.3, 4.2.4, 4.4.3) llevan etiqueta **[PENDIENTE VERIFICACIÓN 2025]**, el Manual MGA 2015 es un borrador preliminar y PMBOK 6.ª ed. Sec. 7.4.2.2 es referencia técnica no legal.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  if (!open) return null;

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: question,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg]
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await askAssistant(role, {
        question,
        projectId: project?.id,
        history: nextHistory,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.answer,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      const msg =
        status === 503
          ? 'El Asistente Normativo no está disponible en este momento porque la clave del servidor no está configurada. Las reglas EVM y de cumplimiento continúan operando localmente.'
          : err instanceof Error
            ? err.message
            : 'No fue posible consultar el asistente normativo.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content: msg,
          timestamp: new Date().toISOString(),
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await sendQuestion(input);
  };

  return (
    <aside
      aria-label="Asistente Normativo"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-blue-900 dark:text-blue-400" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Asistente Normativo (RAG)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {project ? `Contexto: BPIN ${project.codigo_bpin}` : 'Contexto general del portafolio'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar asistente"
          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="border-b border-slate-100 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/60">
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Consultas rápidas
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => sendQuestion(q)}
              className="rounded border border-slate-200 bg-white px-2 py-1 text-left text-[11px] text-slate-700 transition hover:border-blue-300 hover:text-blue-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-blue-600"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-lg border px-3 py-2.5 ${
              m.role === 'user'
                ? 'ml-8 border-blue-200 bg-blue-50 text-slate-900 dark:border-blue-900 dark:bg-blue-950/50 dark:text-slate-100'
                : m.isError
                  ? 'mr-6 border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                  : 'mr-6 border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-200'
            }`}
          >
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {m.role === 'user' ? 'Consulta' : 'SGR-Control Pro · Base Normativa'}
            </div>
            <SafeMessageBody content={m.content} />
          </div>
        ))}
        {loading && (
          <div className="mr-6 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-400">
            Consultando reglas normativas...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-200 p-3 dark:border-slate-800"
      >
        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendQuestion(input);
              }
            }}
            placeholder="Escriba su consulta sobre plazos, EVM o normativa SGR..."
            className="flex-1 resize-none rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue-900 text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-700 dark:hover:bg-blue-600"
            aria-label="Enviar consulta"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </aside>
  );
}
