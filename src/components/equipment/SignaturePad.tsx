'use client';

import { useEffect, useRef, useState } from 'react';

interface Props {
  /** Avisa si hay trazo; la imagen se pide con el ref al guardar. */
  onChange: (hasInk: boolean) => void;
  padRef: React.MutableRefObject<{ toBlob: () => Promise<Blob | null>; clear: () => void } | null>;
  clearLabel: string;
}

// Firma con el dedo o el mouse sobre un lienzo. Se guarda como PNG (imagen), nunca como HTML.
export function SignaturePad({ onChange, padRef, clearLabel }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [ink, setInk] = useState(false);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#111827';
    padRef.current = {
      toBlob: () => new Promise((resolve) => c.toBlob((b) => resolve(b), 'image/png')),
      clear: () => {
        ctx.clearRect(0, 0, c.width, c.height);
        setInk(false);
        onChange(false);
      },
    };
  }, [onChange, padRef]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  return (
    <div>
      <canvas
        ref={canvas}
        className="h-36 w-full touch-none rounded-lg border border-dashed border-gray-400 bg-white"
        onPointerDown={(e) => {
          drawing.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          const ctx = e.currentTarget.getContext('2d');
          const p = point(e);
          ctx?.beginPath();
          ctx?.moveTo(p.x, p.y);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = e.currentTarget.getContext('2d');
          const p = point(e);
          ctx?.lineTo(p.x, p.y);
          ctx?.stroke();
          if (!ink) {
            setInk(true);
            onChange(true);
          }
        }}
        onPointerUp={() => {
          drawing.current = false;
        }}
      />
      <button type="button" className="mt-1 text-xs font-semibold text-gray-500 underline dark:text-neutral-400" onClick={() => padRef.current?.clear()}>
        {clearLabel}
      </button>
    </div>
  );
}
