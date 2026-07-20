import type { FightLabState } from "./types";

const GRAVITY_Y = 5;
const SOLVER_ITERATIONS = 10;
const REFERENCE_TENSION = 100;
const LINE_NODE_INVERSE_MASS = 50;
const VELOCITY_DRAG = 0.985;
const BENDING_RELAXATION = 0.12;
const TAUTNESS_TRANSITION_RATIO = 0.005;
const MINIMUM_TOTAL_REST_LENGTH = 180;
const MAXIMUM_TOTAL_REST_LENGTH = 760;
const MINIMUM_TIP_SEGMENT_RATIO = 0.55;
const MAXIMUM_TIP_SEGMENT_RATIO = 1.45;
const EPSILON = 0.000001;

export function initializeXpbdLine(state: FightLabState): void {
  const line = state.line;
  const count = line.nodeCount;
  line.positionsX = new Float32Array(count);
  line.positionsY = new Float32Array(count);
  line.previousX = new Float32Array(count);
  line.previousY = new Float32Array(count);
  line.inverseMass = new Float32Array(count);
  line.lambdas = new Float32Array(count - 1);
  line.bendingLambdas = new Float32Array(Math.max(0, count - 2));
  line.segmentRestLength = line.restLength / (count - 1);
  line.segmentRestLengths = new Float32Array(count - 1);
  line.segmentRestLengths.fill(line.segmentRestLength);

  const middleX = (state.rod.tipX + state.fish.x) / 2;
  const middleY = (state.rod.tipY + state.fish.y) / 2 + 34;
  for (let index = 0; index < count; index += 1) {
    const t = index / (count - 1);
    const oneMinusT = 1 - t;
    const x =
      oneMinusT * oneMinusT * state.rod.tipX +
      2 * oneMinusT * t * middleX +
      t * t * state.fish.x;
    const y =
      oneMinusT * oneMinusT * state.rod.tipY +
      2 * oneMinusT * t * middleY +
      t * t * state.fish.y;
    line.positionsX[index] = x;
    line.positionsY[index] = y;
    line.previousX[index] = x;
    line.previousY[index] = y;
    line.inverseMass[index] = index === 0 || index === count - 1 ? 0 : LINE_NODE_INVERSE_MASS;
  }
}

export function adjustXpbdLineRestLength(state: FightLabState, delta: number): void {
  const line = state.line;
  if (line.segmentRestLengths.length === 0 || Math.abs(delta) <= EPSILON) return;
  syncSegmentRestLengths(line);
  const nextTotal = clamp(line.restLength + delta, MINIMUM_TOTAL_REST_LENGTH, MAXIMUM_TOTAL_REST_LENGTH);
  const appliedDelta = nextTotal - line.restLength;
  if (Math.abs(appliedDelta) <= EPSILON) return;

  advectTipMaterialPoint(
    line,
    line.segmentRestLengths[0],
    line.segmentRestLengths[0] + appliedDelta
  );
  line.segmentRestLengths[0] += appliedDelta;
  line.restLength = nextTotal;
  rebalanceTipMaterial(line);
  line.segmentRestLength = line.restLength / Math.max(1, line.nodeCount - 1);
}

function advectTipMaterialPoint(
  line: FightLabState["line"],
  previousRestLength: number,
  nextRestLength: number
): void {
  if (line.nodeCount < 3 || previousRestLength <= EPSILON || nextRestLength <= EPSILON) return;
  const scale = nextRestLength / previousRestLength;
  line.positionsX[1] = line.positionsX[0] + (line.positionsX[1] - line.positionsX[0]) * scale;
  line.positionsY[1] = line.positionsY[0] + (line.positionsY[1] - line.positionsY[0]) * scale;
  line.previousX[1] = line.previousX[0] + (line.previousX[1] - line.previousX[0]) * scale;
  line.previousY[1] = line.previousY[0] + (line.previousY[1] - line.previousY[0]) * scale;
}

