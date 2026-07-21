import type {
  FightLabState,
  FightLabTextState,
  LinePreset,
  RodAction,
  RodLoadPreset,
  RodPower
} from "./types";
import { adjustXpbdLineRestLength, initializeXpbdLine, stepXpbdLine } from "./xpbdLine";
import type { V7RuntimeView } from "../domain/v7RuntimeView";
import type { FightRiskProfile } from "./types";

export const LAB_WIDTH = 960;
export const LAB_HEIGHT = 600;

export interface FightLabConfiguration {
  linePreset: LinePreset;
  rodPower: RodPower;
  rodAction: RodAction;
  rodLoadPreset: RodLoadPreset;
  fullBendStability: boolean;
  nodeCount: 16 | 32 | 64 | 128;
}

const LINE_PRESETS: Record<LinePreset, { stretch: number; damping: number }> = {
  low: { stretch: 0.025, damping: 0.05 },
  medium: { stretch: 0.06, damping: 0.08 },
  high: { stretch: 0.12, damping: 0.14 }
};

const ROD_POWER_PRESETS: Record<RodPower, { compliance: number; responseRate: number }> = {
  hard: { compliance: 0.07, responseRate: 17 },
  medium: { compliance: 0.16, responseRate: 14 },
  soft: { compliance: 0.27, responseRate: 11 }
};

const ROD_ACTION_PRESETS: Record<RodAction, { actionStart: number; actionExponent: number }> = {
  fast: { actionStart: 0.65, actionExponent: 1.2 },
  moderate: { actionStart: 0.45, actionExponent: 1.12 },
  slow: { actionStart: 0.2, actionExponent: 1.04 }
};

const ROD_LOAD_PRESETS: Record<RodLoadPreset, number> = {
  light: 160,
  standard: 420,
  heavy: 560
};

const ROD_SAMPLE_COUNT = 24;
const ROD_LENGTH_PX = 162;
const ROD_LENGTH_METERS = 2.1;
const ROD_MAX_DEFLECTION = 52;
const FULL_BEND_MIN = 0.67;
const ROD_DANGER_LOAD = 0.9;
const FULL_BEND_STABILITY_REDUCTION = 0.55;
const TORQUE_CALIBRATION = 0.11;
const REEL_CALIBRATION = 0.2;
const REFERENCE_GEAR_RATIO = 5.2;
const REFERENCE_SPOOL_RADIUS = 0.018;
const LINE_PIXELS_PER_METER = 52;
const DRAG_PAYOUT_RATE = 72;
const MAX_DRAG_PAYOUT_SPEED = 96;
const NEARSHORE_UNMANAGED_SLACK_RATE = 160;
const ROD_LINE_COUPLING_RELAXATION = 0.62;
const FISH_LINE_FORCE_TRANSFER = 0.32;
const ROD_MAX_BEND_ANGLE = Math.PI * 0.68;
const EPSILON = 0.000001;

