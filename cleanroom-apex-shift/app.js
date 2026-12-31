(function () {

  'use strict';

const QUARTER_MILE_M = 402.336;
const HALF_MILE_M = 804.672;
const MPS_TO_MPH = 2.2369362920544;
const MPH_60_IN_MPS = 26.8224;
const GRAVITY_MPS2 = 9.80665;
const AIR_DENSITY_KG_M3 = 1.225;

const UPGRADE_SUBSYSTEMS = [
  'engine',
  'turbo',
  'intake',
  'nitrous',
  'body',
  'tires',
  'transmission'
];

const CAR_ROSTER = [
  {
    id: 'vortex-gt4',
    name: 'Vortex GT-4',
    maker: 'Kestrel Motors',
    tier: 1,
    drivetrain: 'FWD',
    price: 16000,
    baseMassKg: 1290,
    dragCoeff: 0.31,
    frontalAreaM2: 2.15,
    wheelRadiusM: 0.315,
    idleRpm: 950,
    redlineRpm: 7600,
    peakTorqueNm: 315,
    peakTorqueRpm: 5400,
    launchBand: [4100, 4900],
    shiftBand: [6650, 7250],
    baseGripMu: 1.08,
    drivetrainEff: 0.9,
    gearRatios: [3.38, 2.12, 1.48, 1.12, 0.89, 0.74],
    defaultTuning: { n2oRatio: 0.5, finalDrive: 3.92, tirePsi: 28 },
    style: { bodyType: 'coupe', paint: '#d97706', rim: '#cbd5e1', caliper: '#ef4444' }
  },
  {
    id: 'kurogane-rz34',
    name: 'Kurogane RZ-34',
    maker: 'Kurogane Works',
    tier: 2,
    drivetrain: 'RWD',
    price: 42000,
    baseMassKg: 1410,
    dragCoeff: 0.29,
    frontalAreaM2: 2.18,
    wheelRadiusM: 0.328,
    idleRpm: 900,
    redlineRpm: 8000,
    peakTorqueNm: 485,
    peakTorqueRpm: 5800,
    launchBand: [4500, 5300],
    shiftBand: [7100, 7650],
    baseGripMu: 1.16,
    drivetrainEff: 0.88,
    gearRatios: [3.62, 2.28, 1.56, 1.18, 0.94, 0.77],
    defaultTuning: { n2oRatio: 0.52, finalDrive: 3.72, tirePsi: 26 },
    style: { bodyType: 'fastback', paint: '#0284c7', rim: '#f8fafc', caliper: '#f59e0b' }
  },
  {
    id: 'monarch-rs8',
    name: 'Monarch RS-8',
    maker: 'Albion Forge',
    tier: 3,
    drivetrain: 'AWD',
    price: 96000,
    baseMassKg: 1520,
    dragCoeff: 0.28,
    frontalAreaM2: 2.24,
    wheelRadiusM: 0.335,
    idleRpm: 880,
    redlineRpm: 8400,
    peakTorqueNm: 690,
    peakTorqueRpm: 6100,
    launchBand: [4900, 5700],
    shiftBand: [7500, 8050],
    baseGripMu: 1.32,
    drivetrainEff: 0.86,
    gearRatios: [3.82, 2.41, 1.66, 1.24, 0.97, 0.79, 0.67],
    defaultTuning: { n2oRatio: 0.55, finalDrive: 3.58, tirePsi: 26 },
    style: { bodyType: 'muscle', paint: '#15803d', rim: '#e2e8f0', caliper: '#f97316' }
  },
  {
    id: 'valkyrie-680',
    name: 'Valkyrie 680',
    maker: 'Nordic Aero',
    tier: 4,
    drivetrain: 'RWD',
    price: 185000,
    baseMassKg: 1360,
    dragCoeff: 0.26,
    frontalAreaM2: 2.04,
    wheelRadiusM: 0.34,
    idleRpm: 1000,
    redlineRpm: 8900,
    peakTorqueNm: 840,
    peakTorqueRpm: 6600,
    launchBand: [5200, 6100],
    shiftBand: [7950, 8550],
    baseGripMu: 1.34,
    drivetrainEff: 0.9,
    gearRatios: [3.55, 2.34, 1.68, 1.28, 1.01, 0.83, 0.7],
    defaultTuning: { n2oRatio: 0.58, finalDrive: 3.45, tirePsi: 24 },
    style: { bodyType: 'supercar', paint: '#dc2626', rim: '#1e293b', caliper: '#fbbf24' }
  },
  {
    id: 'aether-v12',
    name: 'Aether V12',
    maker: 'Helios Division',
    tier: 5,
    drivetrain: 'AWD',
    price: 390000,
    baseMassKg: 1280,
    dragCoeff: 0.24,
    frontalAreaM2: 1.98,
    wheelRadiusM: 0.345,
    idleRpm: 1100,
    redlineRpm: 9500,
    peakTorqueNm: 1080,
    peakTorqueRpm: 7200,
    launchBand: [5800, 6800],
    shiftBand: [8600, 9150],
    baseGripMu: 1.52,
    drivetrainEff: 0.89,
    gearRatios: [3.68, 2.48, 1.78, 1.34, 1.05, 0.86, 0.72],
    defaultTuning: { n2oRatio: 0.6, finalDrive: 3.35, tirePsi: 23 },
    style: { bodyType: 'hypercar', paint: '#e2e8f0', rim: '#0f172a', caliper: '#06b6d4' }
  }
];

const RACE_EVENTS = [
  {
    id: 'reg-t1-quarter',
    kind: 'regulation',
    title: 'Harbor Docks Qualifier',
    distanceType: 'quarter',
    tier: 1,
    rewardCash: 4200,
    rivalName: 'Kaito — Clubman Hatch',
    rivalCarId: 'vortex-gt4',
    rivalStage: 1,
    targetEt: 13.95
  },
  {
    id: 'ladder-t1',
    kind: 'ladder',
    title: 'District Sprint Ladder',
    distanceType: 'quarter',
    tier: 1,
    rewardCash: 6800,
    rivalName: 'Elena — Track Spec GT-4',
    rivalCarId: 'vortex-gt4',
    rivalStage: 3,
    targetEt: 12.65
  },
  {
    id: 'boss-t1',
    kind: 'boss',
    title: 'Crew Boss: Viper Jax',
    distanceType: 'quarter',
    tier: 1,
    rewardCash: 16500,
    rivalName: 'Jax — Redline GT-4',
    rivalCarId: 'vortex-gt4',
    rivalStage: 4,
    targetEt: 11.95
  },
  {
    id: 'reg-t2-quarter',
    kind: 'regulation',
    title: 'Midnight Express',
    distanceType: 'quarter',
    tier: 2,
    rewardCash: 9500,
    rivalName: 'Sora — Street RZ-34',
    rivalCarId: 'kurogane-rz34',
    rivalStage: 2,
    targetEt: 11.35
  },
  {
    id: 'boss-t3',
    kind: 'boss',
    title: 'Crew Boss: Rook Sterling',
    distanceType: 'half',
    tier: 3,
    rewardCash: 34000,
    rivalName: 'Rook — Monarch Apex',
    rivalCarId: 'monarch-rs8',
    rivalStage: 3,
    targetEt: 15.6
  },
  {
    id: 'boss-t4',
    kind: 'boss',
    title: 'Crew Boss: Astrid Vance',
    distanceType: 'half',
    tier: 4,
    rewardCash: 68000,
    rivalName: 'Astrid — Valkyrie Black',
    rivalCarId: 'valkyrie-680',
    rivalStage: 4,
    targetEt: 13.75
  },
  {
    id: 'boss-t5',
    kind: 'boss',
    title: 'Apex Syndicate Champion',
    distanceType: 'half',
    tier: 5,
    rewardCash: 125000,
    rivalName: 'Darius — Aether Prototype',
    rivalCarId: 'aether-v12',
    rivalStage: 5,
    targetEt: 11.85
  }
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function getCarSpec(carId) {
  const found = CAR_ROSTER.find((c) => c.id === carId);
  if (!found) {
    throw new Error(`Unknown car id: ${carId}`);
  }
  return found;
}

function createInitialGarageState() {
  const starter = getCarSpec('vortex-gt4');
  return {
    cash: 18500,
    selectedCarId: starter.id,
    wins: 0,
    losses: 0,
    defeatedBosses: [],
    ownedCars: {
      [starter.id]: {
        upgrades: {
          engine: 1,
          turbo: 0,
          intake: 0,
          nitrous: 1,
          body: 0,
          tires: 1,
          transmission: 1
        },
        tuning: { ...starter.defaultTuning },
        paint: starter.style.paint,
        rim: starter.style.rim,
        caliper: starter.style.caliper
      }
    }
  };
}

function getUpgradeCost(carSpec, subsystem, targetStage) {
  if (!UPGRADE_SUBSYSTEMS.includes(subsystem)) {
    throw new Error(`Unknown upgrade subsystem: ${subsystem}`);
  }
  if (targetStage < 1 || targetStage > 5) {
    return 0;
  }
  const tierFactor = 1 + (carSpec.tier - 1) * 0.85;
  const subWeight = subsystem === 'engine' || subsystem === 'turbo' ? 1.2 : 0.95;
  return Math.round(1450 * tierFactor * subWeight * Math.pow(1.68, targetStage - 1));
}

function purchaseUpgrade(garageState, carId, subsystem) {
  const carProgress = garageState.ownedCars[carId];
  if (!carProgress || !UPGRADE_SUBSYSTEMS.includes(subsystem)) {
    return { ok: false, reason: 'invalid_target', state: garageState };
  }
  const currentStage = carProgress.upgrades[subsystem] ?? 0;
  if (currentStage >= 5) {
    return { ok: false, reason: 'max_stage', state: garageState };
  }
  const spec = getCarSpec(carId);
  const nextStage = currentStage + 1;
  const cost = getUpgradeCost(spec, subsystem, nextStage);
  if (garageState.cash < cost) {
    return { ok: false, reason: 'insufficient_cash', cost, state: garageState };
  }
  const nextState = {
    ...garageState,
    cash: garageState.cash - cost,
    ownedCars: {
      ...garageState.ownedCars,
      [carId]: {
        ...carProgress,
        upgrades: {
          ...carProgress.upgrades,
          [subsystem]: nextStage
        }
      }
    }
  };
  return { ok: true, cost, stage: nextStage, state: nextState };
}

function purchaseCar(garageState, carId) {
  const spec = getCarSpec(carId);
  if (garageState.ownedCars[carId]) {
    return {
      ok: true,
      cost: 0,
      state: { ...garageState, selectedCarId: carId }
    };
  }
  if (garageState.cash < spec.price) {
    return { ok: false, reason: 'insufficient_cash', cost: spec.price, state: garageState };
  }
  return {
    ok: true,
    cost: spec.price,
    state: {
      ...garageState,
      cash: garageState.cash - spec.price,
      selectedCarId: carId,
      ownedCars: {
        ...garageState.ownedCars,
        [carId]: {
          upgrades: {
            engine: 0,
            turbo: 0,
            intake: 0,
            nitrous: 0,
            body: 0,
            tires: 0,
            transmission: 0
          },
          tuning: { ...spec.defaultTuning },
          paint: spec.style.paint,
          rim: spec.style.rim,
          caliper: spec.style.caliper
        }
      }
    }
  };
}

function computeNitrousSpec(carSpec, upgrades, n2oRatio = 0.5) {
  const stage = upgrades?.nitrous ?? 0;
  if (stage <= 0) {
    return { powerKw: 0, durationSec: 0, impulseKj: 0 };
  }
  const ratio = clamp(n2oRatio, 0, 1);
  const impulseKj = (120 + carSpec.tier * 65) * (1 + 0.35 * (stage - 1));
  const durationSec = 6.2 - 3.8 * ratio;
  const powerKw = impulseKj / durationSec;
  return {
    powerKw,
    durationSec,
    impulseKj
  };
}

function getEffectiveRedline(carSpec, upgrades) {
  return Math.round(carSpec.redlineRpm + (upgrades?.intake ?? 0) * 90);
}

function sampleEngineTorqueNm(carSpec, upgrades, tuning, rpm) {
  const eng = upgrades?.engine ?? 0;
  const turbo = upgrades?.turbo ?? 0;
  const intake = upgrades?.intake ?? 0;
  const peakMul = 1 + eng * 0.068 + turbo * 0.078 + intake * 0.042;
  const peakTorque = carSpec.peakTorqueNm * peakMul;

  const idle = carSpec.idleRpm;
  const redline = getEffectiveRedline(carSpec, upgrades);
  const peakRpm = carSpec.peakTorqueRpm + intake * 60;

  if (rpm <= idle) {
    return peakTorque * 0.62;
  }
  if (rpm > redline) {
    const over = (rpm - redline) / 500;
    return Math.max(peakTorque * 0.12, peakTorque * 0.84 * Math.exp(-2.6 * over));
  }
  if (rpm <= peakRpm) {
    const t = (rpm - idle) / Math.max(1, peakRpm - idle);
    return peakTorque * (0.62 + 0.38 * Math.sin((t * Math.PI) / 2));
  }
  const t = (rpm - peakRpm) / Math.max(1, redline - peakRpm);
  return peakTorque * (1 - 0.16 * t * t);
}

function getEffectiveGripMu(carSpec, upgrades, tuning) {
  const tireStage = upgrades?.tires ?? 0;
  const psi = clamp(tuning?.tirePsi ?? 26, 14, 52);
  const psiBonus = 0.065 - 0.0024 * Math.abs(psi - 24);
  return carSpec.baseGripMu + tireStage * 0.095 + psiBonus;
}

function getEffectiveMassKg(carSpec, upgrades) {
  const bodyStage = upgrades?.body ?? 0;
  return Math.round(carSpec.baseMassKg * (1 - 0.032 * bodyStage));
}

function getShiftDelaySec(upgrades) {
  const transStage = upgrades?.transmission ?? 0;
  return Math.max(0.045, 0.24 - 0.034 * transStage);
}

function getCarStats(carSpec, carProgress) {
  const upgrades = carProgress?.upgrades ?? {};
  const tuning = carProgress?.tuning ?? carSpec.defaultTuning;
  const redline = getEffectiveRedline(carSpec, upgrades);

  let peakTorqueNm = 0;
  let peakPowerKw = 0;
  for (let rpm = carSpec.idleRpm; rpm <= redline; rpm += 100) {
    const tq = sampleEngineTorqueNm(carSpec, upgrades, tuning, rpm);
    const kw = (tq * rpm * 2 * Math.PI) / 60000;
    if (tq > peakTorqueNm) peakTorqueNm = tq;
    if (kw > peakPowerKw) peakPowerKw = kw;
  }

  const totalStages = UPGRADE_SUBSYSTEMS.reduce((sum, key) => sum + (upgrades[key] ?? 0), 0);
  const basePp = 180 + (carSpec.tier - 1) * 140;
  const pp = Math.round(basePp + totalStages * 6.5);
  const massKg = getEffectiveMassKg(carSpec, upgrades);
  const gripMu = getEffectiveGripMu(carSpec, upgrades, tuning);
  const n2o = computeNitrousSpec(carSpec, upgrades, tuning.n2oRatio);

  const defaultRun = runDynoSimulationCore(carSpec, {
    upgrades,
    tuning: carSpec.defaultTuning
  });
  const currentRun = runDynoSimulationCore(carSpec, { upgrades, tuning });
  const evoPoints = Math.max(
    0,
    Math.round((defaultRun.quarterMileEt - currentRun.quarterMileEt) * 280 + totalStages * 8)
  );

  return {
    massKg,
    peakTorqueNm: Math.round(peakTorqueNm),
    peakPowerHp: Math.round(peakPowerKw * 1.341022),
    pp,
    evoPoints,
    gripMu: Number(gripMu.toFixed(3)),
    shiftDelaySec: Number(getShiftDelaySec(upgrades).toFixed(3)),
    n2oPowerKw: Math.round(n2o.powerKw),
    n2oDurationSec: Number(n2o.durationSec.toFixed(2)),
    n2oImpulseKj: Math.round(n2o.impulseKj)
  };
}

function classifyLaunch(carSpec, rpm) {
  const [lMin, lMax] = carSpec.launchBand;
  if (rpm < lMin - 450) return 'bog';
  if (rpm < lMin) return 'good';
  if (rpm <= lMax) return 'perfect';
  if (rpm <= lMax + 550) return 'good';
  return 'wheelspin';
}

function classifyShift(carSpec, rpm) {
  const [sMin, sMax] = carSpec.shiftBand;
  if (rpm < sMin) return 'early';
  if (rpm <= sMax) return 'perfect';
  if (rpm <= carSpec.redlineRpm) return 'good';
  return 'overrev';
}

function createRaceVehicle(carSpec, carProgress) {
  const upgrades = carProgress?.upgrades ?? {};
  const tuning = carProgress?.tuning ?? carSpec.defaultTuning;
  const n2o = computeNitrousSpec(carSpec, upgrades, tuning.n2oRatio);
  return {
    distanceM: 0,
    speedMps: 0,
    rpm: carSpec.idleRpm,
    gear: 1,
    throttle: 0,
    shiftTimer: 0,
    n2oRemainingSec: n2o.durationSec,
    n2oTotalSec: n2o.durationSec,
    n2oActive: false,
    slipRatio: 0,
    launchGrade: null,
    time0to60: null,
    elapsedSec: 0,
    finished: false,
    finishTimeSec: null,
    trapSpeedMps: null,
    perfectShifts: 0,
    goodShifts: 0
  };
}

function activateNitrous(vehicle) {
  if (vehicle.n2oActive || vehicle.n2oRemainingSec <= 0.01) {
    return false;
  }
  vehicle.n2oActive = true;
  return true;
}

function shiftUp(vehicle, carSpec, carProgress) {
  if (vehicle.gear >= carSpec.gearRatios.length) {
    return { shifted: false, grade: null };
  }
  const upgrades = carProgress?.upgrades ?? {};
  const grade = classifyShift(carSpec, vehicle.rpm);
  const oldRatio = carSpec.gearRatios[vehicle.gear - 1];
  vehicle.gear += 1;
  const newRatio = carSpec.gearRatios[vehicle.gear - 1];
  vehicle.rpm = Math.max(carSpec.idleRpm, vehicle.rpm * (newRatio / oldRatio));
  vehicle.shiftTimer = getShiftDelaySec(upgrades);
  if (grade === 'perfect') {
    vehicle.perfectShifts += 1;
  } else if (grade === 'good') {
    vehicle.goodShifts += 1;
  }
  return { shifted: true, grade, gear: vehicle.gear };
}

function shiftDown(vehicle, carSpec) {
  if (vehicle.gear <= 1) {
    return { shifted: false };
  }
  const oldRatio = carSpec.gearRatios[vehicle.gear - 1];
  vehicle.gear -= 1;
  const newRatio = carSpec.gearRatios[vehicle.gear - 1];
  vehicle.rpm = Math.min(carSpec.redlineRpm + 400, vehicle.rpm * (newRatio / oldRatio));
  vehicle.shiftTimer = 0.08;
  return { shifted: true, gear: vehicle.gear };
}

function stepRaceVehicle(vehicle, carSpec, carProgress, dt) {
  const upgrades = carProgress?.upgrades ?? {};
  const tuning = carProgress?.tuning ?? carSpec.defaultTuning;
  const massKg = getEffectiveMassKg(carSpec, upgrades);
  const gripMu = getEffectiveGripMu(carSpec, upgrades, tuning);
  const finalDrive = clamp(tuning.finalDrive ?? carSpec.defaultTuning.finalDrive, 2.2, 5.0);
  const redline = getEffectiveRedline(carSpec, upgrades);

  vehicle.elapsedSec += dt;

  // Neutral / staging rev mode (gear === 0)
  if (vehicle.gear === 0) {
    if (vehicle.throttle > 0.05) {
      vehicle.rpm = Math.min(redline + 180, vehicle.rpm + 9500 * vehicle.throttle * dt);
      if (vehicle.rpm > redline) {
        vehicle.rpm = redline - 140;
      }
    } else {
      vehicle.rpm = Math.max(carSpec.idleRpm, vehicle.rpm - 5800 * dt);
    }
    vehicle.slipRatio = 0;
    return vehicle;
  }

  const gearRatio = carSpec.gearRatios[vehicle.gear - 1];
  const wheelRpm =
    (vehicle.speedMps / carSpec.wheelRadiusM) * (60 / (2 * Math.PI)) * gearRatio * finalDrive;

  if (vehicle.gear === 1 && vehicle.speedMps < 14 && vehicle.throttle > 0.1) {
    const blend = clamp(vehicle.speedMps / 14, 0, 1);
    const clutchFloor = Math.max(carSpec.idleRpm + 1800, vehicle.rpm * 0.94);
    vehicle.rpm = Math.min(redline + 250, clutchFloor * (1 - blend) + wheelRpm * blend);
  } else {
    vehicle.rpm = clamp(wheelRpm, carSpec.idleRpm, redline + 450);
  }

  let n2oPowerKw = 0;
  if (vehicle.n2oActive && vehicle.n2oRemainingSec > 0) {
    const n2oSpec = computeNitrousSpec(carSpec, upgrades, tuning.n2oRatio);
    n2oPowerKw = n2oSpec.powerKw;
    vehicle.n2oRemainingSec = Math.max(0, vehicle.n2oRemainingSec - dt);
    if (vehicle.n2oRemainingSec <= 0) {
      vehicle.n2oActive = false;
    }
  }

  let driveForceN = 0;
  if (vehicle.shiftTimer > 0) {
    vehicle.shiftTimer = Math.max(0, vehicle.shiftTimer - dt);
    vehicle.slipRatio = 0;
  } else if (vehicle.throttle > 0.02) {
    const engineTorque = sampleEngineTorqueNm(carSpec, upgrades, tuning, vehicle.rpm);
    const omegaEngine = Math.max((vehicle.rpm * 2 * Math.PI) / 60, 120);
    const n2oTorque = (n2oPowerKw * 1000) / omegaEngine;
    const totalEngineTorque = (engineTorque + n2oTorque) * vehicle.throttle;
    const wheelTorque = totalEngineTorque * gearRatio * finalDrive * carSpec.drivetrainEff;
    const rawDriveForce = wheelTorque / carSpec.wheelRadiusM;
    const maxTractionN = gripMu * massKg * GRAVITY_MPS2;

    if (rawDriveForce > maxTractionN) {
      driveForceN = maxTractionN * 0.92;
      vehicle.slipRatio = (rawDriveForce - maxTractionN) / maxTractionN;
    } else {
      driveForceN = rawDriveForce;
      vehicle.slipRatio = 0;
    }
  } else {
    vehicle.slipRatio = 0;
  }

  const aeroDragN =
    0.5 * AIR_DENSITY_KG_M3 * carSpec.dragCoeff * carSpec.frontalAreaM2 * vehicle.speedMps * vehicle.speedMps;
  const rollingDragN = 0.015 * massKg * GRAVITY_MPS2;
  const netForceN = driveForceN - aeroDragN - (vehicle.speedMps > 0.05 || driveForceN > rollingDragN ? rollingDragN : 0);
  const accelMps2 = netForceN / massKg;

  const prevSpeed = vehicle.speedMps;
  vehicle.speedMps = Math.max(0, prevSpeed + accelMps2 * dt);
  vehicle.distanceM += 0.5 * (prevSpeed + vehicle.speedMps) * dt;

  if (vehicle.time0to60 === null && vehicle.speedMps >= MPH_60_IN_MPS) {
    vehicle.time0to60 = Number(vehicle.elapsedSec.toFixed(3));
  }

  return vehicle;
}

function runDynoSimulationCore(carSpec, carProgress) {
  const vehicle = createRaceVehicle(carSpec, carProgress);
  vehicle.throttle = 1;
  vehicle.gear = 1;
  vehicle.rpm = (carSpec.launchBand[0] + carSpec.launchBand[1]) / 2;

  const optimalShiftRpm = (carSpec.shiftBand[0] + carSpec.shiftBand[1]) / 2;
  const dt = 0.01;
  let quarterEt = null;
  let quarterTrapMph = null;
  let halfEt = null;
  let halfTrapMph = null;

  for (let i = 0; i < 4000; i++) {
    stepRaceVehicle(vehicle, carSpec, carProgress, dt);
    if (vehicle.gear === 2 && !vehicle.n2oActive && vehicle.n2oRemainingSec > 0.01) {
      activateNitrous(vehicle);
    }
    if (
      vehicle.shiftTimer <= 0 &&
      vehicle.gear < carSpec.gearRatios.length &&
      vehicle.rpm >= optimalShiftRpm
    ) {
      shiftUp(vehicle, carSpec, carProgress);
    }
    if (quarterEt === null && vehicle.distanceM >= QUARTER_MILE_M) {
      quarterEt = Number(vehicle.elapsedSec.toFixed(3));
      quarterTrapMph = Number((vehicle.speedMps * MPS_TO_MPH).toFixed(1));
    }
    if (halfEt === null && vehicle.distanceM >= HALF_MILE_M) {
      halfEt = Number(vehicle.elapsedSec.toFixed(3));
      halfTrapMph = Number((vehicle.speedMps * MPS_TO_MPH).toFixed(1));
      break;
    }
  }

  return {
    time0to60: vehicle.time0to60 ?? 9.99,
    quarterMileEt: quarterEt ?? 25.0,
    quarterMileTrapMph: quarterTrapMph ?? 60.0,
    halfMileEt: halfEt ?? 40.0,
    halfMileTrapMph: halfTrapMph ?? 80.0
  };
}

function runDynoSimulation(carSpec, carProgress) {
  const upgrades = carProgress?.upgrades ?? {};
  const tuning = carProgress?.tuning ?? carSpec.defaultTuning;
  const redline = getEffectiveRedline(carSpec, upgrades);
  const curve = [];
  let peakTorqueNm = 0;
  let peakPowerHp = 0;

  const stepRpm = Math.max(250, Math.round((redline - carSpec.idleRpm) / 22));
  for (let rpm = carSpec.idleRpm; rpm <= redline; rpm += stepRpm) {
    const torqueNm = Number(sampleEngineTorqueNm(carSpec, upgrades, tuning, rpm).toFixed(1));
    const powerHp = Number((((torqueNm * rpm * 2 * Math.PI) / 60000) * 1.341022).toFixed(1));
    if (torqueNm > peakTorqueNm) peakTorqueNm = torqueNm;
    if (powerHp > peakPowerHp) peakPowerHp = powerHp;
    curve.push({ rpm, torqueNm, powerHp });
  }

  const run = runDynoSimulationCore(carSpec, carProgress);
  const stats = getCarStats(carSpec, carProgress);

  return {
    curve,
    peakTorqueNm,
    peakPowerHp,
    time0to60: run.time0to60,
    quarterMileEt: run.quarterMileEt,
    quarterMileTrapMph: run.quarterMileTrapMph,
    halfMileEt: run.halfMileEt,
    halfMileTrapMph: run.halfMileTrapMph,
    pp: stats.pp,
    evoPoints: stats.evoPoints
  };
}

function tuneCar(garageState, carId, partialTuning) {
  const carProgress = garageState.ownedCars[carId];
  if (!carProgress) {
    return garageState;
  }
  const prev = carProgress.tuning;
  const nextTuning = {
    n2oRatio: clamp(partialTuning.n2oRatio ?? prev.n2oRatio, 0, 1),
    finalDrive: Number(clamp(partialTuning.finalDrive ?? prev.finalDrive, 2.2, 5.0).toFixed(2)),
    tirePsi: Math.round(clamp(partialTuning.tirePsi ?? prev.tirePsi, 14, 52))
  };
  return {
    ...garageState,
    ownedCars: {
      ...garageState.ownedCars,
      [carId]: {
        ...carProgress,
        tuning: nextTuning
      }
    }
  };
}

function createRivalForEvent(event) {
  const spec = getCarSpec(event.rivalCarId);
  const s = event.rivalStage ?? 1;
  const progress = {
    upgrades: {
      engine: s,
      turbo: s,
      intake: Math.max(0, s - 1),
      nitrous: s,
      body: Math.max(0, s - 1),
      tires: s,
      transmission: s
    },
    tuning: { ...spec.defaultTuning }
  };
  const vehicle = createRaceVehicle(spec, progress);
  vehicle.throttle = 1;
  vehicle.gear = 1;
  vehicle.rpm = (spec.launchBand[0] + spec.launchBand[1]) / 2;
  return { spec, progress, vehicle };
}

function stepRivalAI(vehicle, spec, progress, dt) {
  stepRaceVehicle(vehicle, spec, progress, dt);
  if (vehicle.gear === 2 && !vehicle.n2oActive && vehicle.n2oRemainingSec > 0.01) {
    activateNitrous(vehicle);
  }
  const targetShift = (spec.shiftBand[0] + spec.shiftBand[1]) / 2;
  if (
    vehicle.shiftTimer <= 0 &&
    vehicle.gear < spec.gearRatios.length &&
    vehicle.rpm >= targetShift
  ) {
    shiftUp(vehicle, spec, progress);
  }
  return vehicle;
}

function recordRaceOutcome(garageState, won, event) {
  if (won) {
    const defeated =
      event.kind === 'boss' && !garageState.defeatedBosses.includes(event.id)
        ? [...garageState.defeatedBosses, event.id]
        : garageState.defeatedBosses;
    return {
      ...garageState,
      cash: garageState.cash + event.rewardCash,
      wins: garageState.wins + 1,
      defeatedBosses: defeated
    };
  }
  return {
    ...garageState,
    cash: garageState.cash + Math.round(event.rewardCash * 0.25),
    losses: garageState.losses + 1
  };
}

function createStorageRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function serializeGarageSave(garageState) {
  return JSON.stringify({
    version: 1,
    garage: {
      cash: garageState.cash,
      selectedCarId: garageState.selectedCarId,
      wins: garageState.wins || 0,
      losses: garageState.losses || 0,
      defeatedBosses: Array.isArray(garageState.defeatedBosses) ? garageState.defeatedBosses : [],
      ownedCars: garageState.ownedCars
    }
  });
}

function hydrateGarageSave(jsonString) {
  const fallback = createInitialGarageState();
  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(jsonString);
    const raw = parsed && typeof parsed === 'object' ? (parsed.garage || parsed) : null;
    if (!raw || typeof raw.cash !== 'number' || !Number.isFinite(raw.cash) || raw.cash < 0) {
      return fallback;
    }
    if (!raw.ownedCars || typeof raw.ownedCars !== 'object') {
      return fallback;
    }

    const validIds = new Set(CAR_ROSTER.map((c) => c.id));
    const ownedCars = {};
    for (const [carId, carProg] of Object.entries(raw.ownedCars)) {
      if (!validIds.has(carId) || !carProg || typeof carProg !== 'object') continue;
      const spec = CAR_ROSTER.find((c) => c.id === carId);
      const upgrades = {};
      for (const sub of UPGRADE_SUBSYSTEMS) {
        const val = Number(carProg.upgrades?.[sub] ?? 0);
        upgrades[sub] = Number.isFinite(val) ? Math.max(0, Math.min(5, Math.round(val))) : 0;
      }
      const rawTune = carProg.tuning || {};
      const tuning = {
        n2oRatio: Number.isFinite(Number(rawTune.n2oRatio)) ? Math.max(0, Math.min(1, Number(rawTune.n2oRatio))) : spec.defaultTuning.n2oRatio,
        finalDrive: Number.isFinite(Number(rawTune.finalDrive)) ? Math.max(2.2, Math.min(5.0, Number(rawTune.finalDrive))) : spec.defaultTuning.finalDrive,
        tirePsi: Number.isFinite(Number(rawTune.tirePsi)) ? Math.max(14, Math.min(52, Math.round(Number(rawTune.tirePsi)))) : spec.defaultTuning.tirePsi
      };
      ownedCars[carId] = {
        upgrades,
        tuning,
        paint: typeof carProg.paint === 'string' ? carProg.paint : spec.style.paint,
        rim: typeof carProg.rim === 'string' ? carProg.rim : spec.style.rim,
        caliper: typeof carProg.caliper === 'string' ? carProg.caliper : spec.style.caliper
      };
    }

    const ownedKeys = Object.keys(ownedCars);
    if (ownedKeys.length === 0) {
      return fallback;
    }

    const selectedCarId = ownedCars[raw.selectedCarId] ? raw.selectedCarId : ownedKeys[0];
    return {
      cash: Math.round(raw.cash),
      selectedCarId,
      wins: Number.isFinite(Number(raw.wins)) ? Math.max(0, Math.round(Number(raw.wins))) : 0,
      losses: Number.isFinite(Number(raw.losses)) ? Math.max(0, Math.round(Number(raw.losses))) : 0,
      defeatedBosses: Array.isArray(raw.defeatedBosses) ? raw.defeatedBosses.filter((x) => typeof x === 'string') : [],
      ownedCars
    };
  } catch {
    return fallback;
  }
}

function serializeArpgSave(profiles, activeClassId) {
  const savedProfiles = {};
  for (const clsId of Object.keys(ARPG_CLASSES)) {
    const st = profiles?.[clsId];
    if (!st || !st.player) continue;
    savedProfiles[clsId] = {
      _seq: st._seq || 100,
      riftTier: st.riftTier || 1,
      bossDefeatedCount: st.bossDefeatedCount || 0,
      kills: st.kills || 0,
      player: {
        classId: clsId,
        level: st.player.level,
        xp: st.player.xp,
        xpToNext: st.player.xpToNext,
        paragonLevel: Math.max(0, Math.round(Number(st.player.paragonLevel) || 0)),
        paragonXp: Math.max(0, Math.round(Number(st.player.paragonXp) || 0)),
        gear: st.player.gear,
        slotRanks: st.player.slotRanks,
        gems: st.player.gems,
        bag: st.player.bag,
        gold: st.player.gold,
        scrap: st.player.scrap,
        essenceDust: st.player.essenceDust,
        gemFragments: st.player.gemFragments
      }
    };
  }
  return JSON.stringify({
    version: 1,
    activeClassId: ARPG_CLASSES[activeClassId] ? activeClassId : 'vanguard',
    profiles: savedProfiles
  });
}

function hydrateArpgSave(jsonString) {
  const defaultProfiles = {
    vanguard: createArpgGameState({ classId: 'vanguard', seed: 101 }),
    arcanist: createArpgGameState({ classId: 'arcanist', seed: 202 }),
    gravewarden: createArpgGameState({ classId: 'gravewarden', seed: 303 })
  };

  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    return { activeClassId: 'vanguard', profiles: defaultProfiles };
  }

  try {
    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== 'object' || !parsed.profiles || typeof parsed.profiles !== 'object') {
      return { activeClassId: 'vanguard', profiles: defaultProfiles };
    }

    const activeClassId = ARPG_CLASSES[parsed.activeClassId] ? parsed.activeClassId : 'vanguard';
    const profiles = {};

    for (const clsId of Object.keys(ARPG_CLASSES)) {
      const saved = parsed.profiles[clsId];
      const base = defaultProfiles[clsId];
      if (!saved || !saved.player || typeof saved.player !== 'object') {
        profiles[clsId] = base;
        continue;
      }

      const sp = saved.player;
      base._seq = Math.max(base._seq, Number(saved._seq) || 100);
      base._rng = createStorageRng((Number(saved.riftTier) || 1) * 7919 + (Number(sp.level) || 1) * 131 + (Number(saved.kills) || 0) + 17);
      base.riftTier = Math.max(1, Number(saved.riftTier) || 1);
      base.bossDefeatedCount = Math.max(0, Number(saved.bossDefeatedCount) || 0);
      base.kills = Math.max(0, Number(saved.kills) || 0);

      base.player.level = Math.max(1, Number(sp.level) || 1);
      base.player.xp = Math.max(0, Number(sp.xp) || 0);
      base.player.xpToNext = Math.max(100, Number(sp.xpToNext) || 120);
      base.player.paragonLevel = Math.max(0, Math.round(Number(sp.paragonLevel) || 0));
      base.player.paragonXp = Math.max(0, Math.round(Number(sp.paragonXp) || 0));
      base.player.gold = Math.max(0, Number(sp.gold) || 0);
      base.player.scrap = Math.max(0, Number(sp.scrap) || 0);
      base.player.essenceDust = Math.max(0, Number(sp.essenceDust) || 0);
      base.player.gemFragments = Math.max(0, Number(sp.gemFragments) || 0);

      if (sp.gear && typeof sp.gear === 'object') {
        for (const slot of GEAR_SLOTS) {
          if (sp.gear[slot] && typeof sp.gear[slot] === 'object' && typeof sp.gear[slot].combatRating === 'number') {
            base.player.gear[slot] = sp.gear[slot];
          }
        }
      }
      if (sp.slotRanks && typeof sp.slotRanks === 'object') {
        for (const slot of GEAR_SLOTS) {
          base.player.slotRanks[slot] = Math.max(0, Number(sp.slotRanks[slot]) || 0);
        }
      }
      if (Array.isArray(sp.gems) && sp.gems.length === 3) {
        for (let i = 0; i < 3; i++) {
          if (sp.gems[i] && typeof sp.gems[i].rank === 'number') {
            base.player.gems[i].rank = Math.max(1, Math.min(5, Math.round(sp.gems[i].rank)));
          }
        }
      }
      if (Array.isArray(sp.bag)) {
        base.player.bag = sp.bag.filter((item) => item && typeof item === 'object' && GEAR_SLOTS.includes(item.slot));
      }

      recalculatePlayerStats(base);
      base.player.hp = base.player.maxHp;
      profiles[clsId] = base;
    }

    return { activeClassId, profiles };
  } catch {
    return { activeClassId: 'vanguard', profiles: defaultProfiles };
  }
}

