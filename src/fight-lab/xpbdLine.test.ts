import { describe, expect, it } from "vitest";
import {
  createFightLabState,
  stepFightLab,
  stepSpatialEvent,
  updateFightOutcome,
  updatePrimaryRisk,
  updateRodLoadAndSkill
} from "./createLabState";
import type { FightLabState } from "./types";

function minimumAdjacentDirectionDot(state: FightLabState): number {
  let minimumDot = 1;
  for (let index = 1; index < state.line.nodeCount - 1; index += 1) {
    const firstX = state.line.positionsX[index] - state.line.positionsX[index - 1];
    const firstY = state.line.positionsY[index] - state.line.positionsY[index - 1];
    const secondX = state.line.positionsX[index + 1] - state.line.positionsX[index];
    const secondY = state.line.positionsY[index + 1] - state.line.positionsY[index];
    const denominator = Math.max(0.000001, Math.hypot(firstX, firstY) * Math.hypot(secondX, secondY));
    minimumDot = Math.min(minimumDot, (firstX * secondX + firstY * secondY) / denominator);
  }
  return minimumDot;
}

describe("XPBD fishing line", () => {
  it("keeps endpoints pinned and produces finite telemetry", () => {
    const state = createFightLabState();
    for (let index = 0; index < 240; index += 1) stepFightLab(state, 1 / 120);

    const last = state.line.nodeCount - 1;
    expect(state.line.positionsX[0]).toBeCloseTo(state.rod.tipX, 3);
    expect(state.line.positionsY[0]).toBeCloseTo(state.rod.tipY, 3);
    expect(state.line.positionsX[last]).toBeCloseTo(state.fish.x, 3);
    expect(state.line.positionsY[last]).toBeCloseTo(state.fish.y, 3);
    expect(Number.isFinite(state.line.tension)).toBe(true);
    expect(Number.isFinite(state.line.rodTipTension)).toBe(true);
    expect(Number.isFinite(state.line.fishEndpointTension)).toBe(true);
    expect(Number.isFinite(state.fish.lineForce)).toBe(true);
    expect(Math.hypot(state.fish.forceDirectionX, state.fish.forceDirectionY)).toBeCloseTo(1, 5);
    expect(Math.hypot(state.fish.lineForceDirectionX, state.fish.lineForceDirectionY)).toBeCloseTo(1, 5);
    expect(state.fish.lineForce).toBeCloseTo(state.line.fishEndpointTension * 0.32, 5);
    expect(
      state.fish.forceDirectionX * state.fish.lineForceDirectionX +
      state.fish.forceDirectionY * state.fish.lineForceDirectionY
    ).toBeCloseTo(-1, 5);
    expect(Number.isFinite(state.line.stretchRatio)).toBe(true);
    expect(state.line.actualLength).toBeGreaterThan(0);
  });

  it("is deterministic under fixed time steps", () => {
    const first = createFightLabState();
    const second = createFightLabState();
    for (let index = 0; index < 240; index += 1) {
      stepFightLab(first, 1 / 120);
      stepFightLab(second, 1 / 120);
    }

    expect(Array.from(first.line.positionsX)).toEqual(Array.from(second.line.positionsX));
    expect(Array.from(first.line.positionsY)).toEqual(Array.from(second.line.positionsY));
    expect(first.line.tension).toBe(second.line.tension);
  });

  it("drains player STA under active control and tracks the remaining spool line", () => {
    const state = createFightLabState();
    const initialStamina = state.player.stamina;
    const initialLine = state.reel.lineRemainingMeters;
    state.controls.reeling = true;
    state.controls.rodAxis = 1;

    for (let index = 0; index < 120; index += 1) stepFightLab(state, 1 / 120);

    expect(state.player.stamina).toBeLessThan(initialStamina);
    expect(state.player.exertionRate).toBeGreaterThan(0);
    expect(state.reel.lineRemainingMeters).toBeGreaterThan(initialLine);
    expect(state.reel.lineRemainingMeters).toBeLessThanOrEqual(state.reel.lineCapacityMeters);
  });

  it("treats hook retention as a separate state that falls during slack", () => {
    const state = createFightLabState();
    state.elapsedMs = state.fight.openingGraceSeconds * 1000 + 1;
    state.line.tension = 0;
    const initialRetention = state.fight.hookRetention;

    updateFightOutcome(state, 0.5);

    expect(state.fight.hookRetention).toBeLessThan(initialRetention);
    expect(state.fight.hookRetentionTrend).toBeLessThan(0);
  });

  it("keeps the default opening stable long enough for the player to react", () => {
    const state = createFightLabState();
    for (let index = 0; index < 300; index += 1) {
      stepFightLab(state, 1 / 120);
    }
    expect(state.fight.outcome).toBe("active");
    expect(state.rod.loadRatio).toBeLessThan(1);

    let minimumAdjacentDot = 1;
    for (let index = 1; index < state.line.nodeCount - 1; index += 1) {
      const firstX = state.line.positionsX[index] - state.line.positionsX[index - 1];
      const firstY = state.line.positionsY[index] - state.line.positionsY[index - 1];
      const secondX = state.line.positionsX[index + 1] - state.line.positionsX[index];
      const secondY = state.line.positionsY[index + 1] - state.line.positionsY[index];
      const denominator = Math.max(0.000001, Math.hypot(firstX, firstY) * Math.hypot(secondX, secondY));
      minimumAdjacentDot = Math.min(minimumAdjacentDot, (firstX * secondX + firstY * secondY) / denominator);
    }
    expect(minimumAdjacentDot).toBeGreaterThan(0.25);
  });

  it("lets a softer rod absorb more tip displacement", () => {
    const hardRod = createFightLabState();
    const softRod = createFightLabState();
    hardRod.rod.compliance = 0.04;
    softRod.rod.compliance = 0.22;
    for (let index = 0; index < 240; index += 1) {
      stepFightLab(hardRod, 1 / 120);
      stepFightLab(softRod, 1 / 120);
    }

    expect(softRod.rod.deflection).toBeGreaterThan(hardRod.rod.deflection);
    expect(softRod.rod.deflection).toBeGreaterThan(1);
  });

  it("feeds newly solved line tension back into the rod within the same fixed step", () => {
    const state = createFightLabState();
    state.line.restLength = 300;
    state.line.tension = 0;
    state.rod.deflection = 0;

    stepFightLab(state, 1 / 120);

    expect(state.line.tension).toBeGreaterThan(0);
    expect(state.rod.deflection).toBeGreaterThan(0);
    expect(state.line.positionsX[0]).toBeCloseTo(state.rod.tipX, 3);
    expect(state.line.positionsY[0]).toBeCloseTo(state.rod.tipY, 3);
  });

  it("keeps naturally slack line force small without a geometric tension gate", () => {
    const state = createFightLabState();
    state.line.restLength = 700;
    for (let index = 0; index < 120; index += 1) stepFightLab(state, 1 / 120);

    expect(state.line.tautness).toBe(0);
    expect(state.line.tension).toBeLessThan(1);
    expect(state.rod.loadRatio).toBeLessThan(0.01);
    expect(state.line.endpointDistance).toBeLessThan(state.line.restLength);
  });

  it("cycles fish behavior and spends stamina under load", () => {
    const state = createFightLabState();
    state.line.breakTension = 1_000_000;
    state.rod.maxTension = 1_000_000;
    state.line.minimumHookTension = 0;
    const visited = new Set<string>();
    for (let index = 0; index < 900; index += 1) {
      stepFightLab(state, 1 / 120);
      visited.add(state.fish.behavior);
    }

    expect(visited).toEqual(new Set(["cruise", "pull", "burst", "recover"]));
    expect(state.fish.stamina).toBeLessThan(state.fish.maxStamina);
    expect(Number.isFinite(state.fish.outputForce)).toBe(true);
    expect(state.fish.x).toBeGreaterThanOrEqual(230);
    expect(state.fish.x).toBeLessThanOrEqual(900);
  });

  it("applies movement, rod input, reeling, and automatic drag payout", () => {
    const state = createFightLabState();
    const initialPlayerX = state.player.x;
    const initialAngle = state.rod.angleDeg;
    const initialRestLength = state.line.restLength;
    state.reel.dragThreshold = 1_000_000_000;
    state.player.turnTorque = 1_000_000;
    state.controls.moveAxis = -1;
    state.controls.rodAxis = 1;
    state.controls.reeling = true;
    for (let index = 0; index < 120; index += 1) stepFightLab(state, 1 / 120);

    expect(state.player.x).toBeLessThan(initialPlayerX);
    expect(state.rod.angleDeg).toBeGreaterThan(initialAngle);
    expect(state.line.restLength).toBeLessThan(initialRestLength);

    const payoutState = createFightLabState();
    payoutState.reel.dragThreshold = 80;
    payoutState.line.tension = 400;
    const beforePayout = payoutState.line.restLength;
    stepFightLab(payoutState, 1 / 120);
    expect(payoutState.reel.isPayingOut).toBe(true);
    expect(payoutState.line.restLength).toBeGreaterThan(beforePayout);
  });

  it("lets the default drag relieve sustained fast-retrieve overload", () => {
    const state = createFightLabState();
    state.controls.reeling = true;
    for (let index = 0; index < 480; index += 1) stepFightLab(state, 1 / 120);

    expect(state.fight.outcome).toBe("active");
    expect(state.line.tension).toBeLessThan(state.rod.maxTension);
    expect(state.reel.payoutSpeed).toBeGreaterThan(0);
  });

  it("can complete a controlled landing after reeling a tired fish into the near-shore zone", () => {
    const state = createFightLabState();
    state.controls.reeling = true;
    for (let index = 0; index < 7_200 && state.fight.outcome === "active"; index += 1) {
      stepFightLab(state, 1 / 120);
    }

    expect(state.fight.outcome).toBe("landed");
    expect(state.line.endpointDistance).toBeLessThanOrEqual(215);
    expect(state.fish.stamina).toBeLessThanOrEqual(state.fish.maxStamina * 0.6);
  });

  it("straightens the line as reeling removes geometric slack", () => {
    const state = createFightLabState();
    state.line.breakTension = 1_000_000;
    state.rod.maxTension = 1_000_000;
    state.line.minimumHookTension = 0;
    state.reel.dragThreshold = 1_000_000;
    state.reel.reelForce = 1_000_000;
    state.fish.strength = 10_000;
    state.fish.stamina = 10_000;
    state.fish.endurance = 100;
    state.controls.reeling = true;
    const last = state.line.nodeCount - 1;
    for (let index = 1; index < last; index += 1) {
      const t = index / last;
      state.line.positionsX[index] += Math.sin(t * Math.PI) * 115;
      state.line.positionsY[index] += Math.sin(t * Math.PI * 2) * 70;
      state.line.previousX[index] = state.line.positionsX[index];
      state.line.previousY[index] = state.line.positionsY[index];
    }

    for (let index = 0; index < 720; index += 1) stepFightLab(state, 1 / 120);

    expect(state.line.tautness).toBeGreaterThan(0.9);
    expect(minimumAdjacentDirectionDot(state)).toBeGreaterThan(0.8);
  });

  it("resolves line break, unhook, and controlled landing outcomes", () => {
    const broken = createFightLabState();
    broken.line.tension = broken.line.breakTension + 1;
    updateFightOutcome(broken, broken.fight.breakGraceSeconds);
    expect(broken.fight.outcome).toBe("line-broken");

    const unhooked = createFightLabState();
    unhooked.elapsedMs = unhooked.fight.openingGraceSeconds * 1000 + 1;
    unhooked.line.tension = 0;
    updateFightOutcome(unhooked, unhooked.fight.slackGraceSeconds);
    expect(unhooked.fight.outcome).toBe("unhooked");

    const landed = createFightLabState();
    landed.fish.x = 250;
    landed.fish.stamina = 20;
    landed.line.tension = 120;
    updateFightOutcome(landed, landed.fight.landingHoldSeconds);
    expect(landed.fight.outcome).toBe("landed");

    const rodBroken = createFightLabState();
    rodBroken.rod.loadRatio = 1.1;
    updateFightOutcome(rodBroken, rodBroken.fight.rodBreakGraceSeconds);
    expect(rodBroken.fight.outcome).toBe("rod-broken");
  });

  it("surfaces W5 jump slack as one actionable primary risk", () => {
    const state = createFightLabState();
    state.spatial.profile = "w5-open";
    for (let index = 0; index < 390; index += 1) stepFightLab(state, 1 / 120);

    expect(state.spatial.event).toBe("jump");
    expect(state.spatial.jumpHeight).toBeGreaterThan(0);
    expect(state.spatial.primaryRisk).toBe("jump-slack");
    expect(state.spatial.primaryAction).toContain("收紧余线");
  });

  it("reduces W5 jump slack when the player follows the angle and reels", () => {
    const passive = createFightLabState();
    const responsive = createFightLabState();
    for (const state of [passive, responsive]) {
      state.spatial.profile = "w5-open";
      state.fight.openingGraceSeconds = 2.65;
      state.fight.slackGraceSeconds = 10;
    }
    responsive.controls.reeling = true;
    responsive.controls.rodAxis = 1;

    for (let index = 0; index < 390; index += 1) {
      stepFightLab(passive, 1 / 120);
      stepFightLab(responsive, 1 / 120);
    }

    expect(passive.spatial.event).toBe("jump");
    expect(responsive.spatial.event).toBe("jump");
    expect(responsive.fight.slackSeconds).toBeLessThan(passive.fight.slackSeconds);
  });

  it("surfaces nearshore slack as a distinct primary risk", () => {
    const state = createFightLabState();
    state.spatial.profile = "w5-open";
    state.fish.x = 400;
    state.line.tension = state.line.minimumHookTension;
    state.line.slackRatio = 0.16;
    updatePrimaryRisk(state);

    expect(state.spatial.primaryRisk).toBe("nearshore-slack");
    expect(state.spatial.primaryAction).toContain("保持跟随");
  });

  it("turns nearshore slack into a real one-shot direction event", () => {
    const state = createFightLabState();
    state.spatial.profile = "w5-open";
    state.elapsedMs = 1_000;
    state.fish.x = 420;
    state.fish.y = 280;

    stepSpatialEvent(state, 1 / 120);
    updatePrimaryRisk(state);

    expect(state.spatial.event).toBe("nearshore-turn");
    expect(state.spatial.nearshoreTurnTriggered).toBe(true);
    expect(state.fish.velocityX).toBeLessThanOrEqual(-54);
    expect(state.spatial.primaryRisk).toBe("nearshore-slack");
    expect(state.spatial.primaryAction).toContain("横向跟随");
  });

  it("records sustained nearshore follow separately from a passive turn", () => {
    const passive = createFightLabState();
    const responsive = createFightLabState();
    for (const state of [passive, responsive]) {
      state.spatial.profile = "w5-open";
      state.elapsedMs = 1_000;
      state.fish.x = 420;
      state.fish.y = 280;
      state.line.slackRatio = 0.08;
    }
    responsive.controls.reeling = true;
    responsive.controls.moveAxis = -1;
    responsive.controls.rodAxis = 1;

    for (let index = 0; index < 54; index += 1) {
      stepSpatialEvent(passive, 1 / 120);
      stepSpatialEvent(responsive, 1 / 120);
    }
    updatePrimaryRisk(passive);
    updatePrimaryRisk(responsive);

    expect(passive.spatial.nearshoreResponseSeconds).toBe(0);
    expect(responsive.spatial.nearshoreResponseSeconds).toBeGreaterThanOrEqual(0.44);
    expect(passive.line.restLength).toBeGreaterThan(responsive.line.restLength + 60);
    expect(responsive.spatial.secondaryTrend).toContain("跟随");
    expect(passive.spatial.secondaryTrend).toContain("余线");
  });

  it("rewards sustained lateral structure control with a visible escape window", () => {
    const passive = createFightLabState();
    const responsive = createFightLabState();
    for (const state of [passive, responsive]) {
      state.spatial.profile = "w5-cover";
      state.elapsedMs = 6_000;
      state.spatial.event = "cover-approach";
      state.fish.x = state.spatial.structureX - 10;
      state.fish.y = state.spatial.structureY;
      state.line.tension = state.line.breakTension * 0.5;
    }
    responsive.controls.moveAxis = -1;
    responsive.controls.rodAxis = 1;

    stepSpatialEvent(passive, 0.5);
    stepSpatialEvent(responsive, 0.5);
    expect(responsive.spatial.frictionWear).toBeLessThan(passive.spatial.frictionWear);

    stepSpatialEvent(responsive, 0.5);
    updatePrimaryRisk(responsive);
    expect(responsive.spatial.structureContact).toBe(false);
    expect(responsive.spatial.event).toBe("recover");
    expect(responsive.spatial.structureEscapeProgress).toBe(1);
    expect(responsive.spatial.structureEscapes).toBe(1);
    expect(responsive.spatial.primaryRisk).toBe("recover-window");
    expect(responsive.spatial.primaryAction).toContain("稳定收线");
  });

  it("keeps jump slack and structure friction as distinct failure causes", () => {
    const jump = createFightLabState();
    jump.elapsedMs = jump.fight.openingGraceSeconds * 1000 + 1;
    jump.spatial.profile = "w5-open";
    jump.spatial.event = "jump";
    jump.line.tension = 0;
    jump.fight.slackSeconds = jump.fight.slackGraceSeconds;
    updateFightOutcome(jump, 1 / 120);
    expect(jump.fight.outcome).toBe("unhooked");
    expect(jump.spatial.failureCause).toBe("jump-slack");

    const cover = createFightLabState();
    cover.spatial.profile = "w5-cover";
    cover.spatial.structureContact = true;
    cover.spatial.frictionWear = 1;
    updateFightOutcome(cover, 1 / 120);
    expect(cover.fight.outcome).toBe("line-broken");
    expect(cover.spatial.failureCause).toBe("structure-friction");
  });

  it("separates rod power, action, and maximum tension responsibilities", () => {
    const hard = createFightLabState({ rodPower: "hard", rodAction: "moderate" });
    const soft = createFightLabState({ rodPower: "soft", rodAction: "moderate" });
    const fast = createFightLabState({ rodPower: "medium", rodAction: "fast" });
    const slow = createFightLabState({ rodPower: "medium", rodAction: "slow" });
    const lightLoad = createFightLabState({ rodLoadPreset: "light", fullBendStability: false });
    const heavyLoad = createFightLabState({ rodLoadPreset: "heavy", fullBendStability: false });
    for (const state of [hard, soft, fast, slow, lightLoad, heavyLoad]) {
      state.line.breakTension = 1_000_000;
      state.fight.rodBreakGraceSeconds = 1_000_000;
      state.line.minimumHookTension = 0;
      state.line.restLength = 390;
    }
    for (let index = 0; index < 300; index += 1) {
      for (const state of [hard, soft, fast, slow, lightLoad, heavyLoad]) stepFightLab(state, 1 / 120);
    }

    expect(soft.rod.deflection).toBeGreaterThan(hard.rod.deflection);
    const sampleIndex = Math.round((fast.rod.pointsX.length - 1) * 0.5);
    const s = sampleIndex / (fast.rod.pointsX.length - 1);
    const fastNominalX = fast.rod.baseX + (fast.rod.nominalTipX - fast.rod.baseX) * s;
    const fastNominalY = fast.rod.baseY + (fast.rod.nominalTipY - fast.rod.baseY) * s;
    const slowNominalX = slow.rod.baseX + (slow.rod.nominalTipX - slow.rod.baseX) * s;
    const slowNominalY = slow.rod.baseY + (slow.rod.nominalTipY - slow.rod.baseY) * s;
    const fastMidBend = Math.hypot(fast.rod.pointsX[sampleIndex] - fastNominalX, fast.rod.pointsY[sampleIndex] - fastNominalY);
    const slowMidBend = Math.hypot(slow.rod.pointsX[sampleIndex] - slowNominalX, slow.rod.pointsY[sampleIndex] - slowNominalY);
    expect(slowMidBend).toBeGreaterThan(fastMidBend + 1);
    expect(lightLoad.rod.deflection).toBeCloseTo(heavyLoad.rod.deflection, 5);
    expect(lightLoad.rod.maxTension).not.toBe(heavyLoad.rod.maxTension);
  });

  it("keeps rod curvature turning in one direction for every action preset", () => {
    for (const rodAction of ["fast", "moderate", "slow"] as const) {
      const state = createFightLabState({ rodAction });
      state.line.breakTension = 1_000_000;
      state.rod.maxTension = 1_000_000;
      state.line.minimumHookTension = 0;
      state.line.restLength = 390;
      for (let index = 0; index < 180; index += 1) stepFightLab(state, 1 / 120);

      let turnDirection = 0;
      for (let index = 1; index < state.rod.pointsX.length - 1; index += 1) {
        const firstX = state.rod.pointsX[index] - state.rod.pointsX[index - 1];
        const firstY = state.rod.pointsY[index] - state.rod.pointsY[index - 1];
        const secondX = state.rod.pointsX[index + 1] - state.rod.pointsX[index];
        const secondY = state.rod.pointsY[index + 1] - state.rod.pointsY[index];
        const cross = firstX * secondY - firstY * secondX;
        if (Math.abs(cross) <= 0.0001) continue;
        if (turnDirection === 0) turnDirection = Math.sign(cross);
        expect(cross * turnDirection).toBeGreaterThanOrEqual(-0.0001);
      }
      expect(turnDirection).not.toBe(0);
    }
  });

  it("triggers full-bend stability without changing physical tension", () => {
    const equipped = createFightLabState({ fullBendStability: true });
    const unequipped = createFightLabState({ fullBendStability: false });
    for (const state of [equipped, unequipped]) {
      state.rod.bendRatio = 0.8;
      state.line.tension = 180;
      state.line.tensionRate = 1_500;
      updateRodLoadAndSkill(state, state.rod.fullBendHoldSeconds + 0.01);
    }
    expect(equipped.rod.fullBendSkillActive).toBe(true);
    expect(unequipped.rod.fullBendSkillActive).toBe(false);

    const tensionBefore = equipped.line.tension;
    updateFightOutcome(equipped, 0.2);
    updateFightOutcome(unequipped, 0.2);
    expect(equipped.line.tension).toBe(tensionBefore);
    expect(equipped.fight.slackSeconds).toBeLessThan(unequipped.fight.slackSeconds);
    expect(equipped.fight.preventedUnhookRisk).toBeGreaterThan(0);
  });

  it("applies ground force, turn torque, and reel resistance formulas", () => {
    const movement = createFightLabState();
    movement.line.tension = movement.player.groundForce * 0.5;
    movement.controls.moveAxis = -1;
    stepFightLab(movement, 1 / 120);
    expect(movement.player.moveRetention).toBeCloseTo(0.5, 4);

    const turn = createFightLabState();
    turn.line.breakTension = 1_000_000;
    turn.rod.maxTension = 1_000_000;
    turn.line.tension = 400;
    turn.controls.rodAxis = 1;
    stepFightLab(turn, 1 / 120);
    expect(turn.rod.torqueResistance).toBeGreaterThan(turn.player.turnTorque);
    expect(turn.rod.turnSpeed).toBeLessThan(0);

    const freeReel = createFightLabState();
    freeReel.controls.reeling = true;
    stepFightLab(freeReel, 1 / 120);
    expect(freeReel.reel.speedRetention).toBe(1);
    expect(freeReel.reel.retrieveSpeed).toBeGreaterThan(50);

    const loadedReel = createFightLabState();
    loadedReel.line.breakTension = 1_000_000;
    loadedReel.rod.maxTension = 1_000_000;
    loadedReel.line.tension = 400;
    loadedReel.controls.reeling = true;
    stepFightLab(loadedReel, 1 / 120);
    expect(loadedReel.reel.speedRetention).toBe(0);
    expect(loadedReel.reel.retrieveSpeed).toBe(0);
  });

  it("keeps all supported node counts finite", () => {
    for (const nodeCount of [16, 32, 64, 128] as const) {
      const state = createFightLabState({ nodeCount });
      state.line.breakTension = 1_000_000;
      state.line.minimumHookTension = 0;
      for (let index = 0; index < 240; index += 1) stepFightLab(state, 1 / 120);
      expect(state.line.positionsX).toHaveLength(nodeCount);
      expect(Number.isFinite(state.line.tension)).toBe(true);
      expect(Number.isFinite(state.line.stretchRatio)).toBe(true);
    }
  });

  it("makes high-extension line reduce the same scripted peak tension", () => {
    const low = createFightLabState({ linePreset: "low" });
    const high = createFightLabState({ linePreset: "high" });
    low.line.breakTension = 1_000_000;
    high.line.breakTension = 1_000_000;
    low.line.minimumHookTension = 0;
    high.line.minimumHookTension = 0;
    let lowPeak = 0;
    let highPeak = 0;
    for (let index = 0; index < 600; index += 1) {
      stepFightLab(low, 1 / 120);
      stepFightLab(high, 1 / 120);
      lowPeak = Math.max(lowPeak, low.line.tension);
      highPeak = Math.max(highPeak, high.line.tension);
    }
    expect(highPeak).toBeLessThan(lowPeak);
  });

  it("benchmarks the supported node counts within the TypeScript prototype budget", () => {
    const results: Array<{ nodes: number; milliseconds: number }> = [];
    for (const nodeCount of [16, 32, 64, 128] as const) {
      const state = createFightLabState({ nodeCount });
      state.line.breakTension = 1_000_000;
      state.line.minimumHookTension = 0;
      const startedAt = performance.now();
      for (let index = 0; index < 1200; index += 1) stepFightLab(state, 1 / 120);
      const milliseconds = performance.now() - startedAt;
      results.push({ nodes: nodeCount, milliseconds });
      expect(milliseconds).toBeLessThan(1500);
    }
    console.info("XPBD benchmark (1200 fixed steps)", results);
  });
});
