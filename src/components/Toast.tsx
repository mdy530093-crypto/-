import {CheckCircle2, AlertCircle, Info, X} from 'lucide-react';
import type {ToastMessage} from '../types';

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastStack({toasts, onDismiss}: ToastProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-16 right-4 left-4 sm:left-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none no-print"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const toneClasses =
          t.tone === 'success'
            ? 'bg-emerald-700 text-white border-emerald-600'
            : t.tone === 'error'
              ? 'bg-red-700 text-white border-red-600'
              : 'bg-slate-900 text-white border-slate-800 dark:bg-slate-800';
        const Icon =
          t.tone === 'success' ? CheckCircle2 : t.tone === 'error' ? AlertCircle : Info;

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg animate-modal-pop ${toneClasses}`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="text-sm font-medium flex-1">{t.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="বন্ধ করুন"
              className="p-1 rounded-lg hover:bg-white/15"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
