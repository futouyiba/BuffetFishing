export type LabMode = "debug" | "game";
export type FishBehavior = "cruise" | "pull" | "burst" | "recover";
export type FightOutcome = "active" | "landed" | "line-broken" | "rod-broken" | "unhooked";
export type FightRiskProfile = "foundation" | "w5-open" | "w5-cover";
export type FightSpatialEvent = "steady" | "jump" | "cover-approach" | "friction" | "nearshore-turn" | "recover";
export type FightPrimaryRisk = "steady" | "slack" | "high-load" | "jump-slack" | "cover-threat" | "structure-friction" | "nearshore-slack" | "recover-window";
export type FightFailureCause = "jump-slack" | "structure-friction" | "nearshore-slack" | "over-tension" | "rod-overload";
export type LinePreset = "low" | "medium" | "high";
export type RodPower = "hard" | "medium" | "soft";
export type RodAction = "fast" | "moderate" | "slow";
export type RodLoadPreset = "light" | "standard" | "heavy";

export interface FightLabState {
  mode: LabMode;
  paused: boolean;
  elapsedMs: number;
  runtimeConfig: {
    appliedSource: "seed-candidate" | "previous-active" | "active-release";
    configRevision: string;
    successDurationTargetSeconds: number | null;
    failureDurationTargetSeconds: number | null;
    burstForceMultiplier: number;
    nearshoreTurnSeconds: number;
    structurePressureMultiplier: number;
  };
  configuration: {
    linePreset: LinePreset;
    rodPower: RodPower;
    rodAction: RodAction;
    rodLoadPreset: RodLoadPreset;
    fullBendStability: boolean;
  };
  player: {
    x: number;
    y: number;
    baseMoveSpeed: number;
    groundForce: number;
    moveRetention: number;
    turnTorque: number;
    baseTurnSpeed: number;
    backTurnMax: number;
    stamina: number;
    maxStamina: number;
    exertionRate: number;
    recoveryRate: number;
  };
  controls: {
    moveAxis: number;
    rodAxis: number;
    reeling: boolean;
  };
  rod: {
    power: RodPower;
    action: RodAction;
    lengthPx: number;
    lengthMeters: number;
    angleDeg: number;
    baseX: number;
    baseY: number;
    nominalTipX: number;
    nominalTipY: number;
    tipX: number;
    tipY: number;
    compliance: number;
    deflection: number;
    maxDeflection: number;
    maxTension: number;
    loadRatio: number;
    bendRatio: number;
    fullBend: boolean;
    fullBendSeconds: number;
    fullBendHoldSeconds: number;
    fullBendSkillActive: boolean;
    actionStart: number;
    actionExponent: number;
    responseRate: number;
    torqueResistance: number;
    turnSpeed: number;
    relativeLoad: number;
    fatigueRate: number;
    pointsX: Float32Array;
    pointsY: Float32Array;
    curvatureWeights: Float32Array;
  };
  fish: {
    x: number;
    y: number;
    velocityX: number;
    velocityY: number;
    behavior: FishBehavior;
    behaviorElapsed: number;
    strength: number;
    endurance: number;
    outputForce: number;
    forceDirectionX: number;
    forceDirectionY: number;
    forceDirectionDeg: number;
    lineForce: number;
    lineForceDirectionX: number;
    lineForceDirectionY: number;
    lineForceDirectionDeg: number;
    stamina: number;
    maxStamina: number;
  };
  line: {
    nodeCount: number;
    restLength: number;
    actualLength: number;
    endpointDistance: number;
    stretchRatio: number;
    slackRatio: number;
    tautness: number;
    localTension: number;
    rodTipTension: number;
    fishEndpointTension: number;
    tension: number;
    previousTension: number;
    tensionRate: number;
    breakTension: number;
    minimumHookTension: number;
    stretchAtReferenceLoad: number;
    axialDamping: number;
    segmentRestLength: number;
    segmentRestLengths: Float32Array;
    positionsX: Float32Array;
    positionsY: Float32Array;
    previousX: Float32Array;
    previousY: Float32Array;
    inverseMass: Float32Array;
    lambdas: Float32Array;
    bendingLambdas: Float32Array;
  };
  reel: {
    dragThreshold: number;
    gearRatio: number;
    spoolDiameterMeters: number;
    reelForce: number;
    baseHandleSpeed: number;
    resistance: number;
    speedRetention: number;
    effectiveHandleSpeed: number;
    retrievePerTurnMeters: number;
    retrieveSpeed: number;
    payoutSpeed: number;
    isPayingOut: boolean;
    relativeLoad: number;
    fatigueRate: number;
    lineCapacityMeters: number;
    lineRemainingMeters: number;
  };
  spatial: {
    profile: FightRiskProfile;
    event: FightSpatialEvent;
    eventElapsed: number;
    jumpHeight: number;
    structureX: number;
    structureY: number;
    structureRadius: number;
    structureDistance: number;
    structureContact: boolean;
    structureContactSeconds: number;
    structureEscapeProgress: number;
    structureEscapeUntilMs: number;
    structureEscapes: number;
    frictionWear: number;
    nearshoreTurnTriggered: boolean;
    nearshoreTurnDirection: -1 | 1;
    nearshoreResponseSeconds: number;
    nearshoreSlackPeak: number;
    primaryRisk: FightPrimaryRisk;
    primaryLabel: string;
    primaryAction: string;
    secondaryTrend: string;
    failureCause?: FightFailureCause;
  };
  fight: {
    outcome: FightOutcome;
    overTensionSeconds: number;
    rodOverloadSeconds: number;
    slackSeconds: number;
    unhookRiskRate: number;
    preventedUnhookRisk: number;
    landingProgress: number;
    openingGraceSeconds: number;
    breakGraceSeconds: number;
    rodBreakGraceSeconds: number;
    slackGraceSeconds: number;
    landingHoldSeconds: number;
    strikeQuality: "shallow" | "normal" | "firm";
    strikeTimingMs: number;
    hookRetention: number;
    hookRetentionTrend: number;
  };
  performance: {
    fps: number;
    physicsMs: number;
  };
}

export type RodTextState = Omit<FightLabState["rod"], "pointsX" | "pointsY" | "curvatureWeights"> & {
  sampleCount: number;
};

export interface FightLabTextState {
  coordinateSystem: string;
  mode: LabMode;
  paused: boolean;
  elapsedMs: number;
  runtimeConfig: FightLabState["runtimeConfig"];
  configuration: FightLabState["configuration"];
  player: FightLabState["player"];
  controls: FightLabState["controls"];
  rod: RodTextState;
  fish: FightLabState["fish"];
  line: {
    nodeCount: number;
    restLength: number;
    actualLength: number;
    endpointDistance: number;
    stretchRatio: number;
    slackRatio: number;
    tautness: number;
    localTension: number;
    rodTipTension: number;
    fishEndpointTension: number;
    tension: number;
    tensionRate: number;
    breakTension: number;
    minimumHookTension: number;
    stretchAtReferenceLoad: number;
    axialDamping: number;
  };
  reel: FightLabState["reel"];
  spatial: FightLabState["spatial"];
  fight: FightLabState["fight"];
  performance: FightLabState["performance"];
}

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (ms: number) => void;
  }
}