function serializeSurvivorSave(meta) {
  const m = meta && typeof meta === 'object' ? meta : {};
  return JSON.stringify({
    version: 1,
    survivor: {
      gold: Math.max(0, Math.round(Number(m.gold) || 0)),
      blueprints: Math.max(0, Math.round(Number(m.blueprints) || 0)),
      selectedWeaponId: typeof m.selectedWeaponId === 'string' ? m.selectedWeaponId : 'shotgun',
      highestChapterUnlocked: Math.max(1, Math.round(Number(m.highestChapterUnlocked) || 1)),
      armoryRanks: m.armoryRanks && typeof m.armoryRanks === 'object' ? m.armoryRanks : { atk: 0, hp: 0, speed: 0, magnet: 0 },
      talentRanks: m.talentRanks && typeof m.talentRanks === 'object' ? m.talentRanks : { vitality: 0, greed: 0, crit: 0, magnetism: 0 },
      victories: Math.max(0, Math.round(Number(m.victories) || 0)),
      runsPlayed: Math.max(0, Math.round(Number(m.runsPlayed) || 0)),
      totalKills: Math.max(0, Math.round(Number(m.totalKills) || 0)),
      bestSurvivalSec: Math.max(0, Math.round(Number(m.bestSurvivalSec) || 0))
    }
  });
}

