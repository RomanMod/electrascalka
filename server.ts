import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { type Content, type FunctionDeclaration, GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { runCalculateTeslaCoilTool, runDesignQuarterWaveVariantsTool } from './teslaPhysics.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadLocalEnvFiles(): void {
  const dirs = Array.from(new Set([path.resolve(__dirname), path.resolve(process.cwd())]));
  const names = ['.env.local', '.env'];

  for (const dir of dirs) {
    for (const name of names) {
      const full = path.join(dir, name);
      if (!fs.existsSync(full)) continue;
      try {
        const raw = fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, '');
        const parsed = dotenv.parse(raw);
        for (const [k, v] of Object.entries(parsed)) {
          const cur = (process.env[k] || '').trim();
          const isPlaceholder = k === 'GEMINI_API_KEY' && cur === 'MY_GEMINI_API_KEY';
          if (process.env[k] === undefined || cur === '' || isPlaceholder) {
            process.env[k] = v;
          }
        }
      } catch {
        // ignore unreadable .env file
      }
    }
  }
}

loadLocalEnvFiles();

const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_FREE_MODEL = 'gemini-3.1-flash-lite';
const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/flac',
  'audio/aac',
  'audio/x-m4a',
]);
const MAX_AUDIO_BYTES = Math.floor(5.5 * 1024 * 1024);

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

interface AiChatBody {
  question?: unknown;
  history?: unknown;
  coilContext?: unknown;
  wireMeasureMode?: unknown;
  calcSource?: unknown;
  calculatorType?: unknown;
}

type WireMeasureMode = 'enamel' | 'copper';
type CalcSourceMode = 'calculator' | 'ai';
type CalculatorType =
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

const VALID_CALCULATOR_TYPES = new Set<CalculatorType>([
  'tesla',
  'flat',
  'lc-circuit',
  'wire-skin',
  'mmc-bank',
  'inductors',
  'parametric',
  'awg-synth',
  'spatial-resonator',
  'f1-f2-sync',
  'f1f2-fourier',
]);

function normalizeWireMeasureMode(raw: unknown): WireMeasureMode {
  return raw === 'copper' ? 'copper' : 'enamel';
}

function normalizeCalcSourceMode(raw: unknown): CalcSourceMode {
  return raw === 'ai' ? 'ai' : 'calculator';
}

function normalizeCalculatorType(raw: unknown): CalculatorType {
  return typeof raw === 'string' && VALID_CALCULATOR_TYPES.has(raw as CalculatorType)
    ? (raw as CalculatorType)
    : 'tesla';
}

const CALCULATE_TESLA_COIL_DECL: FunctionDeclaration = {
  name: 'calculate_tesla_coil',
  description:
    'Точный расчёт одной катушки Теслы по встроенным формулам калькулятора (Уилер для L2 и первички, таблица Медхёрста для C2, Берт Пул ×0.85 для тороида, Смайт ×0.85 для крышки/банки, ёмкость на землю, λ/4 с VF, скин-эффект, R_dc, R_ac, Q-фактор, совмещение % и требуемый C_top для 100% совмещения).',
  parameters: {
    type: Type.OBJECT,
    properties: {
      frameDiam_mm: { type: Type.NUMBER, description: 'Диаметр каркаса D (мм), для конуса — нижний диаметр.' },
      shape: { type: Type.STRING, description: 'Форма каркаса: "cylinder" (по умолчанию) или "cone".' },
      coneTopDiam_mm: { type: Type.NUMBER, description: 'Верхний диаметр конуса (мм), только для shape="cone".' },
      wireDiam_mm: { type: Type.NUMBER, description: 'Диаметр ГОЛОЙ МЕДИ d (мм).' },
      wireDiamIns_mm: { type: Type.NUMBER, description: 'Полный внешний диаметр провода С ЛАКОМ d_лак (мм).' },
      turns: { type: Type.NUMBER, description: 'Число витков N (если задано — расчёт по виткам).' },
      targetFreq_kHz: { type: Type.NUMBER, description: 'Целевая частота (кГц) — для подбора N при отсутствии turns.' },
      solveQuarterWave: { type: Type.BOOLEAN, description: 'Если true и нет turns — подобрать N ровно под λ/4 длины провода (с учётом VF) и вернуть нужный C_top для 100% совмещения.' },
      gap_mm: { type: Type.NUMBER, description: 'Зазор между краями соседних витков (мм). 0 = виток к витку.' },
      turnPitch_mm: { type: Type.NUMBER, description: 'Шаг по центрам витков (мм), альтернатива gap_mm.' },
      targetWindingH_mm: { type: Type.NUMBER, description: 'Заданная общая высота/длина намотки H (мм).' },
      wireStrands: { type: Type.NUMBER, description: 'Число параллельных жил (по умолчанию 1).' },
      strandLayout: { type: Type.STRING, description: 'Укладка жил: "twist" (скрутка) или "ribbon" (рядом лентой).' },
      vf: { type: Type.NUMBER, description: 'Коэффициент укорочения волны VF (0.1–1.0, по умолчанию 0.80).' },
      baseHeight_cm: { type: Type.NUMBER, description: 'Высота базы катушки над землёй/полом (см, по умолчанию 50).' },
      cableCap_pF: { type: Type.NUMBER, description: 'Паразитная ёмкость кабеля (пФ, по умолчанию 0).' },
      C_top_pF: { type: Type.NUMBER, description: 'Ёмкость терминала вручную (пФ).' },
      toroidD1_mm: { type: Type.NUMBER, description: 'Внешний диаметр тороида D1 (мм).' },
      toroidD2_mm: { type: Type.NUMBER, description: 'Диаметр трубы тороида d2 (мм).' },
      sphereD_mm: { type: Type.NUMBER, description: 'Диаметр сферы (мм).' },
      lidD_mm: { type: Type.NUMBER, description: 'Диаметр плоской крышки/диска (мм).' },
      lidH_mm: { type: Type.NUMBER, description: 'Высота крышки (мм, 0 для плоского диска).' },
      canD_mm: { type: Type.NUMBER, description: 'Диаметр цилиндрической банки (мм).' },
      canH_mm: { type: Type.NUMBER, description: 'Высота банки (мм).' },
      primaryType: { type: Type.STRING, description: 'Тип первички: "flat" (плоская), "cylinder" (цилиндр), "cone" (конус 45°).' },
      pTurns: { type: Type.NUMBER, description: 'Число витков первички N1.' },
      pBaseD_mm: { type: Type.NUMBER, description: 'Внутренний диаметр первички (мм).' },
      pTubeD_mm: { type: Type.NUMBER, description: 'Диаметр трубки/провода первички (мм).' },
      pPitch_mm: { type: Type.NUMBER, description: 'Шаг первички по центрам витков (мм).' },
    },
    required: ['frameDiam_mm'],
  },
};

