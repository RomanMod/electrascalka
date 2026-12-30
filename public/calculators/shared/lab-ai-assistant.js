(() => {
  'use strict';

  const scriptEl = document.currentScript;
  const calcId = (scriptEl && scriptEl.getAttribute('data-calc')) || '';
  if (!calcId) return;
  if (window.__labAiMountedFor === calcId) return;
  window.__labAiMountedFor = calcId;

  const STORAGE_ENABLED = `lab_ai_enabled_${calcId}`;
  const STORAGE_MODE = `lab_ai_mode_${calcId}`;
  const STORAGE_CHAT = `lab_ai_chat_${calcId}`;
  const STORAGE_QHIST = `lab_ai_qhist_${calcId}`;
  const STORAGE_SOURCE = `lab_ai_source_${calcId}`;

  const isAboutQuestion = (q) =>
    /(что это за калькулятор|что за калькулятор|что ты умее|что можно посчит|что здесь можно|зачем этот|для чего этот|опиши.*(калькулятор|модул)|возможности|помощник умеет|справка|что тут считать)/i.test(String(q || ''));

  const el = (id) => document.getElementById(id);
  const txt = (id) => {
    const node = el(id);
    return node ? (node.textContent || '').replace(/\s+/g, ' ').trim() : '';
  };
  const val = (id) => {
    const node = el(id);
    if (!node) return '';
    if (node.tagName === 'SELECT') {
      const opt = node.options && node.options[node.selectedIndex];
      return opt ? (opt.textContent || node.value).trim() : String(node.value || '').trim();
    }
    if (node.type === 'checkbox') return node.checked ? 'да' : 'нет';
    return String(node.value ?? '').trim();
  };
  const num = (v) => {
    const parsed = parseFloat(String(v || '').replace(',', '.').replace(/[^\d.eE+-]/g, ''));
    return Number.isFinite(parsed) ? parsed : null;
  };
  const isPressed = (id) => {
    const node = el(id);
    if (!node) return false;
    return node.classList.contains('active') || node.getAttribute('aria-pressed') === 'true' || node.getAttribute('aria-selected') === 'true';
  };
  const hasWarnText = (s) => Boolean(s && s.length > 2 && !/^(-|—|нет|ok|ок)$/i.test(s));

  function scrapeSpatialResonatorContext() {
    const inputs = {};
    document.querySelectorAll('input, select').forEach((node) => {
      if (node.closest('#labAiRoot')) return;
      if (node.type === 'hidden' || node.type === 'file') return;
      if (node.type === 'radio' && !node.checked) return;
      let label = '';
      if (node.id) {
        const lbl = document.querySelector(`label[for="${CSS.escape(node.id)}"]`);
        if (lbl) label = (lbl.textContent || '').trim();
      }
      if (!label) {
        const wrap = node.closest('label, .space-y-1, .flex, div');
        const maybeLabel = wrap ? wrap.querySelector('label, span') : null;
        if (maybeLabel && !maybeLabel.contains(node)) {
          label = (maybeLabel.textContent || '').trim();
        }
      }
      if (!label) label = node.getAttribute('aria-label') || node.name || node.id || '';
      label = label.replace(/\s+/g, ' ').trim().slice(0, 48);
      if (!label) return;
      const v = node.type === 'checkbox'
        ? (node.checked ? 'да' : 'нет')
        : (node.tagName === 'SELECT' && node.options[node.selectedIndex]
          ? (node.options[node.selectedIndex].textContent || node.value).trim()
          : String(node.value || '').trim());
      if (v) inputs[label] = v.slice(0, 40);
    });

    const metrics = [];
    document.querySelectorAll('h1, h2, h3, [class*="font-mono"], [class*="tabular-nums"]').forEach((node) => {
      if (node.closest('#labAiRoot') || metrics.length >= 24) return;
      const t = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (t && t.length >= 2 && t.length <= 64 && /\d/.test(t) && /Hz|Гц|мм|см|м\/с|%|Q|K_exc|кГц|МГц|г|кг/i.test(t)) {
        if (!metrics.includes(t)) metrics.push(t);
      }
    });

    return {
      module: 'Пространственный акустический резонатор',
      inputs: Object.fromEntries(Object.entries(inputs).slice(0, 18)),
      metrics: metrics.slice(0, 16),
    };
  }

  function analyzeGenericWarningList(lines, warnText) {
    if (hasWarnText(warnText)) {
      lines.push(`• Предупреждение калькулятора: ${warnText}`);
    }
  }

  const CALCULATOR_SPECS = {
    'lc-circuit': {
      title: 'LC-контур и резонанс',
      shortTitle: 'ИИ · LC-контур',
      about: 'Это **калькулятор параллельного/последовательного LC-контура** по формуле Томсона.\n• Считает **частоту f**, **индуктивность L** или **ёмкость C** (обратный расчёт).\n• Вычисляет реактивные сопротивления `X_L = X_C`, характеристическое `Z₀ = √(L/C)`, **добротность Q**, полосу пропускания `Δf = f/Q`, период и длину волны `λ`.\n• Показывает **сдвиг частоты**, если добавить паразитную ёмкость `ΔC` (щуп, кабель) или `ΔL`.',
      presets: [
        'Что это за калькулятор?',
        'Зачем уравнивать сопротивления L и C?',
        'Последовательный vs параллельный: что ещё уравнивать?',
        'Как померить резонанс (200 кГц / 2,4 МГц)?',
        'Разбери мой текущий LC-контур: добротность, полоса и Z₀',
        'Что изменится при добавлении ΔC или ΔL?',
        'Как повысить добротность Q контура?',
      ],
      collect() {
        const mode = isPressed('modeL') ? 'поиск L' : isPressed('modeC') ? 'поиск C' : 'поиск f';
        return {
          mode,
          L: `${val('valL')} ${val('unitL')}`.trim(),
          C: `${val('valC')} ${val('unitC')}`.trim(),
          f: `${val('valF')} ${val('unitF')}`.trim(),
          R_ohm: val('valR'),
          deltaC: val('deltaC'),
          deltaL: val('deltaL'),
          result: `${txt('heroLabel')} ${txt('heroVal')} ${txt('heroUnit')}`.trim(),
          X_LC: txt('outX'),
          Z0: txt('outZ0'),
          Q: txt('outQ'),
          bandwidth: txt('outBW'),
          period: txt('outT'),
          wavelength: txt('outLam'),
          shift: txt('shiftOut'),
          warning: txt('warnBox'),
        };
      },
      summary(c) {
        return `Режим: ${c.mode} | ${c.result || '—'} | Z₀=${c.Z0 || '—'}, Q=${c.Q || '—'}, Δf=${c.bandwidth || '—'}`;
      },
      offline(q, c) {
        const ql = q.toLowerCase();
        if (/помер|измер|замер|узнать.*уравн|понять.*уравн|как.*провер|провер.*резон|уже уравн|найти резон|поймать резон|как.*узнат|как.*понят|nanovna|нановна|осциллограф|генератор|\blcr\b/i.test(ql)) {
          const fLower = (c.f || '').toLowerCase();
          const fNum = num(c.f);
          const isMHz = /мгц|mhz/i.test(fLower)
            || (fNum !== null && /кгц|khz/i.test(fLower) && fNum >= 1000)
            || (fNum !== null && !/кгц|khz|мгц|mhz/i.test(fLower) && /гц|hz/i.test(fLower) && fNum >= 1e6);
          const lines = [
            '**Как понять, что `X_L = X_C` (уравнено), и чем померить:**',
            '• Калькулятор считает только по формулам. В реальности равенство `X_L = X_C` видят **по факту попадания в резонанс** на нужной частоте: в этой точке они уже уравнены.',
            '• **Признаки резонанса:** максимум напряжения (параллельный контур) или тока (последовательный), **сдвиг фазы 0°** между током и напряжением, минимум `|Z|` (последовательный) или максимум `|Z|` (параллельный).',
            '• **Генератор + осциллограф:** подайте синус через резистор 1–10 кОм или катушку связи (1–2 витка) и найдите пик/провал амплитуды.',
            '• **NanoVNA:** самый точный вариант — одновременно показывает `S₁₁`/`S₂₁`, точку фазы 0° и реальный импеданс прямо на рабочей частоте.',
            '• **LCR-метр:** годится только для предварительного подбора `L` и `C` на низкой частоте (1–100 кГц), паразитную ёмкость монтажа он не видит.',
            '• **На 200 кГц:** при ёмкости от сотен пФ до нФ обычный щуп **1:10** (≈10–15 пФ) влияет слабо; возможный уход можно проверить в поле **«ΔC»**.',
            '• **На 2,4 МГц:** щуп 10–15 пФ и даже рука заметно тянут резонанс **вниз**. Измеряйте бесконтактно через петлю связи (1–2 витка) или через конденсатор 1–3 пФ.',
          ];
          if (c.f || c.X_LC || c.C) {
            const bandHint = isMHz
              ? 'Это ВЧ-диапазон (МГц) — лучше измерять бесконтактно петлёй связи, чтобы щуп не расстроил контур.'
              : 'Для этого диапазона щуп 1:10 (≈10–15 пФ) обычно подходит — проверьте сдвиг в поле «ΔC».';
            lines.push(`• **Для вашего расчёта** (\`f=${c.f || '—'}\`, \`C=${c.C || '—'}\`, \`X_L=X_C=${c.X_LC || '—'}\`): ${bandHint}`);
          }
          analyzeGenericWarningList(lines, c.warning);
          return lines.join('\n');
        }
        if (/параллельн|последовательн|что.*ещ[её].*уравн|ещ[её].*выравн|согласован.*нагрузк|эквивалентн.*сопрот|r_экв|проводимост.*b|b_l|b_c|энерги.*(?:l|c)/i.test(ql)) {
          const parseOhm = (s) => {
            const raw = String(s || '').toLowerCase();
            const v = num(raw);
            if (v === null) return null;
            if (/мом|mω|mohm/i.test(raw)) return v * 1e6;
            if (/ком|kω|kohm/i.test(raw)) return v * 1e3;
            return v;
          };
          const z0Val = parseOhm(c.Z0);
          const qVal = num(c.Q);
          const rEq = (z0Val !== null && qVal !== null && z0Val > 0 && qVal > 0) ? (z0Val * qVal) : null;
          const fmtOhm = (v) => v >= 1e6 ? `${(v / 1e6).toFixed(2)} МОм` : v >= 1e3 ? `${(v / 1e3).toFixed(2)} кОм` : `${v.toFixed(1)} Ом`;
          const lines = [
            '**Что уравнивается при последовательном и параллельном резонансе:**',
            '• В обоих случаях автоматически уравнивается **энергия** магнитного и электрического полей: `L·I²/2 = C·U²/2` (перекачивается между `L` и `C` каждый полупериод).',
            '• **Последовательный контур:** ток общий, уравниваются **напряжения** `U_L = U_C` (в противофазе 180° — на клеммах остаётся только падение на потерях `R`).',
            '• **Параллельный контур:** напряжение общее, уравниваются **реактивные токи** `I_L = I_C` (или проводимости `B_L = B_C`, при низком `Q` частоты максимума и фазы 0° чуть расходятся). От источника берётся лишь малый ток потерь.',
            '• **Что согласовывать вручную (нагрузку и источник):** последовательный имеет **низкий** импеданс (`Z ≈ R_потерь`) — согласуйте с низкоомным источником/драйвером. Параллельный имеет **высокий** (`R_экв = L/(C·R) = Z₀·Q`) — низкоомную нагрузку подключайте через отвод или катушку связи, чтобы не «посадить» `Q`.',
            '• **Потери (`R` катушки и ESR конденсатора)** между собой уравнивать **не нужно** — оба должны быть как можно меньше.',
          ];
          if (rEq !== null || c.R_ohm || c.Z0) {
            const parts = [];
            if (c.R_ohm) parts.push(`последовательный Z ≈ ${c.R_ohm} Ом`);
            if (rEq !== null) parts.push(`параллельный R_экв ≈ ${fmtOhm(rEq)}`);
            else if (c.Z0) parts.push(`Z₀ = ${c.Z0}`);
            if (parts.length) lines.push(`• **Для вашего текущего расчёта:** \`${parts.join(' | ')}\`.`);
          }
          analyzeGenericWarningList(lines, c.warning);
          return lines.join('\n');
        }
        if (/уравн|выр[ао]вн|одинаков.*сопрот|равн.*(?:сопрот|x_l|x_c|xl|xc)|x_l\s*=|xl\s*=|зачем.*(?:x_l|x_c|xl|xc)|сопрот.*(?:l\s*и\s*c|c\s*и\s*l|конденсат.*индуктив|индуктив.*конденсат)/i.test(ql)) {
          const lines = [
            '**Зачем уравнивают сопротивления L и C (реактивные X_L = X_C):**',
            '• Уравнивают **реактивные сопротивления** `X_L = 2π·f·L` и `X_C = 1/(2π·f·C)` ровно для того, чтобы **попасть в резонанс** на нужной частоте `f = 1/(2π·√(L·C))`.',
            '• Индуктивность и конденсатор сдвигают фазу тока и напряжения в противоположные стороны. При `X_L = X_C` их реактивности взаимно гасят друг друга.',
            '• **В последовательном контуре** общее сопротивление падает до минимума (остаются только потери `R`), ток максимален, а напряжения на `L` и `C` усиливаются в `Q` раз.',
            '• **В параллельном контуре** сопротивление, наоборот, становится максимальным — контур лучше всего накапливает и удерживает энергию на резонансной частоте и «отсекает» лишние частоты.',
            '• **Выбор величины** `Z₀ = √(L/C)` задаёт характер контура: больше `L` и меньше `C` — выше `Z₀`, выше добротность `Q = Z₀/R` и острее резонанс; меньше `L` и больше `C` — проще согласовать с низкоомной нагрузкой и ниже напряжение на элементах.',
          ];
          if (c.X_LC || c.Z0 || c.Q) {
            lines.push(`• **Для вашего текущего расчёта:** \`f=${c.f || '—'}\`, \`X_L = X_C = ${c.X_LC || '—'}\`, \`Z₀ = ${c.Z0 || '—'}\`, \`Q = ${c.Q || '—'}\`.`);
          }
          analyzeGenericWarningList(lines, c.warning);
          return lines.join('\n');
        }
        const qVal = num(c.Q);
        const lines = [
          `**Автономный разбор LC-контура (${c.mode}):**`,
          `• Главный результат: \`${c.result || '—'}\` (L=${c.L || '—'}, C=${c.C || '—'}, f=${c.f || '—'}).`,
          `• Реактанс X_L=X_C: \`${c.X_LC || '—'}\` | Z₀: \`${c.Z0 || '—'}\` | Q: \`${c.Q || '—'}\` | полоса Δf: \`${c.bandwidth || '—'}\`.`,
          `• Период T: \`${c.period || '—'}\` | длина волны λ: \`${c.wavelength || '—'}\`.`,
        ];
        if (c.shift && !/^—|-$/.test(c.shift)) {
          lines.push(`• Сдвиг от ΔC/ΔL: \`${c.shift}\`.`);
        }
        if (qVal !== null) {
          if (qVal < 20) lines.push('• Оценка Q: **низкая** — большие потери R. Уменьшите сопротивление провода/соединений или увеличьте характеристическое сопротивление `Z₀ = √(L/C)` (больше L, меньше C).');
          else if (qVal < 120) lines.push('• Оценка Q: **рабочая** — для резонансных трансформаторов и фильтров обычно достаточно, но запас по потерям ещё есть.');
          else lines.push('• Оценка Q: **высокая** — узкая полоса пропускания, контур чувствителен к паразитной ёмкости монтажа и рук.');
        }
        if (/сдвиг|дельта|Δc|Δl|щуп|кабель/i.test(ql)) {
          lines.push('• По сдвигу частоты: паразитная ёмкость щупа/кабеля всегда тянет частоту **вниз** (`f ∝ 1/√(C+ΔC)`). Для точной настройки закладывайте ΔC в поле «ΔC» и проверяйте уход.');
        }
        if (/добротн|потер|греет|\bq\b/i.test(ql)) {
          lines.push('• Как поднять Q: снизить ESR конденсатора (плёнка MKP/CBB вместо керамики Y5V), увеличить сечение/посеребрить провод катушки, убрать ферромагнитные предметы из поля и сократить длину выводов.');
        }
        analyzeGenericWarningList(lines, c.warning);
        lines.push('• Правило Томсона: чтобы **уменьшить частоту в 2 раза**, нужно увеличить произведение `L·C` в **4 раза**.');
        return lines.join('\n');
      },
    },

    'wire-skin': {
      title: 'Провод, ПЭТВ-2 и скин-эффект',
      shortTitle: 'ИИ · Провод',
      about: 'Это **калькулятор эмалированного провода и скин-эффекта на ВЧ**.\n• Пересчитывает диаметр **медь ↔ лак по ГОСТ ПЭТВ-2** и число витков на см.\n• Считает **глубину скин-слоя δ**, сопротивления `R_DC` и `R_AC`, отношение потерь `R_AC/R_DC`.\n• Вычисляет площадь сечения, массу провода, тепловые потери `I²R` и подсказывает оптимальную жилу **литцендрата**.',
      presets: [
        'Что это за калькулятор?',
        'Подходит ли диаметр провода под мою частоту (скин-эффект)?',
        'Как снизить R_AC и нагрев провода?',
        'Нужен ли здесь литцендрат и сколько жил взять?',
      ],
      collect() {
        return {
          material: val('material'),
          measure: val('measure'),
          diam_mm: val('diam'),
          strands: val('strands'),
          length_m: val('lengthM'),
          freq_kHz: val('freqKHz'),
          current_A: val('currentA'),
          skinDepth: txt('outSkin'),
          pairDiam: txt('outPair'),
          area: txt('outArea'),
          turnsPerCm: txt('outTpc'),
          R_DC: txt('outRdc'),
          R_AC: txt('outRac'),
          ratio_Rac_Rdc: txt('outRatio'),
          weight: txt('outWeight'),
          loss: txt('outLoss'),
          litzHint: txt('outLitz'),
          warning: txt('warnBox'),
        };
      },
      summary(c) {
        return `${c.material || 'Cu'}, d=${c.diam_mm || '—'} мм ×${c.strands || 1}, f=${c.freq_kHz || '—'} кГц | δ=${c.skinDepth || '—'}, R_AC/R_DC=${c.ratio_Rac_Rdc || '—'}`;
      },
      offline(q, c) {
        const ql = q.toLowerCase();
        const ratio = num(c.ratio_Rac_Rdc);
        const lines = [
          `**Автономный разбор провода (${c.material || '—'}):**`,
          `• Входные: d = \`${c.diam_mm || '—'}\` мм (${c.measure || '—'}), жил = \`${c.strands || '1'}\`, длина = \`${c.length_m || '—'}\` м, f = \`${c.freq_kHz || '—'}\` кГц, I = \`${c.current_A || '—'}\` А.`,
          `• Скин-слой δ: \`${c.skinDepth || '—'}\` | пара медь/лак: \`${c.pairDiam || '—'}\` | сечение: \`${c.area || '—'}\`.`,
          `• Сопротивление: R_DC = \`${c.R_DC || '—'}\`, R_AC = \`${c.R_AC || '—'}\`, отношение R_AC/R_DC = \`${c.ratio_Rac_Rdc || '—'}\`.`,
          `• Потери: \`${c.loss || '—'}\` | масса: \`${c.weight || '—'}\`.`,
        ];
        if (ratio !== null) {
          if (ratio > 2.2) lines.push('• Скин-эффект **сильный**: ток течёт по тонкой внешней корке провода. Выгоднее перейти на более тонкие параллельные жилы / литцендрат или трубку.');
          else if (ratio > 1.35) lines.push('• Скин-эффект **умеренный**: потери на ВЧ уже заметны — сравните вариант с `×2–×4` тонкими жилами.');
          else lines.push('• Скин-эффект **слабый**: сечение используется хорошо, основной вклад даёт омическое R_DC.');
        }
        if (c.litzHint) lines.push(`• Подсказка по литцендрату: \`${c.litzHint}\`.`);
        if (/нагрев|ток|потер|литц/i.test(ql)) {
          lines.push('• Практика: для плотной намотки без обдува держите плотность тока **до 3–5 А/мм²** (на ВЧ — по эффективной площади скин-слоя). Литцендрат оправдан, когда диаметр одной жилы `d ≤ 2·δ`.');
        }
        analyzeGenericWarningList(lines, c.warning);
        return lines.join('\n');
      },
    },

    'mmc-bank': {
      title: 'MMC-банк конденсаторов',
      shortTitle: 'ИИ · MMC-банк',
      about: 'Это **калькулятор матрицы высоковольтных конденсаторов (MMC)**.\n• По числу звеньев `N_ser × N_par` считает итоговую ёмкость `C`, общее количество деталей и предельное напряжение.\n• Проверяет **запас по напряжению**, считает запасённую энергию `E = ½CV²`.\n• Рассчитывает **резисторы разряда (bleed)**, постоянную времени разряда `τ = RC` и мощность рассеяния.',
      presets: [
        'Что это за калькулятор?',
        'Безопасен ли запас по напряжению в моём MMC-банке?',
        'Проверь резисторы разряда (bleed) и время разряда τ',
        'Сколько энергии запасается в банке и что опасно?',
      ],
      collect() {
        return {
          capOne: val('capOne'),
          voltOne_V: val('voltOne'),
          N_ser: val('nSer'),
          N_par: val('nPar'),
          targetV_V: val('targetV'),
          bleed_MOhm: val('bleedM'),
          targetC: val('targetC'),
          outC: txt('outC'),
          totalCaps: txt('outTotal'),
          maxV: txt('outV'),
          margin: txt('outMargin'),
          energy: txt('outE'),
          tau: txt('outTau'),
          bleedPower: txt('outPb'),
          warning: txt('warnBox'),
        };
      },
      summary(c) {
        return `${c.N_ser}×${c.N_par} (${c.totalCaps || '—'} шт) | C=${c.outC || '—'}, U_max=${c.maxV || '—'}, запас=${c.margin || '—'}`;
      },
      offline(q, c) {
        const margin = num(c.margin);
        const energy = num(c.energy);
        const lines = [
          '**Автономный разбор MMC-банка:**',
          `• Матрица: \`${c.N_ser || '—'} посл. × ${c.N_par || '—'} паралл.\` (всего \`${c.totalCaps || '—'}\` шт), итоговая ёмкость C = \`${c.outC || '—'}\`.`,
          `• Напряжение: рабочее \`${c.targetV_V || '—'}\` В, предел банка \`${c.maxV || '—'}\`, запас \`${c.margin || '—'}\`.`,
          `• Энергия: \`${c.energy || '—'}\` | разряд τ: \`${c.tau || '—'}\` | мощность на bleed-резисторе: \`${c.bleedPower || '—'}\`.`,
        ];
        if (margin !== null) {
          if (margin < 1.35) lines.push('• **ВНИМАНИЕ: запас по напряжению слишком мал!** В импульсных ВЧ-схемах (SGTC/DRSSTC) рекомендуемый запас — минимум **1.5–2.0×** от пикового напряжения.');
          else if (margin < 1.8) lines.push('• Запас по напряжению на границе нормы: для спокойной работы без перенапряжений лучше ориентироваться на **≥ 2×**.');
          else lines.push('• Запас по напряжению хороший — матрица держит пики с комфортным резервом.');
        }
        if (energy !== null && energy > 1) {
          lines.push('• **Безопасность:** энергия больше 1 Дж опасна для жизни и электроники! Ставьте bleed-резистор **на каждый** конденсатор в цепочке (это и выравнивает напряжение, и гарантированно разряжает банк).');
        } else {
          lines.push('• **Безопасность:** всегда разряжайте конденсаторы перед прикосновением и не надейтесь только на один общий резистор — ставьте выравнивающие резисторы параллельно каждому звену.');
        }
        analyzeGenericWarningList(lines, c.warning);
        return lines.join('\n');
      },
    },

    inductors: {
      title: 'Обычные катушки и кольца',
      shortTitle: 'ИИ · Катушки',
      about: 'Это **калькулятор индуктивности катушек и ферритовых/порошковых колец**.\n• **Однослойная** катушка (формула Уилера) — прямой и обратный подбор витков под целевую L.\n• **Многослойная** катушка — расчёт по внутреннему диаметру, толщине и длине намотки.\n• **Тороидальное кольцо** — по `AL` или по размерам (`OD`, `ID`, `H`, `μr`), плюс длина провода и `R_DC`.',
      presets: [
        'Что это за калькулятор?',
        'Разбери мой текущий расчёт катушки или кольца',
        'Как избежать насыщения ферритового кольца?',
        'Как уменьшить паразитную ёмкость многослойной катушки?',
      ],
      collect() {
        const mode = isPressed('tabMulti') ? 'многослойная' : isPressed('tabToroid') ? 'тороид/кольцо' : 'однослойная';
        return {
          mode,
          single_D: val('sD'), single_Len: val('sLen'), single_N: val('sN'), single_TargetL: val('sTargetL'),
          multi_Din: val('mDin'), multi_Thick: val('mThick'), multi_Len: val('mLen'), multi_N: val('mN'),
          toroid_Mode: val('tMode'), toroid_AL: val('tAL'), toroid_OD: val('tOD'), toroid_ID: val('tID'), toroid_H: val('tH'), toroid_Mu: val('tMu'), toroid_N: val('tN'), toroid_TargetL: val('tTargetL'),
          wireD: val('wireD'),
          result: `${txt('heroLabel')} ${txt('heroVal')} ${txt('heroUnit')}`.trim(),
          turnsOut: txt('outN'),
          wireLen: txt('outLen'),
          R_DC: txt('outRdc'),
          extra: txt('outExtra'),
          mH: txt('outMh'),
          nH: txt('outNh'),
          warning: txt('warnBox'),
        };
      },
      summary(c) {
        return `Тип: ${c.mode} | ${c.result || '—'} | N=${c.turnsOut || '—'}, длина=${c.wireLen || '—'}`;
      },
      offline(q, c) {
        const lines = [
          `**Автономный разбор (${c.mode}):**`,
          `• Главный результат: \`${c.result || '—'}\` (в мГн: \`${c.mH || '—'}\`, в нГн: \`${c.nH || '—'}\`).`,
          `• Витков N: \`${c.turnsOut || '—'}\` | длина провода: \`${c.wireLen || '—'}\` | R_DC: \`${c.R_DC || '—'}\`.`,
        ];
        if (c.extra) lines.push(`• Дополнительно: \`${c.extra}\`.`);
        if (c.mode === 'однослойная') {
          lines.push('• Точность Уилера: формула даёт ~1–2% точности при `l/D ≥ 0.4`. Обязательно учитывайте, что реальный шаг зависит от толщины лака.');
        } else if (c.mode === 'многослойная') {
          lines.push('• Многослойная намотка: главная проблема — межвитковая ёмкость и нагрев внутренних слоёв. Помогают прокладки между слоями, секционирование или намотка «универсаль».');
        } else {
          lines.push('• Ферритовые/порошковые кольца: индуктивность пропорциональна `N²`. Проверьте, чтобы витки равномерно заполняли окно (без сильного перехлёста) и не вгоняли сердечник в насыщение по ампер-виткам `I·N`.');
        }
        analyzeGenericWarningList(lines, c.warning);
        return lines.join('\n');
      },
    },

    parametric: {
      title: 'Параметрический резонанс: ВЧ-пачка',
      shortTitle: 'ИИ · Параметрич.',
      about: 'Это **симулятор ВЧ-заполнения пачки импульсов** для параметрических схем и сердечников из альсифера.\n• Вычисляет допустимый **коридор частот `f_min…f_max`** по питанию `Vcc`, индуктивности `L` и току насыщения `I_sat`.\n• Показывает, укладывается ли целое число импульсов в пачку без обрыва волны.\n• Рисует живую **осциллограмму пачки** и предупреждает о риске насыщения.',
      presets: [
        'Что это за калькулятор?',
        'В норме ли моя частота заполнения f_fill?',
        'Почему возникает риск насыщения сердечника?',
        'Как расширить рабочий коридор f_min…f_max?',
      ],
      collect() {
        return {
          f_fill_kHz: val('f_fill') || txt('f_fill_val'),
          f0_kHz: val('f0') || txt('f0_val'),
          D_env: val('D_env') || txt('D_env_val'),
          N: val('N') || txt('N_val'),
          L_uH: val('L') || txt('L_val'),
          Vcc_V: val('Vcc') || txt('Vcc_val'),
          Isat_A: val('Isat') || txt('Isat_val'),
          status: txt('status'),
          details: txt('details'),
          pulses: txt('kpiPulses'),
          range: txt('kpiRange'),
          burst: txt('kpiBurst'),
          period: txt('kpiPeriod'),
        };
      },
      summary(c) {
        return `f_fill=${c.f_fill_kHz || '—'} кГц, f0=${c.f0_kHz || '—'} кГц | ${c.status || '—'} | коридор: ${c.range || '—'}`;
      },
      offline(q, c) {
        const lines = [
          '**Автономный разбор параметрического резонанса:**',
          `• Статус: **${c.status || '—'}**.`,
          `• Параметры: f_fill = \`${c.f_fill_kHz || '—'}\` кГц, f₀ = \`${c.f0_kHz || '—'}\` кГц, D_env = \`${c.D_env || '—'}\`, Vcc = \`${c.Vcc_V || '—'}\` В, L = \`${c.L_uH || '—'}\` мкГн, I_sat = \`${c.Isat_A || '—'}\` А.`,
          `• Коридор частот: \`${c.range || '—'}\` | импульсов в пачке: \`${c.pulses || '—'}\` | пачка: \`${c.burst || '—'}\` | период: \`${c.period || '—'}\`.`,
        ];
        if (c.details) lines.push(`• Пояснение симулятора: ${c.details}`);
        lines.push('• Как расширить коридор: увеличить `I_sat` сердечника (более крупный альсифер или зазор), снизить отношение `Vcc / L` (если упираетесь в насыщение сверху) или поднять `Vcc` (если не успеваете набрать ток на высокой частоте).');
        return lines.join('\n');
      },
    },

    'awg-synth': {
      title: 'Синтезатор кадра AWG',
      shortTitle: 'ИИ · AWG',
      about: 'Это **синтезатор комбинированного двухимпульсного кадра** для генераторов произвольной формы (AWG).\n• Формирует цикл на субгармонике `f₁/2` с двумя импульсами `τ₁`, `τ₂` и настраиваемым сдвигом.\n• Считает частоту и период кадра, паузу между импульсами, скважность и пиковую амплитуду.\n• Строит **осциллограмму одного цикла** и **спектр 6 гармоник DFT**.',
      presets: [
        'Что это за калькулятор?',
        'Разбери параметры моего двухимпульсного кадра',
        'Как скважность и сдвиг влияют на спектр DFT?',
        'Как настроить кадр под субгармонику f₁/2?',
      ],
      collect() {
        return {
          targetFreq: val('targetFreq'),
          frameFreq: txt('frame-freq'),
          framePeriod: txt('frame-period'),
          interval: txt('interval-val'),
          tau1: txt('tau1-val'),
          shift: txt('shift-val'),
          tau2: txt('tau2-val'),
          duty: txt('kpiDuty'),
          gap1: txt('kpiGap1'),
          peak: txt('kpiPeak'),
          targetAmp: txt('kpiTargetAmp'),
          note: txt('timeNote'),
          warning: txt('inputWarn'),
        };
      },
      summary(c) {
        return `f_target=${c.targetFreq || '—'} | кадр=${c.frameFreq || '—'}, D=${c.duty || '—'}, пик=${c.kpiPeak || c.peak || '—'}`;
      },
      offline(q, c) {
        const lines = [
          '**Автономный разбор кадра AWG:**',
          `• Целевая частота: \`${c.targetFreq || '—'}\` | частота кадра: \`${c.frameFreq || '—'}\` | период кадра: \`${c.framePeriod || '—'}\`.`,
          `• Импульсы: τ₁ = \`${c.tau1 || '—'}\`, пауза 1 = \`${c.gap1 || '—'}\`, сдвиг = \`${c.shift || '—'}\`, τ₂ = \`${c.tau2 || '—'}\`.`,
          `• Скважность: \`${c.duty || '—'}\` | пиковая амплитуда: \`${c.peak || '—'}\` | амплитуда цели: \`${c.targetAmp || '—'}\`.`,
        ];
        if (c.note) lines.push(`• Примечание: ${c.note}`);
        analyzeGenericWarningList(lines, c.warning);
        lines.push('• Практика AWG: следите, чтобы суммарная длина `τ₁ + пауза + τ₂` строго укладывалась в период кадра, иначе второй импульс обрежется. Меняя сдвиг на половину периода субгармоники, можно подавлять чётные или нечётные гармоники DFT.');
        return lines.join('\n');
      },
    },

    'spatial-resonator': {
      title: 'Пространственный акустический резонатор',
      shortTitle: 'ИИ · Резонатор',
      about: 'Это **3D-калькулятор пространственного акустического резонатора** (стержень или шар).\n• Считает частоты стоячих волн: **продольные, сдвиговые, изгибные** и **моды Лэмба** (для шара).\n• Учитывает материал (скорость звука, плотность, добротность) и оценивает **коэффициент возбуждения `K_exc`** катушки.\n• Показывает 3D-визуализацию, встроенную справку и экспорт отчёта в PDF.',
      presets: [
        'Что это за калькулятор?',
        'Разбери текущие моды и параметры резонатора',
        'В чём разница между продольной, сдвиговой и изгибной модами?',
        'Как увеличить коэффициент возбуждения K_exc?',
      ],
      collect: scrapeSpatialResonatorContext,
      summary(c) {
        const pairs = Object.entries(c.inputs || {}).slice(0, 4).map(([k, v]) => `${k}=${v}`).join(', ');
        return pairs || 'Акустический 3D-резонатор (активные параметры считываются со страницы)';
      },
      offline(q, c) {
        const ql = q.toLowerCase();
        const inPairs = Object.entries(c.inputs || {}).slice(0, 10).map(([k, v]) => `${k}: \`${v}\``);
        const lines = ['**Автономный разбор пространственного резонатора:**'];
        if (inPairs.length) lines.push(`• Входные параметры: ${inPairs.join(' · ')}.`);
        if (c.metrics && c.metrics.length) lines.push(`• Видимые расчётные величины: ${c.metrics.slice(0, 8).map((m) => `\`${m}\``).join(', ')}.`);
        if (/продоль|сдвиг|изгиб|лэмб|мод/i.test(ql)) {
          lines.push('• Моды: **продольная** — самая чистая и высокодобротная для стержней (`f ≈ c_L / (2L)`); **сдвиговая** (крутильная) ниже по частоте; **изгибная** сильно зависит от толщины/диаметра и подвеса; для **шара** работают моды Лэмба.');
        } else {
          lines.push('• Подвес и возбуждение: для минимальных потерь крепите стержень точно в **узле** нужной моды (для 1-й продольной — ровно посередине L/2). Катушку возбуждения располагайте ближе к пучности деформации/напряжения.');
        }
        lines.push('• Коэффициент `K_exc`: растёт при уменьшении зазора между катушкой и резонатором и при согласовании длины катушки с четвертью длины упругой волны.');
        return lines.join('\n');
      },
    },

    'f1-f2-sync': {
      title: 'Синхронизатор F1 / F2 (стык и ZCS)',
      shortTitle: 'ИИ · F1/F2',
      about: 'Это **калькулятор синхронизации низкой частоты F₂ и ВЧ-заполнения F₁** при заданной скважности `D`.\n• Подбирает F₂ или F₁ так, чтобы конец импульса попадал точно в **ноль волны (ZCS)** — без обрыва тока.\n• Показывает периоды `T₂`, `T₁`, длительность пачки `τ`, отношение `F₁/F₂` и число волн в пачке.\n• Рисует осциллограмму с возможностью **увеличения стыка (zoom)**.',
      presets: [
        'Что это за калькулятор?',
        'Попадает ли импульс в ноль волны (ZCS)?',
        'Разбери текущее соотношение F1 / F2 и скважность',
        'Как снизить потери на коммутации ключа?',
      ],
      collect() {
        const mode = isPressed('modeF1') ? 'подбор F1' : 'подбор F2';
        return {
          mode,
          F2: `${val('freqF2')} ${isPressed('unitF2_khz') ? 'кГц' : 'Гц'}`.trim(),
          F1: `${val('freqF1')} ${isPressed('unitF1_khz') ? 'кГц' : 'Гц'}`.trim(),
          duty: val('duty'),
          targetWaves: val('targetWaves'),
          T2: txt('kpiT2'),
          tau: txt('kpiTau'),
          T1: txt('kpiT1'),
          ratio: txt('kpiRatio'),
          conclusion: txt('conclusionBox'),
          results: txt('results').slice(0, 320),
        };
      },
      summary(c) {
        return `F2=${c.F2}, F1=${c.F1}, D=${c.duty}% | F1/F2=${c.ratio || '—'}`;
      },
      offline(q, c) {
        const lines = [
          `**Автономный разбор синхронизации F1/F2 (${c.mode}):**`,
          `• F₂ (огибающая) = \`${c.F2}\` (T₂ = \`${c.T2 || '—'}\`), F₁ (ВЧ) = \`${c.F1}\` (T₁ = \`${c.T1 || '—'}\`).`,
          `• Скважность D = \`${c.duty}%\` (длительность пачки τ = \`${c.tau || '—'}\`), отношение F₁/F₂ = \`${c.ratio || '—'}\`.`,
        ];
        if (c.conclusion) lines.push(`• Вывод калькулятора: ${c.conclusion}`);
        lines.push('• ZCS (переключение в нуле тока): для мягкого выключения ключа нужно, чтобы в длительность пачки `τ` укладывалось **целое число полупериодов или периодов** F₁. Тогда на спаде нет обрыва тока и резко падают нагрев и выбросы напряжения.');
        return lines.join('\n');
      },
    },

    'f1f2-fourier': {
      title: 'Синхронизатор 1:N и спектр Фурье',
      shortTitle: 'ИИ · 1:N+DFT',
      about: 'Это **объединённый анализатор F₁/F₂ и спектра Фурье**.\n• Три режима работы: **1:N** (кратная синхронизация), **от скважности D** и **свободный анализ** с автосведением.\n• Строит огибающую `|sin|`, виртуальный импульс и осциллограмму стыка.\n• Считает **спектр 15 гармоник Фурье** с огибающей `sinc` и показывает провалы гармоник.',
      presets: [
        'Что это за калькулятор?',
        'Разбери мой режим 1:N и статус синхронизации',
        'Как скважность D влияет на огибающую спектра sinc?',
        'Почему появляются побочные гармоники?',
      ],
      collect() {
        const mode = isPressed('mode1toN') ? '1:N' : isPressed('modeFree') ? 'Свободный' : 'от D';
        return {
          mode,
          F2: `${val('freqF2')} ${isPressed('unitF2_khz') ? 'кГц' : 'Гц'}`.trim(),
          F1: `${val('freqF1')} ${isPressed('unitF1_khz') ? 'кГц' : 'Гц'}`.trim(),
          duty: val('duty'),
          targetN: val('targetN'),
          status: txt('statusBox'),
          oscNote: txt('oscNote'),
          T2: txt('kpiT2'),
          tau: txt('kpiTau'),
          T1: txt('kpiT1'),
          ratio: txt('kpiRatio'),
          conclusion: txt('conclusionBox'),
        };
      },
      summary(c) {
        return `Режим: ${c.mode} | F2=${c.F2}, F1=${c.F1}, D=${c.duty}% | ${c.ratio || '—'}`;
      },
      offline(q, c) {
        const lines = [
          `**Автономный разбор 1:N и спектра Фурье (${c.mode}):**`,
          `• F₂ = \`${c.F2}\` (T₂ = \`${c.T2 || '—'}\`), F₁ = \`${c.F1}\` (T₁ = \`${c.T1 || '—'}\`), D = \`${c.duty}%\` (τ = \`${c.tau || '—'}\`), N = \`${c.targetN || '—'}\`.`,
          `• Отношение F₁/F₂: \`${c.ratio || '—'}\`.`,
        ];
        if (c.status) lines.push(`• Статус: ${c.status}`);
        if (c.oscNote) lines.push(`• Осциллограмма: ${c.oscNote}`);
        if (c.conclusion) lines.push(`• Вывод: ${c.conclusion}`);
        lines.push('• Спектр sinc: минимумы огибающей падают на гармоники, кратные `1/D`. При `D = 50%` пропадают чётные гармоники, при `D = 33.3%` — каждая третья; целое `1:N` делает спектр стабильным и чистым.');
        return lines.join('\n');
      },
    },
  };

  const spec = CALCULATOR_SPECS[calcId];
  if (!spec) return;

  // --- Persisted State ---
  const loadBool = (key, fallback) => {
    try {
      const v = localStorage.getItem(key);
      if (v === '0' || v === 'false') return false;
      if (v === '1' || v === 'true') return true;
    } catch {}
    return fallback;
  };
  const loadJson = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };
  const saveRaw = (key, value) => {
    try { localStorage.setItem(key, value); } catch {}
  };

  const isLocalFile = location.protocol === 'file:';
  let state = {
    enabled: loadBool(STORAGE_ENABLED, true),
    mode: (() => {
      try {
        const m = localStorage.getItem(STORAGE_MODE);
        if (m === 'online' || m === 'offline') return isLocalFile ? 'offline' : m;
      } catch {}
      return (isLocalFile || !navigator.onLine) ? 'offline' : 'online';
    })(),
    calcSource: (() => {
      try {
        const s = localStorage.getItem(STORAGE_SOURCE);
        if (s === 'calculator' || s === 'ai') return s;
      } catch {}
      return 'calculator';
    })(),
    open: false,
    history: Array.isArray(loadJson(STORAGE_CHAT, [])) ? loadJson(STORAGE_CHAT, []).slice(-24) : [],
    queryHistory: Array.isArray(loadJson(STORAGE_QHIST, [])) ? loadJson(STORAGE_QHIST, []).slice(0, 15) : [],
  };

  const persistState = () => {
    saveRaw(STORAGE_ENABLED, state.enabled ? '1' : '0');
    saveRaw(STORAGE_MODE, state.mode);
    saveRaw(STORAGE_SOURCE, state.calcSource);
    saveRaw(STORAGE_CHAT, JSON.stringify(state.history.slice(-24)));
    saveRaw(STORAGE_QHIST, JSON.stringify(state.queryHistory.slice(0, 15)));
  };

  // --- Bridge / Online Transport ---
  let bridgeReady = null;
  let hasNativeVoice = false;
  let serverConfigured = false;
  let bridgeAttached = false;
  let reqSeq = 0;
  const pending = new Map();
  let activeReq = null;

  const hasSameOriginParent = () => {
    try {
      if (window.parent === window || isLocalFile) return false;
      void window.parent.location.origin;
      return true;
    } catch {
      return false;
    }
  };

  const attachBridge = () => {
    if (bridgeAttached) return;
    bridgeAttached = true;
    window.addEventListener('message', (ev) => {
      if (ev.origin !== location.origin) return;
      const msg = ev.data;
      if (!msg || typeof msg !== 'object' || !msg.id) return;
      const entry = pending.get(msg.id);
      if (!entry) return;
      if (msg.type === 'TESLA_AI_BRIDGE_PONG') {
        clearTimeout(entry.timer);
        pending.delete(msg.id);
        hasNativeVoice = Boolean(msg.hasNativeVoice);
        entry.resolve(true);
      } else if (msg.type === 'TESLA_NATIVE_VOICE_RESULT') {
        clearTimeout(entry.timer);
        pending.delete(msg.id);
        entry.resolve({ text: msg.text || '', error: msg.error || '' });
      } else if (msg.type === 'TESLA_AI_FETCH_RESULT') {
        clearTimeout(entry.timer);
        pending.delete(msg.id);
        entry.resolve({ ok: Boolean(msg.ok), status: msg.status || 0, contentType: msg.contentType || '', text: msg.text || '' });
      } else if (msg.type === 'TESLA_AI_FETCH_ERROR') {
        clearTimeout(entry.timer);
        pending.delete(msg.id);
        const err = new Error(msg.message || 'Нет связи с сервером ИИ');
        if (msg.aborted) err.name = 'AbortError';
        entry.reject(err);
      } else if (msg.type === 'TESLA_AI_STREAM_LINE' && entry.onLine) {
        entry.onLine(msg.line || '');
      } else if (msg.type === 'TESLA_AI_STREAM_END') {
        clearTimeout(entry.timer);
        pending.delete(msg.id);
        entry.resolve({ ok: true });
      }
    });
  };

  const ensureBridge = async () => {
    if (!hasSameOriginParent()) return false;
    if (bridgeReady !== null) return bridgeReady;
    attachBridge();
    const id = `lai_ping_${Date.now()}_${++reqSeq}`;
    bridgeReady = await new Promise((resolve) => {
      const timer = setTimeout(() => { pending.delete(id); resolve(false); }, 1200);
      pending.set(id, { timer, resolve, reject: () => resolve(false) });
      window.parent.postMessage({ type: 'TESLA_AI_BRIDGE_PING', id }, location.origin);
    });
    return bridgeReady;
  };

  const stopActiveRequest = () => {
    if (!activeReq) return;
    const req = activeReq;
    activeReq = null;
    if (req.ctrl) {
      try { req.ctrl.abort(); } catch {}
    }
    if (req.id) {
      const entry = pending.get(req.id);
      if (entry) {
        clearTimeout(entry.timer);
        pending.delete(req.id);
      }
      try { window.parent.postMessage({ type: 'TESLA_AI_ABORT', id: req.id }, location.origin); } catch {}
    }
    syncSendingUi(false);
  };

  const fetchJsonStatus = async () => {
    if (isLocalFile) return { ok: false, offlineReason: 'Локальный файл (file://) — доступен офлайн-режим' };
    const useBridge = await ensureBridge();
    if (useBridge) {
      const id = `lai_stat_${Date.now()}_${++reqSeq}`;
      return await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { pending.delete(id); reject(new Error('timeout')); }, 5000);
        pending.set(id, { timer, resolve, reject });
        window.parent.postMessage({ type: 'TESLA_AI_FETCH', id, url: '/api/ai/status', method: 'GET', timeoutMs: 5000 }, location.origin);
      });
    }
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl && ctrl.abort(), 5000);
    try {
      const res = await fetch('/api/ai/status', { method: 'GET', cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
      return { ok: res.ok, status: res.status, text: await res.text() };
    } finally {
      clearTimeout(timer);
    }
  };

  // --- Theme detection ---
  const detectLightTheme = () => {
    const dt = (document.documentElement.getAttribute('data-theme') || '').toLowerCase();
    const bodyCls = document.body ? document.body.className : '';
    return dt === 'light' || /\blight-theme\b|\btheme-light\b/.test(bodyCls);
  };

  // --- Styles ---
  const style = document.createElement('style');
  style.id = 'labAiAssistantStyles';
  style.textContent = `
    #labAiRoot {
      --lai-bg: #0c1322;
      --lai-panel: #10192d;
      --lai-surface: #16223a;
      --lai-border: rgba(148, 163, 184, 0.22);
      --lai-text: #e2e8f0;
      --lai-muted: #94a3b8;
      --lai-accent: #38bdf8;
      --lai-accent-soft: rgba(56, 189, 248, 0.16);
      --lai-ok: #22c55e;
      --lai-warn: #f59e0b;
      --lai-err: #ef4444;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      color: var(--lai-text);
      line-height: 1.45;
    }
    #labAiRoot.is-light {
      --lai-bg: #ffffff;
      --lai-panel: #f8fafc;
      --lai-surface: #f1f5f9;
      --lai-border: rgba(15, 23, 42, 0.16);
      --lai-text: #0f172a;
      --lai-muted: #475569;
      --lai-accent: #0284c7;
      --lai-accent-soft: rgba(2, 132, 199, 0.12);
    }
    #labAiFab {
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 2147482900;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      min-height: 40px;
      padding: 8px 14px;
      border-radius: 999px;
      border: 1px solid var(--lai-border);
      background: var(--lai-panel);
      color: var(--lai-text);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.36);
      transition: transform 0.16s ease, border-color 0.16s ease, opacity 0.16s ease;
    }
    #labAiFab:hover { transform: translateY(-1px); border-color: var(--lai-accent); }
    #labAiFab:focus-visible { outline: 2px solid var(--lai-accent); outline-offset: 2px; }
    #labAiFab.is-off { opacity: 0.62; color: var(--lai-muted); }
    #labAiFabDot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--lai-ok);
      flex: none;
    }
    #labAiFab.is-offline #labAiFabDot { background: var(--lai-warn); }
    #labAiFab.is-off #labAiFabDot { background: var(--lai-err); }
    #labAiBackdrop {
      position: fixed;
      inset: 0;
      z-index: 2147482910;
      background: rgba(2, 6, 23, 0.48);
      display: none;
    }
    #labAiBackdrop.is-open { display: block; }
    #labAiDrawer {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      z-index: 2147482920;
      width: min(440px, 100vw);
      display: flex;
      flex-direction: column;
      background: var(--lai-bg);
      border-left: 1px solid var(--lai-border);
      box-shadow: -12px 0 36px rgba(0, 0, 0, 0.42);
      transform: translateX(102%);
      transition: transform 0.2s ease;
    }
    #labAiDrawer.is-open { transform: translateX(0); }
    @media (prefers-reduced-motion: reduce) {
      #labAiDrawer, #labAiFab { transition: none; }
    }
    .lai-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 12px 14px;
      border-bottom: 1px solid var(--lai-border);
      background: var(--lai-panel);
    }
    .lai-title-wrap { min-width: 0; }
    .lai-title {
      font-size: 14px;
      font-weight: 700;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .lai-sub {
      font-size: 11px;
      color: var(--lai-muted);
      margin-top: 1px;
    }
    .lai-icon-btn {
      min-width: 34px;
      min-height: 34px;
      border-radius: 8px;
      border: 1px solid var(--lai-border);
      background: transparent;
      color: var(--lai-text);
      font-size: 14px;
      cursor: pointer;
    }
    .lai-icon-btn:hover { border-color: var(--lai-accent); color: var(--lai-accent); }
    .lai-breaker {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 14px;
      background: var(--lai-surface);
      border-bottom: 1px solid var(--lai-border);
    }
    .lai-breaker-info { font-size: 11.5px; color: var(--lai-muted); line-height: 1.3; }
    .lai-breaker-info strong { color: var(--lai-text); display: block; font-size: 12px; }
    .lai-breaker-btn {
      flex: none;
      min-height: 36px;
      padding: 6px 12px;
      border-radius: 8px;
      border: 1px solid rgba(34, 197, 94, 0.5);
      background: rgba(34, 197, 94, 0.14);
      color: var(--lai-text);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }
    .lai-breaker-btn.is-off {
      border-color: rgba(239, 68, 68, 0.55);
      background: rgba(239, 68, 68, 0.14);
    }
    .lai-off-lock {
      flex: 1;
      display: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 28px 22px;
      gap: 12px;
    }
    .lai-off-lock.is-visible { display: flex; }
    .lai-off-lock h4 { margin: 0; font-size: 16px; color: var(--lai-err); }
    .lai-off-lock p { margin: 0; font-size: 13px; color: var(--lai-muted); max-width: 320px; }
    .lai-body {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .lai-body.is-hidden { display: none; }
    .lai-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 8px 10px;
      border-bottom: 1px solid var(--lai-border);
      flex-wrap: wrap;
    }
    .lai-seg {
      display: inline-flex;
      border: 1px solid var(--lai-border);
      border-radius: 8px;
      padding: 2px;
      background: var(--lai-panel);
      gap: 2px;
      flex-shrink: 0;
    }
    .lai-seg button {
      border: none;
      background: transparent;
      color: var(--lai-muted);
      font-size: 11px;
      font-weight: 600;
      padding: 5px 7px;
      border-radius: 6px;
      cursor: pointer;
      white-space: nowrap;
    }
    .lai-seg button.is-active {
      background: var(--lai-accent-soft);
      color: var(--lai-accent);
    }
    .lai-status {
      font-size: 11px;
      color: var(--lai-muted);
      padding: 5px 12px;
      background: var(--lai-panel);
      border-bottom: 1px solid var(--lai-border);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .lai-presets {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding: 8px 12px;
      border-bottom: 1px solid var(--lai-border);
    }
    .lai-chip {
      border: 1px solid var(--lai-border);
      background: var(--lai-panel);
      color: var(--lai-text);
      border-radius: 7px;
      padding: 5px 8px;
      font-size: 11.5px;
      cursor: pointer;
      text-align: left;
      line-height: 1.25;
    }
    .lai-chip:hover { border-color: var(--lai-accent); color: var(--lai-accent); }
    .lai-log {
      flex: 1;
      overflow-y: auto;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-height: 120px;
    }
    .lai-msg {
      padding: 9px 11px;
      border-radius: 10px;
      font-size: 13px;
      border: 1px solid var(--lai-border);
      background: var(--lai-panel);
      word-break: break-word;
    }
    .lai-msg.user {
      align-self: flex-end;
      max-width: 88%;
      background: var(--lai-accent-soft);
      border-color: rgba(56, 189, 248, 0.35);
    }
    .lai-msg.assistant { border-left: 4px solid #0ea5e9; }
    .lai-msg.assistant.src-offline { border-left-color: #22c55e; }
    .lai-msg.assistant.src-formula { border-left-color: #0ea5e9; }
    .lai-msg.assistant.src-ai { border-left-color: #f59e0b; }
    .lai-msg.system { color: var(--lai-muted); font-size: 12px; text-align: center; }
    .lai-msg.error { border-color: rgba(239, 68, 68, 0.45); background: rgba(239, 68, 68, 0.1); }
    .lai-msg-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 10.5px;
      color: var(--lai-muted);
      margin-bottom: 6px;
      gap: 8px;
    }
    .lai-src-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 5px;
      font-size: 10.5px;
      font-weight: 700;
      color: var(--lai-text);
      border: 1px solid rgba(34, 197, 94, 0.45);
      background: rgba(34, 197, 94, 0.14);
    }
    .lai-msg.assistant.src-formula .lai-src-badge {
      border-color: rgba(14, 165, 233, 0.5);
      background: rgba(14, 165, 233, 0.14);
    }
    .lai-msg.assistant.src-ai .lai-src-badge {
      border-color: rgba(245, 158, 11, 0.55);
      background: rgba(245, 158, 11, 0.15);
    }
    .lai-msg-head button {
      border: none;
      background: transparent;
      color: var(--lai-accent);
      font-size: 10.5px;
      cursor: pointer;
      padding: 0 2px;
    }
    .lai-msg code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.8px;
      background: rgba(148, 163, 184, 0.16);
      padding: 1px 4px;
      border-radius: 4px;
    }
    .lai-fallback-btn {
      margin-top: 8px;
      padding: 6px 10px;
      border-radius: 7px;
      border: 1px solid var(--lai-accent);
      background: var(--lai-accent-soft);
      color: var(--lai-accent);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .lai-composer {
      border-top: 1px solid var(--lai-border);
      background: var(--lai-panel);
      padding: 10px 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .lai-input-row { display: flex; gap: 6px; align-items: stretch; }
    .lai-textarea {
      flex: 1;
      min-width: 0;
      min-height: 44px;
      max-height: 110px;
      resize: vertical;
      border-radius: 8px;
      border: 1px solid var(--lai-border);
      background: var(--lai-bg);
      color: var(--lai-text);
      font: inherit;
      font-size: 13px;
      padding: 8px 10px;
    }
    .lai-textarea:focus { outline: none; border-color: var(--lai-accent); }
    .lai-mic-btn {
      flex: none;
      min-width: 42px;
      border-radius: 8px;
      border: 1px solid var(--lai-border);
      background: var(--lai-bg);
      color: var(--lai-text);
      font-size: 17px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0 8px;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .lai-mic-btn:hover { border-color: var(--lai-accent); }
    .lai-mic-btn:focus-visible { outline: 2px solid var(--lai-accent); outline-offset: 2px; }
    .lai-mic-btn.is-rec {
      border-color: rgba(239, 68, 68, 0.85);
      background: rgba(239, 68, 68, 0.18);
      color: var(--lai-err);
      animation: laiPulse 1.1s ease-in-out infinite;
    }
    .lai-mic-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    @keyframes laiPulse {
      0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.45); }
      50% { box-shadow: 0 0 0 5px rgba(239, 68, 68, 0); }
    }
    @media (prefers-reduced-motion: reduce) {
      .lai-mic-btn.is-rec { animation: none; }
    }
    .lai-send-btn {
      flex: none;
      min-width: 78px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: var(--lai-accent);
      color: #04121f;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      padding: 8px 10px;
    }
    .lai-send-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .lai-stop-btn {
      flex: none;
      min-width: 78px;
      border-radius: 8px;
      border: 1px solid rgba(239, 68, 68, 0.55);
      background: rgba(239, 68, 68, 0.16);
      color: var(--lai-err);
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      padding: 8px 10px;
      display: none;
    }
    .lai-qhist {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 92px;
      overflow-y: auto;
    }
    .lai-qhist-head {
      display: flex;
      justify-content: space-between;
      font-size: 10.5px;
      color: var(--lai-muted);
    }
    .lai-qhist-head button {
      border: none;
      background: transparent;
      color: var(--lai-muted);
      font-size: 10.5px;
      cursor: pointer;
      padding: 0;
    }
    .lai-qhist-item {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
    }
    .lai-qhist-text {
      flex: 1;
      text-align: left;
      border: 1px solid var(--lai-border);
      background: var(--lai-bg);
      color: var(--lai-text);
      border-radius: 6px;
      padding: 3px 7px;
      font-size: 11px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      cursor: pointer;
    }
    .lai-qhist-text:hover { border-color: var(--lai-accent); }
    .lai-qhist-mini {
      border: 1px solid var(--lai-border);
      background: transparent;
      color: var(--lai-muted);
      border-radius: 6px;
      padding: 3px 6px;
      font-size: 11px;
      cursor: pointer;
    }
    .lai-qhist-mini:hover { border-color: var(--lai-accent); color: var(--lai-text); }
    @media print { #labAiRoot { display: none !important; } }
  `;
  document.head.appendChild(style);

  // --- Safe inline markdown renderer (no innerHTML with untrusted data) ---
  const appendFormattedText = (container, rawText) => {
    const lines = String(rawText || '').split('\n');
    lines.forEach((line, lineIdx) => {
      if (lineIdx > 0) container.appendChild(document.createElement('br'));
      const re = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;
      let last = 0;
      let m;
      while ((m = re.exec(line)) !== null) {
        if (m.index > last) container.appendChild(document.createTextNode(line.slice(last, m.index)));
        const tok = m[0];
        if (tok.startsWith('**')) {
          const strong = document.createElement('strong');
          strong.textContent = tok.slice(2, -2);
          container.appendChild(strong);
        } else {
          const code = document.createElement('code');
          code.textContent = tok.slice(1, -1);
          container.appendChild(code);
        }
        last = m.index + tok.length;
      }
      if (last < line.length) container.appendChild(document.createTextNode(line.slice(last)));
    });
  };

  // --- Build DOM ---
  const root = document.createElement('div');
  root.id = 'labAiRoot';

  const fab = document.createElement('button');
  fab.id = 'labAiFab';
  fab.type = 'button';
  fab.setAttribute('aria-label', 'Открыть ИИ-помощник');
  const fabDot = document.createElement('span');
  fabDot.id = 'labAiFabDot';
  const fabLabel = document.createElement('span');
  fab.append(fabDot, fabLabel);

  const backdrop = document.createElement('div');
  backdrop.id = 'labAiBackdrop';

  const drawer = document.createElement('aside');
  drawer.id = 'labAiDrawer';
  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-label', `ИИ-помощник: ${spec.title}`);

  // Header
  const head = document.createElement('div');
  head.className = 'lai-head';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'lai-title-wrap';
  const titleEl = document.createElement('div');
  titleEl.className = 'lai-title';
  titleEl.textContent = `ИИ-помощник · ${spec.title}`;
  const subEl = document.createElement('div');
  subEl.className = 'lai-sub';
  subEl.textContent = 'Онлайн (Gemini) и автономный офлайн-анализатор';
  titleWrap.append(titleEl, subEl);

  const wikiHeadBtn = document.createElement('button');
  wikiHeadBtn.className = 'lai-icon-btn';
  wikiHeadBtn.type = 'button';
  wikiHeadBtn.title = `Открыть Вики-базу: ${spec.title}`;
  wikiHeadBtn.setAttribute('aria-label', `Открыть Вики: ${spec.title}`);
  wikiHeadBtn.textContent = '📚';
  wikiHeadBtn.addEventListener('click', () => {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'COIL_OPEN_WIKI', calculatorId: calcId }, window.location.origin);
    } else {
      window.location.href = `/?wiki=${encodeURIComponent(calcId)}`;
    }
  });

  const closeBtn = document.createElement('button');
  closeBtn.className = 'lai-icon-btn';
  closeBtn.type = 'button';
  closeBtn.title = 'Закрыть панель (Esc)';
  closeBtn.textContent = '✕';
  head.append(titleWrap, wikiHeadBtn, closeBtn);

  // Master Breaker
  const breaker = document.createElement('div');
  breaker.className = 'lai-breaker';
  const breakerInfo = document.createElement('div');
  breakerInfo.className = 'lai-breaker-info';
  const breakerTitle = document.createElement('strong');
  const breakerHint = document.createElement('span');
  breakerInfo.append(breakerTitle, breakerHint);
  const breakerBtn = document.createElement('button');
  breakerBtn.type = 'button';
  breakerBtn.className = 'lai-breaker-btn';
  breaker.append(breakerInfo, breakerBtn);

  // Locked screen when disabled
  const offLock = document.createElement('div');
  offLock.className = 'lai-off-lock';
  const offH = document.createElement('h4');
  offH.textContent = 'ИИ-модуль отключён рубильником';
  const offP = document.createElement('p');
  offP.textContent = 'Калькулятор работает в 100% автономном режиме: все расчёты и графики полностью локальны, сетевые запросы к ИИ заблокированы.';
  const offEnableBtn = document.createElement('button');
  offEnableBtn.type = 'button';
  offEnableBtn.className = 'lai-send-btn';
  offEnableBtn.textContent = '⚡ Включить ИИ-модуль';
  offLock.append(offH, offP, offEnableBtn);

  // Active workspace body
  const body = document.createElement('div');
  body.className = 'lai-body';

  const toolbar = document.createElement('div');
  toolbar.className = 'lai-toolbar';
  const seg = document.createElement('div');
  seg.className = 'lai-seg';
  const onlineBtn = document.createElement('button');
  onlineBtn.type = 'button';
  onlineBtn.textContent = 'Онлайн';
  onlineBtn.title = 'Онлайн-ИИ Gemini через сервер';
  const offlineBtn = document.createElement('button');
  offlineBtn.type = 'button';
  offlineBtn.textContent = 'Офлайн';
  offlineBtn.title = 'Автономный локальный разбор без сети';
  seg.append(onlineBtn, offlineBtn);

  const srcSeg = document.createElement('div');
  srcSeg.className = 'lai-seg';
  srcSeg.title = 'Как отвечать: строго по формулам калькулятора или самостоятельно по знаниям ИИ (для сравнения)';
  const srcCalcBtn = document.createElement('button');
  srcCalcBtn.type = 'button';
  srcCalcBtn.textContent = 'По формулам';
  const srcAiBtn = document.createElement('button');
  srcAiBtn.type = 'button';
  srcAiBtn.textContent = 'Свои знания';
  srcSeg.append(srcCalcBtn, srcAiBtn);

  const toolActions = document.createElement('div');
  toolActions.style.display = 'flex';
  toolActions.style.gap = '6px';
  const clearChatBtn = document.createElement('button');
  clearChatBtn.type = 'button';
  clearChatBtn.className = 'lai-icon-btn';
  clearChatBtn.title = 'Очистить историю чата';
  clearChatBtn.textContent = '🗑';
  toolActions.append(clearChatBtn);
  toolbar.append(seg, srcSeg, toolActions);

  const statusLine = document.createElement('div');
  statusLine.className = 'lai-status';

  const presetsWrap = document.createElement('div');
  presetsWrap.className = 'lai-presets';
  spec.presets.forEach((pText) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'lai-chip';
    chip.textContent = pText;
    chip.addEventListener('click', () => {
      textarea.value = pText;
      sendQuestion();
    });
    presetsWrap.appendChild(chip);
  });

  const logEl = document.createElement('div');
  logEl.className = 'lai-log';

  const composer = document.createElement('div');
  composer.className = 'lai-composer';
  const inputRow = document.createElement('div');
  inputRow.className = 'lai-input-row';
  const textarea = document.createElement('textarea');
  textarea.className = 'lai-textarea';
  textarea.placeholder = 'Задайте вопрос по расчёту (Enter — отправить)...';
  const micBtn = document.createElement('button');
  micBtn.type = 'button';
  micBtn.className = 'lai-mic-btn';
  micBtn.title = 'Диктовать голосом через микрофон';
  micBtn.setAttribute('aria-label', 'Диктовать голосом');
  micBtn.textContent = '🎤';
  const sendBtn = document.createElement('button');
  sendBtn.type = 'button';
  sendBtn.className = 'lai-send-btn';
  sendBtn.textContent = 'Спросить';
  const stopBtn = document.createElement('button');
  stopBtn.type = 'button';
  stopBtn.className = 'lai-stop-btn';
  stopBtn.textContent = 'Стоп';
  inputRow.append(textarea, micBtn, sendBtn, stopBtn);

  const qhistWrap = document.createElement('div');
  qhistWrap.className = 'lai-qhist';
  composer.append(inputRow, qhistWrap);

  body.append(toolbar, statusLine, presetsWrap, logEl, composer);
  drawer.append(head, breaker, offLock, body);
  root.append(fab, backdrop, drawer);
  document.body.appendChild(root);

  // --- UI Sync ---
  const syncTheme = () => {
    root.classList.toggle('is-light', detectLightTheme());
  };
  syncTheme();
  try {
    const mo = new MutationObserver(syncTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    if (document.body) mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  } catch {}

  let statusChecked = false;
  let customStatusText = '';

  const updateStatusBar = () => {
    if (!state.enabled) {
      statusLine.textContent = 'Отключено рубильником';
      return;
    }
    const ctx = spec.collect();
    const summ = spec.summary(ctx);
    if (state.mode === 'offline') {
      statusLine.textContent = `Офлайн · по формулам (0 запросов) · ${summ}`;
    } else {
      const srcLbl = state.calcSource === 'calculator' ? 'по формулам' : 'свои знания ИИ';
      statusLine.textContent = `${customStatusText || 'Онлайн (Gemini)'} · ${srcLbl} · ${summ}`;
    }
  };

  const syncSendingUi = (isSending) => {
    sendBtn.style.display = isSending ? 'none' : '';
    sendBtn.disabled = isSending;
    stopBtn.style.display = isSending ? 'inline-block' : 'none';
  };

  const syncUi = () => {
    fab.classList.toggle('is-off', !state.enabled);
    fab.classList.toggle('is-offline', state.enabled && state.mode === 'offline');
    fabLabel.textContent = !state.enabled ? 'ИИ выкл' : (state.mode === 'offline' ? 'ИИ · офлайн' : 'ИИ-помощник');

    breakerTitle.textContent = state.enabled ? 'Рубильник ИИ: ВКЛ' : 'Рубильник ИИ: ВЫКЛ';
    breakerHint.textContent = state.enabled
      ? 'Можно полностью отключить (100% автономия)'
      : 'Сетевые запросы полностью заблокированы';
    breakerBtn.textContent = state.enabled ? 'Выключить' : 'Включить';
    breakerBtn.classList.toggle('is-off', !state.enabled);

    offLock.classList.toggle('is-visible', !state.enabled);
    body.classList.toggle('is-hidden', !state.enabled);
    onlineBtn.classList.toggle('is-active', state.mode === 'online');
    offlineBtn.classList.toggle('is-active', state.mode === 'offline');

    const isOffMode = state.mode === 'offline';
    srcCalcBtn.classList.toggle('is-active', isOffMode || state.calcSource === 'calculator');
    srcAiBtn.classList.toggle('is-active', !isOffMode && state.calcSource === 'ai');
    srcAiBtn.disabled = isOffMode;
    srcAiBtn.style.opacity = isOffMode ? '0.45' : '';
    srcAiBtn.style.cursor = isOffMode ? 'not-allowed' : '';
    srcSeg.title = isOffMode
      ? 'В офлайн-режиме всегда используются встроенные формулы калькулятора'
      : 'Как отвечать: строго по формулам калькулятора или самостоятельно по знаниям ИИ (для сравнения)';

    drawer.classList.toggle('is-open', state.open);
    backdrop.classList.toggle('is-open', state.open);
    updateStatusBar();
    renderQueryHistory();
  };

  const renderQueryHistory = () => {
    qhistWrap.replaceChildren();
    if (!state.queryHistory.length) return;
    const h = document.createElement('div');
    h.className = 'lai-qhist-head';
    const lbl = document.createElement('span');
    lbl.textContent = `Недавние запросы (${state.queryHistory.length})`;
    const clr = document.createElement('button');
    clr.type = 'button';
    clr.textContent = 'Очистить';
    clr.addEventListener('click', () => {
      state.queryHistory = [];
      persistState();
      renderQueryHistory();
    });
    h.append(lbl, clr);
    qhistWrap.appendChild(h);

    state.queryHistory.slice(0, 6).forEach((qText, idx) => {
      const row = document.createElement('div');
      row.className = 'lai-qhist-item';
      const qBtn = document.createElement('button');
      qBtn.type = 'button';
      qBtn.className = 'lai-qhist-text';
      qBtn.title = qText;
      qBtn.textContent = qText;
      qBtn.addEventListener('click', () => {
        textarea.value = qText;
        textarea.focus();
      });
      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'lai-qhist-mini';
      goBtn.title = 'Отправить сразу';
      goBtn.textContent = '↻';
      goBtn.addEventListener('click', () => {
        textarea.value = qText;
        sendQuestion();
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'lai-qhist-mini';
      delBtn.title = 'Удалить из истории';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        state.queryHistory.splice(idx, 1);
        persistState();
        renderQueryHistory();
      });
      row.append(qBtn, goBtn, delBtn);
      qhistWrap.appendChild(row);
    });
  };

  const renderChat = (streamingText = null) => {
    logEl.replaceChildren();
    if (!state.history.length && streamingText === null) {
      const empty = document.createElement('div');
      empty.className = 'lai-msg system';
      empty.textContent = 'Параметры текущего расчёта подставляются автоматически. В режиме «Офлайн» работает мгновенный локальный разбор без сети.';
      logEl.appendChild(empty);
      return;
    }
    state.history.forEach((m) => {
      const isUser = m.role === 'user';
      const isErr = m.source === 'error';
      const isOffline = m.source === 'offline';
      const isAiKnowledge = !isUser && !isErr && !isOffline && m.calcSource === 'ai';
      const srcCls = (!isUser && !isErr)
        ? (isOffline ? ' src-offline' : (isAiKnowledge ? ' src-ai' : ' src-formula'))
        : '';
      const box = document.createElement('div');
      box.className = `lai-msg ${isUser ? 'user' : (isErr ? 'error' : 'assistant')}${srcCls}`;
      if (!isUser) {
        const mh = document.createElement('div');
        mh.className = 'lai-msg-head';
        const tag = document.createElement('span');
        tag.className = isErr ? '' : 'lai-src-badge';
        tag.textContent =
          isOffline
            ? '🔌 Внутренние формулы · офлайн'
            : (isErr
              ? 'Ошибка связи'
              : (isAiKnowledge
                ? `🧠 По знаниям ИИ · ${m.model || 'Gemini'}`
                : `🧮 По внутренним формулам · ${m.model || 'Gemini'}`));
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.textContent = 'Копировать';
        copyBtn.addEventListener('click', () => {
          try {
            navigator.clipboard?.writeText(m.text);
            copyBtn.textContent = 'Скопировано';
            setTimeout(() => { copyBtn.textContent = 'Копировать'; }, 1400);
          } catch {}
        });
        mh.append(tag, copyBtn);
        box.appendChild(mh);
      }
      const content = document.createElement('div');
      appendFormattedText(content, m.text);
      box.appendChild(content);

      if (m.source === 'error' && m.failedQuestion) {
        const fb = document.createElement('button');
        fb.type = 'button';
        fb.className = 'lai-fallback-btn';
        fb.textContent = 'Ответить автономно (офлайн)';
        fb.addEventListener('click', () => {
          state.mode = 'offline';
          persistState();
          syncUi();
          const ctx = spec.collect();
          state.history.push({ role: 'model', text: spec.offline(m.failedQuestion, ctx), source: 'offline', calcSource: 'calculator' });
          persistState();
          renderChat();
        });
        box.appendChild(fb);
      }
      logEl.appendChild(box);
    });
    if (streamingText !== null) {
      const streamIsAi = state.calcSource === 'ai';
      const box = document.createElement('div');
      box.className = `lai-msg assistant ${streamIsAi ? 'src-ai' : 'src-formula'}`;
      const mh = document.createElement('div');
      mh.className = 'lai-msg-head';
      const sTag = document.createElement('span');
      sTag.className = 'lai-src-badge';
      sTag.textContent = streamIsAi ? '🧠 По знаниям ИИ · формирую ответ…' : '🧮 По внутренним формулам · формирую ответ…';
      mh.appendChild(sTag);
      const content = document.createElement('div');
      appendFormattedText(content, streamingText || '…');
      box.append(mh, content);
      logEl.appendChild(box);
    }
    logEl.scrollTop = logEl.scrollHeight;
  };

  let serverKnownMissing = false;
  const checkServerStatusOnce = async () => {
    if (!state.enabled || state.mode !== 'online' || statusChecked) return;
    statusChecked = true;
    customStatusText = 'Проверка сервера ИИ…';
    updateStatusBar();
    try {
      const res = await fetchJsonStatus();
      if (!state.enabled || state.mode !== 'online') return;
      const looksLikeHtml = /^\s*</.test(res.text || '') || (res.contentType && res.contentType.includes('text/html'));
      if (looksLikeHtml) {
        serverKnownMissing = true;
        customStatusText = 'В автономном APK нет сервера ИИ — доступен Офлайн (или «Сервер ИИ» на главной)';
      } else if (!res.ok) {
        customStatusText = res.offlineReason || 'Сервер недоступен — доступен Офлайн';
      } else {
        serverKnownMissing = false;
        const data = JSON.parse(res.text || '{}');
        serverConfigured = Boolean(data.configured);
        customStatusText = data.configured ? `Онлайн · ${data.model || 'Gemini'}` : 'Сервер онлайн, ключ не задан — доступен Офлайн';
      }
    } catch {
      customStatusText = 'Нет связи с сервером — доступен Офлайн';
    }
    updateStatusBar();
  };

  const pushQueryHistory = (q) => {
    state.queryHistory = [q, ...state.queryHistory.filter((x) => x !== q)].slice(0, 15);
  };

  const sendQuestion = async () => {
    if (!state.enabled) return;
    const question = (textarea.value || '').trim();
    if (!question) return;
    stopActiveRequest();
    textarea.value = '';
    pushQueryHistory(question);
    const ctx = spec.collect();
    state.history.push({ role: 'user', text: question, source: state.mode });
    persistState();
    renderQueryHistory();
    updateStatusBar();

    if (state.mode === 'offline') {
      const replyText = isAboutQuestion(question)
        ? `**${spec.title}**\n\n${spec.about}\n\nСейчас в расчёте: \`${spec.summary(ctx)}\`.\n(Автономный режим: 0 сетевых запросов, расчёты строго по формулам калькулятора.)`
        : spec.offline(question, ctx);
      state.history.push({ role: 'model', text: replyText, source: 'offline', calcSource: 'calculator' });
      persistState();
      renderChat();
      return;
    }

    if (isLocalFile) {
      state.history.push({
        role: 'model',
        text: 'Файл открыт локально (file://), где серверный ИИ недоступен. Нажмите кнопку ниже для автономного разбора.',
        source: 'error',
        failedQuestion: question,
      });
      persistState();
      renderChat();
      return;
    }

    syncSendingUi(true);
    renderChat('');

    const apiHistory = state.history
      .slice(-11, -1)
      .filter((m) => m.source !== 'error')
      .map((m) => ({ role: m.role === 'user' ? 'user' : 'model', text: m.text }));

    const payload = JSON.stringify({
      question,
      history: apiHistory,
      coilContext: ctx,
      calcSource: state.calcSource,
      calculatorType: calcId,
    });

    let streamed = '';
    let usedModel = 'Gemini';
    let streamErr = '';
    const onLine = (line) => {
      try {
        const ev = JSON.parse(line);
        if (ev.model) usedModel = ev.model;
        if (ev.type === 'chunk' && typeof ev.text === 'string') {
          streamed += ev.text;
          renderChat(streamed);
        } else if (ev.type === 'done' && typeof ev.reply === 'string') {
          streamed = ev.reply;
        } else if (ev.type === 'error' && ev.error) {
          streamErr = ev.error;
        }
      } catch {}
    };

    try {
      const useBridge = await ensureBridge();
      if (useBridge) {
        const id = `lai_str_${Date.now()}_${++reqSeq}`;
        activeReq = { id };
        const brRes = await new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            pending.delete(id);
            try { window.parent.postMessage({ type: 'TESLA_AI_ABORT', id }, location.origin); } catch {}
            reject(new Error('Таймаут ожидания ответа'));
          }, 50000);
          pending.set(id, { timer, resolve, reject, onLine });
          window.parent.postMessage({
            type: 'TESLA_AI_STREAM', id, url: '/api/ai/chat-stream', method: 'POST', body: payload, timeoutMs: 50000,
          }, location.origin);
        });
        if (brRes && typeof brRes.text === 'string' && (/^\s*</.test(brRes.text) || (brRes.contentType && brRes.contentType.includes('text/html')))) {
          serverKnownMissing = true;
          activeReq = null;
          state.mode = 'offline';
          persistState();
          syncUi();
          const note = 'ℹ️ *В автономном APK нет сервера Онлайн-ИИ — переключил на локальный разбор (для Gemini укажите «Сервер ИИ» на главной странице).*';
          const replyText = isAboutQuestion(question)
            ? `**${spec.title}**\n\n${spec.about}\n\nСейчас в расчёте: \`${spec.summary(ctx)}\`.`
            : spec.offline(question, ctx);
          state.history.push({ role: 'model', text: `${note}\n\n${replyText}`, source: 'offline', calcSource: 'calculator' });
          persistState();
          syncSendingUi(false);
          customStatusText = 'Авто-офлайн (APK): локальный разбор';
          updateStatusBar();
          renderChat();
          return;
        }
      } else {
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        activeReq = { ctrl };
        const res = await fetch('/api/ai/chat-stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          signal: ctrl ? ctrl.signal : undefined,
        });
        const ct = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
        if (!res.ok || ct.includes('text/html')) {
          const raw = await res.text();
          if (ct.includes('text/html') || /^\s*</.test(raw)) {
            serverKnownMissing = true;
            throw new Error('В автономном APK нет встроенного сервера ИИ. Переключитесь на 🔌 Офлайн или укажите «Сервер ИИ» на главной странице.');
          }
          let msg = `Сервер вернул HTTP ${res.status}`;
          try { const p = JSON.parse(raw); if (p.error) msg = p.error; } catch {}
          throw new Error(msg);
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop() || '';
          lines.forEach((l) => { if (l.trim()) onLine(l.trim()); });
        }
        if (buf.trim()) onLine(buf.trim());
      }

      if (!activeReq) return;
      activeReq = null;
      if (streamErr) throw new Error(streamErr);
      if (!streamed.trim()) throw new Error('Пустой ответ от сервера ИИ');
      state.history.push({ role: 'model', text: streamed.trim(), source: 'online', model: usedModel, calcSource: state.calcSource });
      persistState();
      renderChat();
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      activeReq = null;
      state.history.push({
        role: 'model',
        text: (err && err.message) || 'Не удалось связаться с сервером ИИ.',
        source: 'error',
        failedQuestion: question,
      });
      persistState();
      renderChat();
    } finally {
      syncSendingUi(false);
    }
  };

  // --- Wire Events ---
  // --- Voice Dictation (MediaRecorder -> /api/ai/transcribe in online mode, SpeechRecognition fallback) ---
  let voiceModeActive = null; // null | 'recorder' | 'speech'
  let voiceRecorder = null;
  let voiceStream = null;
  let voiceChunks = [];
  let voiceAutoStopTimer = null;
  let voiceSpeechRec = null;
  let voiceBaseText = '';
  let voiceTranscribing = false;

  const getSpeechRecCtor = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const pickAudioMime = () => {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (const mime of list) {
      try { if (MediaRecorder.isTypeSupported(mime)) return mime; } catch {}
    }
    return '';
  };
  const blobToBase64 = (blob) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error('Не удалось прочитать аудиозапись'));
      reader.readAsDataURL(blob);
    });
  const setVoiceStatus = (msg) => {
    customStatusText = msg;
    updateStatusBar();
  };
  const resetMicUi = () => {
    micBtn.classList.remove('is-rec');
    micBtn.disabled = voiceTranscribing;
    micBtn.textContent = voiceTranscribing ? '⏳' : '🎤';
    micBtn.title = voiceTranscribing ? 'Распознаю речь…' : 'Диктовать голосом через микрофон';
  };
  const stopVoiceInput = (discard = false) => {
    if (voiceAutoStopTimer) {
      clearTimeout(voiceAutoStopTimer);
      voiceAutoStopTimer = null;
    }
    if (voiceModeActive === 'speech' && voiceSpeechRec) {
      const rec = voiceSpeechRec;
      voiceSpeechRec = null;
      voiceModeActive = null;
      try { discard ? rec.abort() : rec.stop(); } catch {}
      resetMicUi();
      return;
    }
    if (voiceModeActive === 'recorder' && voiceRecorder) {
      const rec = voiceRecorder;
      voiceRecorder = null;
      voiceModeActive = null;
      if (discard) {
        voiceChunks = [];
        rec.onstop = null;
      }
      try { if (rec.state !== 'inactive') rec.stop(); } catch {}
      if (voiceStream) {
        try { voiceStream.getTracks().forEach((t) => t.stop()); } catch {}
        voiceStream = null;
      }
      resetMicUi();
    }
  };
  const transcribeViaServer = async (blob, mimeType) => {
    const audioBase64 = await blobToBase64(blob);
    const body = JSON.stringify({ audioBase64, mimeType });
    const useBridge = await ensureBridge();
    if (useBridge) {
      const id = `lai_tr_${Date.now()}_${++reqSeq}`;
      return await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          try { window.parent.postMessage({ type: 'TESLA_AI_ABORT', id }, location.origin); } catch {}
          reject(new Error('Таймаут распознавания речи'));
        }, 30000);
        pending.set(id, { timer, resolve, reject });
        window.parent.postMessage({ type: 'TESLA_AI_FETCH', id, url: '/api/ai/transcribe', method: 'POST', body, timeoutMs: 30000 }, location.origin);
      });
    }
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl && ctrl.abort(), 30000);
    try {
      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: ctrl ? ctrl.signal : undefined,
      });
      return { ok: res.ok, status: res.status, text: await res.text() };
    } finally {
      clearTimeout(timer);
    }
  };
  const startSpeechFallback = () => {
    const Ctor = getSpeechRecCtor();
    if (!Ctor) {
      setVoiceStatus('Микрофон не поддерживается в этом браузере');
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'ru-RU';
      rec.continuous = true;
      rec.interimResults = true;
      voiceBaseText = (textarea.value || '').trim();
      voiceSpeechRec = rec;
      voiceModeActive = 'speech';
      micBtn.classList.add('is-rec');
      micBtn.textContent = '⏹';
      micBtn.title = 'Остановить диктовку';
      setVoiceStatus('Слушаю микрофон… нажмите ⏹ чтобы остановить');
      rec.onresult = (ev) => {
        let finalStr = '';
        let interimStr = '';
        for (let i = 0; i < ev.results.length; i++) {
          const piece = ev.results[i][0]?.transcript || '';
          if (ev.results[i].isFinal) finalStr += piece;
          else interimStr += piece;
        }
        const combined = `${finalStr} ${interimStr}`.replace(/\s+/g, ' ').trim();
        textarea.value = voiceBaseText ? `${voiceBaseText} ${combined}`.trim() : combined;
      };
      rec.onerror = (ev) => {
        const code = ev && ev.error;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setVoiceStatus('Доступ к микрофону запрещён браузером');
        } else if (code !== 'aborted' && code !== 'no-speech') {
          setVoiceStatus(`Ошибка диктовки: ${code || 'неизвестно'}`);
        }
        stopVoiceInput(true);
      };
      rec.onend = () => {
        voiceSpeechRec = null;
        voiceModeActive = null;
        resetMicUi();
        if (customStatusText.startsWith('Слушаю микрофон')) setVoiceStatus('');
      };
      rec.start();
    } catch {
      stopVoiceInput(true);
      setVoiceStatus('Не удалось запустить голосовой ввод');
    }
  };
  const toggleVoiceInput = async () => {
    if (!state.enabled || voiceTranscribing) return;
    if (voiceModeActive) {
      stopVoiceInput(false);
      return;
    }
    await ensureBridge();
    if (hasNativeVoice && (state.mode === 'offline' || serverKnownMissing || !serverConfigured)) {
      const id = `lvoice_${Date.now()}_${++reqSeq}`;
      const res = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { pending.delete(id); resolve({ text: '', error: 'cancelled' }); }, 65000);
        pending.set(id, { timer, resolve, reject });
        window.parent.postMessage({ type: 'TESLA_NATIVE_VOICE_START', id }, location.origin);
      });
      const spoken = String((res && res.text) || '').trim();
      if (spoken) {
        const cur = (textarea.value || '').trim();
        textarea.value = cur ? `${cur} ${spoken}` : spoken;
        textarea.focus();
        setVoiceStatus('Текст распознан — проверьте и отправьте');
      } else if (res && res.error && res.error !== 'cancelled') {
        setVoiceStatus(res.error);
      }
      return;
    }
    const canServerTranscribe =
      !isLocalFile &&
      !serverKnownMissing &&
      state.mode === 'online' &&
      Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') &&
      typeof MediaRecorder !== 'undefined';

    if (!canServerTranscribe) {
      if (getSpeechRecCtor()) startSpeechFallback();
      else if (/Android/i.test(navigator.userAgent || '')) setVoiceStatus('Используйте микрофон на клавиатуре Android прямо в поле ввода');
      else startSpeechFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStream = stream;
      voiceChunks = [];
      const chosenMime = pickAudioMime();
      let rec;
      try {
        rec = chosenMime
          ? new MediaRecorder(stream, { mimeType: chosenMime, audioBitsPerSecond: 32000 })
          : new MediaRecorder(stream);
      } catch {
        rec = new MediaRecorder(stream);
      }
      const actualMime = rec.mimeType || chosenMime || 'audio/webm';
      voiceRecorder = rec;
      voiceModeActive = 'recorder';
      micBtn.classList.add('is-rec');
      micBtn.textContent = '⏹';
      micBtn.title = 'Остановить запись и распознать';
      setVoiceStatus('Идёт запись… нажмите ⏹ чтобы завершить');

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) voiceChunks.push(ev.data);
      };
      rec.onstop = async () => {
        const chunks = voiceChunks.slice();
        voiceChunks = [];
        if (voiceStream) {
          try { voiceStream.getTracks().forEach((t) => t.stop()); } catch {}
          voiceStream = null;
        }
        const blob = new Blob(chunks, { type: actualMime });
        if (blob.size < 200) {
          setVoiceStatus('Запись слишком короткая — попробуйте ещё раз');
          resetMicUi();
          return;
        }
        voiceTranscribing = true;
        resetMicUi();
        setVoiceStatus('Распознаю речь…');
        try {
          const res = await transcribeViaServer(blob, actualMime);
          const rawTxt = res.text || '';
          if (/^\s*</.test(rawTxt) || (res.contentType && res.contentType.includes('text/html'))) {
            serverKnownMissing = true;
            throw new Error('В автономном APK нет сервера распознавания речи — используйте микрофон клавиатуры Android');
          }
          const data = JSON.parse(rawTxt || '{}');
          if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
          const spoken = String(data.text || '').trim();
          if (spoken) {
            const cur = (textarea.value || '').trim();
            textarea.value = cur ? `${cur} ${spoken}` : spoken;
            textarea.focus();
            setVoiceStatus('Текст распознан — проверьте и отправьте');
          } else {
            setVoiceStatus('Речь не распознана — попробуйте громче');
          }
        } catch (err) {
          setVoiceStatus(`Не удалось распознать: ${(err && err.message) || 'нет связи'}`);
        } finally {
          voiceTranscribing = false;
          resetMicUi();
        }
      };
      rec.start();
      voiceAutoStopTimer = setTimeout(() => stopVoiceInput(false), 58000);
    } catch {
      if (voiceStream) {
        try { voiceStream.getTracks().forEach((t) => t.stop()); } catch {}
        voiceStream = null;
      }
      voiceRecorder = null;
      voiceModeActive = null;
      resetMicUi();
      if (getSpeechRecCtor()) startSpeechFallback();
      else if (/Android/i.test(navigator.userAgent || '')) setVoiceStatus('Нет доступа к микрофону — разрешите его в Настройки → Приложения → Калькулятор Теслы → Разрешения');
      else setVoiceStatus('Нет доступа к микрофону — разрешите микрофон в браузере');
    }
  };

  const setOpen = (next) => {
    if (!next) stopVoiceInput(true);
    state.open = next;
    syncUi();
    if (next) {
      renderChat();
      checkServerStatusOnce();
    }
  };
  const setEnabled = (next) => {
    stopVoiceInput(true);
    stopActiveRequest();
    state.enabled = Boolean(next);
    persistState();
    syncUi();
    if (state.enabled && state.open && state.mode === 'online') {
      statusChecked = false;
      checkServerStatusOnce();
    }
  };
  const setMode = (mode) => {
    stopVoiceInput(true);
    stopActiveRequest();
    state.mode = mode;
    persistState();
    syncUi();
    if (mode === 'online') {
      statusChecked = false;
      checkServerStatusOnce();
    }
  };

  const setCalcSource = (src) => {
    state.calcSource = src === 'ai' ? 'ai' : 'calculator';
    persistState();
    syncUi();
  };

  fab.addEventListener('click', () => setOpen(!state.open));
  backdrop.addEventListener('click', () => setOpen(false));
  closeBtn.addEventListener('click', () => setOpen(false));
  breakerBtn.addEventListener('click', () => setEnabled(!state.enabled));
  offEnableBtn.addEventListener('click', () => setEnabled(true));
  onlineBtn.addEventListener('click', () => setMode('online'));
  offlineBtn.addEventListener('click', () => setMode('offline'));
  srcCalcBtn.addEventListener('click', () => setCalcSource('calculator'));
  srcAiBtn.addEventListener('click', () => {
    if (state.mode !== 'offline') setCalcSource('ai');
  });
  clearChatBtn.addEventListener('click', () => {
    stopActiveRequest();
    state.history = [];
    persistState();
    renderChat();
  });
  micBtn.addEventListener('click', toggleVoiceInput);
  sendBtn.addEventListener('click', sendQuestion);
  stopBtn.addEventListener('click', stopActiveRequest);
  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendQuestion();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.open) setOpen(false);
  });

  // Refresh live context preview when user tweaks calculator inputs while drawer is open
  let rafPending = false;
  const scheduleContextRefresh = () => {
    if (!state.open || rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      updateStatusBar();
    });
  };
  document.addEventListener('input', scheduleContextRefresh, true);
  document.addEventListener('change', scheduleContextRefresh, true);

  syncUi();
  renderChat();
})();