function hydrateSurvivorSave(jsonString) {
  const fallback = {
    gold: 400,
    blueprints: 5,
    selectedWeaponId: 'shotgun',
    highestChapterUnlocked: 1,
    armoryRanks: { atk: 0, hp: 0, speed: 0, magnet: 0 },
    talentRanks: { vitality: 0, greed: 0, crit: 0, magnetism: 0 },
    victories: 0,
    runsPlayed: 0,
    totalKills: 0,
    bestSurvivalSec: 0
  };
  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(jsonString);
    const raw = parsed && typeof parsed === 'object' ? (parsed.survivor || parsed) : null;
    if (!raw || typeof raw.gold !== 'number' || !Number.isFinite(raw.gold) || raw.gold < 0) {
      return fallback;
    }
    const validWeapons = new Set(['shotgun', 'revolver', 'kunai', 'void_gun']);
    const armoryCaps = { atk: 10, hp: 10, speed: 8, magnet: 8 };
    const armoryRanks = {};
    for (const [k, maxR] of Object.entries(armoryCaps)) {
      const val = Number(raw.armoryRanks?.[k] ?? 0);
      armoryRanks[k] = Number.isFinite(val) ? Math.max(0, Math.min(maxR, Math.round(val))) : 0;
    }
    const talentKeys = ['vitality', 'greed', 'crit', 'magnetism'];
    const talentRanks = {};
    for (const k of talentKeys) {
      const val = Number(raw.talentRanks?.[k] ?? 0);
      talentRanks[k] = Number.isFinite(val) ? Math.max(0, Math.min(5, Math.round(val))) : 0;
    }
    return {
      gold: Math.round(raw.gold),
      blueprints: Number.isFinite(Number(raw.blueprints)) ? Math.max(0, Math.round(Number(raw.blueprints))) : 5,
      selectedWeaponId: validWeapons.has(raw.selectedWeaponId) ? raw.selectedWeaponId : 'shotgun',
      highestChapterUnlocked: Number.isFinite(Number(raw.highestChapterUnlocked))
        ? Math.max(1, Math.min(4, Math.round(Number(raw.highestChapterUnlocked))))
        : 1,
      armoryRanks,
      talentRanks,
      victories: Number.isFinite(Number(raw.victories)) ? Math.max(0, Math.round(Number(raw.victories))) : 0,
      runsPlayed: Number.isFinite(Number(raw.runsPlayed)) ? Math.max(0, Math.round(Number(raw.runsPlayed))) : 0,
      totalKills: Number.isFinite(Number(raw.totalKills)) ? Math.max(0, Math.round(Number(raw.totalKills))) : 0,
      bestSurvivalSec: Number.isFinite(Number(raw.bestSurvivalSec)) ? Math.max(0, Math.round(Number(raw.bestSurvivalSec))) : 0
    };
  } catch {
    return fallback;
  }
}