const DESIGN_QUARTER_WAVE_VARIANTS_DECL: FunctionDeclaration = {
  name: 'design_quarter_wave_variants',
  description:
    'Пакетный точный подбор и сравнение всех комбинаций каркасов и проводов под заданную четвертьволновую частоту λ/4 (с VF) по внутренним формулам калькулятора. Удобно, когда пользователь перечисляет несколько каркасов и/или проводов.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      targetFreq_kHz: { type: Type.NUMBER, description: 'Целевая резонансная частота в кГц (например 425).' },
      frameDiams_mm: {
        type: Type.ARRAY,
        items: { type: Type.NUMBER },
        description: 'Список доступных диаметров каркасов в мм (например [40, 50, 100]).',
      },
      wireDiams_mm: {
        type: Type.ARRAY,
        items: { type: Type.NUMBER },
        description: 'Список доступных диаметров проводов в мм (например [0.14, 0.25]).',
      },
      wireIsEnamel: {
        type: Type.BOOLEAN,
        description: 'true — диаметры в wireDiams_mm указаны С ЛАКОМ (внешний замер); false — ПО МЕДИ.',
      },
      vf: { type: Type.NUMBER, description: 'Коэффициент укорочения VF (по умолчанию 0.80).' },
      baseHeight_cm: { type: Type.NUMBER, description: 'Высота базы над землёй (см, по умолчанию 50).' },
      cableCap_pF: { type: Type.NUMBER, description: 'Ёмкость кабеля (пФ, по умолчанию 0).' },
      gap_mm: { type: Type.NUMBER, description: 'Зазор между витками (мм, по умолчанию 0 — виток к витку).' },
    },
    required: ['targetFreq_kHz', 'frameDiams_mm', 'wireDiams_mm'],
  },
};

const CALCULATOR_TOOLS = [{ functionDeclarations: [CALCULATE_TESLA_COIL_DECL, DESIGN_QUARTER_WAVE_VARIANTS_DECL] }];
const MAX_TOOL_ROUNDS = 4;

function executeCalculatorTool(
  name: string,
  rawArgs: unknown,
  defaultWireMode: WireMeasureMode
): Record<string, unknown> {
  const args = rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)
    ? (rawArgs as Record<string, unknown>)
    : {};
  if (name === 'calculate_tesla_coil') {
    return runCalculateTeslaCoilTool(args, defaultWireMode);
  }
  if (name === 'design_quarter_wave_variants') {
    return runDesignQuarterWaveVariantsTool(args, defaultWireMode);
  }
  return { error: `Unknown tool: ${name}` };
}

type GeminiContent = Content;

function getConfiguredApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 28000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeHistory(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: ChatTurn[] = [];
  for (const item of raw.slice(-10)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const role = rec.role === 'model' ? 'model' : rec.role === 'user' ? 'user' : null;
    const text = typeof rec.text === 'string' ? rec.text.trim().slice(0, 2000) : '';
    if (!role || !text) continue;
    if (cleaned.length === 0 && role === 'model') continue;
    const prev = cleaned[cleaned.length - 1];
    if (prev && prev.role === role) {
      prev.text = `${prev.text}\n${text}`.slice(0, 2000);
    } else {
      cleaned.push({ role, text });
    }
  }
  return cleaned;
}

function serializeContext(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return 'Данные калькулятора не переданы.';
  try {
    const json = JSON.stringify(raw, null, 2);
    return json.length > 6000 ? `${json.slice(0, 6000)}\n... (обрезано)` : json;
  } catch {
    return 'Не удалось сериализовать параметры калькулятора.';
  }
}