export function createFightLabState(configuration: Partial<FightLabConfiguration> = {}): FightLabState {
  const resolved: FightLabConfiguration = {
    linePreset: configuration.linePreset ?? "medium",
    rodPower: configuration.rodPower ?? "medium",
    rodAction: configuration.rodAction ?? "moderate",
    rodLoadPreset: configuration.rodLoadPreset ?? "standard",
    fullBendStability: configuration.fullBendStability ?? true,
    nodeCount: configuration.nodeCount ?? 32
  };
  const linePreset = LINE_PRESETS[resolved.linePreset];
  const rodPower = ROD_POWER_PRESETS[resolved.rodPower];
  const rodAction = ROD_ACTION_PRESETS[resolved.rodAction];
  const state: FightLabState = {
    mode: "debug",
    paused: false,
    elapsedMs: 0,
    runtimeConfig: {
      appliedSource: "seed-candidate",
      configRevision: "runtime-seed-adapter-v2",
      successDurationTargetSeconds: null,
      failureDurationTargetSeconds: null,
      burstForceMultiplier: 1,
      nearshoreTurnSeconds: 1.35,
      structurePressureMultiplier: 1
    },
    configuration: {
      linePreset: resolved.linePreset,
      rodPower: resolved.rodPower,
      rodAction: resolved.rodAction,
      rodLoadPreset: resolved.rodLoadPreset,
      fullBendStability: resolved.fullBendStability
    },
    player: {
      x: 128,
      y: 178,
      baseMoveSpeed: 72,
      groundForce: 390,
      moveRetention: 1,
      turnTorque: 72,
      baseTurnSpeed: 48,
      backTurnMax: 28,
      stamina: 100,
      maxStamina: 100,
      exertionRate: 0,
      recoveryRate: 4.5
    },
    controls: { moveAxis: 0, rodAxis: 0, reeling: false },
    rod: {
      power: resolved.rodPower,
      action: resolved.rodAction,
      lengthPx: ROD_LENGTH_PX,
      lengthMeters: ROD_LENGTH_METERS,
      angleDeg: 34,
      baseX: 146,
      baseY: 173,
      nominalTipX: 262,
      nominalTipY: 89,
      tipX: 262,
      tipY: 89,
      compliance: rodPower.compliance,
      deflection: 0,
      maxDeflection: ROD_MAX_DEFLECTION,
      maxTension: ROD_LOAD_PRESETS[resolved.rodLoadPreset],
      loadRatio: 0,
      bendRatio: 0,
      fullBend: false,
      fullBendSeconds: 0,
      fullBendHoldSeconds: 0.35,
      fullBendSkillActive: false,
      actionStart: rodAction.actionStart,
      actionExponent: rodAction.actionExponent,
      responseRate: rodPower.responseRate,
      torqueResistance: 0,
      turnSpeed: 0,
      relativeLoad: 0,
      fatigueRate: 0,
      pointsX: new Float32Array(ROD_SAMPLE_COUNT),
      pointsY: new Float32Array(ROD_SAMPLE_COUNT),
      curvatureWeights: new Float32Array(ROD_SAMPLE_COUNT - 1)
    },
    fish: {
      x: 728,
      y: 350,
      velocityX: 0,
      velocityY: 0,
      behavior: "cruise",
      behaviorElapsed: 0,
      strength: 100,
      endurance: 1,
      outputForce: 0,
      forceDirectionX: 1,
      forceDirectionY: 0,
      forceDirectionDeg: 0,
      lineForce: 0,
      lineForceDirectionX: -1,
      lineForceDirectionY: 0,
      lineForceDirectionDeg: 180,
      stamina: 100,
      maxStamina: 100
    },
    line: {
      nodeCount: resolved.nodeCount,
      restLength: 525,
      actualLength: 525,
      endpointDistance: 525,
      stretchRatio: 0,
      slackRatio: 0,
      tautness: 1,
      localTension: 0,
      rodTipTension: 0,
      fishEndpointTension: 0,
      tension: 0,
      previousTension: 0,
      tensionRate: 0,
      breakTension: 520,
      minimumHookTension: 24,
      stretchAtReferenceLoad: linePreset.stretch,
      axialDamping: linePreset.damping,
      segmentRestLength: 0,
      segmentRestLengths: new Float32Array(0),
      positionsX: new Float32Array(0),
      positionsY: new Float32Array(0),
      previousX: new Float32Array(0),
      previousY: new Float32Array(0),
      inverseMass: new Float32Array(0),
      lambdas: new Float32Array(0),
      bendingLambdas: new Float32Array(0)
    },
    reel: {
      dragThreshold: 220,
      gearRatio: 5.2,
      spoolDiameterMeters: 0.036,
      reelForce: 75,
      baseHandleSpeed: 1.9,
      resistance: 0,
      speedRetention: 1,
      effectiveHandleSpeed: 1.9,
      retrievePerTurnMeters: 0,
      retrieveSpeed: 0,
      payoutSpeed: 0,
      isPayingOut: false,
      relativeLoad: 0,
      fatigueRate: 0,
      lineCapacityMeters: 96,
      lineRemainingMeters: 96 - 525 / LINE_PIXELS_PER_METER
    },
    spatial: {
      profile: "foundation",
      event: "steady",
      eventElapsed: 0,
      jumpHeight: 0,
      structureX: 820,
      structureY: 350,
      structureRadius: 75,
      structureDistance: 999,
      structureContact: false,
      structureContactSeconds: 0,
      structureEscapeProgress: 0,
      structureEscapeUntilMs: 0,
      structureEscapes: 0,
      frictionWear: 0,
      nearshoreTurnTriggered: false,
      nearshoreTurnDirection: 1,
      nearshoreResponseSeconds: 0,
      nearshoreSlackPeak: 0,
      primaryRisk: "steady",
      primaryLabel: "张力稳定",
      primaryAction: "根据鱼的方向稳定收线",
      secondaryTrend: "暂无迫近失败",
      failureCause: undefined
    },
    fight: {
      outcome: "active",
      overTensionSeconds: 0,
      rodOverloadSeconds: 0,
      slackSeconds: 0,
      unhookRiskRate: 0,
      preventedUnhookRisk: 0,
      landingProgress: 0,
      openingGraceSeconds: 1.2,
      breakGraceSeconds: 0.32,
      rodBreakGraceSeconds: 0.35,
      slackGraceSeconds: 1.35,
      landingHoldSeconds: 1.1,
      strikeQuality: "normal",
      strikeTimingMs: 0,
      hookRetention: 0.68,
      hookRetentionTrend: 0
    },
    performance: {
      fps: 60,
      physicsMs: 0
    }
  };
  updateRodGeometry(state, 0);
  updateReelTelemetry(state);
  initializeXpbdLine(state);
  return state;
}

export function applyV7RuntimeViewToFightLab(state: FightLabState, view: V7RuntimeView | undefined, profile: FightRiskProfile): void {
  const duration = view?.values?.["fight.duration_distribution"];
  const behavior = view?.values?.["fight.behavior_profile"];
  if (!view || !duration || !behavior) return;
  const durationScale = clamp(duration.successP50Seconds / 42, 0.5, 2);
  state.fish.endurance = Math.min(3.2, state.fish.endurance * durationScale);
  const selected = profile === "w5-cover" ? behavior.cover : behavior.openWater;
  state.runtimeConfig = {
    appliedSource: view.appliedSource,
    configRevision: view.configRevision,
    successDurationTargetSeconds: duration.successP50Seconds,
    failureDurationTargetSeconds: duration.failureP50Seconds,
    burstForceMultiplier: selected.burstForceMultiplier,
    nearshoreTurnSeconds: profile === "w5-cover" ? state.runtimeConfig.nearshoreTurnSeconds : behavior.openWater.nearshoreTurnSeconds,
    structurePressureMultiplier: profile === "w5-cover" ? behavior.cover.structurePressureMultiplier : 1
  };
}

export function stepFightLab(state: FightLabState, dtSeconds: number): void {
  if (state.fight.outcome !== "active") return;
  state.elapsedMs += dtSeconds * 1000;
  stepPlayerControls(state, dtSeconds);
  stepFish(state, dtSeconds);
  stepSpatialEvent(state, dtSeconds);
  const stepStartDeflection = state.rod.deflection;
  let coupledTension = state.line.tension;
  updateRodGeometry(state, dtSeconds, coupledTension, stepStartDeflection);
  stepXpbdLine(state, dtSeconds, (tensionEstimate) => {
    coupledTension += (tensionEstimate - coupledTension) * ROD_LINE_COUPLING_RELAXATION;
    updateRodGeometry(state, dtSeconds, coupledTension, stepStartDeflection);
  });
  updateFishForceTelemetry(state);
  updateRodLoadAndSkill(state, dtSeconds);
  updatePrimaryRisk(state);
  updateFightOutcome(state, dtSeconds);
}

