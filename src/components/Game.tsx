'use client';

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

type Phase = 'menu' | 'playing' | 'paused' | 'over';

type Enemy = {
  x: number;
  y: number;
  drift: number;
  wobble: number;
  hue: number;
};

type Projectile = { x: number; y: number; speed: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; hue: number };

type Run = {
  score: number;
  kills: number;
  lives: number;
  playerX: number;
  spawnIn: number;
  fireIn: number;
  elapsed: number;
  enemies: Enemy[];
  projectiles: Projectile[];
  sparks: Spark[];
  firing: boolean;
};

type Viewport = { width: number; height: number; ratio: number };

const BEST_KEY = 'compile-fire-best-v1';
const PLAYER_Y = 0.83;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function freshRun(): Run {
  return {
    score: 0,
    kills: 0,
    lives: 3,
    playerX: 0.5,
    spawnIn: 0.65,
    fireIn: 0,
    elapsed: 0,
    enemies: [],
    projectiles: [],
    sparks: [],
    firing: false,
  };
}

function burst(run: Run, x: number, y: number, hue: number) {
  for (let i = 0; i < 12; i += 1) {
    const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
    const speed = 0.1 + Math.random() * 0.2;
    run.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.45 + Math.random() * 0.35,
      hue,
    });
  }
}