function buildSystemInstruction(
  contextText: string,
  wireMeasureMode: WireMeasureMode,
  calcSource: CalcSourceMode
): string {
  const wireRule =
    wireMeasureMode === 'enamel'
      ? 'ВАЖНО ПРО ДИАМЕТР ПРОВОДА (по умолчанию в настройке чата выбрано «С ЛАКОМ»): если пользователь называет диаметр провода (например, «провод 0.25») и НЕ уточняет явно «по меди» / «без лака» / «голая медь», считай это ВНЕШНИМ диаметром С ЛАКОМ (`wireDiamIns = 0.25`, замер микрометром/штангенциркулем)! Не добавляй лак сверху (`0.28` было бы ошибкой, т.к. удлиняет намотку H!). Для `wireDiam` (голая медь) вычитай стандартную толщину эмали ПЭТВ-2: ~0.02 мм при d_лак ≤ 0.15 мм, ~0.025 мм при 0.16–0.235 мм, ~0.03 мм при 0.24–0.33 мм (например, `0.25 с лаком` → `wireDiam: 0.22`, `wireDiamIns: 0.25`), ~0.035 мм при 0.34–0.48 мм, ~0.045 мм при 0.49–0.74 мм. Если же пользователь явно написал «по меди» / «без лака» / «голая медь», бери его число как `wireDiam` и прибавляй лак к `wireDiamIns`. Шаг намотки виток к витку и высоту `H = N × d_лак` всегда считай по `wireDiamIns`! В тексте ответа обязательно явно указывай оба значения (например: `0.25 мм с лаком (медь ≈ 0.22 мм)`).'
      : 'ВАЖНО ПРО ДИАМЕТР ПРОВОДА (по умолчанию в настройке чата выбрано «ПО МЕДИ»): если пользователь называет диаметр провода (например, «провод 0.25») и НЕ уточняет явно «с лаком» / «в лаке» / «в изоляции» / «внешний», считай это диаметром ГОЛОЙ МЕДИ (`wireDiam = 0.25`), а для `wireDiamIns` (с лаком ПЭТВ-2) прибавляй эмаль (~0.02 мм при d ≤ 0.13 мм, ~0.025 мм при 0.14–0.21 мм, ~0.03 мм при 0.22–0.30 мм, ~0.035 мм при 0.31–0.45 мм). Если же пользователь явно написал «с лаком» / «в изоляции» / «по замеру микрометром», ставь его число в `wireDiamIns`, а для `wireDiam` вычитай эмаль (`0.25 с лаком` → `wireDiam: 0.22`, `wireDiamIns: 0.25`). Шаг виток к витку и высоту `H = N × d_лак` всегда считай по `wireDiamIns`! В тексте ответа явно указывай оба значения (например: `0.25 мм по меди, с лаком ≈ 0.28 мм`).';

  const engineRule =
    calcSource === 'calculator'
      ? 'РЕЖИМ РАСЧЁТА: «ПО ФОРМУЛАМ КАЛЬКУЛЯТОРА» (подключены инструменты `calculate_tesla_coil` и `design_quarter_wave_variants`). Для ЛЮБОГО нового расчёта катушки, подбора вариантов, изменения параметров (витков, диаметра, провода, зазора, высоты H, VF, терминала, первички) ты ОБЯЗАН вызвать соответствующий инструмент и использовать в ответе и в блоке `calc-params` ТОЧНЫЕ числа, которые вернул инструмент (не считай в уме!). Для подбора из нескольких каркасов/проводов вызывай `design_quarter_wave_variants` за один раз. Указывай `baseHeight_cm`, `vf` и `cableCap_pF` из контекста пользователя, если они не переопределены в вопросе. На чисто теоретические вопросы инструменты вызывать не нужно.'
      : 'РЕЖИМ РАСЧЁТА: «СВОИ ЗНАНИЯ ИИ» (независимый расчёт для сравнения с калькулятором). Инструменты калькулятора отключены — выполняй инженерный расчёт самостоятельно по классическим физическим формулам (Уилер, Медхёрст, Берт Пул, формула Томсона, скин-слой) и кратко поясняй принятые допущения, чтобы пользователь мог сравнить твои цифры с внутренними формулами калькулятора.';

  const exampleJson =
    wireMeasureMode === 'enamel'
      ? '{"targetFreq":425,"frameDiam":50,"wireDiam":0.22,"wireDiamIns":0.25,"turns":894,"gap_mm":0,"vf":0.8,"C_top_pF":13.5}'
      : '{"targetFreq":600,"frameDiam":50,"wireDiam":0.14,"wireDiamIns":0.165,"turns":634,"gap_mm":0,"vf":0.8,"C_top_pF":6.4}';

  const exampleArrayJson =
    wireMeasureMode === 'enamel'
      ? '[{"name":"Ø40 · 0.14 лак","targetFreq":425,"frameDiam":40,"wireDiam":0.12,"wireDiamIns":0.14,"turns":1122,"gap_mm":0,"vf":0.8,"C_top_pF":8.2},{"name":"Ø50 · 0.25 лак","targetFreq":425,"frameDiam":50,"wireDiam":0.22,"wireDiamIns":0.25,"turns":894,"gap_mm":0,"vf":0.8,"C_top_pF":12.6}]'
      : '[{"name":"Ø40 · 0.14 медь","targetFreq":425,"frameDiam":40,"wireDiam":0.14,"wireDiamIns":0.165,"turns":1120,"gap_mm":0,"vf":0.8,"C_top_pF":9.1},{"name":"Ø50 · 0.25 медь","targetFreq":425,"frameDiam":50,"wireDiam":0.25,"wireDiamIns":0.28,"turns":892,"gap_mm":0,"vf":0.8,"C_top_pF":13.8}]';

  return [
    'Ты — встроенный инженерный ИИ-помощник «Калькулятора Катушки Теслы v15.1».',
    'Отвечай на русском языке, кратко, предметно и с опорой на реальные числа из контекста пользователя.',
    'Умеешь анализировать: совмещение f_LC и четвертьволновой λ/4 (f_VF), коэффициент укорочения VF, пропорцию H:D (оптимум 3:1–5:1), добротность Q, скин-эффект δ и R_ac/R_dc, шаг по центрам витков vs зазор между краями, ёмкость терминала C_top, первичный контур (L1, C1, связь k) и схемы SSTC / DRSSTC / SGTC.',
    engineRule,
    wireRule,
    'Предупреждай о безопасности при высоком напряжении, межвитковых пробоях и малом зазоре первички.',
    'Формат: до 250–400 слов, структурировано пунктами (при сравнении нескольких катушек — компактно по каждому варианту + короткий итог, какой лучший). Пиши обозначения обычным текстом или в обратных кавычках (`f_LC = 600 кГц`, `C1`, `H:D`), БЕЗ LaTeX-разметки с символами `$...$`.',
    'Если в ответе ты предлагаешь или рассчитываешь конкретные числовые параметры ОДНОЙ катушки, добавь В САМОМ КОНЦЕ ответа один служебный блок JSON (он скроется от пользователя и создаст кнопки переноса в ручной расчёт / автопоиск / слот):',
    '```calc-params',
    exampleJson,
    '```',
    'Если же пользователь просит подобрать или сравнить НЕСКОЛЬКО катушек (2–5 вариантов — например, разные диаметры каркасов Ø40, Ø50, Ø100 мм с лучшим проводом для каждого), верни в ОДНОМ блоке `calc-params` JSON-МАССИВ из 2–5 объектов (максимум 5, по числу слотов A–E; в порядке запроса или от лучшего к худшему), добавив каждому короткую метку `"name"` (до 30 символов, например `"Ø50 · 0.25 лак"`). Интерфейс автоматически покажет кнопку «📸 Все N в слоты» для мгновенной загрузки во вкладку сравнения:',
    '```calc-params',
    exampleArrayJson,
    '```',
    'Включай в `calc-params` только валидный JSON с числами (точка как десятичный разделитель) и только те поля, которые реально рассчитал/рекомендуешь. Допустимые ключи: `name` (короткая строка-подпись варианта для слота сравнения), `targetFreq` (кГц), `frameDiam` (мм), `wireDiam` (диаметр ГОЛОЙ МЕДИ d, мм), `wireDiamIns` (полный внешний диаметр С ЛАКОМ d_лак, мм; всегда ≥ wireDiam), `turns` (шт), `gap_mm` (мм), `turnPitch_mm` (мм), `targetWindingH` (мм), `vf`, `C_top_pF` (пФ; ставь 0, если терминал не требуется), `toroidD1` (мм), `toroidD2` (мм), `sphereD` (мм), `baseHeight` (см), `pTurns`, `pBaseD` (мм), `pTubeD` (мм), `pPitch` (мм), `primaryType` ("flat"|"cylinder"|"cone"). Если ответ чисто теоретический без конкретных параметров, НЕ добавляй этот блок.',
    '',
    'ТЕКУЩИЕ ДАННЫЕ КАЛЬКУЛЯТОРА ПОЛЬЗОВАТЕЛЯ (JSON):',
    contextText,
  ].join('\n');
}

