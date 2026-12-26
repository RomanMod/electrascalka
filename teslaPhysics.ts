/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Server-side exact mirror of the Tesla Coil Calculator physics engine
 * (matches public/assets/aistudio/calc_Tesla_wave14_106_9d9c9435.html formulas).
 */

const SPEED_OF_LIGHT = 299792458;
const RHO_COPPER = 1.68e-8;
const MU_0 = 4 * Math.PI * 1e-7;
const EPS_0 = 8.854187817e-12;

export type CoilShape = 'cylinder' | 'cone';
export type StrandLayout = 'twist' | 'ribbon';
export type WindingMode = 'close' | 'pitch' | 'byHeight';
export type TopType = 'none' | 'manual' | 'toroid' | 'sphere' | 'lid' | 'can';
export type PrimaryType = 'flat' | 'cylinder' | 'cone';

function roundTo(val: number, digits: number): number {
  if (!Number.isFinite(val)) return 0;
  return Number(val.toFixed(digits));
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function toFiniteNum(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return NaN;
  const n = Number(raw);
  return Number.isFinite(n) ? n : NaN;
}

export function estimateWireEnamelDelta(dCopperMm: number): number {
  const d = Number(dCopperMm);
  if (!Number.isFinite(d) || d <= 0) return 0.03;
  if (d <= 0.13) return 0.02;
  if (d <= 0.21) return 0.025;
  if (d <= 0.30) return 0.03;
  if (d <= 0.45) return 0.035;
  if (d <= 0.70) return 0.045;
  if (d <= 1.20) return 0.06;
  return roundTo(d * 0.05, 3);
}

export function estimateEnamelFromCopper(dCopperMm: number): number {
  const d = Math.max(0.03, Number(dCopperMm) || 0.22);
  return roundTo(d + estimateWireEnamelDelta(d), 3);
}

export function estimateCopperFromEnamel(dInsMm: number): number {
  const ins = Math.max(0.03, Number(dInsMm) || 0.25);
  let delta: number;
  if (ins <= 0.15) delta = 0.02;
  else if (ins <= 0.235) delta = 0.025;
  else if (ins <= 0.33) delta = 0.03;
  else if (ins <= 0.485) delta = 0.035;
  else if (ins <= 0.745) delta = 0.045;
  else if (ins <= 1.26) delta = 0.06;
  else delta = ins - ins / 1.05;
  return roundTo(Math.max(0.03, ins - delta), 3);
}

export function getStrandGeometry(d_ins: number, strands: number, layout: StrandLayout) {
  const n = Math.max(1, Math.min(50, Math.round(Number(strands) || 1)));
  const mode: StrandLayout = layout === 'ribbon' ? 'ribbon' : 'twist';
  if (n === 1) {
    return { strands: 1, layout: mode, turnMinStep_mm: d_ins, turnRadial_mm: d_ins, twistFactor: 1.0 };
  }
  if (mode === 'ribbon') {
    return { strands: n, layout: 'ribbon' as StrandLayout, turnMinStep_mm: d_ins * n, turnRadial_mm: d_ins, twistFactor: 1.0 };
  }
  let packMult: number;
  if (n === 2) packMult = 2.0;
  else if (n === 3) packMult = 2.1547;
  else if (n === 4) packMult = 2.4142;
  else if (n === 5) packMult = 2.7013;
  else if (n <= 7) packMult = 3.0;
  else packMult = 1 + 1.15 * Math.sqrt(n);
  const bundleD = d_ins * packMult;
  return { strands: n, layout: 'twist' as StrandLayout, turnMinStep_mm: bundleD, turnRadial_mm: bundleD, twistFactor: 1.03 };
}

export function calcToroidCapacitance(D1_mm: number, d2_mm: number): number {
  const D1_in = D1_mm / 25.4;
  const d2_in = d2_mm / 25.4;
  if (!Number.isFinite(D1_in) || !Number.isFinite(d2_in) || D1_in <= d2_in || d2_in <= 0) return 0;
  const C_free = (1.2781 - d2_in / D1_in) * 2.8 * Math.sqrt(d2_in * (D1_in - d2_in));
  if (!Number.isFinite(C_free)) return 0;
  return Math.max(0.5, C_free * 0.85);
}

export function calcCylinderCapCapacitance(D_mm: number, H_mm: number): number {
  const D = Number(D_mm);
  const H = Math.max(0, Number(H_mm) || 0);
  if (!Number.isFinite(D) || D <= 0) return 0;
  const a_m = (D / 1000) / 2;
  const h_m = H / 1000;
  const ratio = h_m / Math.max(a_m, 1e-6);
  const C_free_pF = EPS_0 * a_m * (8 + 4.1 * Math.pow(ratio, 0.76)) * 1e12;
  if (!Number.isFinite(C_free_pF)) return 0;
  return Math.max(0.2, C_free_pF * 0.85);
}

export function getGroundCapacitance(baseHeight_cm: number, D_frame_mm: number): number {
  const r_cm = Math.max(D_frame_mm / 20, 0.5);
  const h_cm = !Number.isFinite(baseHeight_cm) || baseHeight_cm < 0 ? 0 : baseHeight_cm;
  const C_g_pF = 0.3 + (5.0 * r_cm) / (r_cm + h_cm / 3.0);
  return Number.isFinite(C_g_pF) ? Math.max(0.2, C_g_pF) : 1.0;
}

export function getMedhurstSelfCapacitance(D_mm: number, H_mm: number): number {
  const D_cm = Math.max(0.1, D_mm) / 10;
  const H_cm = Math.max(0.01, H_mm) / 10;
  if (H_cm <= 0.01) return 0.5 * D_cm;
  const table = [
    { hd: 0.1, k: 0.96 },
    { hd: 0.5, k: 0.60 },
    { hd: 1.0, k: 0.46 },
    { hd: 1.5, k: 0.47 },
    { hd: 2.0, k: 0.50 },
    { hd: 2.5, k: 0.56 },
    { hd: 3.0, k: 0.61 },
    { hd: 3.5, k: 0.67 },
    { hd: 4.0, k: 0.72 },
    { hd: 4.5, k: 0.77 },
    { hd: 5.0, k: 0.81 },
    { hd: 6.0, k: 0.85 },
    { hd: 8.0, k: 0.90 },
  ];
  const hd = H_cm / D_cm;
  let K = table[0].k;
  if (hd <= table[0].hd) {
    K = table[0].k;
  } else if (hd >= table[table.length - 1].hd) {
    K = table[table.length - 1].k;
  } else {
    for (let i = 0; i < table.length - 1; i++) {
      if (hd >= table[i].hd && hd <= table[i + 1].hd) {
        const t = (hd - table[i].hd) / (table[i + 1].hd - table[i].hd);
        K = table[i].k + t * (table[i + 1].k - table[i].k);
        break;
      }
    }
  }
  return Math.max(0.4, K) * D_cm;
}

export function getCoilElectricals(
  D_frame_in: number,
  d_ins_in: number,
  extraPitch_in: number,
  turns_in: number,
  shape: CoilShape = 'cylinder',
  D_top_in?: number,
  turnMinStep_mm?: number,
  turnRadial_mm?: number
) {
  const D_frame = Math.max(0.1, D_frame_in);
  const D_top = Math.max(0.1, D_top_in ?? D_frame);
  const d_ins = Math.max(0.01, d_ins_in);
  const turns = Math.max(1, turns_in);
  const extraPitch = Math.max(0, extraPitch_in);
  const baseStep = Math.max(0.01, turnMinStep_mm ?? d_ins);
  const radialThick = Math.max(0.01, turnRadial_mm ?? d_ins);
  const turnStep = baseStep + extraPitch;
  let windingHeight = turns * turnStep;
  let coneSlantInvalid = false;

  if (shape === 'cone') {
    const deltaR = Math.abs(D_top - D_frame) / 2;
    if (windingHeight > deltaR) {
      windingHeight = Math.sqrt(windingHeight * windingHeight - deltaR * deltaR);
    } else {
      coneSlantInvalid = true;
      windingHeight = Math.max(0.1, turnStep);
    }
  }

  let actualWireLen: number;
  if (shape === 'cone') {
    let totalLen = 0;
    const radialStep = Math.abs(D_top - D_frame) / 2 / turns;
    const axialStep = windingHeight / turns;
    for (let i = 0; i < turns; i++) {
      const t = turns > 1 ? i / (turns - 1) : 0.5;
      const D_curr = D_frame + (D_top - D_frame) * t;
      const turnCirc = Math.PI * (D_curr + radialThick);
      totalLen += Math.sqrt(turnCirc * turnCirc + radialStep * radialStep + axialStep * axialStep);
    }
    actualWireLen = totalLen / 1000;
  } else {
    const D_eff_wire = D_frame + radialThick;
    actualWireLen = (turns * Math.PI * D_eff_wire) / 1000;
  }

  const D_eff = shape === 'cone' ? (D_frame + D_top) / 2 : D_frame;
  const D_eff_wire = D_eff + radialThick;
  const r_in = D_eff_wire / 2 / 25.4;
  const h_in = Math.max(windingHeight / 25.4, 0.01);
  let L2_uH = (Math.pow(r_in, 2) * Math.pow(turns, 2)) / (9 * r_in + 10 * h_in);
  if (shape === 'cone') {
    const ratio = D_top / Math.max(D_frame, 0.1);
    const coneFactor = 1 - 0.1 * Math.abs(Math.log(Math.max(ratio, 0.1)));
    L2_uH *= Math.max(0.8, coneFactor);
  }
  const C2_pF = getMedhurstSelfCapacitance(D_eff, windingHeight);
  return { actualWireLen, windingHeight, L2_uH, C2_pF, D_eff, coneSlantInvalid };
}

export function resolveExtraPitchForTurns(
  wMode: WindingMode,
  wirePitchVal: number,
  targetH: number,
  turns: number,
  d_ins: number,
  shape: CoilShape,
  D_frame: number,
  D_top: number,
  turnMinStep_mm?: number
) {
  if (wMode === 'pitch') return { extraPitch: Math.max(0, wirePitchVal), tooSmall: false };
  if (wMode === 'byHeight') {
    const N = Math.max(1, turns);
    let desiredSlantLen = Math.max(0.1, targetH);
    if (shape === 'cone') {
      const deltaR = Math.abs(D_top - D_frame) / 2;
      desiredSlantLen = Math.sqrt(desiredSlantLen * desiredSlantLen + deltaR * deltaR);
    }
    const neededStep = desiredSlantLen / N;
    const minStep = Math.max(0.01, turnMinStep_mm ?? d_ins);
    if (neededStep < minStep - 1e-6) {
      return { extraPitch: 0, tooSmall: true };
    }
    return { extraPitch: Math.max(0, neededStep - minStep), tooSmall: false };
  }
  return { extraPitch: 0, tooSmall: false };
}

export function calcLossDetails(
  L_H: number,
  wireLen_m: number,
  d_copper_mm: number,
  f_Hz: number,
  strands = 1,
  layout: StrandLayout = 'twist',
  twistFactor = 1.0
) {
  const n = Math.max(1, Math.round(Number(strands) || 1));
  const tf = n > 1 && twistFactor ? twistFactor : 1.0;
  const effLen_m = wireLen_m * tf;
  if (
    !Number.isFinite(L_H) ||
    L_H <= 0 ||
    !Number.isFinite(effLen_m) ||
    effLen_m <= 0 ||
    !Number.isFinite(d_copper_mm) ||
    d_copper_mm <= 0 ||
    !Number.isFinite(f_Hz) ||
    f_Hz <= 0
  ) {
    return { Q: 0, Rdc: 0, Rac: 0, skinDepth_um: 0, S_wire_mm2: 0, d_eq_mm: 0, XL_Ohm: 0, bandwidth_kHz: 0 };
  }
  const r_wire_m = d_copper_mm / 1000 / 2;
  const S_one = Math.PI * Math.pow(r_wire_m, 2);
  const S_total = n * S_one;
  const S_wire_mm2 = n * Math.PI * Math.pow(d_copper_mm / 2, 2);
  const d_eq_mm = d_copper_mm * Math.sqrt(n);
  const Rdc = (RHO_COPPER * effLen_m) / Math.max(S_total, 1e-12);
  const skinDepth_m = Math.sqrt(RHO_COPPER / (Math.PI * f_Hz * MU_0));
  let S_eff_one = S_one;
  if (r_wire_m > skinDepth_m) {
    S_eff_one = Math.PI * (Math.pow(r_wire_m, 2) - Math.pow(r_wire_m - skinDepth_m, 2));
  }
  const proximityFactor = n === 1 ? 1.0 : layout === 'ribbon' ? 1.08 : Math.min(1.3, 1 + 0.05 * (n - 1));
  const Rac_raw = ((RHO_COPPER * effLen_m) / Math.max(n * S_eff_one, 1e-12)) * proximityFactor;
  const Rac = Math.max(Rdc, Rac_raw);
  const XL_Ohm = 2 * Math.PI * f_Hz * L_H;
  const Q = XL_Ohm / Math.max(Rac, 1e-6);
  const bandwidth_kHz = Q > 0 ? f_Hz / Q / 1000 : 0;
  return {
    Q: Number.isFinite(Q) ? Q : 0,
    Rdc: Number.isFinite(Rdc) ? Rdc : 0,
    Rac: Number.isFinite(Rac) ? Rac : 0,
    skinDepth_um: skinDepth_m * 1e6,
    S_wire_mm2,
    d_eq_mm,
    XL_Ohm,
    bandwidth_kHz,
  };
}

export function getPrimaryInductance(
  type: PrimaryType,
  baseD_mm: number,
  pTurns: number,
  pPitch_mm: number
): number {
  const baseD_in = Math.max(1, baseD_mm) / 25.4;
  const pPitch_in = Math.max(0.1, pPitch_mm) / 25.4;
  if (pTurns < 1 || pPitch_in <= 0) return 0;
  const r_in_inner = baseD_in / 2;
  const r_out_in = r_in_inner + pTurns * pPitch_in;
  const r_avg_flat = (r_in_inner + r_out_in) / 2;
  const width_in = pTurns * pPitch_in;
  const L_flat = Math.pow(r_avg_flat * pTurns, 2) / (8 * r_avg_flat + 11 * width_in);
  if (type === 'flat') return Math.max(0, L_flat);
  if (type === 'cylinder') {
    const r = r_in_inner;
    const h = pTurns * pPitch_in;
    return Math.max(0, (Math.pow(r, 2) * Math.pow(pTurns, 2)) / (9 * r + 10 * h));
  }
  const h_in = pTurns * pPitch_in;
  const w_in = width_in;
  const diag = Math.sqrt(w_in * w_in + h_in * h_in);
  const sinT = w_in / diag;
  const cosT = h_in / diag;
  const L_cyl_cone = Math.pow(r_avg_flat * pTurns, 2) / (9 * r_avg_flat + 10 * h_in);
  return Math.max(0, Math.sqrt(Math.pow(L_flat * sinT, 2) + Math.pow(L_cyl_cone * cosT, 2)));
}

export function binarySearchTurns(
  fTarget_kHz: number,
  D: number,
  d_ins: number,
  extraPitch: number,
  C_top: number,
  C_ground: number,
  C_cable: number,
  shape: CoilShape,
  D_top: number,
  wMode: WindingMode,
  targetH: number,
  turnMinStep_mm: number,
  turnRadial_mm: number
) {
  let lo = 1;
  let hi = 5000;
  const fOf = (n: number) => {
    const ep =
      wMode === 'byHeight'
        ? resolveExtraPitchForTurns('byHeight', 0, targetH, n, d_ins, shape, D, D_top, turnMinStep_mm).extraPitch
        : extraPitch;
    const el = getCoilElectricals(D, d_ins, ep, n, shape, D_top, turnMinStep_mm, turnRadial_mm);
    const Ctot = Math.max(el.C2_pF + C_top + C_ground + C_cable, 0.1) * 1e-12;
    return 1 / (2 * Math.PI * Math.sqrt(Math.max(el.L2_uH * 1e-6, 1e-12) * Ctot)) / 1000;
  };
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (fOf(mid) > fTarget_kHz) lo = mid;
    else hi = mid;
  }
  const candidates = Array.from(new Set([lo - 2, lo - 1, lo, lo + 1, hi - 1, hi, hi + 1, hi + 2])).filter(
    (n) => n >= 1 && n <= 5000
  );
  let bestN = candidates[0] ?? 1;
  let bestDiff = Infinity;
  for (const n of candidates) {
    const diff = Math.abs(fOf(n) - fTarget_kHz);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestN = n;
    }
  }
  return {
    turns: bestN,
    clampedLow: bestN <= 2 && fOf(bestN) < fTarget_kHz,
    clampedHigh: bestN >= 4999 && fOf(bestN) > fTarget_kHz,
  };
}