function parseSurvivorSaveImport(jsonString) {
  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    return { ok: false, error: 'Paste a valid JSON save payload first.' };
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Save payload must be a JSON object.' };
  }
  if (parsed.version !== undefined && parsed.version !== 1) {
    return { ok: false, error: `Unsupported save version: ${String(parsed.version)}.` };
  }
  const raw = parsed.survivor !== undefined ? parsed.survivor : parsed;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Missing survivor save object.' };
  }
  if (typeof raw.gold !== 'number' || !Number.isFinite(raw.gold) || raw.gold < 0) {
    return { ok: false, error: 'Save field "gold" must be a non-negative number.' };
  }
  const meta = hydrateSurvivorSave(JSON.stringify({ version: 1, survivor: raw }));
  return { ok: true, meta };
}

function serializeBlokemonsSave(state) {
  const s = state && typeof state === 'object' ? state : {};
  const m = s.meta && typeof s.meta === 'object' ? s.meta : {};
  return JSON.stringify({
    version: 1,
    blokemons: {
      meta: {
        xp: Math.max(0, Math.round(Number(m.xp) || 0)),
        flux: Math.max(0, Math.round(Number(m.flux) || 0)),
        distanceMeters: Math.max(0, Math.round(Number(m.distanceMeters) || 0)),
        buddyMeters: Math.max(0, Math.round(Number(m.buddyMeters) || 0)),
        caughtCount: Math.max(0, Math.round(Number(m.caughtCount) || 0)),
        catchStreak: Math.max(0, Math.round(Number(m.catchStreak) || 0)),
        beaconsSpun: Math.max(0, Math.round(Number(m.beaconsSpun) || 0)),
        raidsWon: Math.max(0, Math.round(Number(m.raidsWon) || 0)),
        raidTier: Math.max(1, Math.min(12, Math.round(Number(m.raidTier) || 1))),
        leagueTrophies: Math.max(0, Math.round(Number(m.leagueTrophies) || 0)),
        leagueUnlockedTier: Math.max(1, Math.min(4, Math.round(Number(m.leagueUnlockedTier) || 1))),
        dailyStreak: Math.max(0, Math.min(7, Math.round(Number(m.dailyStreak) || 0))),
        lastCheckinDate: typeof m.lastCheckinDate === 'string' ? m.lastCheckinDate.slice(0, 10) : '',
        orbs: {
          basic: Math.max(0, Math.round(Number(m.orbs?.basic) || 0)),
          ultra: Math.max(0, Math.round(Number(m.orbs?.ultra) || 0)),
          apex: Math.max(0, Math.round(Number(m.orbs?.apex) || 0))
        },
        berries: {
          sweet: Math.max(0, Math.round(Number(m.berries?.sweet) || 0)),
          gold: Math.max(0, Math.round(Number(m.berries?.gold) || 0))
        },
        shards: m.shards && typeof m.shards === 'object' ? m.shards : {},
        dexSeen: m.dexSeen && typeof m.dexSeen === 'object' ? m.dexSeen : {},
        dexCaught: m.dexCaught && typeof m.dexCaught === 'object' ? m.dexCaught : {},
        dexGilded: m.dexGilded && typeof m.dexGilded === 'object' ? m.dexGilded : {},
        dexEvolved: m.dexEvolved && typeof m.dexEvolved === 'object' ? m.dexEvolved : {},
        quests: Array.isArray(m.quests) ? m.quests.slice(0, 3) : []
      },
      activeCreatureUid: typeof s.activeCreatureUid === 'string' ? s.activeCreatureUid : null,
      incubatorEggId: typeof s.incubatorEggId === 'string' ? s.incubatorEggId : null,
      roster: Array.isArray(s.roster) ? s.roster.slice(0, 120) : [],
      eggs: Array.isArray(s.eggs) ? s.eggs.slice(0, 6) : []
    }
  });
}

const BLK_SPECIES_FALLBACK = {
  voltbox: { baseCp: 320, baseHp: 82, baseAtk: 18 },
  mossbrick: { baseCp: 360, baseHp: 108, baseAtk: 15 },
  hydromutt: { baseCp: 345, baseHp: 94, baseAtk: 17 },
  kilnowl: { baseCp: 410, baseHp: 88, baseAtk: 21 },
  signalfin: { baseCp: 390, baseHp: 92, baseAtk: 19 },
  pigeonbolt: { baseCp: 375, baseHp: 84, baseAtk: 20 },
  subwaymole: { baseCp: 445, baseHp: 118, baseAtk: 22 },
  ironcrane: { baseCp: 690, baseHp: 148, baseAtk: 28 }
};

function blkSanitizeCreature(item, idx) {
  if (!item || typeof item !== 'object') return null;
  const speciesId = BLK_SPECIES_FALLBACK[item.speciesId] ? item.speciesId : null;
  if (!speciesId) return null;
  const spec = BLK_SPECIES_FALLBACK[speciesId];
  const level = Math.max(1, Math.min(40, Math.round(Number(item.level) || 1)));
  const iv = Math.max(1, Math.min(15, Math.round(Number(item.iv) || 10)));
  const evolved = Boolean(item.evolved);
  const shiny = Boolean(item.shiny);
  const evoMult = evolved ? 1.48 : 1.0;
  const scale = 1 + (level - 1) * 0.11 + iv * 0.018;
  return {
    uid: typeof item.uid === 'string' && item.uid ? item.uid : `blk_restored_${idx}`,
    speciesId,
    level,
    iv,
    evolved,
    shiny,
    cp: Math.round(spec.baseCp * scale * evoMult),
    maxHp: Math.round(spec.baseHp * (1 + (level - 1) * 0.08 + iv * 0.012) * (evolved ? 1.28 : 1.0)),
    atk: Math.round(spec.baseAtk * (1 + (level - 1) * 0.09 + iv * 0.015) * (evolved ? 1.32 : 1.0)),
    caughtAt: Math.max(0, Math.round(Number(item.caughtAt) || 0))
  };
}

function hydrateBlokemonsSave(jsonString) {
  const validSpecies = Object.keys(BLK_SPECIES_FALLBACK);
  const makeZeros = () => Object.fromEntries(validSpecies.map((k) => [k, 0]));
  const defaultMeta = {
    xp: 0,
    flux: 600,
    distanceMeters: 0,
    buddyMeters: 0,
    caughtCount: 1,
    beaconsSpun: 0,
    raidsWon: 0,
    raidTier: 1,
    orbs: { basic: 18, ultra: 5, apex: 2 },
    berries: { sweet: 4, gold: 2 },
    shards: { ...makeZeros(), voltbox: 6, mossbrick: 4, hydromutt: 4, kilnowl: 2, signalfin: 3, pigeonbolt: 3, subwaymole: 2 },
    dexSeen: { ...makeZeros(), voltbox: 1 },
    dexCaught: { ...makeZeros(), voltbox: 1 },
    dexGilded: makeZeros(),
    dexEvolved: makeZeros(),
    quests: []
  };
  const fallback = {
    meta: defaultMeta,
    activeCreatureUid: null,
    incubatorEggId: null,
    roster: [],
    eggs: []
  };
  if (typeof jsonString !== 'string' || !jsonString.trim()) return fallback;
  try {
    const parsed = JSON.parse(jsonString);
    const raw = parsed && typeof parsed === 'object' ? (parsed.blokemons || parsed) : null;
    const m = raw && raw.meta && typeof raw.meta === 'object' ? raw.meta : null;
    if (!m || typeof m.flux !== 'number' || !Number.isFinite(m.flux) || m.flux < 0) {
      return fallback;
    }
    const shards = {};
    const dexSeen = {};
    const dexCaught = {};
    const dexGilded = {};
    const dexEvolved = {};
    for (const sp of validSpecies) {
      shards[sp] = Math.max(0, Math.round(Number(m.shards?.[sp]) || 0));
      dexSeen[sp] = Math.max(0, Math.round(Number(m.dexSeen?.[sp]) || 0));
      dexCaught[sp] = Math.max(0, Math.round(Number(m.dexCaught?.[sp]) || 0));
      dexGilded[sp] = Math.max(0, Math.round(Number(m.dexGilded?.[sp]) || 0));
      dexEvolved[sp] = Math.max(0, Math.round(Number(m.dexEvolved?.[sp]) || 0));
    }
    const roster = Array.isArray(raw.roster)
      ? raw.roster.map((c, i) => blkSanitizeCreature(c, i)).filter(Boolean).slice(0, 120)
      : [];
    const eggs = Array.isArray(raw.eggs)
      ? raw.eggs
          .filter((e) => e && typeof e === 'object' && typeof e.id === 'string')
          .slice(0, 6)
          .map((e) => ({
            id: e.id,
            targetMeters: e.tier === 'gold' ? 500 : 250,
            progressMeters: Math.max(0, Math.min(500, Number(e.progressMeters) || 0)),
            tier: e.tier === 'gold' ? 'gold' : 'block'
          }))
      : [];
    const validKinds = new Set(['catch', 'beacon', 'walk', 'curve', 'power', 'raid']);
    const quests = Array.isArray(m.quests)
      ? m.quests
          .filter((q) => q && typeof q === 'object' && typeof q.id === 'string' && validKinds.has(q.kind))
          .slice(0, 3)
          .map((q) => ({
            id: q.id,
            kind: q.kind,
            label: typeof q.label === 'string' ? q.label : 'Field Contract',
            target: Math.max(1, Math.round(Number(q.target) || 1)),
            progress: Math.max(0, Number(q.progress) || 0),
            rewardFlux: Math.max(0, Math.round(Number(q.rewardFlux) || 100)),
            rewardOrbs: q.rewardOrbs && typeof q.rewardOrbs === 'object' ? q.rewardOrbs : {},
            rewardBerries: q.rewardBerries && typeof q.rewardBerries === 'object' ? q.rewardBerries : {},
            rewardXp: Math.max(0, Math.round(Number(q.rewardXp) || 100))
          }))
      : [];
    return {
      meta: {
        xp: Math.max(0, Math.round(Number(m.xp) || 0)),
        flux: Math.round(m.flux),
        distanceMeters: Math.max(0, Math.round(Number(m.distanceMeters) || 0)),
        buddyMeters: Math.max(0, Math.round(Number(m.buddyMeters) || 0)),
        caughtCount: Math.max(0, Math.round(Number(m.caughtCount) || 0)),
        catchStreak: Math.max(0, Math.round(Number(m.catchStreak) || 0)),
        beaconsSpun: Math.max(0, Math.round(Number(m.beaconsSpun) || 0)),
        raidsWon: Math.max(0, Math.round(Number(m.raidsWon) || 0)),
        raidTier: Math.max(1, Math.min(12, Math.round(Number(m.raidTier) || 1))),
        leagueTrophies: Math.max(0, Math.round(Number(m.leagueTrophies) || 0)),
        leagueUnlockedTier: Math.max(1, Math.min(4, Math.round(Number(m.leagueUnlockedTier) || 1))),
        dailyStreak: Math.max(0, Math.min(7, Math.round(Number(m.dailyStreak) || 0))),
        lastCheckinDate: typeof m.lastCheckinDate === 'string' ? m.lastCheckinDate.slice(0, 10) : '',
        orbs: {
          basic: Math.max(0, Math.round(Number(m.orbs?.basic) || 0)),
          ultra: Math.max(0, Math.round(Number(m.orbs?.ultra) || 0)),
          apex: Math.max(0, Math.round(Number(m.orbs?.apex) || 0))
        },
        berries: {
          sweet: Math.max(0, Math.round(Number(m.berries?.sweet) || 0)),
          gold: Math.max(0, Math.round(Number(m.berries?.gold) || 0))
        },
        shards,
        dexSeen,
        dexCaught,
        dexGilded,
        dexEvolved,
        quests
      },
      activeCreatureUid: typeof raw.activeCreatureUid === 'string' ? raw.activeCreatureUid : null,
      incubatorEggId: typeof raw.incubatorEggId === 'string' ? raw.incubatorEggId : null,
      roster,
      eggs
    };
  } catch {
    return fallback;
  }
}

