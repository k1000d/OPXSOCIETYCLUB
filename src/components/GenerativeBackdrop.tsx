import { useEffect, useRef } from 'react';

export type ArtworkMode = 'wave' | 'ascii' | 'raster' | 'off';

interface GenerativeBackdropProps {
  enabled: boolean;
  mode?: ArtworkMode;
  accentColor: string;
  interactive?: boolean;
}

interface PulseNode {
  x: number;
  y: number;
  born: number;
}

export function GenerativeBackdrop({
  enabled,
  mode = 'wave',
  accentColor,
  interactive = false,
}: GenerativeBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pulsesRef = useRef<PulseNode[]>([]);

  useEffect(() => {
    if (!enabled || mode === 'off') return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    let pointerX = 0.5;
    let pointerY = 0.5;
    const startSec = performance.now() * 0.001;
    const getNowSec = () => performance.now() * 0.001;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerX = e.clientX / Math.max(width, 1);
      pointerY = e.clientY / Math.max(height, 1);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!interactive) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest('a, button, input, select, textarea')) return;
      pulsesRef.current.push({ x: e.clientX, y: e.clientY, born: getNowSec() });
      if (pulsesRef.current.length > 8) pulsesRef.current.shift();
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    const asciiRamp = ' .:-=+*#%@';

    const render = () => {
      const nowSec = getNowSec();
      const t = nowSec - startSec;
      pulsesRef.current = pulsesRef.current.filter((p) => {
        const age = nowSec - p.born;
        return age >= 0 && age <= 6;
      });

      ctx.clearRect(0, 0, width, height);

      if (mode === 'ascii') {
        const cellW = 16;
        const cellH = 22;
        const cols = Math.ceil(width / cellW);
        const rows = Math.ceil(height / cellH);
        ctx.font = '12px "IBM Plex Mono", monospace';
        ctx.textBaseline = 'top';

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const nx = c / Math.max(cols, 1);
            const ny = r / Math.max(rows, 1);
            const dx = nx - pointerX;
            const dy = ny - pointerY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            let v =
              Math.sin(nx * 10 + t * 0.9) * Math.cos(ny * 8 - t * 0.7) +
              Math.sin(dist * 24 - t * 2.4) * 0.65;

            for (const p of pulsesRef.current) {
              const px = p.x / Math.max(width, 1);
              const py = p.y / Math.max(height, 1);
              const pd = Math.hypot(nx - px, ny - py);
              const age = Math.max(0, nowSec - p.born);
              v += Math.sin(pd * 32 - age * 5) * Math.exp(-age * 0.9) * 0.9;
            }

            const norm = Math.max(0, Math.min(0.999, (v + 1.6) / 3.2));
            const ch = asciiRamp[Math.floor(norm * asciiRamp.length)];
            if (ch !== ' ') {
              const alpha = interactive ? 0.08 + norm * 0.28 : 0.04 + norm * 0.08;
              ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
              ctx.fillText(ch, c * cellW, r * cellH);
            }
          }
        }
      } else if (mode === 'raster') {
        const step = 48;
        ctx.strokeStyle = interactive ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.035)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x < width; x += step) {
          ctx.moveTo(x + 0.5, 0);
          ctx.lineTo(x + 0.5, height);
        }
        for (let y = 0; y < height; y += step) {
          ctx.moveTo(0, y + 0.5);
          ctx.lineTo(width, y + 0.5);
        }
        ctx.stroke();

        // Crosshair tracking pointer
        const px = Math.floor(pointerX * width) + 0.5;
        const py = Math.floor(pointerY * height) + 0.5;
        ctx.strokeStyle = interactive ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.07)';
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
        ctx.stroke();

        // Drifting scanline pulses
        for (let i = 0; i < 6; i++) {
          const sy = (t * 42 + i * (height / 6)) % Math.max(height, 1);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(0, sy, width, 1);
        }

        // Click-spawned concentric vector rings
        for (const p of pulsesRef.current) {
          const age = nowSec - p.born;
          if (age <= 0 || age > 6) continue;
          const r = age * 90;
          if (r <= 0) continue;
          const alpha = Math.max(0, 0.35 - age * 0.055);
          ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        // Default: monochrome wave interference + radial standing wave rings
        const cols = Math.max(10, Math.floor(width / 72));
        const rows = Math.max(6, Math.floor(height / 72));
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 1; i < cols; i++) {
          const x = Math.floor((i * width) / cols) + 0.5;
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
        }
        for (let j = 1; j < rows; j++) {
          const y = Math.floor((j * height) / rows) + 0.5;
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
        }
        ctx.stroke();

        const lines = interactive ? 11 : 5;
        for (let l = 0; l < lines; l++) {
          ctx.beginPath();
          const baseY = height * (0.12 + (l / lines) * 0.78);
          const amp = (interactive ? 24 : 14) + l * 4 + pointerY * 26;
          const freq = 0.0035 + l * 0.001 + pointerX * 0.0035;
          const alpha = l === Math.floor(lines / 2)
            ? interactive ? 0.38 : 0.14
            : interactive ? 0.14 : 0.05;
          ctx.strokeStyle = l === Math.floor(lines / 2) && accentColor !== '#FFFFFF'
            ? accentColor
            : `rgba(255, 255, 255, ${alpha})`;
          ctx.lineWidth = l === Math.floor(lines / 2) ? 1.25 : 0.85;

          for (let x = 0; x <= width; x += 20) {
            let y =
              baseY +
              Math.sin(x * freq + t * (0.65 + l * 0.11)) *
                amp *
                Math.cos(t * 0.28 + x * 0.0016);
            for (const p of pulsesRef.current) {
              const d = Math.hypot(x - p.x, baseY - p.y);
              const age = Math.max(0, nowSec - p.born);
              y += Math.sin(d * 0.04 - age * 4.5) * Math.exp(-age * 0.7) * 28;
            }
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }

        // Subtle pulse rings from user clicks
        for (const p of pulsesRef.current) {
          const age = nowSec - p.born;
          if (age <= 0 || age > 6) continue;
          const r = age * 70;
          if (r <= 0) continue;
          ctx.strokeStyle = `rgba(255,255,255,${Math.max(0, 0.3 - age * 0.05).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [enabled, mode, accentColor, interactive]);

  if (!enabled || mode === 'off') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
