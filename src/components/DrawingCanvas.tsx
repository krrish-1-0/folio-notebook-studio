import React, { useCallback, useEffect, useRef } from 'react';
import { DrawTool, Point, Stroke } from '../types';

interface Props {
  strokes: Stroke[];
  tool: DrawTool;
  color: string;
  brushSize: number;
  onChange: (next: Stroke[]) => void;
  onInteract?: () => void;
  canvasRef?: React.RefObject<HTMLCanvasElement>;
}

const SHAPE_TOOLS: DrawTool[] = ['line', 'rect', 'circle', 'arrow'];

export const DrawingCanvas: React.FC<Props> = ({
  strokes,
  tool,
  color,
  brushSize,
  onChange,
  onInteract,
  canvasRef
}) => {
  const internalRef = useRef<HTMLCanvasElement>(null);
  const ref = canvasRef || internalRef;
  const drawingRef = useRef(false);
  const liveStrokeRef = useRef<Stroke | null>(null);
  const strokesRef = useRef<Stroke[]>(strokes);
  strokesRef.current = strokes;

  const drawAll = useCallback(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = parent.clientWidth || 1;
    const h = parent.clientHeight || 1;
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const list = liveStrokeRef.current ? [...strokesRef.current, liveStrokeRef.current] : strokesRef.current;
    for (const st of list) {
      if (!st.points || st.points.length < 2) continue;
      ctx.save();
      ctx.beginPath();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.size;
      ctx.globalAlpha = st.alpha ?? 1;

      const p0 = st.points[0];
      const p1 = st.points[st.points.length - 1];
      const x0 = p0.x * w;
      const y0 = p0.y * h;
      const x1 = p1.x * w;
      const y1 = p1.y * h;

      if (st.shape === 'line') {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
      } else if (st.shape === 'rect') {
        ctx.rect(x0, y0, x1 - x0, y1 - y0);
      } else if (st.shape === 'circle') {
        ctx.ellipse(
          (x0 + x1) / 2,
          (y0 + y1) / 2,
          Math.max(1, Math.abs(x1 - x0) / 2),
          Math.max(1, Math.abs(y1 - y0) / 2),
          0,
          0,
          Math.PI * 2
        );
      } else if (st.shape === 'arrow') {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        const angle = Math.atan2(y1 - y0, x1 - x0);
        const head = Math.max(10, st.size * 3.8);
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - head * Math.cos(angle - Math.PI / 6), y1 - head * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - head * Math.cos(angle + Math.PI / 6), y1 - head * Math.sin(angle + Math.PI / 6));
      } else {
        ctx.moveTo(x0, y0);
        for (let i = 1; i < st.points.length; i++) {
          ctx.lineTo(st.points[i].x * w, st.points[i].y * h);
        }
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [ref]);

  useEffect(() => {
    drawAll();
  }, [strokes, drawAll]);

  useEffect(() => {
    const canvas = ref.current;
    const parent = canvas?.parentElement;
    if (!parent) return;
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => drawAll());
      ro.observe(parent);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', drawAll);
    return () => window.removeEventListener('resize', drawAll);
  }, [drawAll, ref]);

  const getPt = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / (r.height || 1)))
    };
  };

  const eraseAt = (pt: Point) => {
    const next = strokesRef.current.filter((st) => !st.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 0.04));
    if (next.length !== strokesRef.current.length) {
      strokesRef.current = next;
      onChange(next);
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'type') return;
    onInteract?.();
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPt(e);

    if (tool === 'eraser') {
      eraseAt(pt);
      return;
    }

    const isShape = SHAPE_TOOLS.includes(tool);
    liveStrokeRef.current = {
      id: 'st_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
      shape: isShape ? (tool as Stroke['shape']) : 'freehand',
      color: tool === 'highlighter' ? '#e8c547' : color,
      size: tool === 'highlighter' ? Math.max(12, brushSize * 4.5) : brushSize,
      alpha: tool === 'highlighter' ? 0.34 : 0.94,
      points: isShape ? [pt, pt] : [pt]
    };
    drawAll();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const pt = getPt(e);
    if (tool === 'eraser') {
      eraseAt(pt);
      return;
    }
    if (!liveStrokeRef.current) return;
    if (liveStrokeRef.current.shape !== 'freehand') {
      liveStrokeRef.current.points = [liveStrokeRef.current.points[0], pt];
    } else {
      liveStrokeRef.current.points.push(pt);
    }
    drawAll();
  };

  const onPointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (liveStrokeRef.current) {
      const committed = [...strokesRef.current, liveStrokeRef.current];
      liveStrokeRef.current = null;
      onChange(committed);
    }
  };

  return (
    <canvas
      ref={ref}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className={`ink-canvas absolute inset-0 w-full h-full z-20 ${
        tool === 'type' ? 'pointer-events-none' : 'pointer-events-auto cursor-crosshair'
      }`}
    />
  );
};