function normalizePrimaryType(raw: unknown): PrimaryType {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'cylinder' || s === 'helix') return 'cylinder';
  if (s === 'cone' || s === 'conical') return 'cone';
  return 'flat';
}

function resolveWirePair(
  rawCopper: unknown,
  rawIns: unknown,
  defaultWireMode: 'enamel' | 'copper'
): { d_copper: number; d_ins: number; note?: string } {
  const cNum = toFiniteNum(rawCopper);
  const iNum = toFiniteNum(rawIns);
  const hasC = Number.isFinite(cNum) && cNum > 0;
  const hasI = Number.isFinite(iNum) && iNum > 0;

  if (hasC && hasI) {
    const d_copper = clamp(cNum, 0.02, 20);
    let d_ins = clamp(iNum, 0.02, 25);
    let note: string | undefined;
    if (d_ins < d_copper) {
      d_ins = d_copper;
      note = 'wireDiamIns_mm был меньше wireDiam_mm — приравнен к меди';
    } else if (d_ins > d_copper * 2) {
      d_ins = roundTo(d_copper * 1.15, 3);
      note = 'wireDiamIns_mm > 2*wireDiam_mm — взято d*1.15 как в калькуляторе';
    }
    return { d_copper: roundTo(d_copper, 4), d_ins: roundTo(d_ins, 4), note };
  }
  if (hasI) {
    const d_ins = roundTo(clamp(iNum, 0.03, 25), 4);
    const d_copper = estimateCopperFromEnamel(d_ins);
    return { d_copper, d_ins };
  }
  if (hasC) {
    const val = roundTo(clamp(cNum, 0.03, 20), 4);
    if (defaultWireMode === 'enamel') {
      return { d_copper: estimateCopperFromEnamel(val), d_ins: val };
    }
    return { d_copper: val, d_ins: estimateEnamelFromCopper(val) };
  }
  return { d_copper: 0.22, d_ins: 0.25 };
}