export function updateFightOutcome(state: FightLabState, dtSeconds: number): void {
  const fight = state.fight;
  if (fight.outcome !== "active") return;

  if (state.line.tension > state.line.breakTension) fight.overTensionSeconds += dtSeconds;
  else fight.overTensionSeconds = Math.max(0, fight.overTensionSeconds - dtSeconds * 1.8);

  if (state.rod.loadRatio >= 1) fight.rodOverloadSeconds += dtSeconds;
  else fight.rodOverloadSeconds = Math.max(0, fight.rodOverloadSeconds - dtSeconds * 1.8);

  const openingGraceActive = state.elapsedMs < fight.openingGraceSeconds * 1000;
  const slackRisk = !openingGraceActive && state.line.tension < state.line.minimumHookTension ? 1 : 0;
  const fluctuationRisk = clamp((Math.abs(state.line.tensionRate) - 520) / 1100, 0, 0.35);
  const jumpResponse = state.controls.reeling && Math.abs(state.controls.rodAxis) > 0
    ? 0.35
    : state.controls.reeling
      ? 0.62
      : 1;
  const jumpRisk = state.spatial.event === "jump" ? 0.82 * jumpResponse : 0;
  const baseRiskRate = Math.max(slackRisk, fluctuationRisk, jumpRisk);
  const finalRiskRate = state.rod.fullBendSkillActive
    ? baseRiskRate * (1 - FULL_BEND_STABILITY_REDUCTION)
    : baseRiskRate;
  fight.unhookRiskRate = finalRiskRate;
  fight.preventedUnhookRisk += Math.max(0, baseRiskRate - finalRiskRate) * dtSeconds;
  if (finalRiskRate > 0) fight.slackSeconds += finalRiskRate * dtSeconds;
  else fight.slackSeconds = Math.max(0, fight.slackSeconds - dtSeconds * 1.2);

  const overloadHookLoss = state.line.tension > Math.min(state.line.breakTension, state.rod.maxTension) * 0.86 ? 0.025 : 0;
  const stableHookRecovery = finalRiskRate === 0 && state.line.tension >= state.line.minimumHookTension ? 0.006 : 0;
  fight.hookRetentionTrend = stableHookRecovery - finalRiskRate * 0.18 - overloadHookLoss;
  fight.hookRetention = clamp(fight.hookRetention + fight.hookRetentionTrend * dtSeconds, 0, 1);

  const closeEnoughToLand =
    state.fish.x <= 275 ||
    (state.fish.x <= 440 && state.line.endpointDistance <= 215);
  const controlledLanding =
    closeEnoughToLand &&
    state.fish.stamina <= state.fish.maxStamina * 0.6 &&
    state.line.tension >= state.line.minimumHookTension &&
    state.line.tension <= Math.min(state.line.breakTension, state.rod.maxTension) * 0.82;
  if (controlledLanding) fight.landingProgress += dtSeconds;
  else fight.landingProgress = Math.max(0, fight.landingProgress - dtSeconds * 1.5);

  if (state.spatial.frictionWear >= 1) fight.outcome = "line-broken";
  else if (fight.overTensionSeconds >= fight.breakGraceSeconds) fight.outcome = "line-broken";
  else if (fight.rodOverloadSeconds >= fight.rodBreakGraceSeconds) fight.outcome = "rod-broken";
  else if (fight.slackSeconds >= fight.slackGraceSeconds || fight.hookRetention <= 0) fight.outcome = "unhooked";
  else if (fight.landingProgress >= fight.landingHoldSeconds) fight.outcome = "landed";

  if (fight.outcome !== "active") {
    if (fight.outcome === "line-broken") {
      state.spatial.failureCause = state.spatial.frictionWear >= 1 ? "structure-friction" : "over-tension";
    } else if (fight.outcome === "rod-broken") {
      state.spatial.failureCause = "rod-overload";
    } else if (fight.outcome === "unhooked") {
      state.spatial.failureCause = state.spatial.event === "jump"
        ? "jump-slack"
        : state.spatial.event === "nearshore-turn" || state.spatial.primaryRisk === "nearshore-slack"
          ? "nearshore-slack"
          : undefined;
    }
    state.paused = true;
  }
}

