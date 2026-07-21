import { Application, Graphics } from "pixi.js";
import { useEffect, useRef } from "react";
import { LAB_HEIGHT, LAB_WIDTH } from "./createLabState";
import type { FightLabState } from "./types";

interface FightLabCanvasProps {
  stateRef: React.MutableRefObject<FightLabState>;
  onReady: (render: () => void) => void;
}

export function FightLabCanvas({ stateRef, onReady }: FightLabCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let disposed = false;
    let app: Application | null = null;

    async function mount() {
      const nextApp = new Application();
      await nextApp.init({
        width: LAB_WIDTH,
        height: LAB_HEIGHT,
        antialias: true,
        autoDensity: true,
        preserveDrawingBuffer: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        backgroundAlpha: 0
      });
      if (disposed || !hostRef.current) {
        nextApp.destroy(true);
        return;
      }

      app = nextApp;
      nextApp.canvas.setAttribute("aria-label", "搏鱼实验室画面");
      nextApp.canvas.setAttribute("data-testid", "fight-lab-canvas");
      hostRef.current.appendChild(nextApp.canvas);
      const scene = new Graphics();
      nextApp.stage.addChild(scene);

      const render = () => drawScene(scene, stateRef.current);
      render();
      onReady(render);
    }

    void mount();
    return () => {
      disposed = true;
      app?.destroy(true, { children: true });
    };
  }, [onReady, stateRef]);

  return <div className="fight-canvas-host" ref={hostRef} />;
}

function drawScene(scene: Graphics, state: FightLabState) {
  scene.clear();

  if (state.mode === "debug") {
    scene.rect(0, 0, LAB_WIDTH, 164).fill(0xcfe9e5);
    scene.rect(0, 164, LAB_WIDTH, LAB_HEIGHT - 164).fill(0x176c79);
    scene.rect(0, 164, 184, LAB_HEIGHT - 164).fill(0xc2aa79);
    scene.rect(0, 164, 184, 12).fill(0x8aa56f);
    scene.moveTo(184, 164).lineTo(LAB_WIDTH, 164).stroke({ color: 0xeaf8f4, width: 4, alpha: 0.9 });

    for (let y = 220; y < LAB_HEIGHT; y += 64) {
      scene.moveTo(184, y).lineTo(LAB_WIDTH, y).stroke({ color: 0x83c4c9, width: 1, alpha: 0.18 });
    }
    for (let x = 248; x < LAB_WIDTH; x += 80) {
      scene.moveTo(x, 164).lineTo(x, LAB_HEIGHT).stroke({ color: 0x83c4c9, width: 1, alpha: 0.12 });
    }
  }

  if (state.spatial.profile === "w5-cover") drawStructure(scene, state);
  if (state.mode === "debug") drawRod(scene, state);
  drawLine(scene, state);
  if (state.mode === "debug") drawFish(scene, state);
  if (state.mode === "debug") drawPlayer(scene, state);

  if (state.mode === "debug") {
    drawDebugNodes(scene, state);
  }
}

function drawPlayer(scene: Graphics, state: FightLabState) {
  const { x, y } = state.player;
  scene.circle(x, y - 45, 14).fill(0x172a2b);
  scene.moveTo(x, y - 30).lineTo(x, y + 20).stroke({ color: 0x172a2b, width: 12 });
  scene.moveTo(x, y - 9).lineTo(x + 27, y + 2).stroke({ color: 0x172a2b, width: 7 });
  scene.moveTo(x, y + 18).lineTo(x - 17, y + 45).stroke({ color: 0x172a2b, width: 8 });
  scene.moveTo(x, y + 18).lineTo(x + 22, y + 44).stroke({ color: 0x172a2b, width: 8 });
}

