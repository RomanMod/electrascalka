import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { ResonanceResult, MaterialPreset, GeometryShape } from '../types';

export function getFormattedTimestamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d}_${hh}-${mm}-${ss}`;
}

export function getWaveTypeTitle(wt: string, isSphere: boolean = false): string {
  if (isSphere) {
    switch (wt) {
      case '3': return 'Все 3 моды сферы: Радиальная (S₀) + Квадрупольная (S₂) + Тороидальная (T₂)';
      case '2_ps': return '2 моды: Радиальная (S₀) + Квадрупольная (S₂)';
      case '2_pi': return '2 моды: Радиальная (S₀) + Тороидальная (T₂)';
      case '2_si': return '2 моды: Квадрупольная (S₂) + Тороидальная (T₂)';
      case '1_p': return '1 мода: Радиальная дыхательная (S₀)';
      case '1_s': return '1 мода: Квадрупольная сфероидальная (S₂)';
      case '1_i': return '1 мода: Тороидальная крутильная (T₂)';
      default: return wt;
    }
  }
  switch (wt) {
    case '3': return 'Все 3 волны (Прод + Сдвиг + Изгиб)';
    case '2_ps': return '2 волны: П + С (Продольная + Сдвиговая)';
    case '2_pi': return '2 волны: П + И (Продольная + Изгибная)';
    case '2_si': return '2 волны: С + И (Сдвиговая + Изгибная)';
    case '1_p': return '1 волна: Только Продольная (П)';
    case '1_s': return '1 волна: Только Сдвиговая (С)';
    case '1_i': return '1 волна: Только Изгибная (И)';
    default: return wt;
  }
}

export function generateCSVString(results: ResonanceResult[], material: MaterialPreset, fixType: string, geometryShape: GeometryShape = 'rod'): string {
  const isSphere = geometryShape === 'sphere';
  const headers = [
    'Ранг',
    isSphere ? 'Мода S0 (Рад)' : 'Мода П',
    isSphere ? 'Мода S2 (Квадр)' : 'Мода С',
    isSphere ? 'Мода T2 (Тор)' : 'Мода И',
    isSphere ? 'Частота S0 (Гц)' : 'Частота П (Гц)',
    isSphere ? 'Частота S2 (Гц)' : 'Частота С (Гц)',
    isSphere ? 'Частота T2 (Гц)' : 'Частота И (Гц)',
    isSphere ? 'Диаметр D (мм)' : 'Длина L (мм)',
    'Диаметр D (мм)',
    'Масса (г)',
    'Схождение частот (%)',
    'Качество узлов (%)',
    isSphere ? 'Узел подвеса' : 'Реком. подвес X (мм)',
    'КПД катушки K_exc (%)',
    'Добротность Q (расч.)',
    'Сустейн tau (сек)',
    'Итоговый рейтинг'
  ];

  const rows = results.map((r, idx) => [
    idx === 0 ? 'ГЛАВНЫЙ' : `Узел ${idx}`,
    r.n,
    r.m,
    r.k,
    typeof r.f_p === 'number' ? Math.round(r.f_p) : '-',
    typeof r.f_s === 'number' ? Math.round(r.f_s) : '-',
    typeof r.f_i === 'number' ? Math.round(r.f_i) : '-',
    r.opt_L.toFixed(2),
    r.opt_D.toFixed(2),
    r.massGrams.toFixed(1),
    (100 - r.match).toFixed(3),
    Math.round(r.node_score),
    isSphere ? 'Угол 54.7°' : (r.best_x * r.opt_L).toFixed(1),
    r.coilKExc !== undefined ? `${r.coilKExc}%` : '-',
    Math.round(r.estQFactor),
    r.decayTimeSec.toFixed(2),
    r.joint_score.toFixed(1)
  ]);

  return [
    `Параметры материала: ${material.nameRu} (V_prod = ${material.vProd} м/с, Плотность = ${material.density} кг/м3, Форма: ${isSphere ? 'Сфера (Шар)' : 'Стержень (Цилиндр)'}, Закрепление: ${fixType})`,
    `Дата и время создания: ${new Date().toLocaleString('ru-RU')}`,
    headers.join(';'),
    ...rows.map(row => row.join(';'))
  ].join('\n');
}

export function generateTSVString(results: ResonanceResult[], material: MaterialPreset, fixType: string, geometryShape: GeometryShape = 'rod'): string {
  const isSphere = geometryShape === 'sphere';
  const headers = [
    'Ранг',
    isSphere ? 'Мода S0' : 'Мода П',
    isSphere ? 'Мода S2' : 'Мода С',
    isSphere ? 'Мода T2' : 'Мода И',
    isSphere ? 'Частота S0 (Гц)' : 'Частота П (Гц)',
    isSphere ? 'Частота S2 (Гц)' : 'Частота С (Гц)',
    isSphere ? 'Частота T2 (Гц)' : 'Частота И (Гц)',
    isSphere ? 'Диаметр D (мм)' : 'Длина L (мм)',
    'Диаметр D (мм)',
    'Масса (г)',
    'Схождение частот (%)',
    'Качество узлов (%)',
    isSphere ? 'Узел подвеса' : 'Реком. подвес X (мм)',
    'КПД катушки K_exc',
    'Добротность Q',
    'Сустейн tau (сек)',
    'Рейтинг'
  ];

  const rows = results.map((r, idx) => [
    idx === 0 ? 'ГЛАВНЫЙ' : `Узел ${idx}`,
    r.n,
    r.m,
    r.k,
    typeof r.f_p === 'number' ? Math.round(r.f_p) : '-',
    typeof r.f_s === 'number' ? Math.round(r.f_s) : '-',
    typeof r.f_i === 'number' ? Math.round(r.f_i) : '-',
    r.opt_L.toFixed(2),
    r.opt_D.toFixed(2),
    r.massGrams.toFixed(1),
    (100 - r.match).toFixed(3),
    Math.round(r.node_score),
    isSphere ? 'Угол 54.7°' : (r.best_x * r.opt_L).toFixed(1),
    r.coilKExc !== undefined ? `${r.coilKExc}%` : '-',
    Math.round(r.estQFactor),
    r.decayTimeSec.toFixed(2),
    r.joint_score.toFixed(1)
  ]);

  return [
    headers.join('\t'),
    ...rows.map(row => row.join('\t'))
  ].join('\n');
}

export function exportToCSV(results: ResonanceResult[], material: MaterialPreset, fixType: string, geometryShape: GeometryShape = 'rod') {
  const isSphere = geometryShape === 'sphere';
  const timestamp = getFormattedTimestamp();
  const csvContent = generateCSVString(results, material, fixType, geometryShape);
  const mainFirstFreq = typeof results[0]?.f_p === 'number' ? results[0].f_p : (typeof results[0]?.f_s === 'number' ? results[0].f_s : (typeof results[0]?.f_i === 'number' ? results[0].f_i : 0));
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  const geoLabel = isSphere ? `sphere_D${(results[0]?.opt_D || 0).toFixed(1)}mm` : `${(results[0]?.opt_L || 0).toFixed(0)}x${(results[0]?.opt_D || 0).toFixed(1)}mm`;
  link.setAttribute('download', `spatial_resonator_${material.id}_${geoLabel}_${Math.round(mainFirstFreq)}Hz_${timestamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function exportToPDF(best: ResonanceResult, alts: ResonanceResult[], material: MaterialPreset, fixType: string, waveType: string, geometryShape: GeometryShape = 'rod') {
  const isSphere = geometryShape === 'sphere' || best.geometryShape === 'sphere';
  const getWaveTypeTitle = (wt: string) => {
    if (isSphere) {
      switch (wt) {
        case '3': return 'Все 3 моды сферы: Радиальная (S₀) + Квадрупольная (S₂) + Тороидальная (T₂)';
        case '2_ps': return '2 моды: Радиальная (S₀) + Квадрупольная (S₂)';
        case '2_pi': return '2 моды: Радиальная (S₀) + Тороидальная (T₂)';
        case '2_si': return '2 моды: Квадрупольная (S₂) + Тороидальная (T₂)';
        case '1_p': return '1 мода: Радиальная дыхательная (S₀)';
        case '1_s': return '1 мода: Квадрупольная сфероидальная (S₂)';
        case '1_i': return '1 мода: Тороидальная крутильная (T₂)';
        default: return wt;
      }
    }
    switch (wt) {
      case '3': return 'Все 3 волны (Прод + Сдвиг + Изгиб)';
      case '2_ps': return '2 волны: П + С (Продольная + Сдвиговая)';
      case '2_pi': return '2 волны: П + И (Продольная + Изгибная)';
      case '2_si': return '2 волны: С + И (Сдвиговая + Изгибная)';
      case '1_p': return '1 волна: Только Продольная (П)';
      case '1_s': return '1 волна: Только Сдвиговая (С)';
      case '1_i': return '1 волна: Только Изгибная (И)';
      default: return wt;
    }
  };

  const bestFreqs = [best.f_p, best.f_s, best.f_i].filter(f => typeof f === 'number') as number[];
  const avgBestFreq = bestFreqs.length > 0 ? Math.round(bestFreqs.reduce((a, b) => a + b, 0) / bestFreqs.length) : 0;

  // Создаем контейнер отчета для рендеринга
  const report = document.createElement('div');
  report.style.position = 'fixed';
  report.style.left = '-9999px';
  report.style.top = '0';
  report.style.width = '794px'; // Стандартная ширина A4 при 96 DPI
  report.style.backgroundColor = '#ffffff';
  report.style.color = '#0f172a';
  report.style.fontFamily = 'Arial, "Segoe UI", Roboto, Helvetica, sans-serif';
  report.style.padding = '36px 40px';
  report.style.boxSizing = 'border-box';
  report.style.lineHeight = '1.4';

  const altRowsHtml = alts.slice(0, 7).map((m, i) => {
    const freqs = [m.f_p, m.f_s, m.f_i].filter(f => typeof f === 'number') as number[];
    const avgF = freqs.length > 0 ? Math.round(freqs.reduce((a, b) => a + b, 0) / freqs.length) : 0;
    const modeLabel = isSphere ? `S₀:${m.n} S₂:${m.m} T₂:${m.k}` : `П:${m.n} С:${m.m} И:${m.k}`;
    const dimLabel = isSphere ? `Ø ${m.opt_D.toFixed(1)} мм` : `${m.opt_L.toFixed(1)} × ${m.opt_D.toFixed(1)} мм`;
    const podvesLabel = isSphere ? `θ = 54.7°` : `${(m.best_x * m.opt_L).toFixed(1)} мм`;
    return `
      <tr style="border-bottom: 1px solid #e2e8f0; background: ${i % 2 === 0 ? '#ffffff' : '#f8fafc'};">
        <td style="padding: 5px 8px; font-weight: 600; color: ${i === 0 ? '#2563eb' : '#475569'};">${i === 0 ? 'Главный' : `Узел ${i}`}</td>
        <td style="padding: 5px 8px; font-family: monospace;">${modeLabel}</td>
        <td style="padding: 5px 8px; font-weight: 600;">${avgF.toLocaleString('ru-RU')} Гц</td>
        <td style="padding: 5px 8px; color: #16a34a;">${(100 - m.match).toFixed(3)} %</td>
        <td style="padding: 5px 8px;">${dimLabel}</td>
        <td style="padding: 5px 8px; color: #d97706;">${podvesLabel}</td>
        <td style="padding: 5px 8px; font-weight: 700; color: #2563eb;">${m.joint_score.toFixed(1)}</td>
      </tr>
    `;
  }).join('');

  const timestamp = getFormattedTimestamp();

  report.innerHTML = `
    <div style="border-bottom: 2px solid #2563eb; padding-bottom: 12px; margin-bottom: 16px;">
      <div style="display: flex; justify-content: space-between; align-items: baseline;">
        <h1 style="margin: 0; font-size: 18px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.5px;">
          Паспорт расчета пространственного резонатора ${isSphere ? '(Сфера)' : '(Стержень)'}
        </h1>
        <span style="font-size: 11px; font-weight: 700; color: #2563eb; background: #eff6ff; padding: 2px 8px; border-radius: 4px; border: 1px solid #bfdbfe;">
          AI Studio Resonator Lab
        </span>
      </div>
      <div style="font-size: 10px; color: #64748b; margin-top: 4px;">
        Сгенерировано: ${new Date().toLocaleString('ru-RU')} | Файл паспорта изделия
      </div>
    </div>

    <!-- Раздел 1: Параметры материала -->
    <div style="margin-bottom: 16px;">
      <h2 style="margin: 0 0 8px 0; font-size: 12px; font-weight: 700; color: #1e293b; text-transform: uppercase;">
        1. Параметры материала и граничные условия
      </h2>
      <table style="width: 100%; border-collapse: collapse; font-size: 10px; border: 1px solid #cbd5e1;">
        <thead>
          <tr style="background: #1e293b; color: #ffffff;">
            <th style="padding: 6px 10px; text-align: left; width: 45%;">Параметр</th>
            <th style="padding: 6px 10px; text-align: left; width: 55%;">Значение</th>
          </tr>
        </thead>
        <tbody>
          <tr style="border-bottom: 1px solid #e2e8f0; background: #ffffff;">
            <td style="padding: 4px 10px; font-weight: 600; color: #334155;">Материал сердечника</td>
            <td style="padding: 4px 10px; font-weight: 700; color: #0f172a;">${material.nameRu}</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: #f8fafc;">
            <td style="padding: 4px 10px; color: #334155;">Геометрическая форма</td>
            <td style="padding: 4px 10px; font-weight: 700; color: #2563eb;">${isSphere ? '🟢 Упругая сфера (Шар)' : '🔷 Цилиндрический стержень'}</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: #ffffff;">
            <td style="padding: 4px 10px; color: #334155;">Продольная скорость звука V<sub>prod</sub></td>
            <td style="padding: 4px 10px; font-weight: 600;">${material.vProd} м/с</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: #f8fafc;">
            <td style="padding: 4px 10px; color: #334155;">Сдвиговая скорость звука V<sub>sdvig</sub></td>
            <td style="padding: 4px 10px; font-weight: 600;">${Math.round(material.vProd * material.vSdivgRatio)} м/с (коэф. ${material.vSdivgRatio.toFixed(3)})</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: #ffffff;">
            <td style="padding: 4px 10px; color: #334155;">Плотность материала ρ</td>
            <td style="padding: 4px 10px;">${material.density} кг/м³</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: #f8fafc;">
            <td style="padding: 4px 10px; color: #334155;">Модуль упругости Юнга E | Коэф. Пуассона ν</td>
            <td style="padding: 4px 10px;">${material.youngModulusGpa} ГПа | ν = ${material.poissonRatio || 0.28}</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: #ffffff;">
            <td style="padding: 4px 10px; color: #334155;">Тип механического закрепления</td>
            <td style="padding: 4px 10px; font-weight: 600; color: #2563eb;">${fixType}</td>
          </tr>
          <tr style="background: #f8fafc;">
            <td style="padding: 4px 10px; color: #334155;">Режим сведения типов волн</td>
            <td style="padding: 4px 10px; font-weight: 600;">${getWaveTypeTitle(waveType)}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Раздел 2: Главный режим сведения -->
    <div style="margin-bottom: 16px;">
      <h2 style="margin: 0 0 8px 0; font-size: 12px; font-weight: 700; color: #1e293b; text-transform: uppercase;">
        2. Оптимальная геометрия и резонансные параметры (ГЛАВНЫЙ РЕЖИМ)
      </h2>
      <table style="width: 100%; border-collapse: collapse; font-size: 10px; border: 1px solid #cbd5e1;">
        <thead>
          <tr style="background: #2563eb; color: #ffffff;">
            <th style="padding: 6px 10px; text-align: left; width: 50%;">Характеристика</th>
            <th style="padding: 6px 10px; text-align: left; width: 50%;">Расчетный показатель</th>
          </tr>
        </thead>
        <tbody>
          ${isSphere ? `
            <tr style="border-bottom: 1px solid #e2e8f0; background: #ffffff;">
              <td style="padding: 4px 10px; font-weight: 600; color: #334155;">Расчетный диаметр сферы D</td>
              <td style="padding: 4px 10px; font-weight: 700; font-size: 11px; color: #0f172a;">${best.opt_D.toFixed(2)} мм (R = ${(best.opt_D / 2).toFixed(2)} мм)</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0; background: #f8fafc;">
              <td style="padding: 4px 10px; color: #334155;">Объем и площадь поверхности сферы</td>
              <td style="padding: 4px 10px;">V = ${best.volumeCm3.toFixed(2)} см³ | S = ${best.surfaceAreaCm2.toFixed(1)} см²</td>
            </tr>
          ` : `
            <tr style="border-bottom: 1px solid #e2e8f0; background: #ffffff;">
              <td style="padding: 4px 10px; font-weight: 600; color: #334155;">Расчетная длина L</td>
              <td style="padding: 4px 10px; font-weight: 700; font-size: 11px; color: #0f172a;">${best.opt_L.toFixed(2)} мм</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0; background: #f8fafc;">
              <td style="padding: 4px 10px; font-weight: 600; color: #334155;">Расчетный диаметр D</td>
              <td style="padding: 4px 10px; font-weight: 700; font-size: 11px; color: #0f172a;">${best.opt_D.toFixed(2)} мм</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0; background: #ffffff;">
              <td style="padding: 4px 10px; color: #334155;">Отношение геометрии L / D</td>
              <td style="padding: 4px 10px;">${(best.opt_L / best.opt_D).toFixed(2)}</td>
            </tr>
          `}
          <tr style="border-bottom: 1px solid #e2e8f0; background: ${isSphere ? '#ffffff' : '#f8fafc'};">
            <td style="padding: 4px 10px; color: #334155;">Масса ${isSphere ? 'сферы' : 'стержня'}</td>
            <td style="padding: 4px 10px;">${best.massGrams.toFixed(2)} г</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: ${isSphere ? '#f8fafc' : '#ffffff'};">
            <td style="padding: 4px 10px; font-weight: 600; color: #334155;">Резонансные моды ${isSphere ? '(S₀ / S₂ / T₂)' : '(П / С / И)'}</td>
            <td style="padding: 4px 10px; font-weight: 700; color: #2563eb;">${isSphere ? `S₀:${best.n} / S₂:${best.m} / T₂:${best.k}` : `П:${best.n} / С:${best.m} / И:${best.k}`}</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: ${isSphere ? '#ffffff' : '#f8fafc'};">
            <td style="padding: 4px 10px; font-weight: 600; color: #334155;">Частота сведения резонанса</td>
            <td style="padding: 4px 10px; font-weight: 700; font-size: 11px; color: #16a34a;">${avgBestFreq.toLocaleString('ru-RU')} Гц</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: ${isSphere ? '#f8fafc' : '#ffffff'};">
            <td style="padding: 4px 10px; color: #334155;">Численное схождение частот (Δf)</td>
            <td style="padding: 4px 10px; font-weight: 600; color: #16a34a;">${(100 - best.match).toFixed(3)} %</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: ${isSphere ? '#ffffff' : '#f8fafc'};">
            <td style="padding: 4px 10px; font-weight: 600; color: #334155;">Точка / линия подвеса X</td>
            <td style="padding: 4px 10px; font-weight: 700; color: #d97706;">
              ${isSphere ? 'Узловая линия широты θ = ±54.7° (конический безимпедансный пояс)' : `${(best.best_x * best.opt_L).toFixed(1)} мм (${(best.best_x * 100).toFixed(1)}% от торца)`}
            </td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: ${isSphere ? '#f8fafc' : '#ffffff'};">
            <td style="padding: 4px 10px; color: #334155;">Согласованность узловых плоскостей</td>
            <td style="padding: 4px 10px; font-weight: 600;">${Math.round(best.node_score)} %</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: ${isSphere ? '#ffffff' : '#f8fafc'};">
            <td style="padding: 4px 10px; color: #334155;">Пространственная симметрия мод</td>
            <td style="padding: 4px 10px; font-weight: 600; color: ${best.parityStatus === 'conflict' ? '#d97706' : '#16a34a'};">
              ${best.parityNote || (best.parityStatus === 'conflict' ? '⚠️ Несогласованная чётность' : '✅ Согласованная симметрия')}
            </td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: ${isSphere ? '#f8fafc' : '#ffffff'};">
            <td style="padding: 4px 10px; color: #334155;">Расчетная добротность Q</td>
            <td style="padding: 4px 10px;">~ ${Math.round(best.estQFactor)}</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: ${isSphere ? '#ffffff' : '#f8fafc'};">
            <td style="padding: 4px 10px; color: #334155;">Время затухания сустейна τ</td>
            <td style="padding: 4px 10px;">~ ${best.decayTimeSec >= 0.01 ? `${best.decayTimeSec.toFixed(2)} с` : `${(best.decayTimeSec * 1000).toFixed(1)} мс`}</td>
          </tr>
          ${!isSphere && best.coilKExc !== undefined && !isNaN(best.coilKExc) && best.n !== '-' ? `
            <tr style="border-bottom: 1px solid #e2e8f0; background: #ffffff;">
              <td style="padding: 4px 10px; color: #334155;">КПД возбуждения катушкой K<sub>exc</sub></td>
              <td style="padding: 4px 10px; font-weight: 600; color: #d97706;">${best.coilKExc || 0}% (позиция F<sub>pos</sub>: ${best.coilFPos || 0}%, ширина F<sub>width</sub>: ${best.coilFWidth || 0}%)</td>
            </tr>
          ` : ''}
          <tr style="background: #eff6ff;">
            <td style="padding: 6px 10px; font-weight: 700; color: #1e3a8a;">Итоговый полигармонический рейтинг</td>
            <td style="padding: 6px 10px; font-weight: 800; font-size: 12px; color: #2563eb;">${best.joint_score.toFixed(1)} / 100</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Раздел 3: Альтернативные точки -->
    <div>
      <h2 style="margin: 0 0 8px 0; font-size: 12px; font-weight: 700; color: #1e293b; text-transform: uppercase;">
        3. Альтернативные точки резонанса спектра
      </h2>
      <table style="width: 100%; border-collapse: collapse; font-size: 9px; border: 1px solid #cbd5e1;">
        <thead>
          <tr style="background: #334155; color: #ffffff;">
            <th style="padding: 5px 8px; text-align: left;">Узел</th>
            <th style="padding: 5px 8px; text-align: left;">Моды</th>
            <th style="padding: 5px 8px; text-align: left;">Частота</th>
            <th style="padding: 5px 8px; text-align: left;">Дельта %</th>
            <th style="padding: 5px 8px; text-align: left;">${isSphere ? 'Диаметр D' : 'L × D (мм)'}</th>
            <th style="padding: 5px 8px; text-align: left;">Подвес</th>
            <th style="padding: 5px 8px; text-align: left;">Рейтинг</th>
          </tr>
        </thead>
        <tbody>
          ${altRowsHtml}
        </tbody>
      </table>
    </div>

    <!-- Подвал -->
    <div style="margin-top: 18px; padding-top: 8px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 8.5px; color: #94a3b8;">
      <span>Рассчитано по теории упругости Лэмба, Похгаммера-Кри и акустомагнитной модели Виллари-Джоуля.</span>
      <span>Стр. 1 из 1</span>
    </div>
  `;

  document.body.appendChild(report);

  try {
    const canvas = await html2canvas(report, {
      scale: 2, // Высокое разрешение для кристальной четкости
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff'
    });

    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
    const fileGeoLabel = isSphere ? `sphere_D${best.opt_D.toFixed(1)}mm` : `${best.opt_L.toFixed(0)}x${best.opt_D.toFixed(1)}mm`;
    pdf.save(`resonator_passport_${material.id}_${fileGeoLabel}_${timestamp}.pdf`);
  } finally {
    document.body.removeChild(report);
  }
}


