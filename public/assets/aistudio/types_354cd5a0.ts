export interface MaterialPreset {
  id: string;
  name: string;
  nameRu: string;
  vProd: number; // m/s
  vSdivgRatio: number; // ratio v_sdvig / v_prod (default ~0.552 or specific)
  density: number; // kg/m^3
  youngModulusGpa: number; // E in GPa
  poissonRatio: number; // nu
  internalQ: number; // typical internal mechanical Q-factor
  color3D?: string; // Hex color for 3D visualization
  description: string;
}

export const MATERIALS: MaterialPreset[] = [
  {
    id: 'steel_st3',
    name: 'Steel St3 (Main Base Component)',
    nameRu: 'Сталь Ст3 (Основной компонент)',
    vProd: 5150,
    vSdivgRatio: 0.552,
    density: 7850,
    youngModulusGpa: 206,
    poissonRatio: 0.28,
    internalQ: 1750,
    color3D: '#4c8edf',
    description: 'Базовая конструкционная сталь Ст3 — основной расчетный компонент пространственного резонатора'
  },
  {
    id: 'ferrite_rod',
    name: 'Ferrite Rod (Ni-Zn 400NN/600NN)',
    nameRu: 'Ферритовый стержень (400НН/600НН)',
    vProd: 5760,
    vSdivgRatio: 0.582,
    density: 4850,
    youngModulusGpa: 155,
    poissonRatio: 0.27,
    internalQ: 3800,
    color3D: '#2c3038',
    description: 'Высокочастотный никель-цинковый ферритовый стержень. Высокая скорость звука, магнитоакустический резонанс, низкая плотность'
  },
  {
    id: 'ferrite_mnzn',
    name: 'Ferrite Rod (Mn-Zn 2000NM)',
    nameRu: 'Ферритовый стержень (2000НМ)',
    vProd: 5650,
    vSdivgRatio: 0.578,
    density: 4900,
    youngModulusGpa: 145,
    poissonRatio: 0.28,
    internalQ: 3200,
    color3D: '#24272e',
    description: 'Марганец-цинковый ферритовый стержень высокой проницаемости для магнитострикционных и ультразвуковых резонаторов'
  },
  {
    id: 'steel_45',
    name: 'Steel 45 / Structural',
    nameRu: 'Сталь 45 (Конструкционная)',
    vProd: 5180,
    vSdivgRatio: 0.552,
    density: 7850,
    youngModulusGpa: 210,
    poissonRatio: 0.28,
    internalQ: 1850,
    color3D: '#5c9ce6',
    description: 'Качественная углеродистая сталь с повышенной твердостью и чистым спектром'
  },
  {
    id: 'steel_stainless_304',
    name: 'Stainless Steel 304/12X18H10T',
    nameRu: 'Нержавеющая сталь 304',
    vProd: 5050,
    vSdivgRatio: 0.560,
    density: 7900,
    youngModulusGpa: 198,
    poissonRatio: 0.29,
    internalQ: 1400,
    color3D: '#9da5b4',
    description: 'Коррозионностойкая немагнитная аустенитная сталь'
  },
  {
    id: 'titanium_vt6',
    name: 'Titanium VT6 / Ti-6Al-4V',
    nameRu: 'Титан ВТ6 (Grade 5)',
    vProd: 4980,
    vSdivgRatio: 0.584,
    density: 4430,
    youngModulusGpa: 114,
    poissonRatio: 0.34,
    internalQ: 4200,
    color3D: '#8292a2',
    description: 'Высокая добротность Q, сверхнизкое внутреннее затухание'
  },
  {
    id: 'aluminum_d16t',
    name: 'Aluminum D16T / 6061-T6',
    nameRu: 'Алюминий Д16Т',
    vProd: 5080,
    vSdivgRatio: 0.612,
    density: 2780,
    youngModulusGpa: 72,
    poissonRatio: 0.33,
    internalQ: 2500,
    color3D: '#b0bcc8',
    description: 'Очень легкий сплав, высокая скорость и долгий звонкий сустейн'
  },
  {
    id: 'bell_bronze',
    name: 'Bell Bronze B20 (CuSn20)',
    nameRu: 'Колокольная бронза БрО20',
    vProd: 4100,
    vSdivgRatio: 0.540,
    density: 8700,
    youngModulusGpa: 110,
    poissonRatio: 0.35,
    internalQ: 3200,
    color3D: '#c98a58',
    description: 'Классический эталонный сплав для колоколов и поющих стержней'
  },
  {
    id: 'brass_ls59',
    name: 'Brass LS59-1 / Cartridge Brass',
    nameRu: 'Латунь ЛС59-1',
    vProd: 3820,
    vSdivgRatio: 0.535,
    density: 8470,
    youngModulusGpa: 105,
    poissonRatio: 0.36,
    internalQ: 1100,
    color3D: '#d9a84e',
    description: 'Мягкий бархатный спектр, низкая скорость звука'
  },
  {
    id: 'copper_m1',
    name: 'Copper M1 / Pure Copper',
    nameRu: 'Медь М1',
    vProd: 3750,
    vSdivgRatio: 0.590,
    density: 8930,
    youngModulusGpa: 117,
    poissonRatio: 0.34,
    internalQ: 950,
    color3D: '#b86348',
    description: 'Тяжелый и плотный материал, насыщенный обертонами'
  },
  {
    id: 'custom',
    name: 'Custom Material',
    nameRu: 'Пользовательский материал',
    vProd: 5150,
    vSdivgRatio: 0.552,
    density: 7850,
    youngModulusGpa: 200,
    poissonRatio: 0.30,
    internalQ: 1500,
    color3D: '#6c757d',
    description: 'Ручная настройка параметров скорости звука и плотности'
  }
];

export type GeometryShape = 'rod' | 'sphere';

export interface ResonanceResult {
  n: number | string;
  m: number | string;
  k: number | string;
  f_p: number | string;
  f_s: number | string;
  f_i: number | string;
  opt_L: number; // in mm (or diameter D for sphere)
  opt_D: number; // in mm
  match: number;
  node_score: number;
  node_error: number;
  best_x: number; // normalized 0..1
  joint_score: number;
  
  // Physical extensions
  geometryShape?: GeometryShape;
  massGrams: number;
  volumeCm3: number;
  surfaceAreaCm2: number;
  estQFactor: number;
  decayTimeSec: number;
  radiationLossW: number;

  // Coil excitation efficiency
  coilFPos: number; // %
  coilFWidth: number; // %
  coilKExc: number; // %
  coilWarning?: string;

  // Spatial symmetry & mode parity
  parityStatus?: 'matched' | 'conflict' | 'single';
  parityNote?: string;
}
