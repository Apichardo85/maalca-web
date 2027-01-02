'use client';

import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { buttonClasses } from '@/components/ds/Button';

export function QrCopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => language === 'es' ? es : en;

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={copy}
      className={buttonClasses('secondary', 'md', 'w-full')}
    >
      {copied ? getText('✓ Link copiado', '✓ Link copied') : getText('Copiar link', 'Copy link')}
    </button>
  );
}