function stepPlayerControls(state: FightLabState, dtSeconds: number): void {
  const player = state.player;
  const rod = state.rod;
  const staminaRatio = player.stamina / Math.max(player.maxStamina, EPSILON);
  const controlEfficiency = clamp(0.58 + staminaRatio * 0.42, 0.58, 1);
  const lineDirectionX = state.fish.x - player.x;
  const lineDirectionY = state.fish.y - player.y;
  const lineLength = Math.max(EPSILON, Math.hypot(lineDirectionX, lineDirectionY));
  const normalizedLineX = lineDirectionX / lineLength;
  const desiredVelocityX = state.controls.moveAxis * player.baseMoveSpeed * controlEfficiency;
  const movingAway = desiredVelocityX * normalizedLineX < 0;
  player.moveRetention = movingAway ? clamp(1 - state.line.tension / Math.max(player.groundForce, EPSILON), 0, 1) : 1;
  player.x += desiredVelocityX * player.moveRetention * dtSeconds;
  player.x = clamp(player.x, 72, 158);

  rod.torqueResistance = Math.abs(state.line.tension) * rod.lengthMeters * TORQUE_CALIBRATION;
  rod.relativeLoad = clamp(rod.torqueResistance / Math.max(player.turnTorque, EPSILON), 0, 3);
  rod.fatigueRate = Math.abs(state.controls.rodAxis) * (1.2 + 1.5 * Math.pow(rod.relativeLoad, 1.65));
  if (state.controls.rodAxis > 0) {
    if (player.turnTorque >= rod.torqueResistance) {
      const retention = clamp((player.turnTorque - rod.torqueResistance) / player.turnTorque, 0, 1);
      rod.turnSpeed = player.baseTurnSpeed * retention * controlEfficiency;
    } else {
      const back = clamp((rod.torqueResistance - player.turnTorque) / Math.max(rod.torqueResistance, EPSILON), 0, 1);
      rod.turnSpeed = -player.backTurnMax * back;
    }
  } else if (state.controls.rodAxis < 0) {
    rod.turnSpeed = -player.baseTurnSpeed * controlEfficiency;
  } else {
    rod.turnSpeed = 0;
  }
  rod.angleDeg = clamp(rod.angleDeg + rod.turnSpeed * dtSeconds, 14, 76);

  updateReelTelemetry(state);
  let restLengthDelta = 0;
  if (state.controls.reeling) restLengthDelta -= state.reel.retrieveSpeed * dtSeconds;

  const overload = Math.max(0, state.line.tension - state.reel.dragThreshold);
  const overloadRatio = overload / Math.max(1, state.reel.dragThreshold);
  state.reel.payoutSpeed = Math.min(MAX_DRAG_PAYOUT_SPEED, overloadRatio * DRAG_PAYOUT_RATE);
  state.reel.isPayingOut = state.reel.payoutSpeed > 0.1;
  restLengthDelta += state.reel.payoutSpeed * dtSeconds;
  adjustXpbdLineRestLength(state, restLengthDelta);
  state.reel.lineRemainingMeters = clamp(
    state.reel.lineCapacityMeters - state.line.restLength / LINE_PIXELS_PER_METER,
    0,
    state.reel.lineCapacityMeters
  );

  const effort =
    Math.abs(state.controls.moveAxis) * 0.4 +
    Math.abs(state.controls.rodAxis) * (0.45 + rod.relativeLoad * 0.55) +
    (state.controls.reeling ? 0.5 + state.reel.relativeLoad * 0.5 : 0);
  player.exertionRate = effort > 0.05 ? 1.8 + effort * 2.2 : 0;
  const staminaDelta = player.exertionRate > 0
    ? -player.exertionRate * dtSeconds
    : player.recoveryRate * dtSeconds;
  player.stamina = clamp(player.stamina + staminaDelta, 0, player.maxStamina);
}

function updateReelTelemetry(state: FightLabState): void {
  const reel = state.reel;
  const spoolRadius = reel.spoolDiameterMeters / 2;
  reel.resistance =
    state.line.tension *
    REEL_CALIBRATION *
    (reel.gearRatio / REFERENCE_GEAR_RATIO) *
    (spoolRadius / REFERENCE_SPOOL_RADIUS);
  reel.speedRetention =
    reel.resistance <= EPSILON ? 1 : clamp(reel.reelForce / reel.resistance - 1, 0, 1);
  reel.effectiveHandleSpeed = reel.baseHandleSpeed * reel.speedRetention;
  reel.effectiveHandleSpeed *= clamp(0.58 + state.player.stamina / Math.max(state.player.maxStamina, EPSILON) * 0.42, 0.58, 1);
  reel.retrievePerTurnMeters = Math.PI * reel.spoolDiameterMeters * reel.gearRatio;
  reel.retrieveSpeed = reel.effectiveHandleSpeed * reel.retrievePerTurnMeters * LINE_PIXELS_PER_METER;
  reel.relativeLoad = clamp(reel.resistance / Math.max(reel.reelForce, EPSILON), 0, 3);
  reel.fatigueRate = state.controls.reeling ? 1.1 + 1.4 * Math.pow(reel.relativeLoad, 1.65) : 0;
}

const BEHAVIOR_FORCE: Record<FightLabState["fish"]["behavior"], number> = {
  cruise: 0.28,
  pull: 0.72,
  burst: 1.28,
  recover: 0.1
};

const BEHAVIOR_STAMINA: Record<FightLabState["fish"]["behavior"], number> = {
  cruise: -0.5,
  pull: -5.5,
  burst: -17,
  recover: 10
};

function stepFish(state: FightLabState, dtSeconds: number): void {
  const fish = state.fish;
  fish.behaviorElapsed += dtSeconds;
  updateFishBehavior(fish);

  fish.maxStamina = 100 * fish.endurance;
  const staminaRatio = fish.stamina / Math.max(1, fish.maxStamina);
  const staminaMultiplier = 0.42 + 0.58 * Math.pow(staminaRatio, 0.7);
  const behaviorMultiplier = fish.behavior === "burst" ? state.runtimeConfig.burstForceMultiplier : 1;
  fish.outputForce = fish.strength * BEHAVIOR_FORCE[fish.behavior] * behaviorMultiplier * staminaMultiplier;
  fish.stamina = clamp(
    fish.stamina + BEHAVIOR_STAMINA[fish.behavior] * dtSeconds,
    0,
    fish.maxStamina
  );

  const { directionX, directionY } = updateFishForceTelemetry(state);
  const netForce = fish.outputForce - fish.lineForce;
  const swimWave = Math.sin((state.elapsedMs / 1000) * 1.7) * (fish.behavior === "burst" ? 46 : 22);
  const accelerationX = directionX * netForce * 0.72 - directionY * swimWave;
  const accelerationY = directionY * netForce * 0.42 + directionX * swimWave;
  const waterDrag = Math.exp(-2.1 * dtSeconds);
  fish.velocityX = (fish.velocityX + accelerationX * dtSeconds) * waterDrag;
  fish.velocityY = (fish.velocityY + accelerationY * dtSeconds) * waterDrag;
  fish.x += fish.velocityX * dtSeconds;
  fish.y += fish.velocityY * dtSeconds;

  constrainFishToWater(fish);
}