export function runCalculateTeslaCoilTool(
  args: Record<string, unknown>,
  defaultWireMode: 'enamel' | 'copper'
): Record<string, unknown> {
  const D_frame = clamp(toFiniteNum(args.frameDiam_mm) || 50, 5, 1000);
  const shape: CoilShape = args.shape === 'cone' ? 'cone' : 'cylinder';
  const D_top = shape === 'cone' ? clamp(toFiniteNum(args.coneTopDiam_mm) || D_frame, 5, 1000) : D_frame;

  const wire = resolveWirePair(args.wireDiam_mm, args.wireDiamIns_mm, defaultWireMode);
  const rawStrands = toFiniteNum(args.wireStrands);
  const wireStrands = clamp(Math.round(Number.isFinite(rawStrands) ? rawStrands : 1), 1, 50);
  const strandLayout: StrandLayout = args.strandLayout === 'ribbon' ? 'ribbon' : 'twist';
  const strandGeom = getStrandGeometry(wire.d_ins, wireStrands, strandLayout);

  const gapArg = toFiniteNum(args.gap_mm);
  const pitchArg = toFiniteNum(args.turnPitch_mm);
  const targetHArg = toFiniteNum(args.targetWindingH_mm);
  let wMode: WindingMode = 'close';
  let wirePitchVal = 0;
  let targetH = 100;
  if (Number.isFinite(targetHArg) && targetHArg >= 5 && !Number.isFinite(gapArg) && !Number.isFinite(pitchArg)) {
    wMode = 'byHeight';
    targetH = clamp(targetHArg, 5, 5000);
  } else if (Number.isFinite(gapArg) && gapArg > 0) {
    wMode = 'pitch';
    wirePitchVal = clamp(gapArg, 0, 50);
  } else if (Number.isFinite(pitchArg) && pitchArg > strandGeom.turnMinStep_mm) {
    wMode = 'pitch';
    wirePitchVal = clamp(pitchArg - strandGeom.turnMinStep_mm, 0, 50);
  }

  const baseHArg = toFiniteNum(args.baseHeight_cm);
  const vfArg = toFiniteNum(args.vf);
  const cableArg = toFiniteNum(args.cableCap_pF);
  const baseHeight_cm = Number.isFinite(baseHArg) ? clamp(baseHArg, 0, 500) : 50;
  const vf = Number.isFinite(vfArg) ? clamp(vfArg, 0.1, 1.0) : 0.8;
  const C_cable = Number.isFinite(cableArg) ? clamp(cableArg, 0, 500) : 0;

  let C_top = 0;
  let topDesc = 'Без терминала';
  const torD1 = toFiniteNum(args.toroidD1_mm);
  const torD2 = toFiniteNum(args.toroidD2_mm);
  const sphD = toFiniteNum(args.sphereD_mm);
  const lidD = toFiniteNum(args.lidD_mm);
  const lidH = toFiniteNum(args.lidH_mm);
  const canD = toFiniteNum(args.canD_mm);
  const canH = toFiniteNum(args.canH_mm);
  const manualCtop = toFiniteNum(args.C_top_pF);

  if (Number.isFinite(torD1) && Number.isFinite(torD2) && torD1 > torD2 && torD2 > 0) {
    C_top = calcToroidCapacitance(torD1, torD2);
    topDesc = `Тороид ${torD1}×${torD2} мм`;
  } else if (Number.isFinite(sphD) && sphD > 0) {
    C_top = 0.556 * (Math.max(1, sphD) / 10);
    topDesc = `Сфера Ø${sphD} мм`;
  } else if (Number.isFinite(lidD) && lidD > 0) {
    const h = Number.isFinite(lidH) ? Math.max(0, lidH) : 10;
    C_top = calcCylinderCapCapacitance(Math.max(5, lidD), h);
    topDesc = `Крышка Ø${lidD}×${h} мм`;
  } else if (Number.isFinite(canD) && canD > 0) {
    const h = Number.isFinite(canH) ? Math.max(1, canH) : 168;
    C_top = calcCylinderCapCapacitance(Math.max(5, canD), h);
    topDesc = `Банка Ø${canD}×${h} мм`;
  } else if (Number.isFinite(manualCtop) && manualCtop > 0) {
    C_top = clamp(manualCtop, 0, 2000);
    topDesc = `Вручную ${C_top.toFixed(2)} пФ`;
  }

  const C_ground = getGroundCapacitance(baseHeight_cm, D_frame);
  const turnsArg = toFiniteNum(args.turns);
  const targetFreqArg = toFiniteNum(args.targetFreq_kHz);
  const matchQuarterWave = args.solveQuarterWave === true;

  let turns: number;
  let solvedMode: string;
  if (Number.isFinite(turnsArg) && turnsArg >= 1) {
    turns = clamp(Math.round(turnsArg), 1, 20000);
    solvedMode = 'byTurns';
  } else if (matchQuarterWave && Number.isFinite(targetFreqArg) && targetFreqArg > 10) {
    const wireLenTarget_m = (SPEED_OF_LIGHT * vf) / (4 * targetFreqArg * 1000);
    const D_eff_approx = shape === 'cone' ? (D_frame + D_top) / 2 : D_frame;
    const turnCirc_m = (Math.PI * (D_eff_approx + strandGeom.turnRadial_mm)) / 1000;
    turns = clamp(Math.round(wireLenTarget_m / Math.max(turnCirc_m, 1e-4)), 5, 20000);
    solvedMode = 'quarterWave';
  } else if (Number.isFinite(targetFreqArg) && targetFreqArg > 10) {
    const epBase = wMode === 'pitch' ? wirePitchVal : 0;
    const found = binarySearchTurns(
      clamp(targetFreqArg, 10, 50000),
      D_frame,
      wire.d_ins,
      epBase,
      C_top,
      C_ground,
      C_cable,
      shape,
      D_top,
      wMode,
      targetH,
      strandGeom.turnMinStep_mm,
      strandGeom.turnRadial_mm
    );
    turns = found.turns;
    solvedMode = 'byFreq_LC';
  } else {
    turns = 450;
    solvedMode = 'defaultTurns';
  }

  const pitchResolved = resolveExtraPitchForTurns(
    wMode,
    wirePitchVal,
    targetH,
    turns,
    wire.d_ins,
    shape,
    D_frame,
    D_top,
    strandGeom.turnMinStep_mm
  );
  const extraPitch = pitchResolved.extraPitch;
  const el = getCoilElectricals(
    D_frame,
    wire.d_ins,
    extraPitch,
    turns,
    shape,
    D_top,
    strandGeom.turnMinStep_mm,
    strandGeom.turnRadial_mm
  );

  const L2_H = el.L2_uH * 1e-6;
  const C2_pF = el.C2_pF;
  const C_total_pF = Math.max(C2_pF + C_top + C_ground + C_cable, 0.1);
  const C_self_pF = Math.max(C2_pF + C_ground + C_cable, 0.1);
  const f_linear_kHz = SPEED_OF_LIGHT / (4 * Math.max(el.actualWireLen, 0.01)) / 1000;
  const f_vf_kHz = (SPEED_OF_LIGHT * vf) / (4 * Math.max(el.actualWireLen, 0.01)) / 1000;
  const f_lc_kHz = 1 / (2 * Math.PI * Math.sqrt(Math.max(L2_H, 1e-12) * (C_total_pF * 1e-12))) / 1000;
  const f_self_kHz = 1 / (2 * Math.PI * Math.sqrt(Math.max(L2_H, 1e-12) * (C_self_pF * 1e-12))) / 1000;
  const f_work_Hz = Math.max(f_lc_kHz * 1000, 1);

  const losses = calcLossDetails(L2_H, el.actualWireLen, wire.d_copper, f_work_Hz, wireStrands, strandLayout, strandGeom.twistFactor);
  const totalWireSpoolLen_m = el.actualWireLen * strandGeom.twistFactor * wireStrands;
  const copperWeight_g = (losses.S_wire_mm2 / 100) * (el.actualWireLen * strandGeom.twistFactor * 100) * 8.96;
  const hdRatio = el.windingHeight / Math.max(el.D_eff, 0.1);
  const turnPitch_mm = strandGeom.turnMinStep_mm + extraPitch;
  const ratioMatch = f_vf_kHz > 0 ? f_lc_kHz / f_vf_kHz : 1;
  const matchPercent = Math.max(0, 100 - Math.abs(1 - ratioMatch) * 100);

  // Exact C_top required to bring f_LC to f_VF (100% match)
  const C_need_for_vf_pF =
    f_vf_kHz > 0 ? 1e12 / (Math.pow(2 * Math.PI * f_vf_kHz * 1000, 2) * Math.max(L2_H, 1e-12)) : 0;
  const C_top_for_100pct_match_pF = C_need_for_vf_pF - (C2_pF + C_ground + C_cable);

  // Optional primary circuit calculation
  let primary: Record<string, unknown> | undefined;
  const pTurnsArg = toFiniteNum(args.pTurns);
  const pBaseDArg = toFiniteNum(args.pBaseD_mm);
  const pPitchArg = toFiniteNum(args.pPitch_mm);
  const pTubeDArg = toFiniteNum(args.pTubeD_mm);
  if (Number.isFinite(pTurnsArg) || Number.isFinite(pBaseDArg) || args.primaryType) {
    const pType = normalizePrimaryType(args.primaryType);
    const pTurns = clamp(Number.isFinite(pTurnsArg) ? pTurnsArg : 8, 1, 100);
    const pBaseD = clamp(Number.isFinite(pBaseDArg) ? pBaseDArg : D_frame + 20, 10, 2000);
    const pTubeD = clamp(Number.isFinite(pTubeDArg) ? pTubeDArg : 6, 0.5, 50);
    const pPitch = clamp(Number.isFinite(pPitchArg) ? pPitchArg : Math.max(pTubeD + 2, 8), 0.5, 200);
    const L1_uH = getPrimaryInductance(pType, pBaseD, pTurns, pPitch);
    const L1_H = L1_uH * 1e-6;
    const omega = 2 * Math.PI * f_work_Hz;
    const C1_nF = L1_H > 1e-12 ? (1 / (Math.pow(omega, 2) * L1_H)) * 1e9 : 0;
    const k_coupling = 0.14 + 0.02 * (D_frame / (D_frame + baseHeight_cm * 10));
    primary = {
      primaryType: pType,
      pTurns: roundTo(pTurns, 2),
      pBaseD_mm: roundTo(pBaseD, 1),
      pTubeD_mm: roundTo(pTubeD, 2),
      pPitch_mm: roundTo(pPitch, 2),
      pGap_mm: roundTo(pPitch - pTubeD, 2),
      L1_uH: roundTo(L1_uH, 3),
      C1_nF: roundTo(C1_nF, 3),
      XL1_Ohm: roundTo(omega * L1_H, 1),
      k_coupling: roundTo(k_coupling, 3),
    };
  }

  return {
    engine: 'tesla_coil_calculator_v15.1',
    solvedMode,
    inputs: {
      shape,
      frameDiam_mm: roundTo(D_frame, 2),
      coneTopDiam_mm: shape === 'cone' ? roundTo(D_top, 2) : undefined,
      wireDiam_copper_mm: wire.d_copper,
      wireDiamIns_enamel_mm: wire.d_ins,
      wireStrands,
      strandLayout,
      windingMode: wMode,
      gap_mm: roundTo(extraPitch, 3),
      turnPitch_mm: roundTo(turnPitch_mm, 3),
      vf: roundTo(vf, 3),
      baseHeight_cm: roundTo(baseHeight_cm, 1),
      cableCap_pF: roundTo(C_cable, 2),
      topDesc,
      wireNote: wire.note,
    },
    results: {
      turns,
      windingHeight_mm: roundTo(el.windingHeight, 2),
      hdRatio: roundTo(hdRatio, 2),
      turnsPerCm: roundTo(10 / Math.max(turnPitch_mm, 0.01), 2),
      wireLen_m: roundTo(el.actualWireLen, 2),
      totalWireSpoolLen_m: roundTo(totalWireSpoolLen_m, 2),
      copperWeight_g: roundTo(copperWeight_g, 1),
      L2_uH: roundTo(el.L2_uH, 2),
      L2_mH: roundTo(el.L2_uH / 1000, 3),
      C2_pF: roundTo(C2_pF, 2),
      C_top_pF: roundTo(C_top, 2),
      C_ground_pF: roundTo(C_ground, 2),
      C_cable_pF: roundTo(C_cable, 2),
      C_total_pF: roundTo(C_total_pF, 2),
      f_linear_kHz: roundTo(f_linear_kHz, 2),
      f_vf_kHz: roundTo(f_vf_kHz, 2),
      f_lc_kHz: roundTo(f_lc_kHz, 2),
      f_self_no_top_kHz: roundTo(f_self_kHz, 2),
      matchPercent: roundTo(matchPercent, 2),
      C_top_for_100pct_match_pF: roundTo(C_top_for_100pct_match_pF, 2),
      canMatchAtCloseWind: C_top_for_100pct_match_pF >= 0,
      Z0_kOhm: roundTo(Math.sqrt(Math.max(L2_H, 1e-12) / (C_total_pF * 1e-12)) / 1000, 2),
      Q: roundTo(losses.Q, 1),
      Rdc_Ohm: roundTo(losses.Rdc, 2),
      Rac_Ohm: roundTo(losses.Rac, 2),
      skinDepth_um: roundTo(losses.skinDepth_um, 1),
      bandwidth_kHz: roundTo(losses.bandwidth_kHz, 2),
      heightTooSmallForCloseWind: wMode === 'byHeight' ? pitchResolved.tooSmall : false,
    },
    primary,
  };
}