function paint(
  context: CanvasRenderingContext2D,
  viewport: Viewport,
  run: Run,
  stars: Array<{ x: number; y: number; size: number; phase: number }>,
  time: number,
) {
  const { width, height, ratio } = viewport;
  if (!width || !height) return;

  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);

  const backdrop = context.createLinearGradient(0, 0, width * 0.3, height);
  backdrop.addColorStop(0, '#101e2b');
  backdrop.addColorStop(0.55, '#101827');
  backdrop.addColorStop(1, '#171a2a');
  context.fillStyle = backdrop;
  context.fillRect(0, 0, width, height);

  const glow = context.createRadialGradient(width * 0.5, height * 0.54, 4, width * 0.5, height * 0.54, width * 0.7);
  glow.addColorStop(0, 'rgba(63, 117, 129, 0.19)');
  glow.addColorStop(1, 'rgba(16, 24, 39, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  for (const star of stars) {
    const shimmer = 0.25 + (Math.sin(time * 1.5 + star.phase) + 1) * 0.22;
    context.globalAlpha = shimmer;
    context.fillStyle = '#b7dfd1';
    context.fillRect(star.x * width, star.y * height, star.size, star.size);
  }
  context.globalAlpha = 1;

  const horizon = height * 0.59;
  context.strokeStyle = 'rgba(110, 180, 174, 0.11)';
  context.lineWidth = 1;
  context.beginPath();
  for (let i = 0; i <= 12; i += 1) {
    const x = (width * i) / 12;
    context.moveTo(width * 0.5 + (x - width * 0.5) * 0.05, horizon);
    context.lineTo(x, height);
  }
  const gridOffset = (time * 36) % 38;
  for (let i = 0; i < 8; i += 1) {
    const progress = (i + gridOffset / 38) / 8;
    const y = horizon + (height - horizon) * progress * progress;
    context.moveTo(0, y);
    context.lineTo(width, y);
  }
  context.stroke();

  context.strokeStyle = 'rgba(116, 218, 180, 0.27)';
  context.beginPath();
  context.moveTo(width * 0.08, PLAYER_Y * height + 24);
  context.lineTo(width * 0.92, PLAYER_Y * height + 24);
  context.stroke();

  for (const enemy of run.enemies) {
    const x = enemy.x * width;
    const y = enemy.y * height;
    const size = clamp(width * 0.047, 25, 38);
    const pulse = 0.65 + Math.sin(time * 4 + enemy.wobble) * 0.12;
    context.save();
    context.translate(x, y);
    context.rotate(Math.sin(time * 1.2 + enemy.wobble) * 0.08);
    context.shadowColor = `hsla(${enemy.hue}, 92%, 67%, .7)`;
    context.shadowBlur = 18;
    context.fillStyle = `hsla(${enemy.hue}, 36%, 18%, ${pulse})`;
    context.strokeStyle = `hsla(${enemy.hue}, 90%, 72%, .95)`;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(-size * 0.72, -size * 0.42);
    context.lineTo(-size * 0.36, -size * 0.72);
    context.lineTo(size * 0.52, -size * 0.72);
    context.lineTo(size * 0.72, -size * 0.45);
    context.lineTo(size * 0.72, size * 0.45);
    context.lineTo(size * 0.43, size * 0.72);
    context.lineTo(-size * 0.5, size * 0.72);
    context.lineTo(-size * 0.72, size * 0.43);
    context.closePath();
    context.fill();
    context.stroke();
    context.shadowBlur = 0;
    context.fillStyle = `hsla(${enemy.hue}, 100%, 83%, .95)`;
    context.font = `700 ${Math.round(size * 0.43)}px ui-monospace, monospace`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('</>', 0, 1);
    context.restore();
  }

  for (const shot of run.projectiles) {
    const x = shot.x * width;
    const y = shot.y * height;
    const beam = context.createLinearGradient(x, y + 22, x, y - 15);
    beam.addColorStop(0, 'rgba(116, 246, 191, 0)');
    beam.addColorStop(1, '#aaffd6');
    context.strokeStyle = beam;
    context.lineWidth = 3;
    context.shadowColor = '#7fffc1';
    context.shadowBlur = 12;
    context.beginPath();
    context.moveTo(x, y + 22);
    context.lineTo(x, y - 15);
    context.stroke();
    context.shadowBlur = 0;
  }

  for (const spark of run.sparks) {
    context.globalAlpha = clamp(spark.life * 1.6, 0, 1);
    context.fillStyle = `hsl(${spark.hue}, 100%, 76%)`;
    context.fillRect(spark.x * width - 2, spark.y * height - 2, 4, 4);
  }
  context.globalAlpha = 1;

  const shipX = run.playerX * width;
  const shipY = PLAYER_Y * height;
  const shipSize = clamp(width * 0.045, 29, 42);
  context.save();
  context.translate(shipX, shipY);
  context.shadowColor = '#63f1b3';
  context.shadowBlur = 24;
  context.fillStyle = '#71e6b2';
  context.strokeStyle = '#d1ffe5';
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(0, -shipSize * 0.78);
  context.lineTo(shipSize * 0.52, shipSize * 0.56);
  context.lineTo(shipSize * 0.18, shipSize * 0.4);
  context.lineTo(0, shipSize * 0.66);
  context.lineTo(-shipSize * 0.18, shipSize * 0.4);
  context.lineTo(-shipSize * 0.52, shipSize * 0.56);
  context.closePath();
  context.fill();
  context.stroke();
  context.shadowBlur = 0;
  context.fillStyle = '#e2fff0';
  context.beginPath();
  context.arc(0, 0, shipSize * 0.12, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 0.6 + Math.sin(time * 15) * 0.2;
  context.fillStyle = '#7fffc1';
  context.beginPath();
  context.moveTo(-shipSize * 0.14, shipSize * 0.45);
  context.lineTo(0, shipSize * (0.9 + Math.sin(time * 21) * 0.08));
  context.lineTo(shipSize * 0.14, shipSize * 0.45);
  context.fill();
  context.restore();
}

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runRef = useRef<Run>(freshRun());
  const phaseRef = useRef<Phase>('menu');
  const keysRef = useRef(new Set<string>());
  const pointerFiringRef = useRef(false);
  const viewportRef = useRef<Viewport>({ width: 0, height: 0, ratio: 1 });
  const [phase, setPhase] = useState<Phase>('menu');
  const [best, setBest] = useState(0);
  const [hud, setHud] = useState({ score: 0, lives: 3, wave: 1 });

  const changePhase = (next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  const beginRun = () => {
    runRef.current = freshRun();
    keysRef.current.clear();
    pointerFiringRef.current = false;
    setHud({ score: 0, lives: 3, wave: 1 });
    changePhase('playing');
  };

  const togglePause = () => {
    if (phaseRef.current === 'playing') {
      runRef.current.firing = false;
      pointerFiringRef.current = false;
      changePhase('paused');
    } else if (phaseRef.current === 'paused') {
      changePhase('playing');
    }
  };

  const movePointer = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width > 0) runRef.current.playerX = clamp((event.clientX - rect.left) / rect.width, 0.05, 0.95);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    movePointer(event);
    pointerFiringRef.current = true;
    runRef.current.firing = true;
  };

  const handlePointerUp = () => {
    pointerFiringRef.current = false;
    runRef.current.firing = keysRef.current.has('Space');
  };

  useEffect(() => {
    let storedBest = 0;
    try {
      storedBest = Number(window.localStorage.getItem(BEST_KEY)) || 0;
    } catch {
      storedBest = 0;
    }
    setBest(storedBest);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape' || event.code === 'KeyP') {
        if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
          event.preventDefault();
          if (phaseRef.current === 'playing') {
            runRef.current.firing = false;
            pointerFiringRef.current = false;
            phaseRef.current = 'paused';
            setPhase('paused');
          } else {
            phaseRef.current = 'playing';
            setPhase('playing');
          }
        }
      }
      if (event.code === 'Enter' && phaseRef.current === 'menu') beginRun();
      if (event.code === 'KeyR' && phaseRef.current === 'over') beginRun();
      if (event.code === 'Space') event.preventDefault();
      keysRef.current.add(event.code);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      keysRef.current.delete(event.code);
      if (event.code === 'Space') runRef.current.firing = pointerFiringRef.current;
    };
    const onBlur = () => {
      keysRef.current.clear();
      pointerFiringRef.current = false;
      runRef.current.firing = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) {
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
      };
    }

    const stars = Array.from({ length: 72 }, () => ({
      x: Math.random(),
      y: Math.random(),
      size: Math.random() > 0.86 ? 2 : 1,
      phase: Math.random() * Math.PI * 2,
    }));
    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      viewportRef.current = { width: bounds.width, height: bounds.height, ratio };
      canvas.width = Math.round(bounds.width * ratio);
      canvas.height = Math.round(bounds.height * ratio);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    let frame = 0;
    let lastTime = 0;
    let lastHudAt = 0;
    const animate = (now: number) => {
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.04) : 0;
      lastTime = now;
      const run = runRef.current;

      if (phaseRef.current === 'playing') {
        run.elapsed += dt;
        const keys = keysRef.current;
        const direction = Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'));
        if (direction) run.playerX = clamp(run.playerX + direction * dt * 0.68, 0.05, 0.95);
        if (keys.has('Space')) run.firing = true;

        run.spawnIn -= dt;
        if (run.spawnIn <= 0) {
          run.enemies.push({
            x: 0.07 + Math.random() * 0.86,
            y: -0.04,
            drift: (Math.random() - 0.5) * 0.12,
            wobble: Math.random() * Math.PI * 2,
            hue: Math.random() > 0.78 ? 31 : 157 + Math.random() * 24,
          });
          run.spawnIn = Math.max(0.38, 1.05 - run.elapsed * 0.004) * (0.72 + Math.random() * 0.55);
        }

        run.fireIn = Math.max(0, run.fireIn - dt);
        if (run.firing && run.fireIn <= 0) {
          run.projectiles.push({ x: run.playerX, y: PLAYER_Y - 0.035, speed: 0.92 });
          run.fireIn = 0.19;
        }

        const enemySpeed = 0.105 + Math.min(run.elapsed * 0.0007, 0.14);
        for (let i = run.enemies.length - 1; i >= 0; i -= 1) {
          const enemy = run.enemies[i];
          enemy.y += enemySpeed * dt;
          enemy.x = clamp(enemy.x + enemy.drift * dt, 0.04, 0.96);
          if (enemy.y > PLAYER_Y + 0.045) {
            run.enemies.splice(i, 1);
            run.lives = Math.max(0, run.lives - 1);
          }
        }

        for (let i = run.projectiles.length - 1; i >= 0; i -= 1) {
          const shot = run.projectiles[i];
          shot.y -= shot.speed * dt;
          if (shot.y < -0.04) {
            run.projectiles.splice(i, 1);
            continue;
          }
          const hitIndex = run.enemies.findIndex((enemy) => {
            const dx = (enemy.x - shot.x) * viewportRef.current.width;
            const dy = (enemy.y - shot.y) * viewportRef.current.height;
            return dx * dx + dy * dy < 28 * 28;
          });
          if (hitIndex !== -1) {
            const [enemy] = run.enemies.splice(hitIndex, 1);
            run.projectiles.splice(i, 1);
            run.kills += 1;
            run.score += 100 + (Math.floor((run.kills - 1) / 10) % 5) * 25;
            burst(run, enemy.x, enemy.y, enemy.hue);
          }
        }

        for (let i = run.sparks.length - 1; i >= 0; i -= 1) {
          const spark = run.sparks[i];
          spark.x += spark.vx * dt;
          spark.y += spark.vy * dt;
          spark.life -= dt;
          if (spark.life <= 0) run.sparks.splice(i, 1);
        }

        if (now - lastHudAt > 100) {
          setHud({ score: run.score, lives: run.lives, wave: 1 + Math.floor(run.kills / 10) });
          lastHudAt = now;
        }
        if (run.lives === 0) {
          run.firing = false;
          setHud({ score: run.score, lives: 0, wave: 1 + Math.floor(run.kills / 10) });
          const newBest = Math.max(storedBest, run.score);
          storedBest = newBest;
          setBest(newBest);
          try {
            window.localStorage.setItem(BEST_KEY, String(newBest));
          } catch {
            // The score remains available for this session when storage is disabled.
          }
          phaseRef.current = 'over';
          setPhase('over');
        }
      }

      paint(context, viewportRef.current, run, stars, now / 1000);
      frame = window.requestAnimationFrame(animate);
    };
    frame = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  return (
    <main className="game-shell">
      <canvas
        ref={canvasRef}
        className="game-canvas"
        aria-label="Compile Fire arcade arena. Move left and right to shoot incoming code bugs."
        onPointerMove={movePointer}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onLostPointerCapture={handlePointerUp}
      />
      <div className="screen-grain" aria-hidden="true" />

      <header className="game-header">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true"><span>&lt;/&gt;</span></span>
          <span className="brand-name">COMPILE<span> FIRE</span></span>
        </div>
        <div className="hud" aria-live="off">
          <div className="hud-stat">
            <span className="hud-label">SCORE</span>
            <strong>{String(hud.score).padStart(5, '0')}</strong>
          </div>
          <div className="hud-stat hud-lives">
            <span className="hud-label">SHIELDS</span>
            <strong>{'♥'.repeat(hud.lives)}<span className="lost-lives">{'♥'.repeat(3 - hud.lives)}</span></strong>
          </div>
          <div className="hud-stat hud-wave">
            <span className="hud-label">WAVE</span>
            <strong>{String(hud.wave).padStart(2, '0')}</strong>
          </div>
          {phase === 'playing' && (
            <button className="pause-button" type="button" onClick={togglePause} aria-label="Pause game">
              <span aria-hidden="true">Ⅱ</span>
            </button>
          )}
        </div>
      </header>

      <div className="arena-caption" aria-hidden="true">
        <span>FIREWALL // ACTIVE</span>
        <span>SECTOR 07 — {phase === 'playing' ? 'THREAT DETECTED' : 'SYSTEM READY'}</span>
      </div>

      {phase === 'playing' ? (
        <div className="play-hint" aria-hidden="true">
          <span className="desktop-hint">MOVE <kbd>A</kbd><kbd>D</kbd> OR <kbd>←</kbd><kbd>→</kbd><i /> HOLD <kbd>SPACE</kbd> TO FIRE</span>
          <span className="touch-hint">DRAG TO MOVE · HOLD TO FIRE</span>
        </div>
      ) : (
        <section className={`dialog ${phase}`} role="dialog" aria-modal="true" aria-labelledby="dialog-title">
          <div className="dialog-eyebrow"><span className="status-dot" /> SYSTEM {phase === 'over' ? 'OFFLINE' : phase === 'paused' ? 'PAUSED' : 'ONLINE'}</div>
          <h1 id="dialog-title">
            {phase === 'menu' && <>COMPILE<br /><span>FIRE</span></>}
            {phase === 'paused' && <>RUN<br /><span>PAUSED</span></>}
            {phase === 'over' && <>BUILD<br /><span>FAILED</span></>}
          </h1>
          <p className="dialog-copy">
            {phase === 'menu' && 'The bugs are loose. Keep your build alive.'}
            {phase === 'paused' && 'Take a breath. The bugs can wait.'}
            {phase === 'over' && 'The build crashed. Recompile and try again.'}
          </p>
          {phase === 'menu' && (
            <div className="controls-card">
              <div><span className="control-icon">↔</span><p><b>MOVE</b><small>A / D or arrow keys</small></p></div>
              <div><span className="control-icon">⌁</span><p><b>FIRE</b><small>Hold space or drag & hold</small></p></div>
              <div className="best-score"><span>PERSONAL BEST</span><strong>{String(best).padStart(5, '0')}</strong></div>
            </div>
          )}
          {phase === 'over' && (
            <div className="result-card">
              <div><span>FINAL SCORE</span><strong>{String(hud.score).padStart(5, '0')}</strong></div>
              <div><span>BEST BUILD</span><strong>{String(best).padStart(5, '0')}</strong></div>
            </div>
          )}
          <div className="dialog-actions">
            {phase === 'menu' && <button className="primary-button" type="button" onClick={beginRun}>START GAME <span aria-hidden="true">↗</span></button>}
            {phase === 'paused' && (
              <>
                <button className="primary-button" type="button" onClick={togglePause}>RESUME <span aria-hidden="true">↗</span></button>
                <button className="text-button" type="button" onClick={beginRun}>RESTART RUN</button>
              </>
            )}
            {phase === 'over' && (
              <button className="primary-button" type="button" onClick={beginRun}>RETRY BUILD <span aria-hidden="true">↗</span></button>
            )}
          </div>
          {phase === 'menu' && <div className="dialog-footnote">NO INSTALL · JUST SURVIVE</div>}
        </section>
      )}

      <footer className="game-footer">
        <span>COMPILE FIRE <i>///</i> DEFEND THE BUILD</span>
        <span>v.02.26 <b>●</b> {phase === 'playing' ? 'LIVE' : phase === 'over' ? 'ENDED' : 'READY'}</span>
      </footer>
    </main>
  );
}