export function stepXpbdLine(
  state: FightLabState,
  dtSeconds: number,
  updateCoupledRod?: (tensionEstimate: number, iteration: number) => void
): void {
  const line = state.line;
  const lastIndex = line.nodeCount - 1;
  const dtSquared = dtSeconds * dtSeconds;
  syncSegmentRestLengths(line);
  line.segmentRestLength = line.restLength / Math.max(1, lastIndex);

  for (let index = 1; index < lastIndex; index += 1) {
    const x = line.positionsX[index];
    const y = line.positionsY[index];
    const velocityX = (x - line.previousX[index]) * VELOCITY_DRAG;
    const velocityY = (y - line.previousY[index]) * VELOCITY_DRAG;
    line.previousX[index] = x;
    line.previousY[index] = y;
    line.positionsX[index] = x + velocityX;
    line.positionsY[index] = y + velocityY + GRAVITY_Y * dtSquared;
  }

  pinEndpoint(line, 0, state.rod.tipX, state.rod.tipY);
  pinEndpoint(line, lastIndex, state.fish.x, state.fish.y);
  line.lambdas.fill(0);
  line.bendingLambdas.fill(0);

  const ea = REFERENCE_TENSION / Math.max(line.stretchAtReferenceLoad, 0.001);
  let tensionEstimate = line.tension;
  for (let iteration = 0; iteration < SOLVER_ITERATIONS; iteration += 1) {
    if (iteration % 2 === 0) {
      for (let segment = 0; segment < lastIndex; segment += 1) {
        const alphaTilde = line.segmentRestLengths[segment] / ea / dtSquared;
        solveStretchConstraint(line, segment, alphaTilde);
      }
    } else {
      for (let segment = lastIndex - 1; segment >= 0; segment -= 1) {
        const alphaTilde = line.segmentRestLengths[segment] / ea / dtSquared;
        solveStretchConstraint(line, segment, alphaTilde);
      }
    }
    for (let center = 1; center < lastIndex; center += 1) {
      solveBendingConstraint(line, center);
    }
    tensionEstimate = estimateLocalEndpointTension(line, dtSquared);
    updateCoupledRod?.(tensionEstimate, iteration);
    pinEndpoint(line, 0, state.rod.tipX, state.rod.tipY);
    pinEndpoint(line, lastIndex, state.fish.x, state.fish.y);
  }

  applyAxialDamping(line, dtSeconds);
  updateLineTelemetry(state, dtSquared);
}

function solveBendingConstraint(line: FightLabState["line"], center: number): void {
  const first = center - 1;
  const second = center + 1;
  if (line.inverseMass[center] <= 0) return;

  const firstSegmentX = line.positionsX[center] - line.positionsX[first];
  const firstSegmentY = line.positionsY[center] - line.positionsY[first];
  const secondSegmentX = line.positionsX[second] - line.positionsX[center];
  const secondSegmentY = line.positionsY[second] - line.positionsY[center];
  const firstLength = Math.hypot(firstSegmentX, firstSegmentY);
  const secondLength = Math.hypot(secondSegmentX, secondSegmentY);
  if (firstLength <= EPSILON || secondLength <= EPSILON) return;

  const directionDot =
    (firstSegmentX * secondSegmentX + firstSegmentY * secondSegmentY) /
    (firstLength * secondLength);
  const targetX = (line.positionsX[first] + line.positionsX[second]) * 0.5;
  const targetY = (line.positionsY[first] + line.positionsY[second]) * 0.5;
  const severity = clamp01((1 - directionDot) * 0.5);
  const correction = BENDING_RELAXATION * severity;
  line.positionsX[center] += (targetX - line.positionsX[center]) * correction;
  line.positionsY[center] += (targetY - line.positionsY[center]) * correction;
}

function solveStretchConstraint(line: FightLabState["line"], segment: number, alphaTilde: number): void {
  const first = segment;
  const second = segment + 1;
  const deltaX = line.positionsX[second] - line.positionsX[first];
  const deltaY = line.positionsY[second] - line.positionsY[first];
  const distance = Math.hypot(deltaX, deltaY);
  if (distance <= EPSILON) return;

  const constraint = distance - line.segmentRestLengths[segment];
  if (constraint <= 0 && line.lambdas[segment] >= 0) {
    line.lambdas[segment] = 0;
    return;
  }

  const inverseMassFirst = line.inverseMass[first];
  const inverseMassSecond = line.inverseMass[second];
  const denominator = inverseMassFirst + inverseMassSecond + alphaTilde;
  if (denominator <= EPSILON) return;

  const deltaLambda = (-constraint - alphaTilde * line.lambdas[segment]) / denominator;
  const nextLambda = Math.min(0, line.lambdas[segment] + deltaLambda);
  const appliedDeltaLambda = nextLambda - line.lambdas[segment];
  line.lambdas[segment] = nextLambda;

  const normalX = deltaX / distance;
  const normalY = deltaY / distance;
  line.positionsX[first] -= inverseMassFirst * normalX * appliedDeltaLambda;
  line.positionsY[first] -= inverseMassFirst * normalY * appliedDeltaLambda;
  line.positionsX[second] += inverseMassSecond * normalX * appliedDeltaLambda;
  line.positionsY[second] += inverseMassSecond * normalY * appliedDeltaLambda;
}

