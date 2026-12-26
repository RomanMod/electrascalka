export function getFlexFactor(k: number, type: string): number {
  if (type.includes("Свободный")) {
    if (k === 1) return 0.8203;
    if (k === 2) return 2.260;
    return Math.pow((k + 0.5) * Math.PI / 2, 2) * 0.25;
  } else if (type.includes("Консоль")) {
    if (k === 1) return 0.1267;
    if (k === 2) return 0.794;
    return Math.pow((k - 0.5) * Math.PI / 2, 2) * 0.25;
  } else {
    // Заделка
    if (k === 1) return 1.861;
    if (k === 2) return 3.422;
    return Math.pow((k + 0.5) * Math.PI / 2, 2) * 0.25;
  }
}

export function parseRange(val: string | number): { min: number; max: number } {
  const str = val.toString().trim();
  const cleanVal = str.replace(/мм/gi, "").replace(/,/g, ".").replace(/\s+/g, "").trim();
  if (!cleanVal) return { min: NaN, max: NaN };
  const parts = cleanVal.split("-");
  const min = parseFloat(parts[0]) / 1000;
  const max = (parts.length > 1 ? parseFloat(parts[1]) : parseFloat(parts[0])) / 1000;
  return { min: min, max: max };
}

const nodesCache = new Map<string, { nodes: number[]; antinodes: number[] }>();

export function getNodesAndAntinodes(waveClass: 'P' | 'S' | 'I', fixType: string, modeNum: number | string): { nodes: number[]; antinodes: number[] } {
  const mode = typeof modeNum === 'string' ? parseInt(modeNum) : modeNum;
  if (isNaN(mode) || mode <= 0) return { nodes: [], antinodes: [] };

  const cacheKey = `${waveClass}_${fixType}_${mode}`;
  if (nodesCache.has(cacheKey)) {
    return nodesCache.get(cacheKey)!;
  }

  const nodes: number[] = [];
  const antinodes: number[] = [];

  if (waveClass === 'P' || waveClass === 'S') {
    if (fixType.includes("Свободный")) {
      for (let k = 0; k < mode; k++) {
        nodes.push((2 * k + 1) / (2 * mode));
      }
      for (let k = 0; k <= mode; k++) {
        antinodes.push(k / mode);
      }
    } else if (fixType.includes("Консоль")) {
      for (let k = 0; k < mode; k++) {
        nodes.push((2 * k) / (2 * mode - 1));
      }
      for (let k = 0; k < mode; k++) {
        antinodes.push((2 * k + 1) / (2 * mode - 1));
      }
    } else {
      for (let k = 0; k <= mode; k++) {
        nodes.push(k / mode);
      }
      for (let k = 0; k < mode; k++) {
        antinodes.push((2 * k + 1) / (2 * mode));
      }
    }
  } else if (waveClass === 'I') {
    let betaL: number;
    let alpha: number;
    let shapeFunc: (x: number) => number;

    if (fixType.includes("Консоль")) {
      if (mode === 1) betaL = 1.87510;
      else if (mode === 2) betaL = 4.69409;
      else betaL = (mode - 0.5) * Math.PI;

      if (betaL > 15) {
        shapeFunc = (x: number) => {
          const decay = Math.exp(-betaL * x);
          return decay - Math.cos(betaL * x) + Math.sin(betaL * x);
        };
      } else {
        alpha = (Math.sinh(betaL) - Math.sin(betaL)) / (Math.cosh(betaL) + Math.cos(betaL));
        shapeFunc = (x: number) => Math.cosh(betaL * x) - Math.cos(betaL * x) - alpha * (Math.sinh(betaL * x) - Math.sin(betaL * x));
      }
    } else {
      // Свободный или Заделка
      if (mode === 1) betaL = 4.73004;
      else if (mode === 2) betaL = 7.85320;
      else betaL = (mode + 0.5) * Math.PI;

      if (betaL > 15) {
        shapeFunc = (x: number) => {
          const e_left = Math.exp(-betaL * x);
          const e_right = Math.exp(-betaL * (1 - x));
          if (fixType.includes("Свободный")) {
            return Math.cos(betaL * x) - Math.sin(betaL * x) + e_left + ((mode % 2 === 0) ? -1 : 1) * e_right;
          } else {
            return e_left + ((mode % 2 === 0) ? -1 : 1) * e_right - Math.cos(betaL * x) + Math.sin(betaL * x);
          }
        };
      } else {
        alpha = (Math.cosh(betaL) - Math.cos(betaL)) / (Math.sinh(betaL) - Math.sin(betaL));
        if (fixType.includes("Свободный")) {
          shapeFunc = (x: number) => Math.cos(betaL * x) + Math.cosh(betaL * x) - alpha * (Math.sin(betaL * x) + Math.sinh(betaL * x));
        } else {
          shapeFunc = (x: number) => Math.cosh(betaL * x) - Math.cos(betaL * x) - alpha * (Math.sinh(betaL * x) - Math.sin(betaL * x));
        }
      }
    }

    const steps = 400;
    let vals: number[] = [];
    for (let i = 0; i <= steps; i++) {
      vals.push(shapeFunc(i / steps));
    }
    const maxVal = Math.max(...vals.map(Math.abs));
    if (maxVal > 0) vals = vals.map(v => v / maxVal);

    for (let i = 0; i < steps; i++) {
      const x1 = i / steps;
      const x2 = (i + 1) / steps;
      const y1 = vals[i];
      const y2 = vals[i + 1];

      if (Math.abs(y1) < 1e-4) {
        if (!nodes.includes(x1)) nodes.push(x1);
      }
      if (y1 * y2 < 0) {
        const zeroX = x1 - y1 * (x2 - x1) / (y2 - y1);
        nodes.push(zeroX);
      }
    }
    if (Math.abs(vals[steps]) < 1e-4) {
      if (!nodes.includes(1.0)) nodes.push(1.0);
    }

    if (fixType.includes("Свободный")) antinodes.push(0.0);
    for (let i = 1; i < steps; i++) {
      const prev = vals[i - 1];
      const curr = vals[i];
      const next = vals[i + 1];
      if ((curr > prev && curr > next) || (curr < prev && curr < next)) {
        antinodes.push(i / steps);
      }
    }
    if (!fixType.includes("Заделка")) antinodes.push(1.0);
  }

  const uniqueNodes: number[] = [];
  nodes.forEach(n => {
    if (!uniqueNodes.some(u => Math.abs(u - n) < 0.015)) uniqueNodes.push(n);
  });
  const uniqueAntinodes: number[] = [];
  antinodes.forEach(a => {
    if (!uniqueAntinodes.some(u => Math.abs(u - a) < 0.015)) uniqueAntinodes.push(a);
  });

  const res = {
    nodes: uniqueNodes.sort((a, b) => a - b),
    antinodes: uniqueAntinodes.sort((a, b) => a - b)
  };
  nodesCache.set(cacheKey, res);
  return res;
}

