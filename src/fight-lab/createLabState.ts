import type {
  FightLabState,
  FightLabTextState,
  LinePreset,
  RodAction,
  RodLoadPreset,
  RodPower
} from "./types";
import { adjustXpbdLineRestLength, initializeXpbdLine, stepXpbdLine } from "./xpbdLine";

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
      backTurnMax: 28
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
      fatigueRate: 0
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
      landingHoldSeconds: 1.1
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

export function stepFightLab(state: FightLabState, dtSeconds: number): void {
  if (state.fight.outcome !== "active") return;
  state.elapsedMs += dtSeconds * 1000;
  stepPlayerControls(state, dtSeconds);
  stepFish(state, dtSeconds);
  const stepStartDeflection = state.rod.deflection;
  let coupledTension = state.line.tension;
  updateRodGeometry(state, dtSeconds, coupledTension, stepStartDeflection);
  stepXpbdLine(state, dtSeconds, (tensionEstimate) => {
    coupledTension += (tensionEstimate - coupledTension) * ROD_LINE_COUPLING_RELAXATION;
    updateRodGeometry(state, dtSeconds, coupledTension, stepStartDeflection);
  });
  updateFishForceTelemetry(state);
  updateRodLoadAndSkill(state, dtSeconds);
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
  const baseRiskRate = Math.max(slackRisk, fluctuationRisk);
  const finalRiskRate = state.rod.fullBendSkillActive
    ? baseRiskRate * (1 - FULL_BEND_STABILITY_REDUCTION)
    : baseRiskRate;
  fight.unhookRiskRate = finalRiskRate;
  fight.preventedUnhookRisk += Math.max(0, baseRiskRate - finalRiskRate) * dtSeconds;
  if (finalRiskRate > 0) fight.slackSeconds += finalRiskRate * dtSeconds;
  else fight.slackSeconds = Math.max(0, fight.slackSeconds - dtSeconds * 1.2);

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

  if (fight.overTensionSeconds >= fight.breakGraceSeconds) fight.outcome = "line-broken";
  else if (fight.rodOverloadSeconds >= fight.rodBreakGraceSeconds) fight.outcome = "rod-broken";
  else if (fight.slackSeconds >= fight.slackGraceSeconds) fight.outcome = "unhooked";
  else if (fight.landingProgress >= fight.landingHoldSeconds) fight.outcome = "landed";

  if (fight.outcome !== "active") state.paused = true;
}

function stepPlayerControls(state: FightLabState, dtSeconds: number): void {
  const player = state.player;
  const rod = state.rod;
  const lineDirectionX = state.fish.x - player.x;
  const lineDirectionY = state.fish.y - player.y;
  const lineLength = Math.max(EPSILON, Math.hypot(lineDirectionX, lineDirectionY));
  const normalizedLineX = lineDirectionX / lineLength;
  const desiredVelocityX = state.controls.moveAxis * player.baseMoveSpeed;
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
      rod.turnSpeed = player.baseTurnSpeed * retention;
    } else {
      const back = clamp((rod.torqueResistance - player.turnTorque) / Math.max(rod.torqueResistance, EPSILON), 0, 1);
      rod.turnSpeed = -player.backTurnMax * back;
    }
  } else if (state.controls.rodAxis < 0) {
    rod.turnSpeed = -player.baseTurnSpeed;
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
  fish.outputForce = fish.strength * BEHAVIOR_FORCE[fish.behavior] * staminaMultiplier;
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
    configuration: { ...state.configuration },
    player: {
      ...state.player,
      x: round(state.player.x),
      y: round(state.player.y),
      moveRetention: round(state.player.moveRetention)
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
      fatigueRate: round(state.reel.fatigueRate)
    },
    fight: {
      ...state.fight,
      overTensionSeconds: round(state.fight.overTensionSeconds),
      rodOverloadSeconds: round(state.fight.rodOverloadSeconds),
      slackSeconds: round(state.fight.slackSeconds),
      unhookRiskRate: round(state.fight.unhookRiskRate),
      preventedUnhookRisk: round(state.fight.preventedUnhookRisk),
      landingProgress: round(state.fight.landingProgress)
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