function drawRod(scene: Graphics, state: FightLabState) {
  const { pointsX, pointsY } = state.rod;
  const rodColor = state.rod.loadRatio >= 1 ? 0xd84f3e : state.rod.fullBend ? 0xd49a2f : 0x293c35;
  if (state.rod.fullBendSkillActive) {
    scene.moveTo(pointsX[0], pointsY[0]);
    for (let index = 1; index < pointsX.length; index += 1) scene.lineTo(pointsX[index], pointsY[index]);
    scene.stroke({ color: 0xf4c75d, width: 12, alpha: 0.28 });
  }
  scene.moveTo(pointsX[0], pointsY[0]);
  for (let index = 1; index < pointsX.length; index += 1) scene.lineTo(pointsX[index], pointsY[index]);
  scene.stroke({ color: rodColor, width: 6 });
  scene.circle(state.rod.tipX, state.rod.tipY, 4).fill(0xc78b2b);

  if (state.mode === "debug") {
    for (let index = 1; index < pointsX.length - 1; index += 1) {
      scene.circle(pointsX[index], pointsY[index], 1.7).fill(0xf7e1a4);
    }
  }
}

function drawLine(scene: Graphics, state: FightLabState) {
  const { positionsX, positionsY, nodeCount } = state.line;
  scene.moveTo(positionsX[0], positionsY[0]);
  for (let index = 1; index < nodeCount - 1; index += 1) {
    const midpointX = (positionsX[index] + positionsX[index + 1]) / 2;
    const nextY = positionsY[index + 1] - (index + 1 === nodeCount - 1 ? state.spatial.jumpHeight : 0);
    const midpointY = (positionsY[index] + nextY) / 2;
    scene.quadraticCurveTo(positionsX[index], positionsY[index], midpointX, midpointY);
  }
  scene.lineTo(positionsX[nodeCount - 1], positionsY[nodeCount - 1] - state.spatial.jumpHeight);
  scene.stroke({ color: 0xf2f5dc, width: 2.2, alpha: 0.95 });
}

function drawStructure(scene: Graphics, state: FightLabState) {
  const { structureX: x, structureY: y, structureRadius: radius, structureContact } = state.spatial;
  const accent = structureContact ? 0xe26d42 : 0x8b6943;
  scene.circle(x, y, radius + 13).fill({ color: 0x173d39, alpha: 0.24 });
  scene.moveTo(x - 46, y + 31).lineTo(x + 43, y - 26).stroke({ color: accent, width: 18, alpha: 0.92 });
  scene.moveTo(x - 24, y - 36).lineTo(x + 31, y + 34).stroke({ color: 0x70543a, width: 12, alpha: 0.9 });
  scene.moveTo(x - 52, y + 4).lineTo(x + 51, y + 14).stroke({ color: 0xa07a4f, width: 8, alpha: 0.88 });
  for (let index = 0; index < 6; index += 1) {
    const angle = (index / 6) * Math.PI * 2;
    scene.circle(x + Math.cos(angle) * (radius + 5), y + Math.sin(angle) * (radius * 0.7), 5).fill(0x496e51);
  }
}

function drawDebugNodes(scene: Graphics, state: FightLabState) {
  for (let index = 0; index < state.line.nodeCount; index += 1) {
    const x = state.line.positionsX[index];
    const y = state.line.positionsY[index];
    scene.circle(x, y, index === 0 || index === state.line.nodeCount - 1 ? 4 : 2.2).fill(0xf4b860);
  }
}

function drawFish(scene: Graphics, state: FightLabState) {
  const { x } = state.fish;
  const y = state.fish.y - state.spatial.jumpHeight;
  const bodyColor =
    state.fish.behavior === "burst" ? 0xe06b42 : state.fish.behavior === "recover" ? 0x8db565 : 0xe4a649;
  const centerX = x - 34;
  scene.ellipse(centerX, y, 38, 17).fill(bodyColor);
  scene.poly([centerX - 31, y, centerX - 62, y - 23, centerX - 59, y + 24]).fill(0xc87932);
  scene.circle(centerX + 22, y - 4, 3).fill(0x142a2e);
  scene.circle(x, y, 3.2).fill(0xf5e7c2);
  if (state.spatial.jumpHeight > 4) {
    scene.ellipse(x - 26, 167, 34, 7).stroke({ color: 0xeaf8f4, width: 3, alpha: 0.85 });
    scene.moveTo(x - 58, 164).quadraticCurveTo(x - 25, 145, x + 5, 164).stroke({ color: 0xeaf8f4, width: 2, alpha: 0.65 });
  }
}
