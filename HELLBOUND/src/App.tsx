import { useEffect, useRef, useState } from "react";
import { Game, Input } from "./game/game";
import { Renderer } from "./game/render";
import { audio } from "./game/audio";

const BLOCKED_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Space",
  "Tab",
  "ControlLeft",
  "ControlRight",
  "ShiftLeft",
  "ShiftRight",
  "Enter",
]);

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const renderer = new Renderer(canvas);
    const game = new Game();
    const input: Input = {
      down: new Set(),
      pressed: new Set(),
      mouseDX: 0,
      mouseDown: false,
      wheel: 0,
    };

    const isLocked = () => document.pointerLockElement === canvas;

    const onKeyDown = (e: KeyboardEvent) => {
      if (BLOCKED_KEYS.has(e.code) || (e.code.startsWith("Digit") && !e.ctrlKey && !e.metaKey)) e.preventDefault();
      audio.init();
      if (!e.repeat) input.pressed.add(e.code);
      input.down.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      input.down.delete(e.code);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      audio.init();
      input.mouseDown = true;
      if (game.paused) game.paused = false;
      if ((game.mode === "play" || game.mode === "dead") && !isLocked()) {
        try {
          const r = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
          if (r && typeof r.catch === "function") r.catch(() => undefined);
        } catch {
          /* pointer lock not available */
        }
      }
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) input.mouseDown = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (isLocked()) input.mouseDX += e.movementX;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      input.wheel += Math.sign(e.deltaY);
    };
    const onBlur = () => {
      input.down.clear();
      input.mouseDown = false;
      if (game.mode === "play") game.paused = true;
    };
    const onLockChange = () => {
      const l = isLocked();
      setLocked(l);
      if (!l && game.mode === "play") game.paused = true;
    };
    const onContext = (e: Event) => e.preventDefault();

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    canvas.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("mousemove", onMouseMove);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("contextmenu", onContext);
    window.addEventListener("blur", onBlur);
    document.addEventListener("pointerlockchange", onLockChange);

    let last = performance.now();
    let raf = 0;
    let wasPaused = false;
    const loop = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      game.update(dt, input);
      renderer.render(game, dt);
      if (game.paused !== wasPaused) {
        wasPaused = game.paused;
        const ac = audio.ctx;
        if (ac) void (wasPaused ? ac.suspend() : ac.resume());
      }
      input.pressed.clear();
      input.mouseDX = 0;
      input.wheel = 0;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      audio.stopMusic();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("mousemove", onMouseMove);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onContext);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("pointerlockchange", onLockChange);
    };
  }, []);

  const fullscreen = () => {
    const el = wrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  return (
    <div ref={wrapRef} className="flex min-h-screen flex-col items-center justify-center bg-black select-none">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        className="block cursor-crosshair bg-black outline-none"
        style={{
          width: "min(100vw, calc((100vh - 34px) * 4 / 3))",
          aspectRatio: "4 / 3",
          imageRendering: "pixelated",
        }}
      />
      <div className="flex h-[34px] w-full items-center justify-center gap-4 px-2 font-mono text-[11px] tracking-wide text-zinc-500 uppercase">
        <span className="hidden sm:inline">
          WASD move · Mouse / ←→ turn · Click / F fire · Space use · 1-4 weapons · Tab map · M music · P pause
        </span>
        <span className="text-zinc-600">{locked ? "mouse captured" : "click game to capture mouse"}</span>
        <button
          onClick={fullscreen}
          className="rounded border border-zinc-700 px-2 py-0.5 text-zinc-400 transition hover:border-red-700 hover:text-red-400"
        >
          Fullscreen
        </button>
      </div>
    </div>
  );
}
