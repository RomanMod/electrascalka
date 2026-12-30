/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpen, GripVertical, LayoutGrid, List, RotateCcw, Server, X } from 'lucide-react';
import { GlobalWikiModal } from './wiki/GlobalWikiModal';
import type { WikiCalculatorId } from './wiki/wikiData';
import teslaCoilImg from './assets/images/tesla_coil_card_1798071688319.jpg';
import flatCoilImg from './assets/images/flat_coil_card_1798071688708.jpg';
import lcCircuitImg from './assets/images/lc_circuit_card_1798205260180.jpg';
import wireSkinImg from './assets/images/wire_skin_card_1798205261701.jpg';
import mmcBankImg from './assets/images/mmc_bank_card_1798205262820.jpg';
import inductorsImg from './assets/images/inductors_card_1798205261637.jpg';
import parametricImg from './assets/images/parametric_card_1798205579046.jpg';
import awgSynthImg from './assets/images/awg_synth_card_1798205712555.jpg';
import spatialResonatorImg from './assets/images/spatial_resonator_card_1798206944131.jpg';
import f1F2SyncImg from './assets/images/f1_f2_sync_card_1798208708704.jpg';
import f1f2FourierImg from './assets/images/f1f2_fourier_card_1798209840009.jpg';

const ALLOWED_API_PATHS = new Set(['/api/ai/status', '/api/ai/chat', '/api/ai/chat-stream', '/api/ai/transcribe', '/api/wiki/search']);
const ACTIVE_MODULE_STORAGE_KEY = 'tesla_active_module_v1';
const CATALOG_PREFS_STORAGE_KEY = 'tesla_catalog_prefs_v1';
const API_BASE_URL_STORAGE_KEY = 'tesla_lab_api_base_url_v1';

function isNativeCapacitorApp(): boolean {
  try {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    return Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  } catch {
    return false;
  }
}

interface CapacitorTeslaVoicePlugin {
  listen?: () => Promise<{ text?: string; cancelled?: boolean }>;
}

function getCapacitorTeslaVoicePlugin(): CapacitorTeslaVoicePlugin | null {
  try {
    const cap = (
      window as unknown as {
        Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { TeslaVoice?: CapacitorTeslaVoicePlugin } };
      }
    ).Capacitor;
    const plugin = cap?.Plugins?.TeslaVoice;
    if (plugin && typeof plugin.listen === 'function') return plugin;
    return null;
  } catch {
    return null;
  }
}

interface TeslaNativeVoiceInterface {
  isAvailable?: () => boolean;
  startListening?: (reqId: string) => void;
}

function getNativeAndroidVoice(): TeslaNativeVoiceInterface | null {
  try {
    const bridge = (window as unknown as { TeslaNativeVoice?: TeslaNativeVoiceInterface }).TeslaNativeVoice;
    if (!bridge || typeof bridge.startListening !== 'function') return null;
    return bridge;
  } catch {
    return null;
  }
}

function hasAnyNativeVoice(): boolean {
  return Boolean(getCapacitorTeslaVoicePlugin() || getNativeAndroidVoice());
}

function normalizeApiBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (parsed.username || parsed.password) return '';
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function loadApiBaseUrl(): string {
  try {
    return normalizeApiBaseUrl(window.localStorage.getItem(API_BASE_URL_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

function saveApiBaseUrl(value: string): void {
  try {
    if (value) window.localStorage.setItem(API_BASE_URL_STORAGE_KEY, value);
    else window.localStorage.removeItem(API_BASE_URL_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

type ViewMode = 'grid' | 'list';
type SortMode = 'default' | 'frequent' | 'recent' | 'custom';

type CalculatorModuleId =
  | 'tesla'
  | 'flat'
  | 'lc-circuit'
  | 'wire-skin'
  | 'mmc-bank'
  | 'inductors'
  | 'parametric'
  | 'awg-synth'
  | 'spatial-resonator'
  | 'f1-f2-sync'
  | 'f1f2-fourier';
type AppViewId = 'home' | CalculatorModuleId;

interface CalculatorModule {
  id: CalculatorModuleId;
  indexLabel: string;
  label: string;
  shortLabel: string;
  folderPath: string;
  meta: string[];
  description: string;
  imageSrc: string;
  imageAlt: string;
  src: string;
  title: string;
  allow?: string;
}

const CALCULATOR_MODULES: CalculatorModule[] = [
  {
    id: 'tesla',
    indexLabel: '01',
    label: 'Катушка Тесла',
    shortLabel: 'Тесла',
    folderPath: '/calculators/tesla/',
    meta: ['Соленоид', 'λ/4 и λ/2', 'Автопоиск', 'Оснастка'],
    description:
      'Цилиндрическая вторичка: геометрия намотки, ёмкость шара и тора (в том числе ниткой), добротность и автоподбор витков.',
    imageSrc: teslaCoilImg,
    imageAlt: 'Вертикальная цилиндрическая катушка Тесла с медной намоткой и алюминиевым шаром',
    src: '/assets/aistudio/calc_Tesla_wave14_106_9d9c9435.html?v=15.5',
    title: 'Калькулятор Катушки Теслы',
    allow: 'microphone',
  },
  {
    id: 'flat',
    indexLabel: '02',
    label: 'Плоская катушка',
    shortLabel: 'Плоская',
    folderPath: '/calculators/flat/',
    meta: ['Спираль', 'LC и λ/4', 'Автопоиск', 'Слоты A–E'],
    description:
      'Плоская спиральная катушка: индуктивность, длина провода, подбор шара/тора/крышки, автопоиск по частоте и сравнение A–E.',
    imageSrc: flatCoilImg,
    imageAlt: 'Плоская спиральная медная катушка на тёмном лабораторном основании',
    src: '/assets/aistudio/coilTeslaSpin_015_9e4b19b8.html?v=032',
    title: 'Калькулятор плоской катушки (Спираль)',
  },
  {
    id: 'lc-circuit',
    indexLabel: '03',
    label: 'LC-контур и резонанс',
    shortLabel: 'LC-контур',
    folderPath: '/calculators/lc-circuit/',
    meta: ['f / L / C', 'Z₀ и Q', 'Сдвиг ΔC/ΔL'],
    description:
      'Прямой и обратный расчёт формулы Томсона, реактивные сопротивления, полоса пропускания, длина волны и сдвиг при добавлении ёмкости.',
    imageSrc: lcCircuitImg,
    imageAlt: 'Резонансный LC-контур с посеребрённой катушкой и высоковольтным конденсатором',
    src: '/calculators/lc-circuit/index.html?v=1',
    title: 'Калькулятор LC-контура и резонанса',
  },
  {
    id: 'wire-skin',
    indexLabel: '04',
    label: 'Провод и скин-эффект',
    shortLabel: 'Провод',
    folderPath: '/calculators/wire-skin/',
    meta: ['ПЭТВ-2', 'δ на частоте', 'R_DC / R_AC'],
    description:
      'Пересчёт медь ↔ лак по ГОСТ ПЭТВ-2, глубина скин-слоя, сопротивление постоянному и переменному току, масса, жила литцендрата и нагрев.',
    imageSrc: wireSkinImg,
    imageAlt: 'Катушки медного эмалированного провода рядом с микрометром',
    src: '/calculators/wire-skin/index.html?v=1',
    title: 'Калькулятор провода, ПЭТВ-2 и скин-эффекта',
  },
  {
    id: 'mmc-bank',
    indexLabel: '05',
    label: 'MMC-банк конденсаторов',
    shortLabel: 'MMC-банк',
    folderPath: '/calculators/mmc-bank/',
    meta: ['N_ser × N_par', 'Запас В', 'Bleed'],
    description:
      'Расчёт матрицы высоковольтных конденсаторов: итоговая ёмкость, запас по напряжению, энергия, резисторы разряда и схема сборки.',
    imageSrc: mmcBankImg,
    imageAlt: 'Матрица высоковольтных плёночных конденсаторов MMC на медных шинах',
    src: '/calculators/mmc-bank/index.html?v=1',
    title: 'Калькулятор MMC-банка конденсаторов',
  },
  {
    id: 'inductors',
    indexLabel: '06',
    label: 'Катушки и кольца',
    shortLabel: 'Катушки',
    folderPath: '/calculators/inductors/',
    meta: ['1 слой', 'Многослой', 'Тор AL / μr'],
    description:
      'Обычные однослойные и многослойные катушки по Уилеру, плюс расчёт ферритовых и порошковых колец по AL или размерам с подбором витков.',
    imageSrc: inductorsImg,
    imageAlt: 'Ферритовое кольцо с обмоткой, многослойная катушка и бескаркасный соленоид',
    src: '/calculators/inductors/index.html?v=1',
    title: 'Калькулятор катушек и ферритовых колец',
  },
  {
    id: 'parametric',
    indexLabel: '07',
    label: 'Параметрический резонанс',
    shortLabel: 'Параметрич.',
    folderPath: '/calculators/parametric/',
    meta: ['ВЧ-пачка', 'f_min … f_max', 'Осциллограмма'],
    description:
      'Симулятор ВЧ-заполнения пачки без обрыва импульсов: коридор частот по питанию и насыщению альсифера плюс живая осциллограмма.',
    imageSrc: parametricImg,
    imageAlt: 'Осциллограф с сигналом ВЧ-пачки рядом с тороидальной катушкой на альсифере',
    src: '/calculators/parametric/index.html?v=1',
    title: 'Параметрический резонанс: симулятор ВЧ-пачки',
  },
  {
    id: 'awg-synth',
    indexLabel: '08',
    label: 'Синтезатор кадра AWG',
    shortLabel: 'AWG',
    folderPath: '/calculators/awg-synth/',
    meta: ['f₁/2', 'Два импульса', 'Спектр DFT'],
    description:
      'Расчёт комбинированного двухимпульсного кадра AWG на субгармонике f₁/2: осциллограмма одного цикла и спектр шести гармоник DFT.',
    imageSrc: awgSynthImg,
    imageAlt: 'Лабораторный генератор AWG с формой двойного импульса и спектром гармоник на экране',
    src: '/calculators/awg-synth/index.html?v=1',
    title: 'AWG синтезатор комбинированного импульса',
  },
  {
    id: 'spatial-resonator',
    indexLabel: '09',
    label: 'Пространственный резонатор',
    shortLabel: 'Резонатор',
    folderPath: '/calculators/spatial-resonator/',
    meta: ['3D Стержень / Шар', 'П + С + И моды', 'K_exc'],
    description:
      'Акустический 3D-калькулятор стоячих волн (продольные, сдвиговые, изгибные и моды Лэмба для шара), материалы, КПД катушки, википедия и экспорт PDF.',
    imageSrc: spatialResonatorImg,
    imageAlt: 'Стальной и ферритовый акустические стержни-резонаторы на подвесах с медной катушкой возбуждения',
    src: '/calculators/spatial-resonator/index.html',
    title: 'Калькулятор Пространственного Резонатора',
  },
  {
    id: 'f1-f2-sync',
    indexLabel: '10',
    label: 'Синхронизатор F1 / F2',
    shortLabel: 'F1/F2',
    folderPath: '/calculators/f1-f2-sync/',
    meta: ['F₁ / F₂', 'Стык ZCS', 'Zoom по τ'],
    description:
      'Точный подбор и анализ синхронизации низкой частоты F₂ и ВЧ-заполнения F₁ при заданной скважности: проверка попадания в ноль волны (ZCS) и осциллограмма.',
    imageSrc: f1F2SyncImg,
    imageAlt: 'Прибор синхронизации частот F1/F2 с оранжевой огибающей импульса и голубой синусоидой пачки',
    src: '/calculators/f1-f2-sync/index.html?v=1',
    title: 'Синхронизатор F1/F2 — анализ стыка и ZCS',
  },
  {
    id: 'f1f2-fourier',
    indexLabel: '11',
    label: 'Синхронизатор 1:N и спектр',
    shortLabel: '1:N + DFT',
    folderPath: '/calculators/f1f2-fourier/',
    meta: ['1:N и D', 'Спектр sinc', 'Автосведение'],
    description:
      'Объединённый монитор F₁/F₂: режимы 1:N, от D и свободный анализ с автосведением, огибающей |sin|, виртуальным импульсом и спектром 15 гармоник Фурье.',
    imageSrc: f1f2FourierImg,
    imageAlt: 'Анализатор спектра с осциллограммой импульса D и столбцами 15 гармоник Фурье на экране',
    src: '/calculators/f1f2-fourier/index.html?v=1',
    title: 'Синхронизатор 1:N и спектр Фурье (F1/F2)',
  },
];

function getSavedModuleId(): CalculatorModuleId | null {
  try {
    const saved = window.localStorage.getItem(ACTIVE_MODULE_STORAGE_KEY);
    if (saved && CALCULATOR_MODULES.some((mod) => mod.id === saved)) {
      return saved as CalculatorModuleId;
    }
  } catch {
    // Ignore storage access errors in restricted browser contexts.
  }
  return null;
}

function getQueryModuleId(): CalculatorModuleId | null {
  try {
    const param = new URLSearchParams(window.location.search).get('calc');
    if (param && CALCULATOR_MODULES.some((mod) => mod.id === param)) {
      return param as CalculatorModuleId;
    }
  } catch {
    // Ignore malformed query access.
  }
  return null;
}

const DEFAULT_ORDER: CalculatorModuleId[] = CALCULATOR_MODULES.map((mod) => mod.id);

interface CatalogPrefs {
  viewMode: ViewMode;
  sortMode: SortMode;
  customOrder: CalculatorModuleId[];
  counts: Partial<Record<CalculatorModuleId, number>>;
  lastOpened: Partial<Record<CalculatorModuleId, number>>;
}

function normalizeCustomOrder(raw: unknown): CalculatorModuleId[] {
  const validSet = new Set<string>(DEFAULT_ORDER);
  const seen = new Set<CalculatorModuleId>();
  const out: CalculatorModuleId[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && validSet.has(item)) {
        const id = item as CalculatorModuleId;
        if (!seen.has(id)) {
          seen.add(id);
          out.push(id);
        }
      }
    }
  }
  for (const id of DEFAULT_ORDER) {
    if (!seen.has(id)) out.push(id);
  }
  return out;
}

function loadCatalogPrefs(): CatalogPrefs {
  const fallback: CatalogPrefs = {
    viewMode: 'grid',
    sortMode: 'default',
    customOrder: [...DEFAULT_ORDER],
    counts: {},
    lastOpened: {},
  };
  try {
    const raw = window.localStorage.getItem(CATALOG_PREFS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CatalogPrefs> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const viewMode: ViewMode = parsed.viewMode === 'list' ? 'list' : 'grid';
    const sortMode: SortMode =
      parsed.sortMode === 'frequent' || parsed.sortMode === 'recent' || parsed.sortMode === 'custom'
        ? parsed.sortMode
        : 'default';
    const counts: Partial<Record<CalculatorModuleId, number>> = {};
    if (parsed.counts && typeof parsed.counts === 'object') {
      for (const id of DEFAULT_ORDER) {
        const v = Number((parsed.counts as Record<string, unknown>)[id]);
        if (Number.isFinite(v) && v > 0) counts[id] = Math.floor(v);
      }
    }
    const lastOpened: Partial<Record<CalculatorModuleId, number>> = {};
    if (parsed.lastOpened && typeof parsed.lastOpened === 'object') {
      for (const id of DEFAULT_ORDER) {
        const v = Number((parsed.lastOpened as Record<string, unknown>)[id]);
        if (Number.isFinite(v) && v > 0) lastOpened[id] = v;
      }
    }
    return {
      viewMode,
      sortMode,
      customOrder: normalizeCustomOrder(parsed.customOrder),
      counts,
      lastOpened,
    };
  } catch {
    return fallback;
  }
}

function saveCatalogPrefs(prefs: CatalogPrefs): void {
  try {
    window.localStorage.setItem(CATALOG_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage access errors in restricted browser contexts.
  }
}

function formatLastOpened(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return 'ещё не открывался';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'только что';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} мин назад`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs} ч назад`;
  try {
    return new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  } catch {
    return `${Math.floor(diffHrs / 24)} дн назад`;
  }
}

const SORT_OPTIONS: { id: SortMode; label: string; title: string }[] = [
  { id: 'default', label: 'По умолч.', title: 'Исходный порядок 01–11' },
  { id: 'frequent', label: 'Частые', title: 'Сначала самые используемые' },
  { id: 'recent', label: 'Недавние', title: 'Сначала открывавшиеся последними' },
  { id: 'custom', label: 'Свой', title: 'Перетаскивание или стрелки ↑/↓ для своего порядка' },
];

interface BridgeRequestMessage {
  type:
    | 'TESLA_AI_BRIDGE_PING'
    | 'TESLA_AI_FETCH'
    | 'TESLA_AI_STREAM'
    | 'TESLA_AI_ABORT'
    | 'TESLA_NATIVE_VOICE_START'
    | 'TESLA_DIAG_LOG'
    | 'COIL_SWITCH_MODULE'
    | 'COIL_OPEN_WIKI';
  id?: string;
  tag?: string;
  message?: string;
  url?: string;
  method?: string;
  body?: string;
  timeoutMs?: number;
  moduleId?: string;
  calculatorId?: string;
  query?: string;
  articleId?: string;
}

async function raceTimeout<T>(promise: Promise<T>, ms: number, onTimeout?: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          onTimeout?.();
          const err = new Error('Request timed out');
          err.name = 'AbortError';
          reject(err);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function ModuleFallbackSchematic({ moduleId }: { moduleId: CalculatorModuleId }) {
  if (moduleId === 'tesla') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b1222]">
        <svg viewBox="0 0 240 180" className="h-4/5 w-4/5 text-slate-500" aria-hidden="true">
          <rect x="96" y="66" width="48" height="86" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
          {[76, 86, 96, 106, 116, 126, 136, 146].map((y) => (
            <line key={y} x1="96" y1={y} x2="144" y2={y + 3} stroke="#f59e0b" strokeOpacity="0.85" strokeWidth="1.4" />
          ))}
          <circle cx="120" cy="44" r="21" fill="none" stroke="#38bdf8" strokeWidth="1.8" />
          <line x1="72" y1="152" x2="168" y2="152" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </div>
    );
  }
  if (moduleId === 'flat') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b1222]">
        <svg viewBox="0 0 240 180" className="h-4/5 w-4/5 text-slate-500" aria-hidden="true">
          {[18, 28, 38, 48, 58, 68].map((r, i) => (
            <ellipse
              key={r}
              cx="120"
              cy="92"
              rx={r}
              ry={r * 0.56}
              fill="none"
              stroke={i === 5 ? '#38bdf8' : '#f59e0b'}
              strokeOpacity={i === 5 ? 0.85 : 0.8}
              strokeWidth="1.5"
            />
          ))}
        </svg>
      </div>
    );
  }
  if (moduleId === 'lc-circuit') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b1222]">
        <svg viewBox="0 0 240 180" className="h-4/5 w-4/5 text-slate-400" aria-hidden="true">
          <line x1="48" y1="45" x2="192" y2="45" stroke="currentColor" strokeWidth="1.6" />
          <line x1="48" y1="135" x2="192" y2="135" stroke="currentColor" strokeWidth="1.6" />
          <path d="M72 45 L72 62 C88 62 88 78 72 78 C88 78 88 94 72 94 C88 94 88 110 72 110 L72 135" fill="none" stroke="#f59e0b" strokeWidth="2.2" />
          <line x1="156" y1="45" x2="156" y2="83" stroke="#38bdf8" strokeWidth="2" />
          <line x1="136" y1="83" x2="176" y2="83" stroke="#38bdf8" strokeWidth="2.6" />
          <line x1="136" y1="97" x2="176" y2="97" stroke="#38bdf8" strokeWidth="2.6" />
          <line x1="156" y1="97" x2="156" y2="135" stroke="#38bdf8" strokeWidth="2" />
        </svg>
      </div>
    );
  }
  if (moduleId === 'wire-skin') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b1222]">
        <svg viewBox="0 0 240 180" className="h-4/5 w-4/5" aria-hidden="true">
          <circle cx="120" cy="90" r="46" fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray="4 3" />
          <circle cx="120" cy="90" r="38" fill="#f59e0b" fillOpacity="0.6" stroke="#f59e0b" strokeWidth="1.5" />
          <circle cx="120" cy="90" r="24" fill="#0b1222" stroke="#38bdf8" strokeWidth="1.3" strokeDasharray="3 2" />
        </svg>
      </div>
    );
  }
  if (moduleId === 'mmc-bank') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b1222]">
        <svg viewBox="0 0 240 180" className="h-4/5 w-4/5" aria-hidden="true">
          {[56, 90, 124].map((y) => (
            <g key={y}>
              <line x1="42" y1={y} x2="198" y2={y} stroke="#38bdf8" strokeWidth="1.4" />
              {[78, 120, 162].map((x) => (
                <g key={x}>
                  <rect x={x - 7} y={y - 9} width="14" height="18" fill="#0b1222" />
                  <line x1={x - 3} y1={y - 8} x2={x - 3} y2={y + 8} stroke="#38bdf8" strokeWidth="2.2" />
                  <line x1={x + 3} y1={y - 8} x2={x + 3} y2={y + 8} stroke="#38bdf8" strokeWidth="2.2" />
                </g>
              ))}
            </g>
          ))}
        </svg>
      </div>
    );
  }
  if (moduleId === 'parametric') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b1222]">
        <svg viewBox="0 0 240 180" className="h-4/5 w-4/5" aria-hidden="true">
          <line x1="20" y1="90" x2="220" y2="90" stroke="#334155" strokeWidth="1.2" />
          <path
            d="M24 90 L36 90 L36 52 L48 52 L48 128 L60 128 L60 52 L72 52 L72 128 L84 128 L84 90 L132 90 L132 52 L144 52 L144 128 L156 128 L156 52 L168 52 L168 128 L180 128 L180 90 L216 90"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2"
          />
        </svg>
      </div>
    );
  }
  if (moduleId === 'awg-synth') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b1222]">
        <svg viewBox="0 0 240 180" className="h-4/5 w-4/5" aria-hidden="true">
          <line x1="20" y1="115" x2="115" y2="115" stroke="#334155" strokeWidth="1.2" />
          <path d="M22 115 L22 65 L40 65 L40 115 L72 115 L72 65 L82 65 L82 115 L112 115" fill="none" stroke="#38bdf8" strokeWidth="2.2" />
          <rect x="132" y="92" width="11" height="23" rx="1" fill="#f43f5e" />
          <rect x="148" y="55" width="11" height="60" rx="1" fill="#38bdf8" />
          <rect x="164" y="96" width="11" height="19" rx="1" fill="#f43f5e" />
          <rect x="180" y="68" width="11" height="47" rx="1" fill="#f43f5e" />
          <rect x="196" y="100" width="11" height="15" rx="1" fill="#f43f5e" />
          <rect x="212" y="80" width="11" height="35" rx="1" fill="#f43f5e" />
        </svg>
      </div>
    );
  }
  if (moduleId === 'spatial-resonator') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b1222]">
        <svg viewBox="0 0 240 180" className="h-4/5 w-4/5" aria-hidden="true">
          <line x1="74" y1="36" x2="74" y2="144" stroke="#64748b" strokeWidth="1.1" strokeDasharray="3 3" />
          <line x1="166" y1="36" x2="166" y2="144" stroke="#64748b" strokeWidth="1.1" strokeDasharray="3 3" />
          <rect x="34" y="78" width="172" height="24" rx="4" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.6" />
          <rect x="106" y="66" width="28" height="48" rx="3" fill="none" stroke="#f59e0b" strokeWidth="2.4" />
          <path d="M36 90 Q60 66 84 90 T132 90 T180 90 T204 90" fill="none" stroke="#38bdf8" strokeWidth="1.6" strokeOpacity="0.8" />
        </svg>
      </div>
    );
  }
  if (moduleId === 'f1-f2-sync') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b1222]">
        <svg viewBox="0 0 240 180" className="h-4/5 w-4/5" aria-hidden="true">
          <path d="M26 125 L26 52 L148 52 L148 125 L214 125" fill="none" stroke="#fbbf24" strokeWidth="2" strokeDasharray="5 4" />
          <path
            d="M26 90 Q34 54 42 90 T58 90 T74 90 T90 90 T106 90 T122 90 T138 90 T148 90"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.1"
          />
          <line x1="148" y1="90" x2="214" y2="90" stroke="#38bdf8" strokeWidth="1.6" />
        </svg>
      </div>
    );
  }
  if (moduleId === 'f1f2-fourier') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b1222]">
        <svg viewBox="0 0 240 180" className="h-4/5 w-4/5" aria-hidden="true">
          <path d="M20 120 L20 62 L52 62 L52 120" fill="rgba(52,211,153,0.18)" stroke="#34d399" strokeWidth="1.8" />
          <path d="M52 120 L52 62 L84 62 L84 120" fill="none" stroke="#fbbf24" strokeWidth="1.6" strokeDasharray="4 3" />
          <path d="M20 120 Q68 38 116 120" fill="none" stroke="#38bdf8" strokeWidth="1.8" />
          <rect x="132" y="64" width="8" height="56" fill="#38bdf8" />
          <rect x="145" y="76" width="8" height="44" fill="#f43f5e" />
          <rect x="158" y="88" width="8" height="32" fill="#38bdf8" />
          <rect x="171" y="96" width="8" height="24" fill="#38bdf8" />
          <rect x="184" y="102" width="8" height="18" fill="#38bdf8" />
          <rect x="197" y="106" width="8" height="14" fill="#38bdf8" />
          <rect x="210" y="110" width="8" height="10" fill="#38bdf8" />
        </svg>
      </div>
    );
  }
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#0b1222]">
      <svg viewBox="0 0 240 180" className="h-4/5 w-4/5" aria-hidden="true">
        <circle cx="120" cy="90" r="42" fill="none" stroke="#64748b" strokeWidth="16" />
        <circle cx="120" cy="90" r="42" fill="none" stroke="#f59e0b" strokeWidth="18" strokeDasharray="3 6" />
      </svg>
    </div>
  );
}