function parseBlokemonsSaveImport(jsonString) {
  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    return { ok: false, error: 'Paste a valid JSON save payload first.' };
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Save payload must be a JSON object.' };
  }
  if (parsed.version !== undefined && parsed.version !== 1) {
    return { ok: false, error: `Unsupported save version: ${String(parsed.version)}.` };
  }
  const raw = parsed.blokemons !== undefined ? parsed.blokemons : parsed;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Missing blokemons save object.' };
  }
  const m = raw.meta;
  if (!m || typeof m !== 'object' || Array.isArray(m)) {
    return { ok: false, error: 'Missing blokemons meta object.' };
  }
  if (typeof m.flux !== 'number' || !Number.isFinite(m.flux) || m.flux < 0) {
    return { ok: false, error: 'Save field "meta.flux" must be a non-negative number.' };
  }
  const hydrated = hydrateBlokemonsSave(JSON.stringify({ version: 1, blokemons: raw }));
  return { ok: true, ...hydrated };
}

// Mobile APK UI controller for Apex Shift (combined into assets/app.js by build-apks.mjs)

const SAVE_KEY = 'apexshift_save_v1';
const SUBSYSTEM_LABELS = {
  engine: { title: 'Engine Block', desc: 'Forged internals & cam lift (+6.8% Torque/stage)' },
  turbo: { title: 'Twin Turbo', desc: 'Higher boost pressure (+7.8% Torque/stage)' },
  intake: { title: 'Carbon Intake', desc: 'Airflow & +90 RPM redline headroom/stage' },
  nitrous: { title: 'Nitrous Oxide', desc: 'Boosts total N2O shot energy (kJ)' },
  body: { title: 'Aero & Chassis', desc: 'Carbon weight reduction (-3.2% mass/stage)' },
  tires: { title: 'Drag Radials', desc: 'Compound launch grip (+0.095 μ/stage)' },
  transmission: { title: 'Sequential Box', desc: 'Cuts shift power-cut delay' }
};

let hapticsEnabled = true;
function triggerHaptic(style) {
  if (!hapticsEnabled) return;
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.haptic === 'function') {
      window.AndroidBridge.haptic(style);
    }
  } catch {}
}

function loadSavedGarage() {
  let raw = '';
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.loadState === 'function') {
      raw = window.AndroidBridge.loadState() || '';
    }
  } catch {}
  if (!raw) {
    try { raw = localStorage.getItem(SAVE_KEY) || ''; } catch {}
  }
  return hydrateGarageSave(raw);
}

function persistGarage(state) {
  const json = serializeGarageSave(state);
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.saveState === 'function') {
      window.AndroidBridge.saveState(json);
    }
  } catch {}
  try { localStorage.setItem(SAVE_KEY, json); } catch {}
}

const audioSys = {
  enabled: true,
  pausedByLifecycle: false,
  ctx: null,
  osc1: null,
  osc2: null,
  gain: null,
  filter: null,
  ensureInit() {
    if (!this.enabled || this.pausedByLifecycle) return false;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 340;
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.0001;
      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc1.connect(this.filter);
      this.osc2.connect(this.filter);
      this.filter.connect(this.gain);
      this.gain.connect(this.ctx.destination);
      this.osc1.start();
      this.osc2.start();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return true;
  },
  setEngineSound(rpm, throttle, active, n2o) {
    if (!this.enabled || this.pausedByLifecycle || !this.ctx || !this.gain) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.gain.gain.setTargetAtTime(0.0001, now, 0.06);
      return;
    }
    const baseHz = clamp(32 + (rpm / 9500) * 165 + (n2o ? 28 : 0), 30, 260);
    this.osc1.frequency.setTargetAtTime(baseHz, now, 0.03);
    this.osc2.frequency.setTargetAtTime(baseHz * 1.5, now, 0.03);
    this.filter.frequency.setTargetAtTime(240 + throttle * 650 + (n2o ? 500 : 0), now, 0.04);
    this.gain.gain.setTargetAtTime(0.035 + throttle * 0.045, now, 0.04);
  },
  playClick(freq = 540, dur = 0.06) {
    if (!this.ensureInit()) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(freq * 1.4, now + dur);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(now);
    o.stop(now + dur);
  },
  playShiftPop(perfect = false) {
    if (!this.ensureInit()) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(perfect ? 420 : 210, now);
    o.frequency.exponentialRampToValueAtTime(85, now + 0.09);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(now);
    o.stop(now + 0.09);
  }
};

let garage = loadSavedGarage();
let activeTab = 'showroom';
let selectedEventId = RACE_EVENTS[0].id;
let camYaw = 0.42;
let isDraggingCam = false;
let lastDragX = 0;
let dynoSnapshot = null;
let raceState = null;
let lastFrameTs = 0;
let stripParticles = [];
let backfireTimer = 0;
let gasPointerId = null;

window.__APEX_STATE__ = () => ({ garage, activeTab, raceState, dynoSnapshot });

const PAINT_SWATCHES = ['#d97706', '#dc2626', '#15803d', '#0284c7', '#e2e8f0', '#334155'];
const RIM_SWATCHES = ['#f8fafc', '#cbd5e1', '#d97706', '#1e293b'];
const CALIPER_SWATCHES = ['#ef4444', '#f59e0b', '#06b6d4', '#10b981'];