function applyAxialDamping(line: FightLabState["line"], dtSeconds: number): void {
  const damping = Math.max(0, Math.min(1, line.axialDamping));
  for (let segment = 0; segment < line.nodeCount - 1; segment += 1) {
    const first = segment;
    const second = segment + 1;
    const dx = line.positionsX[second] - line.positionsX[first];
    const dy = line.positionsY[second] - line.positionsY[first];
    const distance = Math.hypot(dx, dy);
    if (distance <= EPSILON) continue;

    const normalX = dx / distance;
    const normalY = dy / distance;
    const velocityFirstX = (line.positionsX[first] - line.previousX[first]) / dtSeconds;
    const velocityFirstY = (line.positionsY[first] - line.previousY[first]) / dtSeconds;
    const velocitySecondX = (line.positionsX[second] - line.previousX[second]) / dtSeconds;
    const velocitySecondY = (line.positionsY[second] - line.previousY[second]) / dtSeconds;
    const relativeVelocity =
      (velocitySecondX - velocityFirstX) * normalX + (velocitySecondY - velocityFirstY) * normalY;
    const inverseMassSum = line.inverseMass[first] + line.inverseMass[second];
    if (inverseMassSum <= EPSILON) continue;

    const impulse = (relativeVelocity * damping) / inverseMassSum;
    const dampedFirstX = velocityFirstX + line.inverseMass[first] * normalX * impulse;
    const dampedFirstY = velocityFirstY + line.inverseMass[first] * normalY * impulse;
    const dampedSecondX = velocitySecondX - line.inverseMass[second] * normalX * impulse;
    const dampedSecondY = velocitySecondY - line.inverseMass[second] * normalY * impulse;
    if (line.inverseMass[first] > 0) {
      line.previousX[first] = line.positionsX[first] - dampedFirstX * dtSeconds;
      line.previousY[first] = line.positionsY[first] - dampedFirstY * dtSeconds;
    }
    if (line.inverseMass[second] > 0) {
      line.previousX[second] = line.positionsX[second] - dampedSecondX * dtSeconds;
      line.previousY[second] = line.positionsY[second] - dampedSecondY * dtSeconds;
    }
  }
}

function updateLineTelemetry(state: FightLabState, dtSquared: number): void {
  const line = state.line;
  const previousTension = line.tension;
  let actualLength = 0;
  for (let segment = 0; segment < line.nodeCount - 1; segment += 1) {
    actualLength += Math.hypot(
      line.positionsX[segment + 1] - line.positionsX[segment],
      line.positionsY[segment + 1] - line.positionsY[segment]
    );
  }
  line.actualLength = actualLength;
  const lastIndex = line.nodeCount - 1;
  line.endpointDistance = Math.hypot(
    line.positionsX[lastIndex] - line.positionsX[0],
    line.positionsY[lastIndex] - line.positionsY[0]
  );
  line.stretchRatio = Math.max(0, (actualLength - line.restLength) / Math.max(line.restLength, EPSILON));
  line.slackRatio = Math.max(
    0,
    (line.restLength - line.endpointDistance) / Math.max(line.restLength, EPSILON)
  );
  line.tautness = estimateGeometricTautness(line);

  line.rodTipTension = estimateEndpointTension(line, 0, dtSquared);
  line.fishEndpointTension = estimateEndpointTension(line, line.lambdas.length - 1, dtSquared);
  line.localTension = line.rodTipTension;
  line.tension = line.rodTipTension;
  line.previousTension = previousTension;
  line.tensionRate = (line.tension - previousTension) / Math.max(Math.sqrt(dtSquared), EPSILON);
}

function estimateLocalEndpointTension(line: FightLabState["line"], dtSquared: number): number {
  return estimateEndpointTension(line, 0, dtSquared);
}

function estimateEndpointTension(
  line: FightLabState["line"],
  segment: number,
  dtSquared: number
): number {
  return segment >= 0 && segment < line.lambdas.length
    ? Math.max(0, -line.lambdas[segment]) / dtSquared
    : 0;
}

function estimateGeometricTautness(line: FightLabState["line"]): number {
  const lastIndex = line.nodeCount - 1;
  const endpointDistance = Math.hypot(
    line.positionsX[lastIndex] - line.positionsX[0],
    line.positionsY[lastIndex] - line.positionsY[0]
  );
  const transitionLength = Math.max(1, line.restLength * TAUTNESS_TRANSITION_RATIO);
  return clamp01((endpointDistance - (line.restLength - transitionLength)) / transitionLength);
}

function pinEndpoint(line: FightLabState["line"], index: number, x: number, y: number): void {
  line.positionsX[index] = x;
  line.positionsY[index] = y;
  line.previousX[index] = x;
  line.previousY[index] = y;
}