export function stepSpatialEvent(state: FightLabState, dtSeconds: number): void {
  const spatial = state.spatial;
  if (spatial.profile === "foundation") {
    spatial.event = "steady";
    spatial.eventElapsed = 0;
    spatial.jumpHeight = 0;
    spatial.structureContact = false;
    spatial.structureContactSeconds = 0;
    spatial.structureEscapeProgress = 0;
    spatial.structureDistance = 999;
    spatial.frictionWear = Math.max(0, spatial.frictionWear - dtSeconds * 0.08);
    return;
  }

  const cycleSeconds = (state.elapsedMs / 1000) % 11;
  const escapeRecoveryActive = state.elapsedMs < spatial.structureEscapeUntilMs;
  const continuingNearshoreTurn = spatial.event === "nearshore-turn" && spatial.eventElapsed < state.runtimeConfig.nearshoreTurnSeconds;
  let nextEvent: FightLabState["spatial"]["event"] = continuingNearshoreTurn
    ? "nearshore-turn"
    : escapeRecoveryActive
      ? "recover"
      : cycleSeconds >= 2.7 && cycleSeconds < 4.15
    ? "jump"
    : spatial.profile === "w5-cover" && cycleSeconds >= 5.2 && cycleSeconds < 8.4
      ? "cover-approach"
      : cycleSeconds >= 8.4 && cycleSeconds < 9.7
        ? "recover"
        : "steady";

  if (!spatial.nearshoreTurnTriggered && state.fish.x < 440 && (nextEvent === "steady" || nextEvent === "recover")) {
    nextEvent = "nearshore-turn";
  }

  if (spatial.event !== nextEvent) {
    spatial.event = nextEvent;
    spatial.eventElapsed = 0;
    if (nextEvent === "jump") {
      adjustXpbdLineRestLength(state, 20);
      state.fish.velocityY -= 42;
    } else if (nextEvent === "nearshore-turn") {
      spatial.nearshoreTurnTriggered = true;
      spatial.nearshoreTurnDirection = state.fish.y <= LAB_HEIGHT * 0.58 ? 1 : -1;
      state.fish.velocityX = Math.min(state.fish.velocityX, -54);
      state.fish.velocityY += spatial.nearshoreTurnDirection * 82;
    }
  } else {
    spatial.eventElapsed += dtSeconds;
  }

  if (spatial.event === "jump") {
    const progress = clamp(spatial.eventElapsed / 1.45, 0, 1);
    spatial.jumpHeight = Math.sin(progress * Math.PI) * 186;
  } else {
    spatial.jumpHeight = Math.max(0, spatial.jumpHeight - dtSeconds * 260);
  }

  if (spatial.event === "nearshore-turn") {
    const followingAngle = Math.abs(state.controls.rodAxis) > 0 || Math.abs(state.controls.moveAxis) > 0;
    const responding = state.controls.reeling && followingAngle;
    state.fish.velocityX -= 36 * dtSeconds;
    state.fish.velocityY += spatial.nearshoreTurnDirection * 54 * dtSeconds;
    if (!state.controls.reeling && !followingAngle) adjustXpbdLineRestLength(state, NEARSHORE_UNMANAGED_SLACK_RATE * dtSeconds);
    spatial.nearshoreSlackPeak = Math.max(spatial.nearshoreSlackPeak, state.line.slackRatio);
    if (responding) {
      spatial.nearshoreResponseSeconds += dtSeconds;
    }
  }

  const dx = spatial.structureX - state.fish.x;
  const dy = spatial.structureY - state.fish.y;
  spatial.structureDistance = Math.hypot(dx, dy);
  if (spatial.event === "cover-approach") {
    const distance = Math.max(EPSILON, spatial.structureDistance);
    const lateralResponse = state.controls.moveAxis < 0 || state.controls.rodAxis > 0;
    const response = lateralResponse ? 0.38 : 1;
    state.fish.velocityX += (dx / distance) * 92 * state.runtimeConfig.structurePressureMultiplier * response * dtSeconds;
    state.fish.velocityY += (dy / distance) * 72 * state.runtimeConfig.structurePressureMultiplier * response * dtSeconds;
    if (lateralResponse) {
      state.fish.velocityX -= (dx / distance) * 44 * dtSeconds;
      state.fish.velocityY -= (dy / distance) * 34 * dtSeconds;
    }
  }

  spatial.structureContact = spatial.profile === "w5-cover" &&
    spatial.event === "cover-approach" &&
    spatial.structureDistance <= spatial.structureRadius;
  const enterEscapeRecovery = () => {
    const distance = Math.max(EPSILON, spatial.structureDistance);
    spatial.structureContact = false;
    spatial.event = "recover";
    spatial.eventElapsed = 0;
    spatial.structureEscapeProgress = 1;
    spatial.structureEscapeUntilMs = state.elapsedMs + 1800;
    spatial.structureEscapes += 1;
    state.fish.velocityX -= (dx / distance) * 105;
    state.fish.velocityY -= (dy / distance) * 78;
    state.fish.outputForce *= 0.62;
  };
  if (spatial.structureContact) {
    spatial.event = "friction";
    spatial.structureContactSeconds += dtSeconds;
    const moveResponse = state.controls.moveAxis < 0;
    const rodResponse = state.controls.rodAxis > 0;
    const responseStrength = moveResponse && rodResponse ? 1 : moveResponse || rodResponse ? 0.55 : 0;
    const response = 1 - responseStrength * 0.82;
    const load = clamp(state.line.tension / Math.max(1, state.line.breakTension * 0.7), 0.2, 1.4);
    spatial.frictionWear = clamp(spatial.frictionWear + load * response * dtSeconds * 0.48, 0, 1.2);
    spatial.structureEscapeProgress = clamp(spatial.structureEscapeProgress + (responseStrength > 0 ? responseStrength * dtSeconds / 0.9 : -dtSeconds * 0.35), 0, 1);
    if (spatial.structureEscapeProgress >= 1) {
      enterEscapeRecovery();
    }
  } else {
    const controlledExit = spatial.profile === "w5-cover" &&
      spatial.event === "cover-approach" &&
      spatial.structureContactSeconds > 0 &&
      spatial.structureEscapeProgress >= 0.32 &&
      spatial.structureDistance > spatial.structureRadius;
    if (controlledExit) {
      enterEscapeRecovery();
    } else {
      spatial.structureContactSeconds = Math.max(0, spatial.structureContactSeconds - dtSeconds * 2);
      if (!escapeRecoveryActive) spatial.structureEscapeProgress = Math.max(0, spatial.structureEscapeProgress - dtSeconds * 0.28);
      spatial.frictionWear = Math.max(0, spatial.frictionWear - dtSeconds * 0.035);
    }
  }

  if (spatial.event === "recover") {
    state.fish.outputForce *= 0.72;
    state.fish.velocityX *= Math.exp(-1.2 * dtSeconds);
    state.fish.velocityY *= Math.exp(-1.2 * dtSeconds);
  }
}