export default function App() {
  const initialQueryMod = getQueryModuleId();
  const [activeView, setActiveView] = useState<AppViewId>(() => initialQueryMod ?? 'home');
  const [lastModuleId, setLastModuleId] = useState<CalculatorModuleId | null>(() => initialQueryMod ?? getSavedModuleId());
  const [mountedModules, setMountedModules] = useState<Set<CalculatorModuleId>>(() =>
    initialQueryMod ? new Set([initialQueryMod]) : new Set()
  );
  const [brokenImages, setBrokenImages] = useState<Partial<Record<CalculatorModuleId, boolean>>>({});
  const [prefs, setPrefs] = useState<CatalogPrefs>(() => loadCatalogPrefs());
  const [draggedId, setDraggedId] = useState<CalculatorModuleId | null>(null);
  const [dragOverId, setDragOverId] = useState<CalculatorModuleId | null>(null);
  const [wikiOpen, setWikiOpen] = useState(false);
  const [wikiFilter, setWikiFilter] = useState<WikiCalculatorId | 'all'>('all');
  const [wikiQuery, setWikiQuery] = useState('');
  const [wikiArticleId, setWikiArticleId] = useState<string | null>(null);
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(() => loadApiBaseUrl());
  const [apiBaseDraft, setApiBaseDraft] = useState<string>(() => loadApiBaseUrl());
  const [serverConfigOpen, setServerConfigOpen] = useState(false);
  const [serverConfigError, setServerConfigError] = useState<string | null>(null);
  const [staticNoApiDetected, setStaticNoApiDetected] = useState<boolean>(() => isNativeCapacitorApp());
  const [diagLogs, setDiagLogs] = useState<string[]>([]);
  const [diagCopied, setDiagCopied] = useState(false);
  const apiBaseUrlRef = useRef(apiBaseUrl);
  apiBaseUrlRef.current = apiBaseUrl;

  const addDiagLog = (tag: string, msg: string) => {
    const ts = new Date().toLocaleTimeString('ru-RU', { hour12: false });
    const line = `[${ts}] [${tag}] ${String(msg).slice(0, 260)}`;
    console.info('[TeslaDiag]', line);
    setDiagLogs((prev) => [...prev.slice(-49), line]);
  };

  useEffect(() => {
    const capPlugin = Boolean(getCapacitorTeslaVoicePlugin());
    const legacy = Boolean(getNativeAndroidVoice());
    const isApk = isNativeCapacitorApp();
    addDiagLog(
      'init',
      `apk=${isApk} capVoicePlugin=${capPlugin} legacyVoice=${legacy} apiBase=${apiBaseUrlRef.current || '(relative)'} ua=${navigator.userAgent.slice(0, 70)}`
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const iframeRefs = useRef<Partial<Record<CalculatorModuleId, HTMLIFrameElement | null>>>({});

  const openWiki = (filter: WikiCalculatorId | 'all' = 'all', query = '', articleId: string | null = null) => {
    setWikiFilter(filter);
    setWikiQuery(query);
    setWikiArticleId(articleId);
    setWikiOpen(true);
  };

  const updatePrefs = (updater: (prev: CatalogPrefs) => CatalogPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      saveCatalogPrefs(next);
      return next;
    });
  };

  const recordLaunch = (moduleId: CalculatorModuleId) => {
    const now = Date.now();
    updatePrefs((prev) => ({
      ...prev,
      counts: { ...prev.counts, [moduleId]: (prev.counts[moduleId] ?? 0) + 1 },
      lastOpened: { ...prev.lastOpened, [moduleId]: now },
    }));
  };

  useEffect(() => {
    if (initialQueryMod) {
      recordLaunch(initialQueryMod);
    }
    try {
      const params = new URLSearchParams(window.location.search);
      const wParam = params.get('wiki');
      if (wParam) {
        const wq = params.get('wq') || '';
        const isValidCalc = CALCULATOR_MODULES.some((mod) => mod.id === wParam);
        openWiki(isValidCalc ? (wParam as WikiCalculatorId) : 'all', wq);
      }
    } catch {
      // ignore URL parsing errors
    }
    // Run only once on initial mount if opened directly via ?calc=... or ?wiki=...
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openModule = (moduleId: CalculatorModuleId) => {
    setMountedModules((prev) => {
      if (prev.has(moduleId)) return prev;
      const next = new Set(prev);
      next.add(moduleId);
      return next;
    });
    setActiveView(moduleId);
    setLastModuleId(moduleId);
    recordLaunch(moduleId);
    try {
      window.localStorage.setItem(ACTIVE_MODULE_STORAGE_KEY, moduleId);
    } catch {
      // Ignore storage access errors in restricted browser contexts.
    }
  };

  const openHome = () => {
    setActiveView('home');
  };

  const moveCustomOrder = (moduleId: CalculatorModuleId, direction: -1 | 1) => {
    updatePrefs((prev) => {
      const order = normalizeCustomOrder(prev.customOrder);
      const idx = order.indexOf(moduleId);
      const nextIdx = idx + direction;
      if (idx === -1 || nextIdx < 0 || nextIdx >= order.length) return prev;
      const next = [...order];
      const [moved] = next.splice(idx, 1);
      next.splice(nextIdx, 0, moved);
      return { ...prev, sortMode: 'custom', customOrder: next };
    });
  };

  const reorderCustomOrder = (sourceId: CalculatorModuleId, targetId: CalculatorModuleId) => {
    if (sourceId === targetId) return;
    updatePrefs((prev) => {
      const order = normalizeCustomOrder(prev.customOrder);
      const fromIdx = order.indexOf(sourceId);
      const toIdx = order.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...order];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, sortMode: 'custom', customOrder: next };
    });
  };

  const orderedModules = useMemo(() => {
    const defaultPos = new Map<CalculatorModuleId, number>();
    CALCULATOR_MODULES.forEach((mod, i) => defaultPos.set(mod.id, i));

    if (prefs.sortMode === 'default') return CALCULATOR_MODULES;

    const list = [...CALCULATOR_MODULES];
    if (prefs.sortMode === 'frequent') {
      list.sort((a, b) => {
        const diff = (prefs.counts[b.id] ?? 0) - (prefs.counts[a.id] ?? 0);
        if (diff !== 0) return diff;
        const recentDiff = (prefs.lastOpened[b.id] ?? 0) - (prefs.lastOpened[a.id] ?? 0);
        if (recentDiff !== 0) return recentDiff;
        return (defaultPos.get(a.id) ?? 0) - (defaultPos.get(b.id) ?? 0);
      });
      return list;
    }

    if (prefs.sortMode === 'recent') {
      list.sort((a, b) => {
        const diff = (prefs.lastOpened[b.id] ?? 0) - (prefs.lastOpened[a.id] ?? 0);
        if (diff !== 0) return diff;
        return (defaultPos.get(a.id) ?? 0) - (defaultPos.get(b.id) ?? 0);
      });
      return list;
    }

    const customPos = new Map<CalculatorModuleId, number>();
    normalizeCustomOrder(prefs.customOrder).forEach((id, i) => customPos.set(id, i));
    list.sort((a, b) => (customPos.get(a.id) ?? 0) - (customPos.get(b.id) ?? 0));
    return list;
  }, [prefs.sortMode, prefs.counts, prefs.lastOpened, prefs.customOrder]);

  useEffect(() => {
    const controllers = new Map<string, AbortController>();
    const voiceWaiters = new Map<string, Window>();

    const postToSource = (sourceWin: Window | null, payload: Record<string, unknown>) => {
      if (sourceWin) {
        sourceWin.postMessage(payload, window.location.origin);
      }
    };

    const w = window as unknown as {
      __teslaNativeVoiceCallback?: (reqId: string, text: string, error: string) => void;
    };
    w.__teslaNativeVoiceCallback = (reqId: string, text: string, error: string) => {
      const target = voiceWaiters.get(reqId);
      if (!target) return;
      voiceWaiters.delete(reqId);
      postToSource(target, {
        type: 'TESLA_NATIVE_VOICE_RESULT',
        id: reqId,
        text: typeof text === 'string' ? text : '',
        error: typeof error === 'string' ? error : '',
      });
    };

    const handleMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;

      const msg = event.data as BridgeRequestMessage | null;
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

      const isRegisteredSource = CALCULATOR_MODULES.some((mod) => {
        const frame = iframeRefs.current[mod.id];
        return Boolean(frame && event.source === frame.contentWindow);
      });
      if (!isRegisteredSource) return;

      // Module switching is allowed strictly from our registered same-origin iframes.
      if (msg.type === 'COIL_SWITCH_MODULE') {
        if (msg.moduleId === 'home') {
          openHome();
          return;
        }
        const nextMod = CALCULATOR_MODULES.find((mod) => mod.id === msg.moduleId);
        if (nextMod) {
          openModule(nextMod.id);
        }
        return;
      }

      if (msg.type === 'COIL_OPEN_WIKI') {
        const nextFilter =
          typeof msg.calculatorId === 'string' && CALCULATOR_MODULES.some((mod) => mod.id === msg.calculatorId)
            ? (msg.calculatorId as WikiCalculatorId)
            : 'all';
        openWiki(
          nextFilter,
          typeof msg.query === 'string' ? msg.query : '',
          typeof msg.articleId === 'string' ? msg.articleId : null
        );
        return;
      }

      if (msg.type === 'TESLA_DIAG_LOG') {
        const tag = typeof msg.tag === 'string' && msg.tag.trim() ? msg.tag.trim().slice(0, 24) : 'calc';
        const text = typeof msg.message === 'string' ? msg.message : '';
        if (text) addDiagLog(tag, text);
        return;
      }

      const replyTarget = event.source as Window;

      if (msg.type === 'TESLA_AI_BRIDGE_PING') {
        const hasNV = hasAnyNativeVoice();
        const isApk = isNativeCapacitorApp();
        addDiagLog('ping', `hasNativeVoice=${hasNV} isNativeApk=${isApk} capPlugin=${Boolean(getCapacitorTeslaVoicePlugin())}`);
        postToSource(replyTarget, {
          type: 'TESLA_AI_BRIDGE_PONG',
          id: msg.id,
          hasNativeVoice: hasNV,
          isNativeApk: isApk,
        });
        return;
      }

      if (msg.type === 'TESLA_NATIVE_VOICE_START') {
        const reqId = typeof msg.id === 'string' ? msg.id : '';
        if (!reqId || !/^[a-zA-Z0-9_-]{1,64}$/.test(reqId)) return;
        const capVoice = getCapacitorTeslaVoicePlugin();
        if (capVoice && typeof capVoice.listen === 'function') {
          addDiagLog('voice', `start Capacitor TeslaVoice.listen() id=${reqId}`);
          try {
            const out = await capVoice.listen();
            addDiagLog(
              'voice',
              `result cancelled=${Boolean(out?.cancelled)} len=${typeof out?.text === 'string' ? out.text.length : 0}`
            );
            postToSource(replyTarget, {
              type: 'TESLA_NATIVE_VOICE_RESULT',
              id: reqId,
              text: typeof out?.text === 'string' ? out.text : '',
              error: out?.cancelled ? 'cancelled' : '',
            });
          } catch (err) {
            const em = err instanceof Error ? err.message : String(err || 'unknown error');
            addDiagLog('voice', `ERROR Capacitor listen(): ${em}`);
            postToSource(replyTarget, {
              type: 'TESLA_NATIVE_VOICE_RESULT',
              id: reqId,
              text: '',
              error: em || 'Не удалось открыть голосовой ввод Android',
            });
          }
          return;
        }
        const nativeVoice = getNativeAndroidVoice();
        if (!nativeVoice || typeof nativeVoice.startListening !== 'function') {
          addDiagLog('voice', `UNAVAILABLE: neither Capacitor TeslaVoice nor legacy TeslaNativeVoice found`);
          postToSource(replyTarget, {
            type: 'TESLA_NATIVE_VOICE_RESULT',
            id: reqId,
            text: '',
            error: 'Нативный голосовой ввод Android недоступен (установите свежую сборку APK)',
          });
          return;
        }
        addDiagLog('voice', `start legacy TeslaNativeVoice.startListening() id=${reqId}`);
        voiceWaiters.set(reqId, replyTarget);
        nativeVoice.startListening(reqId);
        return;
      }

      if (msg.type === 'TESLA_AI_ABORT' && typeof msg.id === 'string') {
        const ctrl = controllers.get(msg.id);
        if (ctrl) {
          ctrl.abort();
          controllers.delete(msg.id);
        }
        return;
      }

      if (msg.type !== 'TESLA_AI_FETCH' && msg.type !== 'TESLA_AI_STREAM') return;
      const reqId = typeof msg.id === 'string' ? msg.id : '';
      const url = typeof msg.url === 'string' ? msg.url : '';
      if (!reqId || !ALLOWED_API_PATHS.has(url)) return;

      const activeBase = apiBaseUrlRef.current;
      const targetUrl = activeBase ? `${activeBase}${url}` : url;
      const timeoutMs = Math.min(55000, Math.max(2000, Number(msg.timeoutMs) || 10000));
      const ctrl = new AbortController();
      controllers.set(reqId, ctrl);
      const startedAt = Date.now();

      try {
        const res = await raceTimeout(
          fetch(targetUrl, {
            method: msg.method === 'POST' ? 'POST' : 'GET',
            cache: 'no-store',
            credentials: activeBase ? 'omit' : 'same-origin',
            headers: msg.method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
            body: msg.method === 'POST' && typeof msg.body === 'string' ? msg.body : undefined,
            signal: ctrl.signal,
          }),
          timeoutMs,
          () => ctrl.abort()
        );

        const contentType = res.headers.get('content-type') || '';
        addDiagLog('api', `${msg.method === 'POST' ? 'POST' : 'GET'} ${targetUrl} -> HTTP ${res.status} (${contentType || 'no-ct'}) ${Date.now() - startedAt}ms`);
        if (contentType.includes('text/html') && !activeBase) {
          setStaticNoApiDetected(true);
        }

        if (msg.type === 'TESLA_AI_STREAM' && res.ok && res.body && contentType.includes('ndjson')) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (true) {
            const remaining = Math.max(3000, timeoutMs - (Date.now() - startedAt));
            const { value, done } = await raceTimeout(reader.read(), remaining, () => ctrl.abort());
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (trimmed) {
                postToSource(replyTarget, { type: 'TESLA_AI_STREAM_LINE', id: reqId, line: trimmed });
              }
            }
          }
          const tail = buffer.trim();
          if (tail) {
            postToSource(replyTarget, { type: 'TESLA_AI_STREAM_LINE', id: reqId, line: tail });
          }
          postToSource(replyTarget, {
            type: 'TESLA_AI_STREAM_END',
            id: reqId,
            ok: true,
            status: res.status,
            elapsedMs: Date.now() - startedAt,
          });
          return;
        }

        const remaining = Math.max(2000, timeoutMs - (Date.now() - startedAt));
        const text = await raceTimeout(res.text(), remaining, () => ctrl.abort());
        postToSource(replyTarget, {
          type: 'TESLA_AI_FETCH_RESULT',
          id: reqId,
          ok: res.ok,
          status: res.status,
          contentType,
          text,
          elapsedMs: Date.now() - startedAt,
        });
      } catch (err) {
        const isAbort = err instanceof Error && err.name === 'AbortError';
        postToSource(replyTarget, {
          type: 'TESLA_AI_FETCH_ERROR',
          id: reqId,
          aborted: isAbort,
          message: err instanceof Error ? err.message : String(err),
          elapsedMs: Date.now() - startedAt,
        });
      } finally {
        controllers.delete(reqId);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      delete w.__teslaNativeVoiceCallback;
      voiceWaiters.clear();
      controllers.forEach((ctrl) => ctrl.abort());
      controllers.clear();
    };
  }, []);

  const lastModule = lastModuleId ? CALCULATOR_MODULES.find((mod) => mod.id === lastModuleId) : null;

  const isCustomSort = prefs.sortMode === 'custom';
  const showUsageStats = prefs.sortMode === 'frequent' || prefs.sortMode === 'recent';

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#070b14] text-slate-100">
      {/* Unified Catalog / Title Page */}
      {activeView === 'home' && (
        <div className="lab-grid-bg flex h-full w-full flex-col overflow-y-auto">
          <header className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-800/80 px-4 py-2 sm:px-6">
            <div className="flex items-baseline gap-2.5">
              <h1 className="whitespace-nowrap text-base font-semibold tracking-tight text-slate-50 sm:text-lg">
                Резонансная лаборатория
              </h1>
              <span className="font-tech-mono text-xs text-slate-500">{CALCULATOR_MODULES.length}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openWiki('all')}
                title="Общая Вики-база знаний: поиск по всем калькуляторам и (по желанию) в интернете"
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-sky-500/50 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-300 transition-colors duration-150 hover:border-sky-400 hover:bg-sky-500/25"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Вики</span>
              </button>

              {(staticNoApiDetected || apiBaseUrl) && (
                <button
                  type="button"
                  onClick={() => {
                    setApiBaseDraft(apiBaseUrl);
                    setServerConfigError(null);
                    setServerConfigOpen(true);
                  }}
                  title="Адрес сервера для онлайн-ИИ и веб-поиска Вики в автономном APK"
                  className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 ${
                    apiBaseUrl
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                  }`}
                >
                  <Server className="h-3.5 w-3.5" />
                  <span>{apiBaseUrl ? 'Сервер ИИ ✓' : 'Сервер ИИ'}</span>
                </button>
              )}

              {/* Sort selector */}
              <div
                className="flex items-center rounded-md border border-slate-800 bg-[#0d1526] p-0.5"
                role="group"
                aria-label="Сортировка калькуляторов"
              >
                {SORT_OPTIONS.map((opt) => {
                  const active = prefs.sortMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.title}
                      onClick={() => updatePrefs((prev) => ({ ...prev, sortMode: opt.id }))}
                      className={`cursor-pointer whitespace-nowrap rounded px-2 py-1 text-[11px] font-medium transition-colors duration-150 ${
                        active ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {isCustomSort ? (
                <button
                  type="button"
                  title="Сбросить свой порядок к исходному 01–11"
                  onClick={() => updatePrefs((prev) => ({ ...prev, customOrder: [...DEFAULT_ORDER] }))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-800 bg-[#0d1526] px-2 py-1 text-[11px] text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-200"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span className="hidden sm:inline">Сброс</span>
                </button>
              ) : null}

              {/* View toggle */}
              <div
                className="flex items-center rounded-md border border-slate-800 bg-[#0d1526] p-0.5"
                role="group"
                aria-label="Вид отображения"
              >
                <button
                  type="button"
                  title="Плиткой"
                  onClick={() => updatePrefs((prev) => ({ ...prev, viewMode: 'grid' }))}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors duration-150 ${
                    prefs.viewMode === 'grid' ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Плитка</span>
                </button>
                <button
                  type="button"
                  title="Списком"
                  onClick={() => updatePrefs((prev) => ({ ...prev, viewMode: 'list' }))}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors duration-150 ${
                    prefs.viewMode === 'list' ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Список</span>
                </button>
              </div>

              {lastModule ? (
                <button
                  type="button"
                  onClick={() => openModule(lastModule.id)}
                  className="hidden cursor-pointer whitespace-nowrap text-xs font-medium text-sky-400 underline-offset-4 transition-colors duration-150 hover:text-sky-300 hover:underline lg:inline-block"
                >
                  Продолжить: {lastModule.shortLabel}
                </button>
              ) : null}
            </div>
          </header>

          <section className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-4 py-3 sm:px-6 sm:py-3.5">
            {isCustomSort ? (
              <p className="mb-2 text-[11px] text-slate-400">
                Режим «Свой порядок»: перетаскивайте карточки мышкой или используйте стрелки ↑ / ↓, чтобы задать первый, второй и остальные.
              </p>
            ) : null}

            {prefs.viewMode === 'grid' ? (
              <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {orderedModules.map((mod, idx) => {
                  const count = prefs.counts[mod.id] ?? 0;
                  const lastTs = prefs.lastOpened[mod.id];
                  const isDragOver = isCustomSort && dragOverId === mod.id && draggedId !== mod.id;
                  return (
                    <article
                      key={mod.id}
                      title={mod.description}
                      draggable={isCustomSort}
                      onDragStart={() => {
                        if (isCustomSort) setDraggedId(mod.id);
                      }}
                      onDragOver={(e) => {
                        if (!isCustomSort || !draggedId || draggedId === mod.id) return;
                        e.preventDefault();
                        if (dragOverId !== mod.id) setDragOverId(mod.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverId === mod.id) setDragOverId(null);
                      }}
                      onDrop={(e) => {
                        if (!isCustomSort || !draggedId) return;
                        e.preventDefault();
                        reorderCustomOrder(draggedId, mod.id);
                        setDraggedId(null);
                        setDragOverId(null);
                      }}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setDragOverId(null);
                      }}
                      className={`group flex h-full flex-row overflow-hidden rounded-lg border bg-[#0d1526] transition-[border-color,transform,opacity] duration-200 ${
                        isDragOver
                          ? 'border-sky-400 ring-1 ring-sky-400/60'
                          : 'border-slate-800 hover:-translate-y-0.5 hover:border-sky-500/70'
                      } ${draggedId === mod.id ? 'opacity-50' : ''}`}
                    >
                      <button
                        type="button"
                        onClick={() => openModule(mod.id)}
                        aria-label={`Открыть ${mod.label}`}
                        className="relative w-24 shrink-0 cursor-pointer overflow-hidden border-r border-slate-800 bg-[#0b1120] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-400 sm:w-28"
                      >
                        {brokenImages[mod.id] ? (
                          <ModuleFallbackSchematic moduleId={mod.id} />
                        ) : (
                          <img
                            src={mod.imageSrc}
                            alt={mod.imageAlt}
                            referrerPolicy="no-referrer"
                            onError={() => setBrokenImages((prev) => ({ ...prev, [mod.id]: true }))}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                          />
                        )}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent to-[#0d1526]/40"
                        />
                      </button>

                      <div className="flex min-w-0 flex-1 flex-col p-2.5 sm:p-3">
                        <button
                          type="button"
                          onClick={() => openModule(mod.id)}
                          className="flex flex-1 cursor-pointer flex-col text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <h2 className="truncate text-sm font-semibold leading-tight tracking-tight text-slate-50 transition-colors duration-150 group-hover:text-sky-300">
                              {mod.label}
                            </h2>
                            <span className="font-tech-mono shrink-0 text-[11px] text-slate-500">
                              {isCustomSort ? `#${idx + 1}` : mod.indexLabel}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-tight text-slate-400">
                            {showUsageStats ? (
                              <span className="font-tech-mono text-sky-400/90">
                                {prefs.sortMode === 'frequent'
                                  ? `запусков: ${count}`
                                  : formatLastOpened(lastTs)}
                              </span>
                            ) : (
                              mod.meta.slice(0, 3).map((item, mIdx) => (
                                <span key={item} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                  {mIdx > 0 ? (
                                    <span aria-hidden="true" className="text-slate-600">
                                      ·
                                    </span>
                                  ) : null}
                                  <span>{item}</span>
                                </span>
                              ))
                            )}
                          </div>

                          <p className="mt-1.5 line-clamp-2 flex-1 text-[11.5px] leading-snug text-slate-300/90">
                            {mod.description}
                          </p>
                        </button>

                        <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-1.5">
                          <button
                            type="button"
                            onClick={() => openModule(mod.id)}
                            className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap text-xs font-medium text-sky-400 transition-colors duration-150 hover:text-sky-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                          >
                            <span>Открыть</span>
                            <span aria-hidden="true">→</span>
                          </button>

                          {isCustomSort ? (
                            <div className="flex items-center gap-1">
                              <span title="Перетащите карточку" className="cursor-grab text-slate-600 active:cursor-grabbing">
                                <GripVertical className="h-3.5 w-3.5" />
                              </span>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveCustomOrder(mod.id, -1)}
                                title="Выше"
                                className="cursor-pointer rounded border border-slate-700/80 p-0.5 text-slate-300 transition-colors hover:border-sky-500/70 hover:text-sky-300 disabled:cursor-not-allowed disabled:opacity-30"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === orderedModules.length - 1}
                                onClick={() => moveCustomOrder(mod.id, 1)}
                                title="Ниже"
                                className="cursor-pointer rounded border border-slate-700/80 p-0.5 text-slate-300 transition-colors hover:border-sky-500/70 hover:text-sky-300 disabled:cursor-not-allowed disabled:opacity-30"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                            </div>
                          ) : (
                            <a
                              href={mod.folderPath}
                              onClick={() => recordLaunch(mod.id)}
                              className="font-tech-mono whitespace-nowrap text-[11px] text-slate-400 transition-colors duration-150 hover:text-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                              title={`Запустить ${mod.label} отдельно (${mod.folderPath})`}
                            >
                              Отдельно ↗
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {orderedModules.map((mod, idx) => {
                  const count = prefs.counts[mod.id] ?? 0;
                  const lastTs = prefs.lastOpened[mod.id];
                  const isDragOver = isCustomSort && dragOverId === mod.id && draggedId !== mod.id;
                  return (
                    <article
                      key={mod.id}
                      title={mod.description}
                      draggable={isCustomSort}
                      onDragStart={() => {
                        if (isCustomSort) setDraggedId(mod.id);
                      }}
                      onDragOver={(e) => {
                        if (!isCustomSort || !draggedId || draggedId === mod.id) return;
                        e.preventDefault();
                        if (dragOverId !== mod.id) setDragOverId(mod.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverId === mod.id) setDragOverId(null);
                      }}
                      onDrop={(e) => {
                        if (!isCustomSort || !draggedId) return;
                        e.preventDefault();
                        reorderCustomOrder(draggedId, mod.id);
                        setDraggedId(null);
                        setDragOverId(null);
                      }}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setDragOverId(null);
                      }}
                      className={`group flex items-center gap-3 overflow-hidden rounded-md border bg-[#0d1526] px-2 py-1.5 transition-[border-color,opacity] duration-150 ${
                        isDragOver
                          ? 'border-sky-400 ring-1 ring-sky-400/60'
                          : 'border-slate-800 hover:border-sky-500/70'
                      } ${draggedId === mod.id ? 'opacity-50' : ''}`}
                    >
                      {isCustomSort ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <span title="Перетащите строку" className="cursor-grab text-slate-600 active:cursor-grabbing">
                            <GripVertical className="h-3.5 w-3.5" />
                          </span>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveCustomOrder(mod.id, -1)}
                            title="Выше"
                            className="cursor-pointer rounded border border-slate-700/80 p-0.5 text-slate-300 transition-colors hover:border-sky-500/70 hover:text-sky-300 disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderedModules.length - 1}
                            onClick={() => moveCustomOrder(mod.id, 1)}
                            title="Ниже"
                            className="cursor-pointer rounded border border-slate-700/80 p-0.5 text-slate-300 transition-colors hover:border-sky-500/70 hover:text-sky-300 disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </div>
                      ) : null}

                      <span className="font-tech-mono w-6 shrink-0 text-center text-[11px] text-slate-500">
                        {isCustomSort ? idx + 1 : mod.indexLabel}
                      </span>

                      <button
                        type="button"
                        onClick={() => openModule(mod.id)}
                        className="relative h-9 w-12 shrink-0 cursor-pointer overflow-hidden rounded border border-slate-800 bg-[#0b1120]"
                        aria-label={`Открыть ${mod.label}`}
                      >
                        {brokenImages[mod.id] ? (
                          <ModuleFallbackSchematic moduleId={mod.id} />
                        ) : (
                          <img
                            src={mod.imageSrc}
                            alt={mod.imageAlt}
                            referrerPolicy="no-referrer"
                            onError={() => setBrokenImages((prev) => ({ ...prev, [mod.id]: true }))}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => openModule(mod.id)}
                        className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-3 text-left"
                      >
                        <h2 className="shrink-0 text-sm font-semibold tracking-tight text-slate-50 transition-colors group-hover:text-sky-300">
                          {mod.label}
                        </h2>
                        <span className="hidden truncate text-xs text-slate-400 md:inline">
                          {mod.meta.slice(0, 3).join(' · ')}
                        </span>
                      </button>

                      <div className="hidden shrink-0 items-center gap-3 text-[11px] text-slate-500 sm:flex">
                        <span className="font-tech-mono whitespace-nowrap" title="Сколько раз открывался">
                          {count > 0 ? `${count}×` : '—'}
                        </span>
                        <span className="w-24 truncate text-right whitespace-nowrap" title="Последний запуск">
                          {lastTs ? formatLastOpened(lastTs) : 'не запускался'}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openModule(mod.id)}
                          className="cursor-pointer whitespace-nowrap text-xs font-medium text-sky-400 transition-colors hover:text-sky-300"
                        >
                          Открыть →
                        </button>
                        <a
                          href={mod.folderPath}
                          onClick={() => recordLaunch(mod.id)}
                          className="font-tech-mono hidden whitespace-nowrap text-[11px] text-slate-400 transition-colors hover:text-slate-200 sm:inline"
                          title={`Запустить ${mod.label} отдельно (${mod.folderPath})`}
                        >
                          ↗
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            <footer className="mt-auto border-t border-slate-800/70 pt-3 text-[11px] leading-relaxed text-slate-500">
              Вид, сортировка, свой порядок и статистика запусков сохраняются локально в браузере. Вернуться сюда можно кнопкой «← На главную».
            </footer>
          </section>
        </div>
      )}

      {/* Mounted Calculator Iframes (kept alive across switches to preserve state) */}
      {CALCULATOR_MODULES.map((mod) => {
        if (!mountedModules.has(mod.id)) return null;
        const isActive = activeView === mod.id;
        return (
          <iframe
            key={mod.id}
            ref={(el) => {
              iframeRefs.current[mod.id] = el;
            }}
            src={mod.src}
            title={mod.title}
            allow={mod.allow || 'microphone'}
            className={isActive ? 'block h-full w-full border-0' : 'hidden'}
          />
        );
      })}
      <GlobalWikiModal
        open={wikiOpen}
        onClose={() => setWikiOpen(false)}
        initialCalculatorFilter={wikiFilter}
        initialQuery={wikiQuery}
        initialArticleId={wikiArticleId}
        apiBaseUrl={apiBaseUrl}
        onOpenCalculator={(calcId) => openModule(calcId)}
      />
      {serverConfigOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          onClick={() => setServerConfigOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-700/80 bg-[#0d1526] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Server className="h-4 w-4 text-sky-400" />
                <span>Адрес сервера ИИ (для APK)</span>
              </div>
              <button
                type="button"
                onClick={() => setServerConfigOpen(false)}
                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                aria-label="Закрыть"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-xs leading-relaxed text-slate-300">
              В автономном Android APK нет встроенного сервера с ключом Gemini. Офлайн-помощник и внутренняя Вики
              работают без сети. Чтобы включить Онлайн-ИИ, голосовой ввод и веб-поиск Вики, укажите URL вашего
              запущенного сервера (например, <code className="font-tech-mono text-sky-300">https://example.com</code>).
            </p>
            <input
              type="url"
              value={apiBaseDraft}
              onChange={(e) => {
                setApiBaseDraft(e.target.value);
                setServerConfigError(null);
              }}
              placeholder="https://ваш-сервер.ru"
              className="mb-2 w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
            {serverConfigError && <p className="mb-2 text-xs text-rose-400">{serverConfigError}</p>}
            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              {apiBaseUrl && (
                <button
                  type="button"
                  onClick={() => {
                    saveApiBaseUrl('');
                    setApiBaseUrl('');
                    setApiBaseDraft('');
                    setServerConfigError(null);
                    setServerConfigOpen(false);
                  }}
                  className="mr-auto cursor-pointer rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                >
                  Сбросить
                </button>
              )}
              <button
                type="button"
                onClick={() => setServerConfigOpen(false)}
                className="cursor-pointer rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => {
                  const trimmed = apiBaseDraft.trim();
                  if (!trimmed) {
                    saveApiBaseUrl('');
                    setApiBaseUrl('');
                    setServerConfigError(null);
                    setServerConfigOpen(false);
                    return;
                  }
                  const normalized = normalizeApiBaseUrl(trimmed);
                  if (!normalized) {
                    setServerConfigError('Введите корректный адрес http:// или https:// без логина и пароля.');
                    return;
                  }
                  saveApiBaseUrl(normalized);
                  setApiBaseUrl(normalized);
                  setServerConfigError(null);
                  setServerConfigOpen(false);
                }}
                className="cursor-pointer rounded-md bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                Сохранить
              </button>
            </div>
            <div className="mt-4 border-t border-slate-800 pt-3">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-300">
                  Журнал диагностики ({diagLogs.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const dump = diagLogs.join('\n') || '(пусто)';
                      try {
                        await navigator.clipboard.writeText(dump);
                        setDiagCopied(true);
                        window.setTimeout(() => setDiagCopied(false), 1800);
                      } catch {
                        // ignore clipboard error on restricted WebView
                      }
                    }}
                    className="cursor-pointer rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-sky-300 hover:bg-slate-800"
                  >
                    {diagCopied ? 'Скопировано ✓' : 'Копировать лог'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiagLogs([])}
                    className="cursor-pointer rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-400 hover:bg-slate-800"
                  >
                    Очистить
                  </button>
                </div>
              </div>
              <pre className="font-tech-mono max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-slate-800 bg-slate-950/90 p-2 text-[10px] leading-relaxed text-slate-300">
                {diagLogs.length > 0 ? diagLogs.join('\n') : 'Пока нет записей.'}
              </pre>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
