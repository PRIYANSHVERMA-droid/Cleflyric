import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from '@/components/liquid-glass/glass-toast';

export const SPOTIFY_REDIRECT_URI = 'http://127.0.0.1:43821/callback';

interface CopyableUrlBoxProps {
  url: string;
  label?: string;
  compact?: boolean;
  className?: string;
}

export function CopyableUrlBox({
  url,
  label,
  compact = false,
  className = '',
}: CopyableUrlBoxProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopied(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 2000);
      toast.success('Copied to clipboard', { description: url });
    } else {
      toast.error('Could not copy automatically', {
        description: 'Select the URL text and press Ctrl+C / Cmd+C.',
      });
    }
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <div className="text-xs text-white/60">{label}</div>
      )}
      <div
        className={`flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-black/45 ${
          compact ? 'px-3 py-1.5' : 'px-3.5 py-2'
        }`}
      >
        <code
          className={`min-w-0 flex-1 overflow-x-auto whitespace-nowrap no-scrollbar font-mono text-white/90 select-text cursor-text ${
            compact ? 'text-[11px]' : 'text-xs'
          }`}
          onClick={(e) => {
            const selection = window.getSelection();
            if (!selection) return;
            const range = document.createRange();
            range.selectNodeContents(e.currentTarget);
            selection.removeAllRanges();
            selection.addRange(range);
          }}
        >
          {url}
        </code>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={`Copy ${label || 'URL'}`}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border font-medium transition-colors ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          } ${
            copied
              ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
              : 'border-white/15 bg-white/[0.08] text-white/85 hover:bg-white/[0.14] hover:text-white'
          }`}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
    </div>
  );
}