export function updatePrimaryRisk(state: FightLabState): void {
  const spatial = state.spatial;
  const setRisk = (
    risk: FightLabState["spatial"]["primaryRisk"],
    label: string,
    action: string,
    secondary: string
  ) => {
    spatial.primaryRisk = risk;
    spatial.primaryLabel = label;
    spatial.primaryAction = action;
    spatial.secondaryTrend = secondary;
  };

  if (spatial.event === "jump") {
    setRisk("jump-slack", "跃水甩头 · 松线正在迫近", "跟随鱼的角度并收紧余线", `钩牢 ${Math.round(state.fight.hookRetention * 100)}% · ${state.fight.hookRetentionTrend < 0 ? "下降" : "稳定"}`);
  } else if (spatial.structureContact) {
    const responding = state.controls.moveAxis < 0 || state.controls.rodAxis > 0;
    setRisk("structure-friction", "结构摩擦 · 钓线正在磨损", "横向移动离障，暂时牺牲回收", responding ? `离障 ${Math.round(spatial.structureEscapeProgress * 100)}%` : `磨损 ${Math.round(spatial.frictionWear * 100)}%`);
  } else if (spatial.event === "cover-approach" && spatial.structureDistance < 155) {
    setRisk("cover-threat", "正在钻障 · 接触即将发生", "提前横向控竿并移动离障", `距结构 ${Math.round(spatial.structureDistance)} px`);
  } else if (spatial.event === "recover" && spatial.structureEscapeUntilMs > state.elapsedMs) {
    setRisk("recover-window", "已离开结构 · 回收窗口", "稳定收线，不要重新贴障", `磨损保持 ${Math.round(spatial.frictionWear * 100)}%`);
  } else if (state.line.tension > Math.min(state.line.breakTension, state.rod.maxTension) * 0.82) {
    setRisk("high-load", "高负载 · 部件风险上升", "停摇并顺鱼移动", `张力 ${Math.round(state.line.tension)}`);
  } else if (spatial.event === "nearshore-turn") {
    const responding = state.controls.reeling && (Math.abs(state.controls.rodAxis) > 0 || Math.abs(state.controls.moveAxis) > 0);
    setRisk("nearshore-slack", "近岸转向 · 线角快速改变", "横向跟随并收紧余线", responding ? `跟随 ${Math.min(100, Math.round(spatial.nearshoreResponseSeconds / 0.45 * 100))}%` : `余线 ${Math.round(state.line.slackRatio * 100)}%`);
  } else if (state.fish.x < 440 && state.line.tension < state.line.minimumHookTension * 1.35) {
    setRisk("nearshore-slack", "近岸转向 · 余线增加", "保持跟随，不要在终点硬拉", `余线 ${Math.round(state.line.slackRatio * 100)}%`);
  } else if (state.line.tension < state.line.minimumHookTension && state.elapsedMs > state.fight.openingGraceSeconds * 1000) {
    setRisk("slack", "张力下坠 · 钩牢正在下降", "收紧余线并跟随方向", `钩牢 ${Math.round(state.fight.hookRetention * 100)}% · 松线 ${state.fight.slackSeconds.toFixed(1)} s`);
  } else {
    setRisk("steady", "张力稳定 · 继续保持", "根据鱼的方向稳定收线", state.fight.hookRetentionTrend > 0 ? "钩牢正在恢复" : "暂无迫近失败");
  }
}

function updateFishForceTelemetry(state: FightLabState): { directionX: number; directionY: number } {
  const fish = state.fish;
  const awayX = fish.x - state.rod.tipX;
  const awayY = fish.y - state.rod.tipY;
  const awayLength = Math.max(EPSILON, Math.hypot(awayX, awayY));
  const directionX = awayX / awayLength;
  const directionY = awayY / awayLength;
  fish.forceDirectionX = directionX;
  fish.forceDirectionY = directionY;
  fish.forceDirectionDeg = directionDegrees(directionX, directionY);
  fish.lineForceDirectionX = -directionX;
  fish.lineForceDirectionY = -directionY;
  fish.lineForceDirectionDeg = directionDegrees(-directionX, -directionY);
  fish.lineForce = state.line.fishEndpointTension * FISH_LINE_FORCE_TRANSFER;
  return { directionX, directionY };
}

function updateFishBehavior(fish: FightLabState["fish"]): void {
  const transition = (next: FightLabState["fish"]["behavior"]) => {
    fish.behavior = next;
    fish.behaviorElapsed = 0;
  };

  if (fish.behavior === "cruise" && fish.behaviorElapsed >= 1.8) transition("pull");
  else if (fish.behavior === "pull" && fish.stamina < fish.maxStamina * 0.24) transition("recover");
  else if (fish.behavior === "pull" && fish.behaviorElapsed >= 2.8) transition("burst");
  else if (fish.behavior === "burst" && (fish.behaviorElapsed >= 1.15 || fish.stamina < fish.maxStamina * 0.14)) transition("recover");
  else if (fish.behavior === "recover" && fish.behaviorElapsed >= 2.4 && fish.stamina >= fish.maxStamina * 0.55) transition("pull");
}

function constrainFishToWater(fish: FightLabState["fish"]): void {
  if (fish.x < 230 || fish.x > 900) {
    fish.x = clamp(fish.x, 230, 900);
    fish.velocityX *= -0.35;
  }
  if (fish.y < 220 || fish.y > 525) {
    fish.y = clamp(fish.y, 220, 525);
    fish.velocityY *= -0.45;
  }
}

