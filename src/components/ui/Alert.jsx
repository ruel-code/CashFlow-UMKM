import React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

export function Alert({
  type = 'info',
  title,
  message,
  children,
  onClose,
  className = '',
}) {
  const types = {
    info: {
      container: 'bg-blue-50 border-blue-200 text-blue-900',
      icon: Info,
      iconColor: 'text-blue-600',
    },
    success: {
      container: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      icon: CheckCircle2,
      iconColor: 'text-emerald-600',
    },
    warning: {
      container: 'bg-amber-50 border-amber-200 text-amber-900',
      icon: AlertTriangle,
      iconColor: 'text-amber-600',
    },
    error: {
      container: 'bg-red-50 border-red-200 text-red-900',
      icon: AlertCircle,
      iconColor: 'text-red-600',
    },
  };

  const current = types[type] || types.info;
  const IconComponent = current.icon;

  return (
    <div
      className={`relative flex items-start gap-3 p-3.5 rounded-xl border ${current.container} text-sm ${className}`}
      role="alert"
    >
      <IconComponent className={`w-5 h-5 shrink-0 mt-0.5 ${current.iconColor}`} />
      <div className="flex-1 pr-4">
        {title && <h4 className="font-semibold text-xs tracking-wide uppercase mb-0.5">{title}</h4>}
        <div className="text-xs leading-relaxed opacity-90">{message || children}</div>
      </div>
      {onClose && (
        <button
          onClick={onClose}
          type="button"
          className="absolute top-3 right-3 text-slate-400 hover:text-slate-600 p-0.5 rounded-lg"
          aria-label="Tutup"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