export function calculateCoilEfficiency(
  n: number | string,
  L: number, // mm
  x0: number, // mm
  w: number // mm
): { fPos: number; fWidth: number; kExc: number; warning?: string } {
  const numN = typeof n === 'number' ? n : parseInt(String(n));
  if (isNaN(numN) || numN <= 0 || L <= 0 || w <= 0) {
    return { fPos: 0, fWidth: 0, kExc: 0 };
  }

  const minX = w / 2;
  const maxX = Math.max(minX, L - w / 2);
  const clampedX0 = Math.max(minX, Math.min(x0, maxX));

  // 1. Коэффициент позиции F_pos (0..1)
  // Пучности напряжений лежат в точках sin(n*pi*x0/L) для стержня со свободными концами
  const argPos = (numN * Math.PI * clampedX0) / L;
  const fPos = Math.abs(Math.sin(argPos));

  // 2. Коэффициент ширины катушки F_width (sinc-фильтр) (0..1)
  // Пространственная фильтрация sinc((n*pi*w)/(2*L))
  const argWidth = (numN * Math.PI * w) / (2 * L);
  const fWidth = argWidth === 0 ? 1 : Math.abs(Math.sin(argWidth) / argWidth);

  // 3. Итоговый КПД возбуждения
  const kExc = fPos * fWidth;

  let warning: string | undefined;
  if (kExc < 0.08) {
    if (fPos < 0.1) {
      warning = `Гармоника n=${numN} заблокирована: катушка в узле механических напряжений`;
    } else if (fWidth < 0.1) {
      warning = `Гармоника n=${numN} подавлена: ширина катушки w гасит длину полуволны`;
    } else {
      warning = `Крайне низкая эффективность возбуждения гармоники n=${numN}`;
    }
  }

  return {
    fPos: Number((fPos * 100).toFixed(1)),
    fWidth: Number((fWidth * 100).toFixed(1)),
    kExc: Number((kExc * 100).toFixed(1)),
    warning
  };
}

export function getCoilPresetPosition(preset: 'center' | 'left' | 'right' | 'custom', L: number, w: number, customX0?: number): number {
  const minX = w / 2;
  const maxX = Math.max(minX, L - w / 2);
  switch (preset) {
    case 'left':
      return minX;
    case 'right':
      return maxX;
    case 'center':
      return L / 2;
    case 'custom':
    default:
      return customX0 !== undefined ? Math.max(minX, Math.min(customX0, maxX)) : L / 2;
  }
}