function updateRodGeometry(
  state: FightLabState,
  dtSeconds: number,
  tension = state.line.tension,
  stepStartDeflection = state.rod.deflection
): void {
  const rod = state.rod;
  rod.baseX = state.player.x + 18;
  rod.baseY = state.player.y - 5;
  const angle = (rod.angleDeg * Math.PI) / 180;
  const axisX = Math.cos(angle);
  const axisY = -Math.sin(angle);
  rod.nominalTipX = rod.baseX + axisX * rod.lengthPx;
  rod.nominalTipY = rod.baseY + axisY * rod.lengthPx;

  const lineDirectionAvailable = state.line.positionsX.length > 1;
  const lineTargetX = lineDirectionAvailable ? state.line.positionsX[1] : state.fish.x;
  const lineTargetY = lineDirectionAvailable ? state.line.positionsY[1] : state.fish.y;
  const directionX = lineTargetX - rod.nominalTipX;
  const directionY = lineTargetY - rod.nominalTipY;
  const directionLength = Math.max(EPSILON, Math.hypot(directionX, directionY));
  const forceDirectionX = directionX / directionLength;
  const forceDirectionY = directionY / directionLength;
  const targetDeflection = Math.min(rod.maxDeflection, tension * rod.compliance);
  const response = dtSeconds <= 0 ? 0 : 1 - Math.exp(-rod.responseRate * dtSeconds);
  rod.deflection = stepStartDeflection + (targetDeflection - stepStartDeflection) * response;
  rod.bendRatio = clamp(rod.deflection / Math.max(rod.maxDeflection, EPSILON), 0, 1.5);

  const lastPoint = rod.pointsX.length - 1;
  rod.pointsX[0] = rod.baseX;
  rod.pointsY[0] = rod.baseY;
  const bendCross = axisX * forceDirectionY - axisY * forceDirectionX;
  const bendSign = bendCross < 0 ? -1 : 1;
  const segmentLength = rod.lengthPx / lastPoint;
  const curvatureWeights = rod.curvatureWeights;
  let curvatureWeightSum = 0;
  for (let segment = 0; segment < lastPoint; segment += 1) {
    const s = (segment + 0.5) / lastPoint;
    const activationEnd = rod.actionStart + (1 - rod.actionStart) * 0.28;
    const activation = smoothstep(rod.actionStart, activationEnd, s);
    const tipBias = 0.55 + 0.45 * Math.pow(s, rod.actionExponent);
    const weight = activation * tipBias;
    curvatureWeights[segment] = weight;
    curvatureWeightSum += weight;
  }

  const targetTipOffset = rod.deflection;
  const bendAngleMagnitude = findBendAngleForTipOffset(
    targetTipOffset,
    rod.lengthPx,
    segmentLength,
    curvatureWeights,
    curvatureWeightSum
  );
  let tangentAngle = Math.atan2(axisY, axisX);
  for (let segment = 0; segment < lastPoint; segment += 1) {
    const angleDelta =
      bendSign * bendAngleMagnitude * (curvatureWeights[segment] / Math.max(curvatureWeightSum, EPSILON));
    const midpointAngle = tangentAngle + angleDelta * 0.5;
    rod.pointsX[segment + 1] = rod.pointsX[segment] + Math.cos(midpointAngle) * segmentLength;
    rod.pointsY[segment + 1] = rod.pointsY[segment] + Math.sin(midpointAngle) * segmentLength;
    tangentAngle += angleDelta;
  }
  rod.tipX = rod.pointsX[lastPoint];
  rod.tipY = rod.pointsY[lastPoint];
}

function findBendAngleForTipOffset(
  targetOffset: number,
  rodLength: number,
  segmentLength: number,
  curvatureWeights: Float32Array,
  curvatureWeightSum: number
): number {
  if (targetOffset <= EPSILON || curvatureWeightSum <= EPSILON) return 0;
  let lower = 0;
  let upper = ROD_MAX_BEND_ANGLE;
  for (let iteration = 0; iteration < 12; iteration += 1) {
    const candidate = (lower + upper) * 0.5;
    const offset = integratedTipOffset(candidate, rodLength, segmentLength, curvatureWeights, curvatureWeightSum);
    if (offset < targetOffset) lower = candidate;
    else upper = candidate;
  }
  return (lower + upper) * 0.5;
}

function integratedTipOffset(
  bendAngle: number,
  rodLength: number,
  segmentLength: number,
  curvatureWeights: Float32Array,
  curvatureWeightSum: number
): number {
  let angle = 0;
  let perpendicularPosition = 0;
  for (let segment = 0; segment < curvatureWeights.length; segment += 1) {
    const angleDelta = bendAngle * (curvatureWeights[segment] / curvatureWeightSum);
    perpendicularPosition += Math.sin(angle + angleDelta * 0.5) * segmentLength;
    angle += angleDelta;
  }
  return Math.min(rodLength, Math.abs(perpendicularPosition));
}

export function updateRodLoadAndSkill(state: FightLabState, dtSeconds: number): void {
  const rod = state.rod;
  rod.loadRatio = state.line.tension / Math.max(rod.maxTension, EPSILON);
  rod.fullBend =
    rod.bendRatio >= FULL_BEND_MIN &&
    rod.loadRatio < ROD_DANGER_LOAD &&
    state.line.tension >= state.line.minimumHookTension;
  if (rod.fullBend) rod.fullBendSeconds += dtSeconds;
  else rod.fullBendSeconds = Math.max(0, rod.fullBendSeconds - dtSeconds * 3);
  rod.fullBendSkillActive =
    state.configuration.fullBendStability &&
    rod.fullBend &&
    rod.fullBendSeconds >= rod.fullBendHoldSeconds;
}