function buildFlatCoilSystemInstruction(
  contextText: string,
  wireMeasureMode: WireMeasureMode,
  calcSource: CalcSourceMode
): string {
  const wireRule =
    wireMeasureMode === 'enamel'
      ? 'ДИАМЕТР ПРОВОДА (по умолчанию «ПО ЛАКУ»): если пользователь называет диаметр провода без уточнения, считай его внешним диаметром С ЛАКОМ (`d_outer_mm`), а жилу без лака (`d_mm`) оценивай по ГОСТ ПЭТВ-2 (минус ~0.02–0.06 мм или /1.05 для толстого). Всегда указывай оба значения.'
      : 'ДИАМЕТР ПРОВОДА (по умолчанию «ПО МЕДИ»): если пользователь называет диаметр провода без уточнения, считай его диаметром голой жилы (`d_mm`), а внешний по лаку (`d_outer_mm`) оценивай по ГОСТ ПЭТВ-2 (плюс ~0.02–0.06 мм или ×1.05 для толстого). Всегда указывай оба значения.';

  const engineRule =
    calcSource === 'calculator'
      ? 'РЕЖИМ ОТВЕТА: «ПО ФОРМУЛАМ КАЛЬКУЛЯТОРА». Опирайся строго на формулы этого калькулятора (Уилер для плоской спирали, D_out = D_in + 2·(N·d_лак + (N−1)·s), LC vs 1/4 λ и 1/2 λ с k_z, Кельвин/эффект близости) и на реальные числа из JSON-контекста пользователя. Не подменяй их сторонними оценками без явной пометки.'
      : 'РЕЖИМ ОТВЕТА: «СВОИ ЗНАНИЯ ИИ». Отвечай и прикидывай расчёты самостоятельно по классическим физическим формулам и своей инженерной базе, кратко поясняя допущения, чтобы пользователь мог сравнить твой результат с цифрами калькулятора.';

  return [
    'Ты — встроенный инженерный ИИ-помощник «Калькулятора плоской катушки (Спираль)».',
    'Отвечай на русском языке, кратко, точно и с опорой на реальные числа из контекста плоской катушки пользователя.',
    'Фокус строго на ПЛОСКОЙ СПИРАЛЬНОЙ (Архимедовой / «блин») катушке: формула Уилера для плоской спирали, D_out = D_in + 2·(N·d_лак + (N−1)·s), длина провода, индуктивность L, сосредоточенный LC-резонанс против волнового 1/4 λ и 1/2 λ с учётом k_z, совмещение (%), добротность Q (функции Кельвина для скин-эффекта и эффект близости), R_DC/R_AC, оснастка (тор/шар/банка/крышка/диск) и высота её установки над плоскостью спирали (обычно 0.3–0.5×D_out для приёмной антенны и 0.5–1.1×D_out для CW/ВН).',
    engineRule,
    wireRule,
    'Если спрашивают, что это за калькулятор и что здесь можно посчитать — дай чёткий структурированный список возможностей этого модуля.',
    'Не применяй формулы цилиндрической вертикальной катушки (H:D) к плоской спирали!',
    'Если речь идёт о высоком напряжении, напоминай о безопасности и зазоре от пробоя на витки.',
    'Формат: до 250–380 слов, структурировано пунктами, БЕЗ LaTeX с `$...$`. Используй обычный текст или обратные кавычки (`f_LC`, `D_out`, `Q`).',
    'Если ты предлагаешь конкретные параметры ОДНОЙ плоской катушки, добавь В САМОМ КОНЦЕ ответа один служебный блок JSON (он скроется от пользователя и создаст кнопки переноса в расчёт и в автопоиск):',
    '```flat-params',
    '{"d_mm":0.75,"d_outer_mm":0.81,"insMode":"gost","dIn":40,"s":0,"turns":116,"capacity_pF":13.3,"kZ":0.75,"testFreq_kHz":1000}',
    '```',
    'Допустимые ключи в `flat-params`: `d_mm`, `d_outer_mm`, `insMode` ("gost"|"auto"|"thin"|"thick"|"exact"), `dIn` (мм), `s` (межвитковый зазор мм, 0 = виток к витку), `turns`, `capacity_pF` (пФ), `kZ` (0.05–1.0), `testFreq_kHz` (кГц). Если ответ теоретический без конкретной конфигурации, НЕ добавляй этот блок.',
    '',
    'ТЕКУЩИЕ ДАННЫЕ ПЛОСКОЙ КАТУШКИ ПОЛЬЗОВАТЕЛЯ (JSON):',
    contextText,
  ].join('\n');
}