export function getDisplacementAt(
  waveType: 'P' | 'S' | 'I',
  fixType: string,
  modeNum: number | string,
  normalizedX: number
): number {
  const mode = typeof modeNum === 'string' ? parseInt(modeNum) : modeNum;
  if (isNaN(mode) || mode <= 0) return 0;
  const x = Math.max(0, Math.min(1, normalizedX));

  if (waveType === 'P' || waveType === 'S') {
    if (fixType.includes("Свободный")) {
      return Math.cos(mode * Math.PI * x);
    } else if (fixType.includes("Консоль")) {
      return Math.sin((2 * mode - 1) * Math.PI * x / 2);
    } else {
      return Math.sin(mode * Math.PI * x);
    }
  } else {
    // Изгибная форма
    let betaL: number;
    let alpha: number;

    if (fixType.includes("Консоль")) {
      if (mode === 1) betaL = 1.87510;
      else if (mode === 2) betaL = 4.69409;
      else betaL = (mode - 0.5) * Math.PI;

      if (betaL > 15) {
        return Math.exp(-betaL * x) - Math.cos(betaL * x) + Math.sin(betaL * x);
      } else {
        alpha = (Math.sinh(betaL) - Math.sin(betaL)) / (Math.cosh(betaL) + Math.cos(betaL));
        return Math.cosh(betaL * x) - Math.cos(betaL * x) - alpha * (Math.sinh(betaL * x) - Math.sin(betaL * x));
      }
    } else {
      if (mode === 1) betaL = 4.73004;
      else if (mode === 2) betaL = 7.85320;
      else betaL = (mode + 0.5) * Math.PI;

      if (betaL > 15) {
        const e_left = Math.exp(-betaL * x);
        const e_right = Math.exp(-betaL * (1 - x));
        if (fixType.includes("Свободный")) {
          return Math.cos(betaL * x) - Math.sin(betaL * x) + e_left + ((mode % 2 === 0) ? -1 : 1) * e_right;
        } else {
          return e_left + ((mode % 2 === 0) ? -1 : 1) * e_right - Math.cos(betaL * x) + Math.sin(betaL * x);
        }
      } else {
        alpha = (Math.cosh(betaL) - Math.cos(betaL)) / (Math.sinh(betaL) - Math.sin(betaL));
        if (fixType.includes("Свободный")) {
          return Math.cos(betaL * x) + Math.cosh(betaL * x) - alpha * (Math.sin(betaL * x) + Math.sinh(betaL * x));
        } else {
          return Math.cosh(betaL * x) - Math.cos(betaL * x) - alpha * (Math.sinh(betaL * x) - Math.sin(betaL * x));
        }
      }
    }
  }
}

// ==========================================
// Акустические моды упругой сферы (Шар по теории Лэмба)
// ==========================================

/**
 * Радиальные дыхательные моды сферы S_{0,n} (чисто объемное сжатие/растяжение)
 * Характеристический корень xi = pi * f * D / V_p
 */
export function getSphereRadialRoot(n: number, poissonRatio = 0.28): number {
  // Для n=1: xi_0,1 зависит от nu (обычно 2.85..3.0)
  const base1 = 2.85 + (poissonRatio - 0.25) * 1.2;
  if (n === 1) return base1;
  if (n === 2) return 6.15;
  if (n === 3) return 9.32;
  return (n - 0.05) * Math.PI;
}

/**
 * Сфероидальные квадрупольные и высшие моды сферы S_{2,m} (эллипсоидальные пульсации)
 * Корень eta = pi * f * D / V_s
 */
export function getSphereSpheroidalRoot(m: number, poissonRatio = 0.28): number {
  // Квадрупольная мода S_{2,1} (football mode): f approx 0.848 * V_s / R => eta approx 2.66
  const base1 = 2.66 + (poissonRatio - 0.28) * 0.4;
  if (m === 1) return base1;
  if (m === 2) return 4.95;
  if (m === 3) return 7.30;
  return (m + 0.35) * Math.PI;
}

/**
 * Тороидальные крутильные моды сферы T_{2,k} (чистый сдвиг без изменения объема)
 * Корень zeta = pi * f * D / V_s
 */
export function getSphereToroidalRoot(k: number): number {
  if (k === 1) return 2.5011;
  if (k === 2) return 5.95;
  if (k === 3) return 9.20;
  return (k + 0.90) * Math.PI;
}