export function runDesignQuarterWaveVariantsTool(
  args: Record<string, unknown>,
  defaultWireMode: 'enamel' | 'copper'
): Record<string, unknown> {
  const rawFreq = toFiniteNum(args.targetFreq_kHz);
  const rawVf = toFiniteNum(args.vf);
  const rawBaseH = toFiniteNum(args.baseHeight_cm);
  const rawCable = toFiniteNum(args.cableCap_pF);
  const rawGap = toFiniteNum(args.gap_mm);
  const targetFreq_kHz = clamp(Number.isFinite(rawFreq) && rawFreq > 0 ? rawFreq : 500, 10, 50000);
  const vf = Number.isFinite(rawVf) ? clamp(rawVf, 0.1, 1.0) : 0.8;
  const baseHeight_cm = Number.isFinite(rawBaseH) ? clamp(rawBaseH, 0, 500) : 50;
  const cableCap_pF = Number.isFinite(rawCable) ? clamp(rawCable, 0, 500) : 0;
  const gap_mm = Number.isFinite(rawGap) ? clamp(rawGap, 0, 20) : 0;
  const wireIsEnamel = typeof args.wireIsEnamel === 'boolean' ? args.wireIsEnamel : defaultWireMode === 'enamel';

  const rawFrames = Array.isArray(args.frameDiams_mm) ? args.frameDiams_mm : [50];
  const rawWires = Array.isArray(args.wireDiams_mm) ? args.wireDiams_mm : [0.25];
  const frames = rawFrames
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v) && v >= 5 && v <= 1000)
    .slice(0, 6);
  const wires = rawWires
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v) && v >= 0.03 && v <= 10)
    .slice(0, 6);

  if (!frames.length) frames.push(50);
  if (!wires.length) wires.push(0.25);

  const wireLenTarget_m = (SPEED_OF_LIGHT * vf) / (4 * targetFreq_kHz * 1000);
  const variants: Array<Record<string, unknown>> = [];

  for (const D_frame of frames) {
    const C_ground = getGroundCapacitance(baseHeight_cm, D_frame);
    for (const wInput of wires) {
      const d_ins = wireIsEnamel ? roundTo(wInput, 4) : estimateEnamelFromCopper(wInput);
      const d_copper = wireIsEnamel ? estimateCopperFromEnamel(wInput) : roundTo(wInput, 4);
      const turnCirc_m = (Math.PI * (D_frame + d_ins)) / 1000;
      const turns = clamp(Math.round(wireLenTarget_m / Math.max(turnCirc_m, 1e-4)), 5, 20000);
      const el = getCoilElectricals(D_frame, d_ins, gap_mm, turns, 'cylinder', D_frame, d_ins, d_ins);
      const L2_H = el.L2_uH * 1e-6;
      const f_vf_kHz = (SPEED_OF_LIGHT * vf) / (4 * Math.max(el.actualWireLen, 0.01)) / 1000;
      const f_linear_kHz = SPEED_OF_LIGHT / (4 * Math.max(el.actualWireLen, 0.01)) / 1000;
      const C_self_pF = Math.max(el.C2_pF + C_ground + cableCap_pF, 0.1);
      const f_self_kHz = 1 / (2 * Math.PI * Math.sqrt(Math.max(L2_H, 1e-12) * (C_self_pF * 1e-12))) / 1000;
      const C_need_pF = 1e12 / (Math.pow(2 * Math.PI * f_vf_kHz * 1000, 2) * Math.max(L2_H, 1e-12));
      const C_top_needed_pF = C_need_pF - C_self_pF;
      const C_top_applied = Math.max(0, roundTo(C_top_needed_pF, 2));
      const f_lc_applied_kHz =
        1 / (2 * Math.PI * Math.sqrt(Math.max(L2_H, 1e-12) * ((C_self_pF + C_top_applied) * 1e-12))) / 1000;
      const matchPercent = Math.max(0, 100 - Math.abs(1 - f_lc_applied_kHz / Math.max(f_vf_kHz, 1e-3)) * 100);
      const losses = calcLossDetails(L2_H, el.actualWireLen, d_copper, f_vf_kHz * 1000, 1, 'twist', 1.0);
      const copperWeight_g = (losses.S_wire_mm2 / 100) * (el.actualWireLen * 100) * 8.96;
      const hdRatio = el.windingHeight / Math.max(D_frame, 0.1);
      const hdStatus = hdRatio >= 3 && hdRatio <= 5 ? 'optimal_3_to_5' : hdRatio < 3 ? 'too_short' : 'too_tall';

      variants.push({
        frameDiam_mm: roundTo(D_frame, 1),
        wireInput_mm: roundTo(wInput, 3),
        wireDiam_copper_mm: d_copper,
        wireDiamIns_enamel_mm: d_ins,
        gap_mm: roundTo(gap_mm, 3),
        turnPitch_mm: roundTo(d_ins + gap_mm, 3),
        turns,
        windingHeight_mm: roundTo(el.windingHeight, 1),
        hdRatio: roundTo(hdRatio, 2),
        hdStatus,
        wireLen_m: roundTo(el.actualWireLen, 2),
        copperWeight_g: roundTo(copperWeight_g, 1),
        L2_uH: roundTo(el.L2_uH, 1),
        L2_mH: roundTo(el.L2_uH / 1000, 3),
        C2_pF: roundTo(el.C2_pF, 2),
        C_ground_pF: roundTo(C_ground, 2),
        C_top_needed_pF: roundTo(C_top_needed_pF, 2),
        feasibleWithoutExtraGap: C_top_needed_pF >= 0,
        f_linear_kHz: roundTo(f_linear_kHz, 1),
        f_vf_kHz: roundTo(f_vf_kHz, 2),
        f_self_no_top_kHz: roundTo(f_self_kHz, 1),
        f_lc_with_Ctop_kHz: roundTo(f_lc_applied_kHz, 2),
        matchPercent: roundTo(matchPercent, 2),
        Q: roundTo(losses.Q, 1),
        Rdc_Ohm: roundTo(losses.Rdc, 2),
        Rac_Ohm: roundTo(losses.Rac, 2),
        skinDepth_um: roundTo(losses.skinDepth_um, 1),
      });
    }
  }

  return {
    engine: 'tesla_coil_calculator_v15.1',
    targetFreq_kHz: roundTo(targetFreq_kHz, 2),
    vf: roundTo(vf, 3),
    quarterWaveWireLen_m: roundTo(wireLenTarget_m, 2),
    baseHeight_cm: roundTo(baseHeight_cm, 1),
    cableCap_pF: roundTo(cableCap_pF, 2),
    wireConvention: wireIsEnamel ? 'enamel (с лаком)' : 'copper (по меди)',
    variants,
  };
}