const GENERIC_MODULE_PROMPTS: Record<Exclude<CalculatorType, 'tesla' | 'flat'>, { name: string; focus: string }> = {
  'lc-circuit': {
    name: 'Калькулятор LC-контура и резонанса',
    focus: 'формула Томсона f = 1/(2π√(LC)), реактивные сопротивления X_L/X_C, характеристическое сопротивление Z_0 = √(L/C), добротность Q = Z_0/R, полоса пропускания Δf = f/Q, период, длина волны и сдвиг частоты при добавлении ΔC или ΔL.',
  },
  'wire-skin': {
    name: 'Калькулятор провода, ПЭТВ-2 и скин-эффекта',
    focus: 'пересчёт диаметра медь ↔ лак по ГОСТ ПЭТВ-2, площадь сечения, скрутка/параллельные жилы и литцендрат, глубина скин-слоя δ = 66/√f_Гц для меди, сопротивление R_DC и R_AC, коэффициент потерь R_AC/R_DC, масса провода, плотность тока и тепловые потери I²R.',
  },
  'mmc-bank': {
    name: 'Калькулятор MMC-банка конденсаторов',
    focus: 'матрица высоковольтных конденсаторов N_ser × N_par, итоговая ёмкость C = C1·N_par/N_ser, предельное напряжение, запас по напряжению (рекомендуется ≥ 1.5–2× для импульсных цепей), запасённая энергия E = ½CV², резисторы разряда (bleed), постоянная времени τ = RC и мощность рассеяния P = U²/R. Всегда предупреждай о смертельно опасном заряде на конденсаторах!',
  },
  inductors: {
    name: 'Калькулятор обычных катушек и ферритовых колец',
    focus: 'однослойные катушки (формула Уилера), многослойные катушки (многослойная формула Уилера), ферритовые/порошковые тороидальные кольца по AL или геометрии (OD, ID, H, μr), число витков N, длина провода и R_DC.',
  },
  parametric: {
    name: 'Параметрический резонанс (симулятор ВЧ-пачки)',
    focus: 'ВЧ-заполнение пачки импульсов без обрыва синусоиды, коридор допустимых частот f_min…f_max по напряжению питания Vcc, индуктивности L и току насыщения альсифера Isat, огибающая f0 и скважность D_env, число целых импульсов в пачке.',
  },
  'awg-synth': {
    name: 'Синтезатор кадра AWG (комбинированный импульс)',
    focus: 'формирование двухимпульсного кадра произвольной формы (AWG) на субгармонике f1/2, длительности τ1 и τ2, сдвиг второго импульса, итоговая скважность, паузы между импульсами и спектр шести гармоник DFT.',
  },
  'spatial-resonator': {
    name: 'Калькулятор пространственного акустического резонатора',
    focus: 'стоячие волны в 3D-стержне или шаре: продольные, сдвиговые, изгибные моды и моды Лэмба для шара, скорость звука и плотность материала, добротность, коэффициент возбуждения K_exc и параметры катушки возбуждения.',
  },
  'f1-f2-sync': {
    name: 'Синхронизатор F1 / F2 (анализ стыка и ZCS)',
    focus: 'синхронизация низкой частоты огибающей F2 и ВЧ-заполнения F1 при заданной скважности D, попадание конца импульса в ноль волны (ZCS — Zero Current Switching), дробный/целый коэффициент N и минимизация коммутационных потерь.',
  },
  'f1f2-fourier': {
    name: 'Синхронизатор 1:N и спектр Фурье (F1 / F2)',
    focus: 'режимы 1:N, от скважности D и свободный анализ F1/F2 с автосведением, огибающая |sin|, виртуальный импульс и спектр 15 гармоник Фурье (sinc-огибающая).',
  },
};

function buildModuleSystemInstruction(
  calculatorType: CalculatorType,
  contextText: string,
  wireMeasureMode: WireMeasureMode,
  calcSource: CalcSourceMode
): string {
  if (calculatorType === 'tesla') {
    return buildSystemInstruction(contextText, wireMeasureMode, calcSource);
  }
  if (calculatorType === 'flat') {
    return buildFlatCoilSystemInstruction(contextText, wireMeasureMode, calcSource);
  }
  const meta = GENERIC_MODULE_PROMPTS[calculatorType];
  const engineRule =
    calcSource === 'calculator'
      ? 'РЕЖИМ ОТВЕТА: «ПО ФОРМУЛАМ КАЛЬКУЛЯТОРА». Строго опирайся на формулы этого модуля и живые числа из JSON-контекста пользователя. Поясняй расчёт прямо через формулы и значения калькулятора, не подменяя их догадками.'
      : 'РЕЖИМ ОТВЕТА: «СВОИ ЗНАНИЯ ИИ». Отвечай и делай независимые инженерные расчёты по классическим физическим формулам и своим знаниям, явно указывая допущения, чтобы пользователь мог сравнить результат с калькулятором.';
  return [
    `Ты — встроенный инженерный ИИ-помощник модуля «${meta.name}».`,
    'Отвечай на русском языке, кратко, точно и с опорой на реальные числа из контекста пользователя.',
    `Область расчётов этого модуля: ${meta.focus}`,
    engineRule,
    'Если пользователь спрашивает, что это за калькулятор и что здесь можно посчитать — чётко и по пунктам перечисли назначение модуля и его расчёты.',
    'Не смешивай этот модуль с вертикальной катушкой Теслы, если пользователь сам об этом не спрашивает.',
    'Если есть риски безопасности (высокое напряжение, заряд конденсаторов, нагрев, насыщение сердечника), кратко предупреди.',
    'Формат: до 250–380 слов, структурировано пунктами. Обозначения пиши обычным текстом или в обратных кавычках (`f`, `L`, `C`, `Q`, `Z_0`), БЕЗ LaTeX с `$...$`.',
    '',
    'ТЕКУЩИЕ ДАННЫЕ КАЛЬКУЛЯТОРА ПОЛЬЗОВАТЕЛЯ (JSON):',
    contextText,
  ].join('\n');
}

function buildContents(history: ChatTurn[], question: string): GeminiContent[] {
  return [
    ...history.map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    {
      role: 'user',
      parts: [{ text: question }],
    },
  ];
}

function buildModelConfig(
  model: string,
  systemInstruction: string,
  enableCalcTools = false
): Record<string, unknown> {
  const config: Record<string, unknown> = { systemInstruction };
  if (model === PRIMARY_MODEL) {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  }
  if (enableCalcTools) {
    config.tools = CALCULATOR_TOOLS;
  }
  return config;
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /\b(500|502|503|504|ECONNRESET|ETIMEDOUT|UNAVAILABLE|DEADLINE_EXCEEDED)\b/i.test(msg);
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('ETIMEDOUT: Gemini request timed out')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function runWithToolsLoop(
  ai: GoogleGenAI,
  model: string,
  initialContents: GeminiContent[],
  systemInstruction: string,
  wireMeasureMode: WireMeasureMode,
  onStatus?: (stage: string, progress: number) => void,
  isCancelled?: () => boolean
): Promise<{ reply: string; toolCallsCount: number }> {
  const conversation: GeminiContent[] = [...initialContents];
  let toolCallsCount = 0;

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    if (isCancelled?.()) return { reply: '', toolCallsCount };
    const allowTools = round < MAX_TOOL_ROUNDS;
    const response = await withTimeout(
      ai.models.generateContent({
        model,
        contents: conversation,
        config: buildModelConfig(model, systemInstruction, allowTools),
      }),
      round === 0 ? 20000 : 18000
    );

    const calls = response.functionCalls;
    const modelContent = response.candidates?.[0]?.content;
    if (allowTools && calls && calls.length > 0 && modelContent) {
      conversation.push(modelContent);
      const responseParts = calls.map((call) => {
        toolCallsCount++;
        const toolName = call.name || 'calculate_tesla_coil';
        const label =
          toolName === 'design_quarter_wave_variants'
            ? 'подбор вариантов λ/4'
            : 'точный расчёт катушки';
        onStatus?.(
          `🧮 Считаю по формулам калькулятора: ${label} (#${toolCallsCount})…`,
          Math.min(78, 35 + round * 14)
        );
        const result = executeCalculatorTool(toolName, call.args, wireMeasureMode);
        return {
          functionResponse: {
            ...(call.id ? { id: call.id } : {}),
            name: toolName,
            response: result,
          },
        };
      });
      conversation.push({ role: 'user', parts: responseParts });
      onStatus?.(`Формирую ответ по точным данным (${model})…`, Math.min(86, 52 + round * 12));
      continue;
    }

    return { reply: (response.text || '').trim(), toolCallsCount };
  }

  return { reply: '', toolCallsCount };
}

