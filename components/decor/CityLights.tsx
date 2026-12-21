"use client";

import { useEffect, useRef } from "react";

/** Grid pitch and dot radius in CSS pixels. */
const CELL = 22;
const DOT = 1.1;
/** Width of the calm middle column the dots fade out of. */
const CONTENT_WIDTH = 1040;
const POINTER_RADIUS = 150;
/** How quickly a dot lit by the pointer fades back, per frame. */
const DECAY = 0.93;
const FRAME_MS = 1000 / 30;
/** Floating lights per 100 000 square pixels of screen, and their speed in pixels per second. */
const FLOATER_DENSITY = 2.2;
const FLOATER_SPEED = 9;

const WHITE = [226, 232, 244] as const;
const AMBER = [244, 162, 76] as const;

interface Floater {
  x: number;
  y: number;
  size: number;
  speed: number;
  drift: number;
  phase: number;
  warm: boolean;
}

/** 0 inside the content column, rising to 1 towards the screen edge. On narrow screens the whole width is quiet but visible. */
function sideStrength(x: number, width: number): number {
  if (width < 720) return 0.45;
  const half = Math.min(CONTENT_WIDTH, width * 0.8) / 2;
  const fromCenter = Math.abs(x - width / 2);
  const t = Math.min(1, Math.max(0, (fromCenter - half + 140) / 280));
  return t * t * (3 - 2 * t);
}

function makeFloater(width: number, height: number, anywhere: boolean): Floater {
  return {
    x: Math.random() * width,
    y: anywhere ? Math.random() * height : height + 10,
    size: Math.random() < 0.25 ? 3 : 2,
    speed: FLOATER_SPEED * (0.5 + Math.random()),
    drift: 6 + Math.random() * 10,
    phase: Math.random() * Math.PI * 2,
    warm: Math.random() < 0.55,
  };
}

/**
 * City lights over the photo: a fine field of dots along the sides of the page
 * that light up amber around the pointer, and a few square lights that float
 * slowly upward like lit windows rising into the dark. Pauses when the tab is
 * hidden; reduced motion draws one still frame.
 */
export function CityLights() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let columns = 0;
    let rows = 0;
    let energy = new Float32Array(0);
    let strength = new Float32Array(0);
    let floaters: Floater[] = [];
    let pointer: { x: number; y: number } | null = null;
    let frame = 0;
    let lastDraw = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      columns = Math.ceil(width / CELL);
      rows = Math.ceil(height / CELL);
      energy = new Float32Array(columns * rows);
      strength = new Float32Array(columns);
      for (let column = 0; column < columns; column += 1) strength[column] = sideStrength(column * CELL + CELL / 2, width);
      const count = Math.round(((width * height) / 100_000) * FLOATER_DENSITY);
      floaters = Array.from({ length: count }, () => makeFloater(width, height, true));
    };

    const drawDots = (t: number) => {
      for (let column = 0; column < columns; column += 1) {
        const side = strength[column];
        if (side < 0.02) continue;
        const x = column * CELL + CELL / 2;
        for (let row = 0; row < rows; row += 1) {
          const index = row * columns + column;
          const y = row * CELL + CELL / 2;
          if (pointer) {
            const distance = Math.hypot(x - pointer.x, y - pointer.y);
            if (distance < POINTER_RADIUS) energy[index] = Math.max(energy[index], 1 - distance / POINTER_RADIUS);
          }
          energy[index] *= DECAY;
          const wave = 0.5 + 0.5 * Math.sin(column * 0.38 + row * 0.19 - t * 0.5) * Math.sin(row * 0.27 + t * 0.3);
          const base = side * (0.1 + (wave > 0.7 ? (wave - 0.7) * 0.9 : 0));
          const lit = energy[index] * side;
          const mix = Math.min(1, lit * 1.5);
          const r = Math.round(WHITE[0] + (AMBER[0] - WHITE[0]) * mix);
          const g = Math.round(WHITE[1] + (AMBER[1] - WHITE[1]) * mix);
          const b = Math.round(WHITE[2] + (AMBER[2] - WHITE[2]) * mix);
          context.fillStyle = `rgb(${r} ${g} ${b} / ${Math.min(0.9, base + lit * 0.85)})`;
          context.beginPath();
          context.arc(x, y, DOT + lit * 1.2, 0, Math.PI * 2);
          context.fill();
        }
      }
    };

    const drawFloaters = (t: number, dt: number) => {
      floaters = floaters.map((f) => {
        const next = { ...f, y: f.y - f.speed * dt };
        return next.y < -10 ? makeFloater(width, height, false) : next;
      });
      for (const f of floaters) {
        const x = f.x + Math.sin(t * 0.4 + f.phase) * f.drift;
        // Brighter near the bottom, gone by the time it reaches the top.
        const life = Math.min(1, Math.max(0, f.y / height));
        const twinkle = 0.65 + 0.35 * Math.sin(t * 1.3 + f.phase * 3);
        const alpha = life * twinkle * (f.warm ? 0.75 : 0.45);
        const [r, g, b] = f.warm ? AMBER : WHITE;
        context.fillStyle = `rgb(${r} ${g} ${b} / ${alpha})`;
        context.fillRect(Math.round(x), Math.round(f.y), f.size, f.size);
      }
    };

    const draw = (time: number, dt: number) => {
      context.clearRect(0, 0, width, height);
      const t = time / 1000;
      drawDots(t);
      drawFloaters(t, dt);
    };

    const loop = (time: number) => {
      frame = window.requestAnimationFrame(loop);
      if (time - lastDraw < FRAME_MS) return;
      const dt = lastDraw === 0 ? 0 : Math.min(0.1, (time - lastDraw) / 1000);
      lastDraw = time;
      draw(time, dt);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      pointer = x >= -POINTER_RADIUS && y >= -POINTER_RADIUS && x <= rect.width + POINTER_RADIUS && y <= rect.height + POINTER_RADIUS ? { x, y } : null;
    };
    const onPointerLeave = () => {
      pointer = null;
    };
    const onVisibility = () => {
      window.cancelAnimationFrame(frame);
      lastDraw = 0;
      if (!document.hidden) frame = window.requestAnimationFrame(loop);
    };

    const observer = new ResizeObserver(() => {
      resize();
      if (reduceMotion) draw(0, 0);
    });
    observer.observe(canvas);
    resize();
    if (reduceMotion) {
      draw(0, 0);
      return () => observer.disconnect();
    }

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibility);
    frame = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}