const carImg = typeof Image !== 'undefined' ? new Image() : null;
if (carImg) carImg.src = 'img/car.png';
const tintCache = new Map();
function tintedCar(paint) {
  const key = String(paint);
  if (tintCache.has(key)) return tintCache.get(key);
  const c = document.createElement('canvas');
  c.width = carImg.naturalWidth; c.height = carImg.naturalHeight;
  const g = c.getContext('2d');
  g.drawImage(carImg, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = paint;
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(carImg, 0, 0);
  g.globalCompositeOperation = 'screen';
  g.globalAlpha = 0.18;
  g.drawImage(carImg, 0, 0);
  tintCache.set(key, c);
  return c;
}

function drawCarGraphic(ctx, x, y, scale, spec, paint, rim, caliper, options = {}) {
  if (carImg && carImg.complete && carImg.naturalWidth && typeof paint === 'string') {
    const { pitchRad = 0, yaw = 0, n2o = false, backfire = false, showShadow = true } = options;
    const cw = 262, ch = cw * carImg.naturalHeight / carImg.naturalWidth;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(pitchRad);
    ctx.scale(scale * (1 - Math.abs(yaw) * 0.14), scale);
    if (showShadow) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath(); ctx.ellipse(0, 31, 140, 12, 0, 0, Math.PI * 2); ctx.fill();
    }
    const t = performance.now();
    if (n2o || backfire) {
      const len = (n2o ? 70 : 38) + Math.sin(t * 0.05) * 10;
      const fg = ctx.createLinearGradient(-128, 0, -128 - len, 0);
      fg.addColorStop(0, '#ffffff');
      fg.addColorStop(0.3, n2o ? '#38bdf8' : '#fbbf24');
      fg.addColorStop(1, 'rgba(14,165,233,0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.moveTo(-124, 6); ctx.lineTo(-128 - len, 14); ctx.lineTo(-124, 22); ctx.closePath(); ctx.fill();
    }
    ctx.drawImage(tintedCar(paint), -cw / 2, 30 - ch * 0.93, cw, ch);
    ctx.restore();
    return;
  }
  return drawCarVector(ctx, x, y, scale, spec, paint, rim, caliper, options);
}

function drawCarVector(ctx, x, y, scale, spec, paint, rim, caliper, options = {}) {
  const { wheelAngle = 0, pitchRad = 0, yaw = 0, n2o = false, backfire = false, showShadow = true } = options;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(pitchRad);
  ctx.scale(scale * (1 - Math.abs(yaw) * 0.14), scale);

  if (showShadow) {
    const sh = ctx.createRadialGradient(0, 28, 10, 0, 28, 155);
    sh.addColorStop(0, 'rgba(0,0,0,0.62)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(0, 30, 152, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (n2o) {
    const flameLen = 42 + Math.sin(performance.now() * 0.05) * 10;
    const fg = ctx.createLinearGradient(-122, 14, -122 - flameLen, 14);
    fg.addColorStop(0, '#ffffff');
    fg.addColorStop(0.35, '#38bdf8');
    fg.addColorStop(1, 'rgba(14,165,233,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-120, 8);
    ctx.lineTo(-120 - flameLen, 14);
    ctx.lineTo(-120, 20);
    ctx.closePath();
    ctx.fill();
  } else if (backfire) {
    const bg = ctx.createRadialGradient(-124, 15, 2, -130, 15, 22);
    bg.addColorStop(0, '#fef08a');
    bg.addColorStop(0.5, '#f97316');
    bg.addColorStop(1, 'rgba(239,68,68,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(-130, 15, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  const isSuper = spec.style.bodyType === 'supercar' || spec.style.bodyType === 'hypercar';
  const roofTop = isSuper ? -36 : -44;
  const rearDeck = isSuper ? -18 : -22;
  const hoodLine = isSuper ? -11 : -16;

  ctx.beginPath();
  ctx.moveTo(-124, 14);
  ctx.lineTo(-122, -8);
  ctx.lineTo(-104, rearDeck);
  ctx.lineTo(-42, roofTop);
  ctx.lineTo(18, roofTop);
  ctx.lineTo(66, hoodLine);
  ctx.lineTo(122, -4);
  ctx.lineTo(126, 16);
  ctx.lineTo(106, 22);
  ctx.lineTo(-108, 22);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, roofTop, 0, 24);
  bodyGrad.addColorStop(0, paint);
  bodyGrad.addColorStop(0.42, paint);
  bodyGrad.addColorStop(0.55, '#0f172a');
  bodyGrad.addColorStop(0.7, paint);
  bodyGrad.addColorStop(1, '#0b0f17');
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  const sweep = ctx.createLinearGradient(-120, roofTop, 120, 18);
  sweep.addColorStop(0, 'rgba(255,255,255,0.03)');
  sweep.addColorStop(0.46, 'rgba(255,255,255,0.34)');
  sweep.addColorStop(0.54, 'rgba(255,255,255,0.05)');
  sweep.addColorStop(1, 'rgba(255,255,255,0.16)');
  ctx.fillStyle = sweep;
  ctx.fill();

  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.stroke();

  if (spec.tier >= 2) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-116, rearDeck - 13, 6, 14);
    ctx.fillStyle = paint;
    ctx.beginPath();
    ctx.moveTo(-128, rearDeck - 16);
    ctx.lineTo(-96, rearDeck - 12);
    ctx.lineTo(-98, rearDeck - 8);
    ctx.lineTo(-128, rearDeck - 11);
    ctx.closePath();
    ctx.fill();
  }

  ctx.beginPath();
  ctx.moveTo(-64, rearDeck + 2);
  ctx.lineTo(-36, roofTop + 5);
  ctx.lineTo(15, roofTop + 5);
  ctx.lineTo(52, hoodLine + 2);
  ctx.closePath();
  const glassGrad = ctx.createLinearGradient(-30, roofTop, 40, hoodLine);
  glassGrad.addColorStop(0, '#1e293b');
  glassGrad.addColorStop(0.5, '#334155');
  glassGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = glassGrad;
  ctx.fill();

  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.ellipse(118, -1, 7, 3, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-124, -6, 6, 7);

  for (const wx of [-74, 76]) {
    ctx.save();
    ctx.translate(wx, 18);
    ctx.fillStyle = '#090d14';
    ctx.beginPath();
    ctx.arc(0, 0, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = caliper;
    ctx.beginPath();
    ctx.arc(-5, -4, 6, 1.5, 4.2);
    ctx.lineTo(0, 0);
    ctx.fill();
    ctx.rotate(wheelAngle);
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
      ctx.stroke();
    }
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function renderShowroom() {
  const canvas = document.getElementById('showroom-canvas');
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(280, Math.round(rect.width));
  const h = Math.max(150, Math.round(rect.height));
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const spec = getCarSpec(garage.selectedCarId);
  const progress = garage.ownedCars[spec.id];

  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, '#090d14');
  bgGrad.addColorStop(0.65, '#141c2b');
  bgGrad.addColorStop(1, '#0b0f17');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(248,250,252,0.08)';
  ctx.fillRect(w * 0.14, 14, w * 0.72, 9);
  ctx.fillRect(w * 0.24, 28, w * 0.52, 4);

  const floorY = h * 0.74;
  if (backdropImg && backdropImg.complete && backdropImg.naturalWidth) {
    const bh = h * 0.95, bw = bh * backdropImg.naturalWidth / backdropImg.naturalHeight;
    ctx.globalAlpha = 0.75;
    ctx.drawImage(backdropImg, (w - bw) / 2 + Math.sin(camYaw) * 14, 0, bw, bh);
    ctx.globalAlpha = 1;
    const sg = ctx.createLinearGradient(0, h * 0.4, 0, h);
    sg.addColorStop(0, 'rgba(8,10,16,0)');
    sg.addColorStop(0.75, 'rgba(8,10,16,0.82)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);
  }
  const flGrad = ctx.createRadialGradient(w / 2, floorY, 20, w / 2, floorY, w * 0.45);
  flGrad.addColorStop(0, 'rgba(245,158,11,0.18)');
  flGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = flGrad;
  ctx.beginPath();
  ctx.ellipse(w / 2, floorY, w * 0.44, 30, 0, 0, Math.PI * 2);
  ctx.fill();

  const scale = clamp(Math.min(w / 340, h / 195), 0.72, 1.45);
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.translate(0, floorY * 2 + 40 * scale);
  ctx.scale(1, -0.45);
  drawCarGraphic(ctx, w / 2, floorY, scale, spec, progress.paint, progress.rim, progress.caliper, {
    yaw: Math.sin(camYaw) * 0.7,
    showShadow: false
  });
  ctx.restore();

  drawCarGraphic(ctx, w / 2, floorY - 22 * scale, scale, spec, progress.paint, progress.rim, progress.caliper, {
    yaw: Math.sin(camYaw) * 0.7,
    wheelAngle: camYaw * 2
  });

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`TIER ${spec.tier} · ${spec.maker.toUpperCase()}`, 12, 22);
  ctx.textAlign = 'right';
  ctx.fillText(spec.drivetrain, w - 12, 22);
}

function renderDynoChart() {
  const canvas = document.getElementById('dyno-canvas');
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(280, Math.round(rect.width));
  const h = Math.max(180, Math.round(rect.height));
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const spec = getCarSpec(garage.selectedCarId);
  const progress = garage.ownedCars[spec.id];
  dynoSnapshot = runDynoSimulation(spec, progress);

  ctx.fillStyle = '#0b0f17';
  ctx.fillRect(0, 0, w, h);

  const pad = { l: 46, r: 44, t: 20, b: 28 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  const maxTq = Math.max(300, Math.ceil(dynoSnapshot.peakTorqueNm / 100) * 100);
  const maxHp = Math.max(250, Math.ceil(dynoSnapshot.peakPowerHp / 100) * 100);
  const minRpm = dynoSnapshot.curve[0].rpm;
  const maxRpm = dynoSnapshot.curve[dynoSnapshot.curve.length - 1].rpm;

  ctx.strokeStyle = '#263144';
  ctx.lineWidth = 1;
  ctx.font = '12px sans-serif';
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + (plotH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(maxTq * (1 - i / 4))}`, pad.l - 6, y + 4);

    ctx.fillStyle = '#0ea5e9';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(maxHp * (1 - i / 4))}`, w - pad.r + 6, y + 4);
  }

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  dynoSnapshot.curve.forEach((pt, idx) => {
    const px = pad.l + ((pt.rpm - minRpm) / Math.max(1, maxRpm - minRpm)) * plotW;
    const py = pad.t + (1 - pt.torqueNm / maxTq) * plotH;
    if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();

  ctx.strokeStyle = '#0ea5e9';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  dynoSnapshot.curve.forEach((pt, idx) => {
    const px = pad.l + ((pt.rpm - minRpm) / Math.max(1, maxRpm - minRpm)) * plotW;
    const py = pad.t + (1 - pt.powerHp / maxHp) * plotH;
    if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'center';
  ctx.fillText(`${minRpm} RPM`, pad.l + 24, h - 7);
  ctx.fillText(`Peak ${dynoSnapshot.peakPowerHp} HP / ${dynoSnapshot.peakTorqueNm} Nm`, w / 2, h - 7);
  ctx.fillText(`${maxRpm} RPM`, w - pad.r - 24, h - 7);

  document.getElementById('dyno-060').textContent = `${dynoSnapshot.time0to60.toFixed(2)}s`;
  document.getElementById('dyno-q-et').textContent = `${dynoSnapshot.quarterMileEt.toFixed(3)}s`;
  document.getElementById('dyno-q-mph').textContent = `${dynoSnapshot.quarterMileTrapMph.toFixed(1)} mph`;
  document.getElementById('dyno-h-et').textContent = `${dynoSnapshot.halfMileEt.toFixed(3)}s`;
  document.getElementById('dyno-h-mph').textContent = `${dynoSnapshot.halfMileTrapMph.toFixed(1)} mph`;
}

function renderTachometer(vehicle, spec, upgrades, phase) {
  const canvas = document.getElementById('tach-canvas');
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const w = 216, h = 148;
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2, cy = 104, r = 74;
  const startAng = Math.PI * 0.85, endAng = Math.PI * 2.15;
  const redline = getEffectiveRedline(spec, upgrades);
  const maxScale = Math.ceil((redline + 800) / 1000) * 1000;
  const rpmToAng = (rpm) => startAng + clamp(rpm / maxScale, 0, 1) * (endAng - startAng);

  ctx.lineWidth = 11;
  ctx.strokeStyle = '#263144';
  ctx.beginPath();
  ctx.arc(cx, cy, r, startAng, endAng);
  ctx.stroke();

  const [gMin, gMax] = phase === 'countdown' ? spec.launchBand : spec.shiftBand;
  ctx.strokeStyle = '#10b981';
  ctx.beginPath();
  ctx.arc(cx, cy, r, rpmToAng(gMin), rpmToAng(gMax));
  ctx.stroke();

  ctx.strokeStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(cx, cy, r, rpmToAng(redline), endAng);
  ctx.stroke();

  ctx.fillStyle = '#f1f5f9';
  ctx.font = '600 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let k = 0; k <= maxScale / 1000; k++) {
    const a = rpmToAng(k * 1000);
    if (k % 2 === 0 || k === maxScale / 1000) {
      ctx.fillText(String(k), cx + Math.cos(a) * (r - 20), cy + Math.sin(a) * (r - 20));
    }
  }

  const needleAng = rpmToAng(vehicle.rpm);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleAng) * (r - 6), cy + Math.sin(needleAng) * (r - 6));
  ctx.stroke();

  ctx.fillStyle = '#f1f5f9';
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '700 12px monospace';
  ctx.fillText(`${Math.round(vehicle.rpm)} RPM`, cx, cy + 24);
}

const backdropImg = typeof Image !== 'undefined' ? new Image() : null;
if (backdropImg) backdropImg.src = 'img/backdrop.jpg';

function renderStripCanvas() {
  const canvas = document.getElementById('strip-canvas');
  if (!canvas || !raceState) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(280, Math.round(rect.width));
  const h = Math.max(150, Math.round(rect.height));
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const { player, rival, playerSpec, playerProgress, rivalSpec, phase, countdownTimer, targetDistanceM } = raceState;

  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
  sky.addColorStop(0, '#070b14');
  sky.addColorStop(0.65, '#172033');
  sky.addColorStop(1, '#3b2416');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const roadTop = h * 0.5;
  if (backdropImg && backdropImg.complete && backdropImg.naturalWidth) {
    const bh = h * 0.78, bw = bh * (backdropImg.naturalWidth / backdropImg.naturalHeight);
    const par = (-(player.distanceM * 3)) % bw;
    for (let bx = par - bw; bx < w; bx += bw) ctx.drawImage(backdropImg, bx, roadTop - bh * 0.62, bw, bh);
    const fade = ctx.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, 'rgba(7,11,20,0.35)');
    fade.addColorStop(1, 'rgba(7,11,20,0.55)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
  }
  const road = ctx.createLinearGradient(0, roadTop, 0, h);
  road.addColorStop(0, 'rgba(24,28,36,0.88)');
  road.addColorStop(1, 'rgba(8,10,14,0.96)');
  ctx.fillStyle = road;
  ctx.fillRect(0, roadTop, w, h - roadTop);

  const camMeters = player.distanceM;
  const pxPerMeter = 18;
  const startMarker = Math.floor((camMeters - 10) / 25) * 25;
  for (let m = startMarker; m < camMeters + 60; m += 25) {
    if (m < 0) continue;
    const sx = w * 0.28 + (m - camMeters) * pxPerMeter;
    ctx.fillStyle = '#334155';
    ctx.fillRect(sx, roadTop - 48, 4, 48);
    const lampGlow = ctx.createRadialGradient(sx + 2, roadTop - 46, 2, sx + 2, roadTop - 46, 28);
    lampGlow.addColorStop(0, 'rgba(251,191,36,0.55)');
    lampGlow.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = lampGlow;
    ctx.beginPath();
    ctx.arc(sx + 2, roadTop - 46, 28, 0, Math.PI * 2);
    ctx.fill();

    if (m > 0 && m % 100 === 0) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(sx - 20, roadTop - 28, 44, 17);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${m}m`, sx + 2, roadTop - 15);
    }
  }

  ctx.fillStyle = '#cbd5e1';
  const dashOffset = ((camMeters * pxPerMeter) % 40);
  for (let dx = -dashOffset; dx < w + 40; dx += 40) {
    ctx.fillRect(dx, roadTop + (h - roadTop) * 0.45, 22, 3);
  }

  const finX = w * 0.28 + (targetDistanceM - camMeters) * pxPerMeter;
  if (finX > -40 && finX < w + 40) {
    for (let r = 0; r < 10; r++) {
      ctx.fillStyle = r % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(finX, roadTop + r * ((h - roadTop) / 10), 10, (h - roadTop) / 10);
    }
  }

  const rivalScreenX = w * 0.28 + (rival.distanceM - camMeters) * pxPerMeter;
  if (rivalScreenX > -160 && rivalScreenX < w + 160) {
    drawCarGraphic(ctx, rivalScreenX, roadTop + (h - roadTop) * 0.24, 0.52, rivalSpec,
      rivalSpec.style.paint, rivalSpec.style.rim, rivalSpec.style.caliper, {
        wheelAngle: rival.distanceM * 3.1,
        pitchRad: rival.shiftTimer > 0 ? 0.015 : -0.018,
        n2o: rival.n2oActive
      });
  }

  for (const p of stripParticles) {
    ctx.fillStyle = `rgba(226,232,240,${p.alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (phase === 'racing' && player.speedMps > 20) {
    const sp = Math.min(1, (player.speedMps - 20) / 60), tt = performance.now() / 16;
    ctx.strokeStyle = `rgba(226,240,255,${(0.10 + sp * 0.28).toFixed(2)})`;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 16; i++) {
      const ly = roadTop + 6 + ((i * 37) % Math.max(10, h - roadTop - 8));
      const lx = w - ((tt * (6 + (i % 5) * 3) * (0.5 + sp) + i * 91) % (w + 120));
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 30 + sp * 70, ly); ctx.stroke();
    }
  }

  const playerPitch = player.shiftTimer > 0 ? 0.018 : (player.throttle > 0.2 && player.speedMps < 25 ? -0.028 : -0.01);
  drawCarGraphic(ctx, w * 0.28, roadTop + (h - roadTop) * 0.68, 0.62, playerSpec,
    playerProgress.paint, playerProgress.rim, playerProgress.caliper, {
      wheelAngle: player.distanceM * 3.1,
      pitchRad: playerPitch,
      n2o: player.n2oActive,
      backfire: backfireTimer > 0
    });

  if (phase === 'countdown') {
    const treeX = w - 66, treeY = 14;
    ctx.fillStyle = 'rgba(15,23,42,0.92)';
    ctx.fillRect(treeX, treeY, 48, 102);
    ctx.strokeStyle = '#334155';
    ctx.strokeRect(treeX, treeY, 48, 102);
    const bulbs = [
      { y: treeY + 18, on: countdownTimer <= 2.4, color: '#f59e0b' },
      { y: treeY + 41, on: countdownTimer <= 1.6, color: '#f59e0b' },
      { y: treeY + 64, on: countdownTimer <= 0.8, color: '#f59e0b' },
      { y: treeY + 87, on: countdownTimer <= 0.05, color: '#10b981' }
    ];
    for (const b of bulbs) {
      ctx.fillStyle = b.on ? b.color : '#1e293b';
      ctx.beginPath();
      ctx.arc(treeX + 24, b.y, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function renderAllUI() {
  const spec = getCarSpec(garage.selectedCarId);
  const progress = garage.ownedCars[spec.id];
  const stats = getCarStats(spec, progress);

  document.getElementById('hdr-car-subtitle').textContent = `T${spec.tier} · ${spec.name} · ${spec.drivetrain}`;
  document.getElementById('hdr-pp').textContent = `PP ${stats.pp}`;
  document.getElementById('hdr-ep').textContent = `+${stats.evoPoints} EP`;
  document.getElementById('hdr-cash').textContent = `$${garage.cash.toLocaleString()}`;
  document.getElementById('hdr-record').textContent = `${garage.wins}W-${garage.losses}L`;

  document.getElementById('stat-hp').textContent = `${stats.peakPowerHp} HP`;
  document.getElementById('stat-tq').textContent = `${stats.peakTorqueNm} Nm`;
  document.getElementById('stat-wt').textContent = `${stats.massKg} kg`;
  document.getElementById('stat-grip').textContent = `${stats.gripMu} μ`;

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.tab === activeTab);
  });
  ['showroom', 'upgrades', 'dyno', 'race'].forEach((t) => {
    document.getElementById(`panel-${t}`).classList.toggle('is-hidden', activeTab !== t);
  });

  renderSwatches();
  renderRoster();
  renderUpgrades();
  syncTuningSliders();
  renderEvents();

  if (activeTab === 'showroom') renderShowroom();
  if (activeTab === 'dyno') renderDynoChart();
}

function renderSwatches() {
  const progress = garage.ownedCars[garage.selectedCarId];
  const makeRow = (elId, colors, current, field) => {
    const row = document.getElementById(elId);
    row.innerHTML = '';
    colors.forEach((hex) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `swatch-dot${current === hex ? ' is-active' : ''}`;
      btn.style.backgroundColor = hex;
      btn.setAttribute('aria-label', `${field} ${hex}`);
      btn.onclick = () => {
        progress[field] = hex;
        persistGarage(garage);
        triggerHaptic('light');
        audioSys.playClick(620, 0.04);
        renderAllUI();
      };
      row.appendChild(btn);
    });
  };
  makeRow('swatches-paint', PAINT_SWATCHES, progress.paint, 'paint');
  makeRow('swatches-rim', RIM_SWATCHES, progress.rim, 'rim');
  makeRow('swatches-caliper', CALIPER_SWATCHES, progress.caliper, 'caliper');
}

function renderRoster() {
  const grid = document.getElementById('car-roster-grid');
  grid.innerHTML = '';
  CAR_ROSTER.forEach((car) => {
    const owned = Boolean(garage.ownedCars[car.id]);
    const selected = garage.selectedCarId === car.id;
    const card = document.createElement('div');
    card.className = `roster-card${selected ? ' is-active' : ''}`;
    card.innerHTML = `
      <div>
        <div class="card-head"><span class="badge-tag">Tier ${car.tier}</span><span class="card-sub">${car.drivetrain}</span></div>
        <div class="card-title">${car.name}</div>
        <div class="card-sub">${car.peakTorqueNm} Nm · ${car.baseMassKg} kg</div>
      </div>
    `;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = selected ? 'btn-primary' : owned ? 'btn-secondary' : (garage.cash >= car.price ? 'btn-action btn-emerald' : 'btn-secondary is-disabled');
    btn.textContent = selected ? 'Active Car' : owned ? 'Select Car' : `Buy $${car.price.toLocaleString()}`;
    btn.onclick = () => {
      const res = purchaseCar(garage, car.id);
      if (res.ok) {
        garage = res.state;
        persistGarage(garage);
        triggerHaptic('medium');
        audioSys.playClick(740, 0.07);
        renderAllUI();
      }
    };
    card.appendChild(btn);
    grid.appendChild(card);
  });
}

function renderUpgrades() {
  const spec = getCarSpec(garage.selectedCarId);
  const progress = garage.ownedCars[spec.id];
  const stats = getCarStats(spec, progress);
  document.getElementById('upg-summary').textContent = `${spec.name} · ${stats.peakPowerHp} HP · ${stats.massKg} kg · Shift ${stats.shiftDelaySec}s`;

  const grid = document.getElementById('upgrades-grid');
  grid.innerHTML = '';
  UPGRADE_SUBSYSTEMS.forEach((sub) => {
    const stage = progress.upgrades[sub] ?? 0;
    const cost = getUpgradeCost(spec, sub, stage + 1);
    const info = SUBSYSTEM_LABELS[sub];
    const canBuy = stage < 5 && garage.cash >= cost;
    const pips = Array.from({ length: 5 }, (_, idx) => `<span class="pip${idx < stage ? ' pip-on' : ''}"></span>`).join('');

    const card = document.createElement('div');
    card.className = 'upg-card';
    card.innerHTML = `
      <div>
        <div class="card-head"><span class="card-title">${info.title}</span><span class="badge-tag tabular">Stage ${stage}/5</span></div>
        <p class="card-sub">${info.desc}</p>
        <div class="pip-row">${pips}</div>
      </div>
    `;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = stage >= 5 || !canBuy;
    btn.className = stage >= 5 ? 'btn-secondary pill-green' : (canBuy ? 'btn-primary' : 'btn-secondary is-disabled');
    btn.textContent = stage >= 5 ? 'Max Stage Installed' : `Upgrade Stage ${stage + 1} ($${cost.toLocaleString()})`;
    btn.onclick = () => {
      const res = purchaseUpgrade(garage, spec.id, sub);
      if (res.ok) {
        garage = res.state;
        persistGarage(garage);
        triggerHaptic('medium');
        audioSys.playClick(680, 0.06);
        renderAllUI();
      }
    };
    card.appendChild(btn);
    grid.appendChild(card);
  });
}

function syncTuningSliders() {
  const spec = getCarSpec(garage.selectedCarId);
  const progress = garage.ownedCars[spec.id];
  const n2oSpec = computeNitrousSpec(spec, progress.upgrades, progress.tuning.n2oRatio);

  document.getElementById('slider-n2o').value = Math.round(progress.tuning.n2oRatio * 100);
  document.getElementById('slider-fd').value = Math.round(progress.tuning.finalDrive * 100);
  document.getElementById('slider-psi').value = progress.tuning.tirePsi;

  document.getElementById('tune-n2o-val').textContent = n2oSpec.durationSec > 0
    ? `+${Math.round(n2oSpec.powerKw * 1.341)} HP / ${n2oSpec.durationSec.toFixed(1)}s`
    : 'Stage 1 N2O Needed';
  document.getElementById('tune-fd-val').textContent = `${progress.tuning.finalDrive.toFixed(2)}:1`;
  document.getElementById('tune-psi-val').textContent = `${progress.tuning.tirePsi} PSI`;
}

function renderEvents() {
  const grid = document.getElementById('events-grid');
  grid.innerHTML = '';
  const spec = getCarSpec(garage.selectedCarId);
  const curEv = RACE_EVENTS.find((e) => e.id === selectedEventId) || RACE_EVENTS[0];
  document.getElementById('race-selected-info').textContent = `${curEv.title} (${curEv.distanceType === 'half' ? '1/2 mi' : '1/4 mi'})`;

  RACE_EVENTS.forEach((ev) => {
    const defeated = garage.defeatedBosses.includes(ev.id);
    const card = document.createElement('div');
    card.className = `event-card${ev.id === selectedEventId ? ' is-active' : ''}`;
    const badgeText = ev.kind === 'boss' ? (defeated ? 'BOSS DEFEATED' : 'CREW BOSS') : ev.kind.toUpperCase();
    card.innerHTML = `
      <div>
        <div class="card-head">
          <span class="${ev.kind === 'boss' ? 'badge-boss' : 'badge-tag'}">${badgeText} · T${ev.tier}</span>
          <span class="badge-tag">${ev.distanceType === 'half' ? '1/2 MI' : '1/4 MI'}</span>
        </div>
        <div class="card-title">${ev.title}</div>
        <div class="card-sub">${ev.rivalName} (${ev.targetEt.toFixed(2)}s)</div>
        <div class="pill-amber tabular">+$${ev.rewardCash.toLocaleString()}</div>
      </div>
    `;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-primary';
    btn.textContent = `Race (${spec.name})`;
    btn.onclick = () => startRace(ev);
    card.appendChild(btn);
    grid.appendChild(card);
  });
}

function showCallout(text, colorClass = 'pill-amber') {
  const el = document.getElementById('strip-callout');
  el.textContent = text;
  el.className = `strip-callout ${colorClass}`;
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('is-hidden'), 1100);
}

function startRace(event) {
  selectedEventId = event.id;
  const playerSpec = getCarSpec(garage.selectedCarId);
  const playerProgress = garage.ownedCars[playerSpec.id];
  const player = createRaceVehicle(playerSpec, playerProgress);
  player.gear = 0;
  const rivalBundle = createRivalForEvent(event);

  raceState = {
    event,
    playerSpec,
    playerProgress,
    player,
    rivalSpec: rivalBundle.spec,
    rivalProgress: rivalBundle.progress,
    rival: rivalBundle.vehicle,
    phase: 'countdown',
    countdownTimer: 2.6,
    targetDistanceM: event.distanceType === 'half' ? HALF_MILE_M : QUARTER_MILE_M,
    throttleHeld: false
  };
  stripParticles = [];
  backfireTimer = 0;

  document.getElementById('race-lobby').classList.add('is-hidden');
  document.getElementById('race-arena').classList.remove('is-hidden');
  document.getElementById('timeslip-modal').classList.add('is-hidden');
  document.getElementById('strip-event-title').textContent = event.title;
  document.getElementById('strip-distance-badge').textContent = event.distanceType === 'half' ? '1/2 MILE' : '1/4 MILE';
  document.getElementById('strip-finish-label').textContent = `Finish (${Math.round(raceState.targetDistanceM)}m)`;
  showCallout('HOLD GAS TO REV INTO GREEN LAUNCH BAND', 'pill-amber');
  triggerHaptic('light');
  audioSys.ensureInit();
}

function launchPlayerCar() {
  if (!raceState || raceState.player.gear !== 0) return;
  const { player, playerSpec } = raceState;
  const grade = classifyLaunch(playerSpec, player.rpm);
  player.launchGrade = grade;
  player.gear = 1;
  player.throttle = 1;
  if (grade === 'bog') {
    player.rpm = Math.max(playerSpec.idleRpm + 400, player.rpm * 0.72);
    showCallout('BOGGED LAUNCH', 'pill-amber');
    triggerHaptic('light');
  } else if (grade === 'perfect') {
    player.speedMps = 4.2;
    showCallout('PERFECT LAUNCH!', 'pill-green');
    triggerHaptic('double');
  } else if (grade === 'wheelspin') {
    player.slipRatio = 0.45;
    showCallout('WHEELSPIN!', 'pill-red');
    triggerHaptic('heavy');
  } else {
    player.speedMps = 2.1;
    showCallout('GOOD LAUNCH', 'pill-amber');
    triggerHaptic('medium');
  }
  audioSys.playShiftPop(grade === 'perfect');
}

function handleShiftUp() {
  if (!raceState || raceState.phase !== 'racing' || raceState.player.gear < 1) return;
  const res = shiftUp(raceState.player, raceState.playerSpec, raceState.playerProgress);
  if (res.shifted) {
    audioSys.playShiftPop(res.grade === 'perfect');
    triggerHaptic(res.grade === 'perfect' ? 'double' : 'medium');
    if (res.grade === 'perfect') {
      backfireTimer = 0.14;
      showCallout(`PERFECT SHIFT -> GEAR ${res.gear}`, 'pill-green');
    } else if (res.grade === 'overrev') {
      showCallout(`OVER-REV -> GEAR ${res.gear}`, 'pill-red');
    } else if (res.grade === 'early') {
      showCallout(`EARLY SHIFT -> GEAR ${res.gear}`, 'pill-amber');
    } else {
      showCallout(`GOOD SHIFT -> GEAR ${res.gear}`, 'pill-sky');
    }
  }
}

function handleShiftDown() {
  if (!raceState || raceState.phase !== 'racing' || raceState.player.gear <= 1) return;
  const res = shiftDown(raceState.player, raceState.playerSpec);
  if (res.shifted) {
    triggerHaptic('light');
    audioSys.playClick(300, 0.06);
  }
}

function handleFireN2O() {
  if (!raceState || raceState.phase !== 'racing') return;
  if (activateNitrous(raceState.player)) {
    triggerHaptic('heavy');
    audioSys.playClick(880, 0.1);
    showCallout('NITROUS ENGAGED!', 'pill-sky');
  }
}

function finishRace() {
  raceState.phase = 'finished';
  audioSys.setEngineSound(0, 0, false, false);
  const { player, rival, event } = raceState;
  const won = player.finishTimeSec <= rival.finishTimeSec;
  const perfectBonus = player.perfectShifts * 350;
  garage = recordRaceOutcome(garage, won, { ...event, rewardCash: won ? event.rewardCash + perfectBonus : event.rewardCash });
  persistGarage(garage);
  triggerHaptic(won ? 'double' : 'heavy');

  const outEl = document.getElementById('slip-outcome');
  outEl.textContent = won ? 'VICTORY!' : 'DEFEAT';
  outEl.className = `card-title ${won ? 'pill-green' : 'pill-red'}`;
  const payout = won ? event.rewardCash + perfectBonus : Math.round(event.rewardCash * 0.25);
  document.getElementById('slip-reward').textContent = `+$${payout.toLocaleString()}`;
  document.getElementById('slip-p-et').textContent = `${player.finishTimeSec.toFixed(3)}s`;
  document.getElementById('slip-r-et').textContent = `${rival.finishTimeSec.toFixed(3)}s`;
  document.getElementById('slip-p-mph').textContent = `${(player.trapSpeedMps * MPS_TO_MPH).toFixed(1)} mph`;
  document.getElementById('slip-r-mph').textContent = `${(rival.trapSpeedMps * MPS_TO_MPH).toFixed(1)} mph`;
  document.getElementById('slip-p-060').textContent = `${(player.time0to60 ?? 9.99).toFixed(2)}s`;
  document.getElementById('slip-r-060').textContent = `${(rival.time0to60 ?? 9.99).toFixed(2)}s`;
  document.getElementById('slip-p-launch').textContent = player.launchGrade || 'good';
  document.getElementById('slip-p-shifts').textContent = `${player.perfectShifts} (+$${perfectBonus})`;
  document.getElementById('timeslip-modal').classList.remove('is-hidden');
  renderAllUI();
}

function exitStripToLobby() {
  raceState = null;
  gasPointerId = null;
  audioSys.setEngineSound(0, 0, false, false);
  document.getElementById('timeslip-modal').classList.add('is-hidden');
  document.getElementById('race-arena').classList.add('is-hidden');
  document.getElementById('race-lobby').classList.remove('is-hidden');
}

function stepLoop(ts) {
  const dt = lastFrameTs ? Math.min(0.05, (ts - lastFrameTs) / 1000) : 0.016;
  lastFrameTs = ts;

  if (raceState && raceState.phase !== 'finished') {
    const { player, rival, playerSpec, playerProgress, rivalSpec, rivalProgress, targetDistanceM } = raceState;
    if (raceState.phase === 'countdown') {
      player.throttle = raceState.throttleHeld ? 1 : 0;
      stepRaceVehicle(player, playerSpec, playerProgress, dt);
      raceState.countdownTimer -= dt;
      if (raceState.countdownTimer <= 0) {
        raceState.phase = 'racing';
        player.elapsedSec = 0;
        rival.elapsedSec = 0;
        launchPlayerCar();
      }
    } else if (raceState.phase === 'racing') {
      player.throttle = raceState.throttleHeld ? 1 : 0.48;
      if (!player.finished) {
        stepRaceVehicle(player, playerSpec, playerProgress, dt);
        if (player.distanceM >= targetDistanceM) {
          player.finished = true;
          player.finishTimeSec = player.elapsedSec;
          player.trapSpeedMps = player.speedMps;
        }
      }
      if (!rival.finished) {
        stepRivalAI(rival, rivalSpec, rivalProgress, dt);
        if (rival.distanceM >= targetDistanceM) {
          rival.finished = true;
          rival.finishTimeSec = rival.elapsedSec;
          rival.trapSpeedMps = rival.speedMps;
        }
      }
      if (player.slipRatio > 0.05 && Math.random() < 0.65) {
        stripParticles.push({ x: 80, y: 165, r: 5 + Math.random() * 6, alpha: 0.55 });
      }
      if (player.finished && rival.finished) finishRace();
    }

    backfireTimer = Math.max(0, backfireTimer - dt);
    stripParticles = stripParticles.filter((p) => {
      p.x -= 220 * dt; p.y -= 18 * dt; p.r += 16 * dt; p.alpha -= 1.3 * dt;
      return p.alpha > 0.02;
    });

    document.getElementById('strip-timer').textContent = `${(raceState.phase === 'countdown' ? 0 : player.elapsedSec).toFixed(3)}s`;
    document.getElementById('hud-mph').textContent = `${Math.round(player.speedMps * MPS_TO_MPH)} MPH`;
    document.getElementById('hud-gear').textContent = player.gear === 0 ? 'N' : String(player.gear);
    const n2oPct = player.n2oTotalSec > 0 ? Math.round((player.n2oRemainingSec / player.n2oTotalSec) * 100) : 0;
    document.getElementById('hud-n2o-pct').textContent = `${n2oPct}%`;

    const gripEl = document.getElementById('hud-grip-badge');
    if (player.slipRatio > 0.05) {
      gripEl.textContent = 'WHEELSPIN!';
      gripEl.className = 'stat-pill pill-red';
    } else {
      gripEl.textContent = player.n2oActive ? 'N2O BOOST' : 'GRIP OK';
      gripEl.className = `stat-pill ${player.n2oActive ? 'pill-sky' : 'pill-green'}`;
    }

    document.getElementById('minimap-player').style.width = `${clamp((player.distanceM / targetDistanceM) * 100, 0, 100)}%`;
    document.getElementById('minimap-rival').style.width = `${clamp((rival.distanceM / targetDistanceM) * 100, 0, 100)}%`;
    const gap = player.distanceM - rival.distanceM;
    document.getElementById('strip-gap-readout').textContent = raceState.phase === 'countdown'
      ? `Tree: ${Math.max(0, raceState.countdownTimer).toFixed(1)}s`
      : `${gap >= 0 ? '+' : ''}${gap.toFixed(1)}m vs Rival`;

    audioSys.setEngineSound(player.rpm, player.throttle, true, player.n2oActive);
    renderStripCanvas();
    renderTachometer(player, playerSpec, playerProgress.upgrades, raceState.phase);
  }
  requestAnimationFrame(stepLoop);
}

// ===== Wire Mobile & Desktop Controls =====
document.querySelectorAll('.nav-tab').forEach((btn) => {
  btn.onclick = () => {
    activeTab = btn.dataset.tab;
    if (activeTab !== 'race' && raceState) exitStripToLobby();
    triggerHaptic('light');
    renderAllUI();
  };
});

document.getElementById('btn-go-upgrades').onclick = () => { activeTab = 'upgrades'; renderAllUI(); };
document.getElementById('btn-go-race').onclick = () => { activeTab = 'race'; renderAllUI(); };

document.getElementById('btn-audio').onclick = () => {
  audioSys.enabled = !audioSys.enabled;
  document.getElementById('btn-audio').textContent = audioSys.enabled ? 'Audio: ON' : 'Audio: OFF';
  if (audioSys.enabled) audioSys.playClick(660, 0.06);
  else audioSys.setEngineSound(0, 0, false, false);
};

document.getElementById('btn-haptics').onclick = () => {
  hapticsEnabled = !hapticsEnabled;
  document.getElementById('btn-haptics').textContent = hapticsEnabled ? 'Haptics: ON' : 'Haptics: OFF';
  if (hapticsEnabled) triggerHaptic('light');
};

document.getElementById('btn-reset-save').onclick = () => document.getElementById('reset-modal').classList.remove('is-hidden');
document.getElementById('btn-reset-cancel').onclick = () => document.getElementById('reset-modal').classList.add('is-hidden');
document.getElementById('btn-reset-confirm').onclick = () => {
  garage = createInitialGarageState();
  persistGarage(garage);
  document.getElementById('reset-modal').classList.add('is-hidden');
  triggerHaptic('heavy');
  renderAllUI();
};

document.querySelectorAll('.cam-btn').forEach((btn) => {
  btn.onclick = () => {
    camYaw = btn.dataset.cam === 'profile' ? 0 : btn.dataset.cam === 'studio' ? 0.45 : -0.58;
    renderShowroom();
  };
});

const showroomCanvas = document.getElementById('showroom-canvas');
showroomCanvas.addEventListener('pointerdown', (e) => { isDraggingCam = true; lastDragX = e.clientX; });
window.addEventListener('pointermove', (e) => {
  if (!isDraggingCam) return;
  camYaw = clamp(camYaw + (e.clientX - lastDragX) * 0.012, -1.1, 1.1);
  lastDragX = e.clientX;
  renderShowroom();
});
window.addEventListener('pointerup', () => { isDraggingCam = false; });

document.getElementById('slider-n2o').oninput = (e) => {
  garage = tuneCar(garage, garage.selectedCarId, { n2oRatio: Number(e.target.value) / 100 });
  persistGarage(garage);
  syncTuningSliders();
};
document.getElementById('slider-fd').oninput = (e) => {
  garage = tuneCar(garage, garage.selectedCarId, { finalDrive: Number(e.target.value) / 100 });
  persistGarage(garage);
  syncTuningSliders();
};
document.getElementById('slider-psi').oninput = (e) => {
  garage = tuneCar(garage, garage.selectedCarId, { tirePsi: Number(e.target.value) });
  persistGarage(garage);
  syncTuningSliders();
};
document.getElementById('btn-tune-reset').onclick = () => {
  const spec = getCarSpec(garage.selectedCarId);
  garage = tuneCar(garage, garage.selectedCarId, spec.defaultTuning);
  persistGarage(garage);
  renderAllUI();
};
document.getElementById('btn-run-dyno').onclick = () => {
  triggerHaptic('medium');
  audioSys.playClick(520, 0.08);
  renderAllUI();
};

// Multi-touch pointerdown controls for strip pedals
const gasBtn = document.getElementById('btn-gas');
gasBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  gasPointerId = e.pointerId;
  if (raceState) raceState.throttleHeld = true;
});
window.addEventListener('pointerup', (e) => {
  if (e.pointerId === gasPointerId) {
    gasPointerId = null;
    if (raceState) raceState.throttleHeld = false;
  }
});
window.addEventListener('pointercancel', (e) => {
  if (e.pointerId === gasPointerId) {
    gasPointerId = null;
    if (raceState) raceState.throttleHeld = false;
  }
});

document.getElementById('btn-shift-up').addEventListener('pointerdown', (e) => { e.preventDefault(); handleShiftUp(); });
document.getElementById('btn-shift-down').addEventListener('pointerdown', (e) => { e.preventDefault(); handleShiftDown(); });
document.getElementById('btn-n2o').addEventListener('pointerdown', (e) => { e.preventDefault(); handleFireN2O(); });

document.getElementById('btn-abort-race').onclick = exitStripToLobby;
document.getElementById('btn-rematch').onclick = () => { if (raceState) startRace(raceState.event); };
document.getElementById('btn-slip-garage').onclick = () => {
  exitStripToLobby();
  activeTab = 'showroom';
  renderAllUI();
};

window.addEventListener('keydown', (e) => {
  if (activeTab !== 'race' || !raceState || raceState.phase === 'finished') return;
  if (e.code === 'Space') { e.preventDefault(); raceState.throttleHeld = true; }
  else if (e.code === 'ArrowUp' || e.code === 'KeyD' || e.code === 'ShiftRight') { e.preventDefault(); handleShiftUp(); }
  else if (e.code === 'ArrowDown' || e.code === 'KeyA') { e.preventDefault(); handleShiftDown(); }
  else if (e.code === 'KeyW' || e.code === 'KeyN') { e.preventDefault(); handleFireN2O(); }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' && raceState) raceState.throttleHeld = false;
});

window.addEventListener('apk-lifecycle', (e) => {
  if (e.detail === 'pause') {
    audioSys.pausedByLifecycle = true;
    audioSys.setEngineSound(0, 0, false, false);
    if (raceState) raceState.throttleHeld = false;
  } else if (e.detail === 'resume') {
    audioSys.pausedByLifecycle = false;
  }
});

window.__handleAndroidBack = () => {
  if (!document.getElementById('reset-modal').classList.contains('is-hidden')) {
    document.getElementById('reset-modal').classList.add('is-hidden');
    return 'handled';
  }
  if (!document.getElementById('timeslip-modal').classList.contains('is-hidden')) {
    exitStripToLobby();
    return 'handled';
  }
  if (raceState) {
    exitStripToLobby();
    return 'handled';
  }
  if (activeTab !== 'showroom') {
    activeTab = 'showroom';
    renderAllUI();
    return 'handled';
  }
  return 'exit';
};

window.addEventListener('resize', () => {
  if (activeTab === 'showroom') renderShowroom();
  if (activeTab === 'dyno') renderDynoChart();
});

renderAllUI();
requestAnimationFrame(stepLoop);
setTimeout(() => {
  const sp = document.getElementById('boot-splash');
  if (sp) {
    sp.style.opacity = '0';
    setTimeout(() => sp.classList.add('is-hidden'), 360);
  }
}, 280);

})();

