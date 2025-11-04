"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Vector = { x: number; y: number };

type GameState = {
  started: boolean;
  completed: boolean;
  failed: boolean;
  fear: number;
  jumpscareAlpha: number;
  collected: Set<string>;
  textQueue: string[];
};

const tileSize = 48;
const ambientLight = 0.08;
const lightRadius = 150;

const mapRows = [
  "####################",
  "#P...#....#....#..X#",
  "#.##.#.##.#.##.#.#.#",
  "#.#..#....#....#.#.#",
  "#.#.######.####.#.#X",
  "#.#......#......#.##",
  "#.######.#.######.##",
  "#.#....#.#.#....#.##",
  "#.#.##.#.#.#.##.#.##",
  "#...##...V...##...##",
  "###.######.######.##",
  "#....#....#....#...#",
  "#.##.#.##.#.##.#.#.#",
  "#.#..#....#....#.#.#",
  "#.#.######.####.#.#X",
  "#.#......#......#.##",
  "#.######.#.######.##",
  "#.#....#.#.#....#.##",
  "#.#.##.#.#.#.##.#.##",
  "#...##...@...##.V.##",
  "####################"
];

const mapHeight = mapRows.length * tileSize;
const mapWidth = mapRows[0]!.length * tileSize;

const VentHorrorGame = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const loopRef = useRef<number>();
  const keys = useRef<Record<string, boolean>>({});

  const [uiText, setUiText] = useState<string>("Press SPACE to crawl into the vents.");
  const [gameState, setGameState] = useState<GameState>({
    started: false,
    completed: false,
    failed: false,
    fear: 0,
    jumpscareAlpha: 0,
    collected: new Set(),
    textQueue: ["It followed you into maintenance.", "Collect all coolant valves to unlock the escape panel."]
  });

  const collectibles = useMemo(() => {
    const points: Vector[] = [];
    mapRows.forEach((row, y) => {
      row.split("").forEach((char, x) => {
        if (char === "V") {
          points.push({ x: x * tileSize + tileSize / 2, y: y * tileSize + tileSize / 2 });
        }
      });
    });
    return points;
  }, []);

  const exitPoints = useMemo(() => {
    const points: Vector[] = [];
    mapRows.forEach((row, y) => {
      row.split("").forEach((char, x) => {
        if (char === "X") {
          points.push({ x: x * tileSize + tileSize / 2, y: y * tileSize + tileSize / 2 });
        }
      });
    });
    return points;
  }, []);

  const spawnPoints = useMemo(() => {
    let player: Vector = { x: tileSize * 10, y: tileSize * 19 };
    let enemy: Vector = { x: tileSize * 10, y: tileSize * 2 };
    mapRows.forEach((row, y) => {
      row.split("").forEach((char, x) => {
        if (char === "P") {
          player = { x: x * tileSize + tileSize / 2, y: y * tileSize + tileSize / 2 };
        }
        if (char === "@") {
          enemy = { x: x * tileSize + tileSize / 2, y: y * tileSize + tileSize / 2 };
        }
      });
    });
    return { player, enemy };
  }, []);

  const stateRef = useRef({
    player: { ...spawnPoints.player, angle: 0 },
    enemy: { ...spawnPoints.enemy, angle: 0 },
    game: gameState
  });

  const describe = (line: string) => {
    setGameState((prev) => {
      const textQueue = [...prev.textQueue, line];
      return { ...prev, textQueue };
    });
  };

  const playRiseTone = () => {
    if (!audioRef.current) return;
    const ctx = audioRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(20, now + 0.6);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.4, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(now + 0.75);
  };

  const ensureAmbience = async () => {
    if (!audioRef.current) {
      audioRef.current = new AudioContext();
      const ctx = audioRef.current;
      const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.2;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(200, ctx.currentTime);
      filter.Q.setValueAtTime(1, ctx.currentTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      noise.connect(filter).connect(gain).connect(ctx.destination);
      noise.start();
    } else if (audioRef.current.state === "suspended") {
      await audioRef.current.resume();
    }
  };

  const resetGame = () => {
    const newGameState: GameState = {
      started: true,
      completed: false,
      failed: false,
      fear: 0,
      jumpscareAlpha: 0,
      collected: new Set(),
      textQueue: ["The vent air tastes metallic.", "Collect all coolant valves to unlock the escape panel."]
    };
    setGameState(newGameState);
    stateRef.current = {
      player: { ...spawnPoints.player, angle: 0 },
      enemy: { ...spawnPoints.enemy, angle: 0 },
      game: newGameState
    };
  };

  useEffect(() => {
    keys.current = {};
    const onKeyDown = async (event: KeyboardEvent) => {
      keys.current[event.key.toLowerCase()] = true;
      if (!stateRef.current.game.started) {
        if (event.key === " " || event.key === "Enter" || event.key === "Spacebar") {
          await ensureAmbience();
          resetGame();
          setUiText("Vent pressure unstable. Collect the coolant valves.");
        }
      } else if (stateRef.current.game.failed || stateRef.current.game.completed) {
        if (event.key === "r") {
          resetGame();
          setUiText("Vent pressure unstable. Collect the coolant valves.");
        }
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      keys.current[event.key.toLowerCase()] = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    let lastTime = performance.now();

    const collides = (point: Vector) => {
      const x = Math.floor(point.x / tileSize);
      const y = Math.floor(point.y / tileSize);
      const char = mapRows[y]?.[x];
      if (!char) return true;
      return char === "#";
    };

    const moveEntity = (entity: { x: number; y: number }, deltaX: number, deltaY: number) => {
      const targetX = entity.x + deltaX;
      const targetY = entity.y + deltaY;
      const padding = tileSize * 0.28;
      const samplePoints: Vector[] = [
        { x: targetX - padding, y: targetY - padding },
        { x: targetX + padding, y: targetY - padding },
        { x: targetX - padding, y: targetY + padding },
        { x: targetX + padding, y: targetY + padding }
      ];
      const blocked = samplePoints.some(collides);
      if (!blocked) {
        entity.x = targetX;
        entity.y = targetY;
      }
    };

    const distance = (a: Vector, b: Vector) => {
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      return Math.sqrt(dx * dx + dy * dy);
    };

    const sampleVisibility = (source: Vector, target: Vector) => {
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = source.x + (target.x - source.x) * t;
        const y = source.y + (target.y - source.y) * t;
        if (collides({ x, y })) return false;
      }
      return true;
    };

    const drawMap = () => {
      ctx.fillStyle = "#020a0d";
      ctx.fillRect(0, 0, mapWidth, mapHeight);
      mapRows.forEach((row, y) => {
        row.split("").forEach((char, x) => {
          const px = x * tileSize;
          const py = y * tileSize;
          if (char === "#") {
            ctx.fillStyle = "#0b141a";
            ctx.fillRect(px, py, tileSize, tileSize);
            ctx.strokeStyle = "#18242c";
            ctx.lineWidth = 2;
            ctx.strokeRect(px + 2, py + 2, tileSize - 4, tileSize - 4);
          } else {
            ctx.fillStyle = "#0e1b21";
            ctx.fillRect(px, py, tileSize, tileSize);
            ctx.fillStyle = "#051014";
            ctx.fillRect(px + 6, py + 6, tileSize - 12, tileSize - 12);
          }
        });
      });
    };

    const drawPlayer = (player: typeof stateRef.current.player) => {
      const { x, y } = player;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(player.angle);
      ctx.fillStyle = "#9cf9ff";
      ctx.fillRect(-10, -18, 20, 36);
      ctx.fillStyle = "#0f2730";
      ctx.fillRect(-6, -6, 12, 12);
      ctx.restore();
    };

    const drawEnemy = (enemy: typeof stateRef.current.enemy, intensity: number) => {
      const { x, y } = enemy;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(enemy.angle);
      const opacity = Math.min(1, 0.3 + intensity * 0.7);
      ctx.fillStyle = `rgba(255,40,40,${opacity})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${Math.min(1, intensity + 0.2)})`;
      ctx.beginPath();
      ctx.arc(-5, -6, 6, 0, Math.PI * 2);
      ctx.arc(5, -6, 6, 0, Math.PI * 2);
      ctx.fill("evenodd");
      ctx.restore();
    };

    const drawCollectibles = (collectedSet: Set<string>) => {
      collectibles.forEach((point, index) => {
        const key = `${point.x}-${point.y}`;
        if (collectedSet.has(key)) return;
        const pulse = Math.sin(performance.now() / 200 + index) * 0.25 + 0.75;
        ctx.fillStyle = `rgba(0,180,255,${0.8 + pulse * 0.2})`;
        ctx.beginPath();
        ctx.moveTo(point.x, point.y - 12);
        ctx.lineTo(point.x + 10, point.y + 12);
        ctx.lineTo(point.x - 10, point.y + 12);
        ctx.closePath();
        ctx.fill();
      });
    };

    const drawLighting = (player: Vector, fear: number) => {
      const gradient = ctx.createRadialGradient(player.x, player.y, 10, player.x, player.y, lightRadius - fear * 30);
      gradient.addColorStop(0, "rgba(255,255,255,0.15)");
      gradient.addColorStop(0.35, "rgba(80,120,140,0.08)");
      gradient.addColorStop(1, `rgba(0,0,0,${0.9 - ambientLight})`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, mapWidth, mapHeight);

      ctx.fillStyle = `rgba(0,0,0,${0.7 + fear * 0.05})`;
      ctx.fillRect(0, 0, mapWidth, mapHeight);

      ctx.globalCompositeOperation = "destination-out";
      const revealRadius = lightRadius - fear * 20;
      const fadeGradient = ctx.createRadialGradient(player.x, player.y, 0, player.x, player.y, revealRadius);
      fadeGradient.addColorStop(0, "rgba(0,0,0,0.95)");
      fadeGradient.addColorStop(0.6, "rgba(0,0,0,0.6)");
      fadeGradient.addColorStop(1, "rgba(0,0,0,1)");
      ctx.fillStyle = fadeGradient;
      ctx.beginPath();
      ctx.arc(player.x, player.y, revealRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    };

  const drawExitArrows = (collectedSet: Set<string>) => {
    if (collectedSet.size < collectibles.length) return;
    ctx.strokeStyle = "rgba(80,200,120,0.6)";
    ctx.lineWidth = 4;
    exitPoints.forEach((point) => {
      ctx.beginPath();
      ctx.moveTo(point.x, point.y - tileSize / 2 + 8);
      ctx.lineTo(point.x, point.y + tileSize / 2 - 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(point.x - 10, point.y - tileSize / 2 + 12);
      ctx.lineTo(point.x, point.y - tileSize / 2 + 2);
      ctx.lineTo(point.x + 10, point.y - tileSize / 2 + 12);
      ctx.stroke();
    });
    };

    const update = (delta: number) => {
      const state = stateRef.current;
      const player = state.player;
      const enemy = state.enemy;
      const game = state.game;

      if (!game.started || game.failed || game.completed) {
        return;
      }

      const speed = 130;
      const enemySpeed = 95 + game.fear * 8;

      const inputVector = { x: 0, y: 0 };
      if (keys.current["w"] || keys.current["arrowup"]) inputVector.y -= 1;
      if (keys.current["s"] || keys.current["arrowdown"]) inputVector.y += 1;
      if (keys.current["a"] || keys.current["arrowleft"]) inputVector.x -= 1;
      if (keys.current["d"] || keys.current["arrowright"]) inputVector.x += 1;

      const length = Math.hypot(inputVector.x, inputVector.y);
      if (length > 0) {
        inputVector.x /= length;
        inputVector.y /= length;
        moveEntity(player, inputVector.x * speed * delta, inputVector.y * speed * delta);
        player.angle = Math.atan2(inputVector.y, inputVector.x);
      }

      const toPlayer = { x: player.x - enemy.x, y: player.y - enemy.y };
      const distToPlayer = Math.hypot(toPlayer.x, toPlayer.y);
      const normalized = distToPlayer > 0 ? { x: toPlayer.x / distToPlayer, y: toPlayer.y / distToPlayer } : { x: 0, y: 0 };

      let chaseBias = 0.3;
      if (sampleVisibility(player, enemy) && distToPlayer < 420) {
        state.game.fear = Math.min(10, game.fear + delta * 0.7);
        chaseBias = 1;
      } else {
        state.game.fear = Math.max(0, game.fear - delta * 0.35);
      }

      const wanderAngle = Math.sin(performance.now() / 800) * 0.9;
      const biasVector = {
        x: normalized.x * chaseBias + Math.cos(wanderAngle) * (1 - chaseBias),
        y: normalized.y * chaseBias + Math.sin(wanderAngle) * (1 - chaseBias)
      };
      const biasLength = Math.hypot(biasVector.x, biasVector.y) || 1;
      biasVector.x /= biasLength;
      biasVector.y /= biasLength;

      moveEntity(enemy, biasVector.x * enemySpeed * delta, biasVector.y * enemySpeed * delta);
      enemy.angle = Math.atan2(biasVector.y, biasVector.x);

      if (distance(player, enemy) < tileSize * 0.6) {
        playRiseTone();
        state.game.failed = true;
        setGameState((prev) => ({ ...prev, failed: true, jumpscareAlpha: 1 }));
        setUiText("You were dragged into the shaft. Press R to relive it.");
      }

      collectibles.forEach((point) => {
        const key = `${point.x}-${point.y}`;
        if (game.collected.has(key)) return;
        if (distance(player, point) < 18) {
          game.collected.add(key);
          describe("Valve recovered. Pressure normalizing briefly.");
          setGameState((prev) => {
            const collected = new Set(prev.collected);
            collected.add(key);
            return { ...prev, collected, fear: Math.max(0, prev.fear - 1) };
          });
        }
      });

      if (state.game.collected.size === collectibles.length) {
        exitPoints.forEach((point) => {
          if (distance(player, point) < 28) {
            state.game.completed = true;
            setGameState((prev) => ({ ...prev, completed: true }));
            setUiText("Panel breached. You escaped the vents.");
          }
        });
      }

      stateRef.current = { ...stateRef.current, player, enemy, game: state.game };
      if (state.game.failed) {
        state.game.jumpscareAlpha = Math.min(1.3, state.game.jumpscareAlpha + delta * 1.6);
      } else {
        state.game.jumpscareAlpha = Math.max(0, state.game.jumpscareAlpha - delta * 1.2);
      }

      setGameState((prev) => ({
        ...prev,
        fear: state.game.fear,
        completed: state.game.completed,
        failed: state.game.failed,
        jumpscareAlpha: state.game.jumpscareAlpha,
        collected: new Set(state.game.collected),
        started: state.game.started
      }));
    };

    const render = (delta: number) => {
      drawMap();
      drawCollectibles(stateRef.current.game.collected);
      drawExitArrows(stateRef.current.game.collected);
      drawEnemy(stateRef.current.enemy, Math.min(1, stateRef.current.game.fear / 8));
      drawPlayer(stateRef.current.player);
      drawLighting(stateRef.current.player, stateRef.current.game.fear);

      if (stateRef.current.game.failed) {
        ctx.fillStyle = `rgba(200,0,0,${Math.min(1, stateRef.current.game.jumpscareAlpha)})`;
        ctx.fillRect(0, 0, mapWidth, mapHeight);
      }
    };

    const loop = (time: number) => {
      const delta = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;
      update(delta);
      render(delta);
      loopRef.current = requestAnimationFrame(loop);
    };
    loopRef.current = requestAnimationFrame(loop);

    return () => {
      if (loopRef.current) {
        cancelAnimationFrame(loopRef.current);
      }
    };
  }, [collectibles, spawnPoints, exitPoints]);

  useEffect(() => {
    if (!gameState.started) {
      setUiText("Press SPACE to crawl into the vents.");
    }
  }, [gameState.started]);

  useEffect(() => {
    const interval = setInterval(() => {
      setGameState((prev) => {
        if (!prev.started || prev.failed || prev.completed) return prev;
        if (!prev.textQueue.length) return prev;
        const [next, ...rest] = prev.textQueue;
        setUiText(next);
        return { ...prev, textQueue: rest };
      });
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleVisibility = async () => {
      if (document.visibilityState === "visible" && audioRef.current?.state === "suspended") {
        await audioRef.current.resume();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  return (
    <div className="vent-game">
      <div className="hud">
        <div className="hud__text">{uiText}</div>
        <div className="hud__stats">
          <span>Valves: {gameState.collected.size} / {collectibles.length}</span>
          <span>Fear: {gameState.fear.toFixed(1)}</span>
          {gameState.completed && <span className="hud__status">Escaped</span>}
          {gameState.failed && <span className="hud__status hud__status--bad">Consumed</span>}
        </div>
        {!gameState.started && <div className="hud__hint">WASD / Arrow Keys to move • SPACE to begin</div>}
        {(gameState.completed || gameState.failed) && (
          <div className="hud__hint">Press R to re-enter the vents</div>
        )}
      </div>
      <canvas ref={canvasRef} width={mapWidth} height={mapHeight} className="vent-game__canvas" />
    </div>
  );
};

export default function Page() {
  return (
    <main className="page">
      <div className="page__overlay" />
      <VentHorrorGame />
    </main>
  );
}