function syncSegmentRestLengths(line: FightLabState["line"]): void {
  let materialTotal = 0;
  for (let index = 0; index < line.segmentRestLengths.length; index += 1) {
    materialTotal += line.segmentRestLengths[index];
  }
  if (materialTotal <= EPSILON) {
    const uniformLength = line.restLength / Math.max(1, line.segmentRestLengths.length);
    line.segmentRestLengths.fill(uniformLength);
    return;
  }
  if (Math.abs(materialTotal - line.restLength) <= 0.0001) return;
  const scale = line.restLength / materialTotal;
  for (let index = 0; index < line.segmentRestLengths.length; index += 1) {
    line.segmentRestLengths[index] *= scale;
  }
}

function rebalanceTipMaterial(line: FightLabState["line"]): void {
  const averageLength = line.restLength / Math.max(1, line.segmentRestLengths.length);
  let guard = line.nodeCount;
  while (line.segmentRestLengths[0] < averageLength * MINIMUM_TIP_SEGMENT_RATIO && guard > 0) {
    recycleReeledNode(line);
    guard -= 1;
  }
  guard = line.nodeCount;
  while (line.segmentRestLengths[0] > averageLength * MAXIMUM_TIP_SEGMENT_RATIO && guard > 0) {
    recyclePayoutNode(line);
    guard -= 1;
  }
}

function recycleReeledNode(line: FightLabState["line"]): void {
  const lastIndex = line.nodeCount - 1;
  const lastSegment = line.segmentRestLengths.length - 1;
  if (lastIndex < 3 || lastSegment < 2) return;

  const oldLastX = line.positionsX[lastIndex - 1];
  const oldLastY = line.positionsY[lastIndex - 1];
  const oldLastPreviousX = line.previousX[lastIndex - 1];
  const oldLastPreviousY = line.previousY[lastIndex - 1];
  for (let index = 1; index < lastIndex - 1; index += 1) {
    line.positionsX[index] = line.positionsX[index + 1];
    line.positionsY[index] = line.positionsY[index + 1];
    line.previousX[index] = line.previousX[index + 1];
    line.previousY[index] = line.previousY[index + 1];
  }
  line.positionsX[lastIndex - 1] = (oldLastX + line.positionsX[lastIndex]) * 0.5;
  line.positionsY[lastIndex - 1] = (oldLastY + line.positionsY[lastIndex]) * 0.5;
  line.previousX[lastIndex - 1] = (oldLastPreviousX + line.previousX[lastIndex]) * 0.5;
  line.previousY[lastIndex - 1] = (oldLastPreviousY + line.previousY[lastIndex]) * 0.5;

  const combinedFirstLength = line.segmentRestLengths[0] + line.segmentRestLengths[1];
  const oldLastLength = line.segmentRestLengths[lastSegment];
  line.segmentRestLengths[0] = combinedFirstLength;
  for (let segment = 1; segment < lastSegment - 1; segment += 1) {
    line.segmentRestLengths[segment] = line.segmentRestLengths[segment + 1];
  }
  line.segmentRestLengths[lastSegment - 1] = oldLastLength * 0.5;
  line.segmentRestLengths[lastSegment] = oldLastLength * 0.5;
}

function recyclePayoutNode(line: FightLabState["line"]): void {
  const lastIndex = line.nodeCount - 1;
  const lastSegment = line.segmentRestLengths.length - 1;
  if (lastIndex < 3 || lastSegment < 2) return;

  const oldFirstX = line.positionsX[1];
  const oldFirstY = line.positionsY[1];
  const oldFirstPreviousX = line.previousX[1];
  const oldFirstPreviousY = line.previousY[1];
  for (let index = lastIndex - 1; index >= 2; index -= 1) {
    line.positionsX[index] = line.positionsX[index - 1];
    line.positionsY[index] = line.positionsY[index - 1];
    line.previousX[index] = line.previousX[index - 1];
    line.previousY[index] = line.previousY[index - 1];
  }
  line.positionsX[1] = (line.positionsX[0] + oldFirstX) * 0.5;
  line.positionsY[1] = (line.positionsY[0] + oldFirstY) * 0.5;
  line.previousX[1] = (line.previousX[0] + oldFirstPreviousX) * 0.5;
  line.previousY[1] = (line.previousY[0] + oldFirstPreviousY) * 0.5;

  const oldFirstLength = line.segmentRestLengths[0];
  const mergedLastLength =
    line.segmentRestLengths[lastSegment - 1] + line.segmentRestLengths[lastSegment];
  for (let segment = lastSegment - 1; segment >= 2; segment -= 1) {
    line.segmentRestLengths[segment] = line.segmentRestLengths[segment - 1];
  }
  line.segmentRestLengths[0] = oldFirstLength * 0.5;
  line.segmentRestLengths[1] = oldFirstLength * 0.5;
  line.segmentRestLengths[lastSegment] = mergedLastLength;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
