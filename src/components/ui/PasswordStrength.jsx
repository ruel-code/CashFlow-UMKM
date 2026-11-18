import React, { useMemo } from 'react';
import { Check, X } from 'lucide-react';

export function PasswordStrength({ password = '' }) {
  const analysis = useMemo(() => {
    const hasMinLength = password.length >= 8;
    const hasLetter = /[a-zA-Z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSpecial = /[^a-zA-Z0-9]/.test(password);

    let score = 0;
    if (password.length > 0) score += 1;
    if (hasMinLength) score += 1;
    if (hasLetter && hasNumber) score += 1;
    if (hasSpecial) score += 1;

    let label = 'Sangat Lemah';
    let colorClass = 'bg-red-500';

    if (score === 2) {
      label = 'Cukup';
      colorClass = 'bg-amber-500';
    } else if (score === 3) {
      label = 'Kuat';
      colorClass = 'bg-blue-500';
    } else if (score >= 4) {
      label = 'Sangat Kuat';
      colorClass = 'bg-emerald-500';
    }

    return {
      score,
      label,
      colorClass,
      checks: [
        { label: 'Minimal 8 karakter', valid: hasMinLength },
        { label: 'Kombinasi huruf & angka', valid: hasLetter && hasNumber },
        { label: 'Simbol khusus (opsional)', valid: hasSpecial },
      ],
    };
  }, [password]);

  if (!password) return null;

  return (
    <div className="mt-2 space-y-2">
      {/* Strength Bar */}
      <div className="flex items-center gap-1.5">
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
              step <= analysis.score ? analysis.colorClass : 'bg-slate-200'
            }`}
          />
        ))}
        <span className="text-[11px] font-medium text-slate-500 min-w-16 text-right">
          {analysis.label}
        </span>
      </div>

      {/* Checklist Rules */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1">
        {analysis.checks.map((rule, idx) => (
          <div
            key={idx}
            className={`flex items-center gap-1 text-[11px] transition-colors ${
              rule.valid ? 'text-emerald-700 font-medium' : 'text-slate-400'
            }`}
          >
            {rule.valid ? (
              <Check className="w-3 h-3 text-emerald-600 shrink-0" />
            ) : (
              <X className="w-3 h-3 text-slate-300 shrink-0" />
            )}
            <span>{rule.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
