import React, { useState } from 'react';
import { Check, Copy, Eye, EyeOff } from 'lucide-react';
import { useNotification } from '../../context/NotificationContext';
import { CopyButton } from './CopyButton';

export function stripPemBoundaries(value: string): string {
  return value
    .split(/\r?\n/)
    .filter((line) => !line.startsWith('-----BEGIN ') && !line.startsWith('-----END '))
    .join('\n')
    .trim();
}

export function maskSecretValue(value: string, keepHead = 9, keepTail = 4): string {
  const cleaned = value.trim();
  if (!cleaned) return '';
  if (cleaned.length <= keepHead + keepTail) {
    return '••••••••••••••••';
  }
  return `${cleaned.slice(0, keepHead)}••••••••${cleaned.slice(-keepTail)}`;
}

interface SecretInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  value: string;
  onValueChange: (next: string) => void;
  defaultVisible?: boolean;
  copiedMessage?: string;
}

export const SecretInput: React.FC<SecretInputProps> = ({
  value,
  onValueChange,
  defaultVisible = false,
  copiedMessage = 'Copied to clipboard',
  className = '',
  ...props
}) => {
  const [visible, setVisible] = useState(defaultVisible);
  const [copied, setCopied] = useState(false);
  const { showToast } = useNotification();

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      showToast(copiedMessage, 'success', 2000);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Clipboard copy failed. Please copy manually.', 'error');
    }
  };

  return (
    <div className="relative flex items-center">
      <input
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        className={`w-full pl-3.5 pr-20 py-2 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 font-mono text-xs text-base-900 dark:text-base-100 focus:border-descript-500 focus:ring-2 focus:ring-descript-500/20 outline-none transition-colors ${className}`}
        {...props}
      />
      <div className="absolute right-1.5 flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide secret' : 'Reveal secret'}
          aria-pressed={visible}
          title={visible ? 'Hide secret' : 'Reveal secret'}
          className="p-1.5 rounded-md text-base-500 hover:text-base-800 dark:text-base-400 dark:hover:text-base-100 hover:bg-base-100 dark:hover:bg-base-800 transition-colors"
        >
          {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          disabled={!value}
          onClick={() => void handleCopy()}
          aria-label="Copy secret"
          title="Copy secret"
          className="p-1.5 rounded-md text-base-500 hover:text-base-800 dark:text-base-400 dark:hover:text-base-100 hover:bg-base-100 dark:hover:bg-base-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-identity-600 dark:text-identity-400" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </div>
  );
};

interface SecretRevealRowProps {
  value: string;
  maskedValue?: string;
  copyLabel?: string;
  copiedMessage?: string;
  defaultVisible?: boolean;
  multiline?: boolean;
  codeClassName?: string;
}

export const SecretRevealRow: React.FC<SecretRevealRowProps> = ({
  value,
  maskedValue,
  copyLabel = 'Copy',
  copiedMessage = 'Copied to clipboard',
  defaultVisible = false,
  multiline = false,
  codeClassName = '',
}) => {
  const [visible, setVisible] = useState(defaultVisible);
  const displayed = visible ? value : maskedValue ?? maskSecretValue(value);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {multiline ? (
        <pre
          className={`flex-1 min-w-0 font-mono text-xs break-all whitespace-pre-wrap ${codeClassName}`}
        >
          {displayed}
        </pre>
      ) : (
        <code
          className={`min-w-0 font-mono text-[11px] rounded bg-base-100 dark:bg-base-800 px-2 py-0.5 text-base-800 dark:text-base-100 break-all ${codeClassName}`}
        >
          {displayed}
        </code>
      )}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide value' : 'Reveal value'}
          aria-pressed={visible}
          title={visible ? 'Hide value' : 'Reveal value'}
          className="inline-flex items-center gap-1 rounded-md font-medium border border-base-200 dark:border-base-700 bg-white dark:bg-base-800 text-base-700 dark:text-base-200 hover:bg-base-50 dark:hover:bg-base-700 px-2 py-1 text-[11px] transition-colors"
        >
          {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
        <CopyButton text={value} label={copyLabel} copiedMessage={copiedMessage} />
      </div>
    </div>
  );
};