export function serializeFightLabState(state: FightLabState): FightLabTextState {
  const {
    pointsX: _pointsX,
    pointsY: _pointsY,
    curvatureWeights: _curvatureWeights,
    ...rodTelemetry
  } = state.rod;
  return {
    coordinateSystem: `origin top-left; +x right; +y down; canvas ${LAB_WIDTH}x${LAB_HEIGHT}`,
    mode: state.mode,
    paused: state.paused,
    elapsedMs: Math.round(state.elapsedMs),
    runtimeConfig: { ...state.runtimeConfig },
    configuration: { ...state.configuration },
    player: {
      ...state.player,
      x: round(state.player.x),
      y: round(state.player.y),
      moveRetention: round(state.player.moveRetention),
      stamina: round(state.player.stamina),
      maxStamina: round(state.player.maxStamina),
      exertionRate: round(state.player.exertionRate),
      recoveryRate: round(state.player.recoveryRate)
    },
    controls: { ...state.controls },
    rod: {
      ...rodTelemetry,
      angleDeg: round(state.rod.angleDeg),
      baseX: round(state.rod.baseX),
      baseY: round(state.rod.baseY),
      nominalTipX: round(state.rod.nominalTipX),
      nominalTipY: round(state.rod.nominalTipY),
      tipX: round(state.rod.tipX),
      tipY: round(state.rod.tipY),
      compliance: round(state.rod.compliance),
      deflection: round(state.rod.deflection),
      maxDeflection: round(state.rod.maxDeflection),
      loadRatio: round(state.rod.loadRatio),
      bendRatio: round(state.rod.bendRatio),
      fullBendSeconds: round(state.rod.fullBendSeconds),
      torqueResistance: round(state.rod.torqueResistance),
      turnSpeed: round(state.rod.turnSpeed),
      relativeLoad: round(state.rod.relativeLoad),
      fatigueRate: round(state.rod.fatigueRate),
      sampleCount: state.rod.pointsX.length
    },
    fish: {
      ...state.fish,
      x: round(state.fish.x),
      y: round(state.fish.y),
      velocityX: round(state.fish.velocityX),
      velocityY: round(state.fish.velocityY),
      behaviorElapsed: round(state.fish.behaviorElapsed),
      outputForce: round(state.fish.outputForce),
      forceDirectionX: round(state.fish.forceDirectionX),
      forceDirectionY: round(state.fish.forceDirectionY),
      forceDirectionDeg: round(state.fish.forceDirectionDeg),
      lineForce: round(state.fish.lineForce),
      lineForceDirectionX: round(state.fish.lineForceDirectionX),
      lineForceDirectionY: round(state.fish.lineForceDirectionY),
      lineForceDirectionDeg: round(state.fish.lineForceDirectionDeg),
      stamina: round(state.fish.stamina),
      maxStamina: round(state.fish.maxStamina)
    },
    line: {
      nodeCount: state.line.nodeCount,
      restLength: round(state.line.restLength),
      actualLength: round(state.line.actualLength),
      endpointDistance: round(state.line.endpointDistance),
      stretchRatio: round(state.line.stretchRatio),
      slackRatio: round(state.line.slackRatio),
      tautness: round(state.line.tautness),
      localTension: round(state.line.localTension),
      rodTipTension: round(state.line.rodTipTension),
      fishEndpointTension: round(state.line.fishEndpointTension),
      tension: round(state.line.tension),
      tensionRate: round(state.line.tensionRate),
      breakTension: state.line.breakTension,
      minimumHookTension: state.line.minimumHookTension,
      stretchAtReferenceLoad: state.line.stretchAtReferenceLoad,
      axialDamping: state.line.axialDamping
    },
    reel: {
      ...state.reel,
      dragThreshold: round(state.reel.dragThreshold),
      resistance: round(state.reel.resistance),
      speedRetention: round(state.reel.speedRetention),
      effectiveHandleSpeed: round(state.reel.effectiveHandleSpeed),
      retrievePerTurnMeters: round(state.reel.retrievePerTurnMeters),
      retrieveSpeed: round(state.reel.retrieveSpeed),
      payoutSpeed: round(state.reel.payoutSpeed),
      relativeLoad: round(state.reel.relativeLoad),
      fatigueRate: round(state.reel.fatigueRate),
      lineCapacityMeters: round(state.reel.lineCapacityMeters),
      lineRemainingMeters: round(state.reel.lineRemainingMeters)
    },
    spatial: {
      ...state.spatial,
      eventElapsed: round(state.spatial.eventElapsed),
      jumpHeight: round(state.spatial.jumpHeight),
      structureX: round(state.spatial.structureX),
      structureY: round(state.spatial.structureY),
      structureRadius: round(state.spatial.structureRadius),
      structureDistance: round(state.spatial.structureDistance),
      structureContactSeconds: round(state.spatial.structureContactSeconds),
      structureEscapeProgress: round(state.spatial.structureEscapeProgress),
      structureEscapeUntilMs: round(state.spatial.structureEscapeUntilMs),
      frictionWear: round(state.spatial.frictionWear),
      nearshoreResponseSeconds: round(state.spatial.nearshoreResponseSeconds),
      nearshoreSlackPeak: round(state.spatial.nearshoreSlackPeak)
    },
    fight: {
      ...state.fight,
      overTensionSeconds: round(state.fight.overTensionSeconds),
      rodOverloadSeconds: round(state.fight.rodOverloadSeconds),
      slackSeconds: round(state.fight.slackSeconds),
      unhookRiskRate: round(state.fight.unhookRiskRate),
      preventedUnhookRisk: round(state.fight.preventedUnhookRisk),
      landingProgress: round(state.fight.landingProgress),
      hookRetention: round(state.fight.hookRetention),
      hookRetentionTrend: round(state.fight.hookRetentionTrend)
    },
    performance: {
      fps: round(state.performance.fps),
      physicsMs: roundTo(state.performance.physicsMs, 4)
    }
  };
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / Math.max(edge1 - edge0, EPSILON), 0, 1);
  return t * t * (3 - 2 * t);
}

function directionDegrees(x: number, y: number): number {
  const degrees = (Math.atan2(y, x) * 180) / Math.PI;
  return degrees < 0 ? degrees + 360 : degrees;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundTo(value: number, digits: number): number {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}