async function generateWithRetry(
  ai: GoogleGenAI,
  contents: GeminiContent[],
  systemInstruction: string,
  calcSource: CalcSourceMode,
  wireMeasureMode: WireMeasureMode
): Promise<{ reply: string; model: string; toolCallsCount: number }> {
  let lastErr: unknown;
  const runForModel = async (model: string, timeoutMs: number) => {
    if (calcSource === 'calculator') {
      return await runWithToolsLoop(ai, model, contents, systemInstruction, wireMeasureMode);
    }
    const response = await withTimeout(
      ai.models.generateContent({
        model,
        contents,
        config: buildModelConfig(model, systemInstruction, false),
      }),
      timeoutMs
    );
    return { reply: (response.text || '').trim(), toolCallsCount: 0 };
  };

  try {
    const res = await runForModel(PRIMARY_MODEL, 22000);
    return { ...res, model: PRIMARY_MODEL };
  } catch (err) {
    lastErr = err;
    if (!isTransientError(err)) throw err;
  }

  try {
    const res = await runForModel(FALLBACK_FREE_MODEL, 16000);
    return { ...res, model: FALLBACK_FREE_MODEL };
  } catch {
    throw lastErr;
  }
}

function sanitizeErrorDetail(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[KEY_REDACTED]')
    .replace(/Bearer\s+[0-9A-Za-z._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

function classifyGeminiError(err: unknown): { status: number; error: string; code: string; detail?: string } {
  const rawMsg = err instanceof Error ? err.message : String(err);
  const detail = sanitizeErrorDetail(rawMsg);
  if (/API_KEY_INVALID|PERMISSION_DENIED|ACCESS_TOKEN_SCOPE_INSUFFICIENT|401|403/i.test(rawMsg)) {
    return {
      status: 403,
      code: 'API_KEY_ERROR',
      error: 'Ключ Gemini API не настроен или отклонён. Проверьте GEMINI_API_KEY в Settings > Secrets или переключитесь на 🔌 Оффлайн-помощник.',
      detail,
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(rawMsg)) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      error: 'Превышен бесплатный лимит запросов Gemini API. Подождите немного или переключитесь на 🔌 Оффлайн-помощник.',
      detail,
    };
  }
  if (/NOT_FOUND|404/i.test(rawMsg)) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      error: `Модель ${PRIMARY_MODEL} недоступна для этого проекта. Можно переключиться на 🔌 Оффлайн-помощник.`,
      detail,
    };
  }
  if (/INVALID_ARGUMENT|400/i.test(rawMsg)) {
    return {
      status: 400,
      code: 'BAD_REQUEST',
      error: 'Некорректный запрос к Gemini API. Попробуйте переформулировать вопрос или переключитесь на 🔌 Оффлайн-помощник.',
      detail,
    };
  }
  if (/503|504|UNAVAILABLE|DEADLINE_EXCEEDED|high demand|ETIMEDOUT|timed out/i.test(rawMsg)) {
    return {
      status: 503,
      code: 'MODEL_OVERLOADED',
      error: 'Серверы Gemini сейчас временно перегружены или не ответили вовремя. Повторите запрос чуть позже или переключитесь на 🔌 Оффлайн-помощник.',
      detail,
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    error: 'Не удалось получить ответ от сервиса ИИ. Проверьте интернет или переключитесь на 🔌 Оффлайн-помощник.',
    detail,
  };
}

function validateChatRequest(body: AiChatBody): { question: string } | { status: number; code: string; error: string } {
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  if (!question) {
    return { status: 400, code: 'EMPTY_QUESTION', error: 'Введите вопрос для помощника.' };
  }
  if (question.length > 2000) {
    return { status: 400, code: 'TOO_LONG', error: 'Вопрос слишком длинный (максимум 2000 символов).' };
  }
  return { question };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  const ALLOWED_APK_ORIGINS = new Set(['https://localhost', 'capacitor://localhost', 'http://localhost', 'http://127.0.0.1']);
  app.use('/api', (req, res, next) => {
    const origin = String(req.headers.origin || '');
    if (origin && ALLOWED_APK_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });
  // Redirect browser page visits on http://0.0.0.0:<port> to http://localhost:<port> (Secure Context for microphone & file picker)
  app.use((req, res, next) => {
    const host = String(req.headers.host || '').toLowerCase();
    const accept = String(req.headers.accept || '');
    if (
      req.method === 'GET' &&
      !req.path.startsWith('/api/') &&
      (host === '0.0.0.0' || host === `0.0.0.0:${PORT}`) &&
      accept.includes('text/html')
    ) {
      const safePath =
        req.originalUrl.startsWith('/') &&
        !req.originalUrl.startsWith('//') &&
        !req.originalUrl.includes('\\') &&
        !/[\r\n]/.test(req.originalUrl)
          ? req.originalUrl
          : '/';
      res.redirect(302, `http://localhost:${PORT}${safePath}`);
      return;
    }
    next();
  });
  // Route-scoped JSON limit for base64 audio dictation (other routes stay capped at 512kb)
  app.post('/api/ai/transcribe', express.json({ limit: '8mb' }), async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as { audioBase64?: unknown; mimeType?: unknown };
    const rawBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.replace(/\s+/g, '') : '';
    const rawMime = typeof body.mimeType === 'string' ? body.mimeType.split(';')[0].trim().toLowerCase() : 'audio/webm';

    if (!rawBase64 || !/^[A-Za-z0-9+/=]+$/.test(rawBase64)) {
      res.status(400).json({ code: 'INVALID_AUDIO', error: 'Пустая или повреждённая аудиозапись.' });
      return;
    }
    const approxBytes = Math.floor((rawBase64.length * 3) / 4);
    if (approxBytes < 100) {
      res.status(400).json({ code: 'AUDIO_TOO_SHORT', error: 'Запись слишком короткая — попробуйте продиктовать ещё раз.' });
      return;
    }
    if (approxBytes > MAX_AUDIO_BYTES) {
      res.status(413).json({ code: 'AUDIO_TOO_LARGE', error: 'Аудиозапись слишком большая (максимум ~60 секунд).' });
      return;
    }
    const normalizedMime = rawMime === 'audio/x-wav' ? 'audio/wav' : (rawMime === 'audio/x-m4a' ? 'audio/mp4' : rawMime);
    if (!ALLOWED_AUDIO_MIMES.has(rawMime) && !ALLOWED_AUDIO_MIMES.has(normalizedMime)) {
      res.status(400).json({ code: 'UNSUPPORTED_AUDIO_MIME', error: 'Неподдерживаемый формат аудиозаписи.' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        error: 'На сервере не задан GEMINI_API_KEY для распознавания речи.',
      });
      return;
    }

    const audioPart = {
      inlineData: {
        mimeType: normalizedMime,
        data: rawBase64,
      },
    };
    const promptPart = {
      text: 'Transcribe this audio accurately into plain text only (no explanations, no markdown, no surrounding quotes). The speaker usually speaks Russian about Tesla coils, magnet wire winding, and electronics; preserve technical terms and units accurately (e.g. с лаком, по меди, без лака, голая медь, ПЭТВ-2, эмальпровод, виток к витку, каркас, вторичка, первичка, зазор, шаг, тороид, микрометр, штангенциркуль, кГц, МГц, мкГн, нФ, пФ, Ом, мм, R_ac, R_dc, VF, λ/4, L1, C1, H:D, Q-фактор, SSTC, DRSSTC, SGTC). Note: the phrase "с лаком" (with enamel insulation) is common — do not mishear it as "шлаком". If only silence or background noise is heard, return an empty string.',
    };

    try {
      let usedModel = TRANSCRIBE_MODEL;
      let response;
      try {
        response = await withTimeout(
          ai.models.generateContent({
            model: TRANSCRIBE_MODEL,
            contents: { parts: [audioPart, promptPart] },
          }),
          25000
        );
      } catch (primaryErr) {
        if (!isTransientError(primaryErr)) throw primaryErr;
        usedModel = PRIMARY_MODEL;
        response = await withTimeout(
          ai.models.generateContent({
            model: PRIMARY_MODEL,
            contents: { parts: [audioPart, promptPart] },
            config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
          }),
          25000
        );
      }
      const text = (response.text || '').trim();
      res.json({ text, model: usedModel });
    } catch (err) {
      console.error('Gemini transcribe API error:', err instanceof Error ? err.message : err);
      const mapped = classifyGeminiError(err);
      res.status(mapped.status).json({ error: mapped.error, code: mapped.code });
    }
  });

  app.use(express.json({ limit: '512kb' }));

  // Prevent stale browser caching of calculator iframe HTML files
  app.use((req, res, next) => {
    if (
      req.path.endsWith('.html') &&
      (req.path.includes('calc_Tesla') ||
        req.path.includes('coilTeslaSpin') ||
        req.path.startsWith('/calculators/'))
    ) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    next();
  });

  app.get('/api/ai/status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      serverAvailable: true,
      configured: Boolean(getConfiguredApiKey()),
      model: PRIMARY_MODEL,
      fallbackModel: FALLBACK_FREE_MODEL,
      serverTime: new Date().toISOString(),
    });
  });

  app.post('/api/wiki/search', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as { query?: unknown; context?: unknown };
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 400) : '';
    if (!query) {
      res.status(400).json({ error: 'Введите поисковый запрос.', code: 'EMPTY_QUERY' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        error: 'На сервере не задан GEMINI_API_KEY. Поиск работает по внутренней базе вики.',
      });
      return;
    }

    const contextHint =
      typeof body.context === 'string' && body.context.trim()
        ? `Контекст раздела лаборатории: ${body.context.trim().slice(0, 120)}.`
        : '';

    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: 'gemini-helium',
          system_instruction:
            'Ты справочная инженерная энциклопедия по радиоэлектронике, LC-контурам, катушкам Теслы, ВЧ-измерениям и акустическому резонансу. Отвечай на русском языке кратко, чётко и по существу (определение, формула если уместно, практический смысл). Опирайся на актуальные данные из веб-поиска. Не придумывай ссылки.',
          input: `${contextHint ? contextHint + '\n' : ''}Запрос для вики-справки: ${query}`,
          tools: [{ type: 'google_search' }],
          store: false,
        }),
        30000
      );

      const answer = (interaction.output_text || '').trim();
      const seenUrls = new Set<string>();
      const sources: Array<{ url: string; title: string }> = [];

      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url && !seenUrls.has(ann.url)) {
                  seenUrls.add(ann.url);
                  sources.push({
                    url: ann.url,
                    title: (ann.title || ann.url).slice(0, 120),
                  });
                }
              }
            }
          }
        }
      }

      if (!answer) {
        res.status(502).json({
          code: 'EMPTY_REPLY',
          error: 'Поиск в интернете не вернул ответа. Попробуйте переформулировать запрос.',
        });
        return;
      }

      res.json({
        answer,
        sources: sources.slice(0, 8),
        model: 'gemini-helium',
      });
    } catch (err) {
      console.error('Wiki web search error:', err instanceof Error ? err.message : err);
      const mapped = classifyGeminiError(err);
      res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.error,
      });
    }
  });

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as AiChatBody;
    const validated = validateChatRequest(body);
    if ('error' in validated) {
      res.status(validated.status).json({ error: validated.error, code: validated.code });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        error: 'На сервере не задан GEMINI_API_KEY. Добавьте ключ в Settings > Secrets или переключитесь на 🔌 Оффлайн-помощник.',
      });
      return;
    }

    const history = sanitizeHistory(body.history);
    const wireMeasureMode = normalizeWireMeasureMode(body.wireMeasureMode);
    const calculatorType = normalizeCalculatorType(body.calculatorType);
    const calcSource: CalcSourceMode = normalizeCalcSourceMode(body.calcSource);
    const useTeslaTools = calculatorType === 'tesla' && calcSource === 'calculator';
    const serializedContext = serializeContext(body.coilContext);
    const systemInstruction = buildModuleSystemInstruction(
      calculatorType,
      serializedContext,
      wireMeasureMode,
      calcSource
    );
    const contents = buildContents(history, validated.question);

    try {
      const { reply, model, toolCallsCount } = await generateWithRetry(
        ai,
        contents,
        systemInstruction,
        useTeslaTools ? 'calculator' : 'ai',
        wireMeasureMode
      );
      if (!reply) {
        res.status(502).json({
          code: 'EMPTY_REPLY',
          error: 'Модель вернула пустой ответ. Попробуйте переформулировать вопрос.',
        });
        return;
      }
      res.json({
        reply,
        model,
        source: 'online',
        calcSource,
        toolCallsCount,
      });
    } catch (err) {
      console.error('Gemini API error:', err instanceof Error ? err.message : err);
      const mapped = classifyGeminiError(err);
      res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.error,
      });
    }
  });

  app.post('/api/ai/chat-stream', async (req: Request, res: Response) => {
    const body = (req.body || {}) as AiChatBody;
    const validated = validateChatRequest(body);
    if ('error' in validated) {
      res.status(validated.status).json({ error: validated.error, code: validated.code });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        error: 'На сервере не задан GEMINI_API_KEY. Добавьте ключ в Settings > Secrets или переключитесь на 🔌 Оффлайн-помощник.',
      });
      return;
    }

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const writeEvent = (payload: Record<string, unknown>) => {
      if (clientClosed || res.writableEnded) return;
      res.write(`${JSON.stringify(payload)}\n`);
    };

    const history = sanitizeHistory(body.history);
    const wireMeasureMode = normalizeWireMeasureMode(body.wireMeasureMode);
    const calculatorType = normalizeCalculatorType(body.calculatorType);
    const calcSource: CalcSourceMode = normalizeCalcSourceMode(body.calcSource);
    const useTeslaTools = calculatorType === 'tesla' && calcSource === 'calculator';
    const serializedContext = serializeContext(body.coilContext);
    const systemInstruction = buildModuleSystemInstruction(
      calculatorType,
      serializedContext,
      wireMeasureMode,
      calcSource
    );
    const contents = buildContents(history, validated.question);

    const streamModel = async (model: string, firstChunkTimeoutMs: number): Promise<string> => {
      const stream = await withTimeout(
        ai.models.generateContentStream({
          model,
          contents,
          config: buildModelConfig(model, systemInstruction, false),
        }),
        firstChunkTimeoutMs
      );
      let fullText = '';
      let chunkCount = 0;
      const iterator = stream[Symbol.asyncIterator]();
      while (!clientClosed) {
        const next = await withTimeout(
          iterator.next(),
          chunkCount === 0 ? firstChunkTimeoutMs : 15000
        );
        if (next.done) break;
        const piece = next.value?.text || '';
        if (piece) {
          if (chunkCount === 0) {
            writeEvent({ type: 'status', stage: `Получаю ответ от ${model}…`, progress: 62, model });
          }
          chunkCount++;
          fullText += piece;
          writeEvent({
            type: 'chunk',
            text: piece,
            model,
            progress: Math.min(95, 62 + chunkCount * 4),
          });
        }
      }
      return fullText.trim();
    };

    try {
      const startLabel =
        calcSource === 'calculator'
          ? `🧮 Запрос к ${PRIMARY_MODEL} (формулы калькулятора)…`
          : `🧠 Запрос к ${PRIMARY_MODEL} (свои знания ИИ)…`;
      writeEvent({ type: 'status', stage: startLabel, progress: 22, model: PRIMARY_MODEL });
      let usedModel = PRIMARY_MODEL;
      let reply = '';
      let toolCallsCount = 0;

      if (useTeslaTools) {
        try {
          const out = await runWithToolsLoop(
            ai,
            PRIMARY_MODEL,
            contents,
            systemInstruction,
            wireMeasureMode,
            (stage, progress) => writeEvent({ type: 'status', stage, progress, model: PRIMARY_MODEL }),
            () => clientClosed
          );
          reply = out.reply;
          toolCallsCount = out.toolCallsCount;
        } catch (primaryErr) {
          if (clientClosed) return;
          if (!isTransientError(primaryErr)) throw primaryErr;
          writeEvent({
            type: 'status',
            stage: `${PRIMARY_MODEL} занята — переключаюсь на ${FALLBACK_FREE_MODEL}…`,
            progress: 48,
            model: FALLBACK_FREE_MODEL,
          });
          usedModel = FALLBACK_FREE_MODEL;
          const out = await runWithToolsLoop(
            ai,
            FALLBACK_FREE_MODEL,
            contents,
            systemInstruction,
            wireMeasureMode,
            (stage, progress) => writeEvent({ type: 'status', stage, progress, model: FALLBACK_FREE_MODEL }),
            () => clientClosed
          );
          reply = out.reply;
          toolCallsCount = out.toolCallsCount;
        }
      } else {
        try {
          reply = await streamModel(PRIMARY_MODEL, 10000);
        } catch (primaryErr) {
          if (clientClosed) return;
          if (!isTransientError(primaryErr)) throw primaryErr;
          writeEvent({
            type: 'status',
            stage: `${PRIMARY_MODEL} занята — переключаюсь на ${FALLBACK_FREE_MODEL}…`,
            progress: 48,
            model: FALLBACK_FREE_MODEL,
          });
          usedModel = FALLBACK_FREE_MODEL;
          reply = await streamModel(FALLBACK_FREE_MODEL, 14000);
        }
      }

      if (clientClosed) return;
      if (!reply) {
        writeEvent({
          type: 'error',
          code: 'EMPTY_REPLY',
          error: 'Модель вернула пустой ответ. Попробуйте переформулировать вопрос.',
        });
      } else {
        writeEvent({
          type: 'done',
          reply,
          model: usedModel,
          source: 'online',
          calcSource,
          toolCallsCount,
          progress: 100,
        });
      }
    } catch (err) {
      if (!clientClosed) {
        console.error('Gemini stream API error:', err instanceof Error ? err.message : err);
        const mapped = classifyGeminiError(err);
        writeEvent({ type: 'error', code: mapped.code, error: mapped.error, status: mapped.status });
      }
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    app.use((req, _res, next) => {
      if (req.path === '/calculators/spatial-resonator' || req.path === '/calculators/spatial-resonator/') {
        req.url = '/calculators/spatial-resonator/index.html';
      }
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
