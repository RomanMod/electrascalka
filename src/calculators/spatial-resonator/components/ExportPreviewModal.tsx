import React, { useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  X,
  Printer,
  Copy,
  Check,
  Download,
  Info,
  Layers,
  Sparkles,
  Zap,
  Activity,
  Calendar,
  ExternalLink
} from 'lucide-react';
import { ResonanceResult, MaterialPreset, GeometryShape } from '../types';
import { getWaveTypeTitle, generateTSVString } from '../utils/exporter';

interface ExportPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'pdf' | 'excel';
  bestMatch: ResonanceResult | null;
  allMatches: ResonanceResult[];
  material: MaterialPreset;
  fixType: string;
  waveType: string;
  geometryShape: GeometryShape;
  onDownloadPDF: () => Promise<void>;
  onDownloadCSV: () => void;
  isExportingPDF: boolean;
}

export const ExportPreviewModal: React.FC<ExportPreviewModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'pdf',
  bestMatch,
  allMatches,
  material,
  fixType,
  waveType,
  geometryShape,
  onDownloadPDF,
  onDownloadCSV,
  isExportingPDF
}) => {
  const [activeTab, setActiveTab] = useState<'pdf' | 'excel'>(initialTab);
  const [copied, setCopied] = useState(false);

  // Sync activeTab when modal reopens with a specific initialTab
  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setCopied(false);
    }
  }, [isOpen, initialTab]);

  if (!isOpen || !bestMatch) return null;

  const isSphere = geometryShape === 'sphere' || bestMatch.geometryShape === 'sphere';
  const bestFreqs = [bestMatch.f_p, bestMatch.f_s, bestMatch.f_i].filter(f => typeof f === 'number') as number[];
  const avgBestFreq = bestFreqs.length > 0 ? Math.round(bestFreqs.reduce((a, b) => a + b, 0) / bestFreqs.length) : 0;
  const nowFormatted = new Date().toLocaleString('ru-RU');

  const handleCopyTSV = async () => {
    try {
      const tsv = generateTSVString(allMatches, material, fixType, geometryShape);
      await navigator.clipboard.writeText(tsv);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.error('Ошибка копирования таблицы:', err);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-[#1e2227] border border-[#3e4451] rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Шапка модального окна */}
        <div className="p-3 sm:p-4 bg-[#21252b] border-b border-[#3e4451] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-blue-500/10 border border-blue-500/30 text-blue-400">
              {activeTab === 'pdf' ? <FileDown className="w-5 h-5 text-red-400" /> : <FileSpreadsheet className="w-5 h-5 text-green-400" />}
            </div>
            <div>
              <h3 className="font-bold text-white text-sm sm:text-base flex items-center gap-2">
                <span>Предпросмотр перед сохранением</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-normal bg-[#282c34] text-[#abb2bf] border border-[#3e4451]">
                  {activeTab === 'pdf' ? 'PDF Паспорт изделия' : 'Excel / CSV Таблица'}
                </span>
              </h3>
              <p className="text-[11px] text-[#7d8590] hidden sm:block">
                Проверьте визуальный паспорт и табличные данные перед выгрузкой на устройство
              </p>
            </div>
          </div>

          {/* Вкладки переключения PDF / Excel */}
          <div className="flex items-center gap-2">
            <div className="flex bg-[#171a1f] p-0.5 rounded-lg border border-[#3e4451]">
              <button
                onClick={() => setActiveTab('pdf')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition flex items-center gap-1.5 ${
                  activeTab === 'pdf'
                    ? 'bg-red-500/20 text-red-300 border border-red-500/40 shadow-xs font-semibold'
                    : 'text-[#7d8590] hover:text-white'
                }`}
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>PDF Паспорт</span>
              </button>
              <button
                onClick={() => setActiveTab('excel')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition flex items-center gap-1.5 ${
                  activeTab === 'excel'
                    ? 'bg-green-500/20 text-green-300 border border-green-500/40 shadow-xs font-semibold'
                    : 'text-[#7d8590] hover:text-white'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel / CSV</span>
              </button>
            </div>

            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#7d8590] hover:text-white hover:bg-[#3e4451] transition"
              title="Закрыть предпросмотр"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Основная рабочая область с прокруткой */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 bg-[#171a1f]">
          {activeTab === 'pdf' ? (
            /* ======================================================== */
            /* ПРЕДПРОСМОТР PDF ПАСПОРТА */
            /* ======================================================== */
            <div className="flex flex-col items-center">
              <div className="w-full max-w-[794px] bg-white text-[#0f172a] rounded-lg shadow-2xl border border-[#cbd5e1] p-6 sm:p-10 font-sans text-xs leading-relaxed transition-all">
                {/* Шапка паспорта */}
                <div className="border-b-2 border-blue-600 pb-3 mb-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h1 className="text-base sm:text-lg font-extrabold text-[#0f172a] uppercase tracking-wide">
                      Паспорт расчета пространственного резонатора {isSphere ? '(Сфера)' : '(Стержень)'}
                    </h1>
                    <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      AI Studio Resonator Lab
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                    <span>Сгенерировано: {nowFormatted}</span>
                    <span>•</span>
                    <span>ГОСТ 8.010-2013 / Модель Похгаммера-Кри</span>
                  </div>
                </div>

                {/* 1. Параметры материала и граничные условия */}
                <div className="mb-4">
                  <h2 className="text-[11px] sm:text-xs font-bold text-slate-800 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 inline-block"></span>
                    1. Параметры материала и граничные условия
                  </h2>
                  <table className="w-full border-collapse text-[10px] border border-slate-300">
                    <thead>
                      <tr className="bg-slate-800 text-white text-left">
                        <th className="p-1.5 px-2.5 w-[45%] font-semibold">Параметр</th>
                        <th className="p-1.5 px-2.5 w-[55%] font-semibold">Значение</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr className="bg-white">
                        <td className="p-1 px-2.5 font-medium text-slate-700">Материал сердечника</td>
                        <td className="p-1 px-2.5 font-bold text-slate-900">{material.nameRu}</td>
                      </tr>
                      <tr className="bg-slate-50">
                        <td className="p-1 px-2.5 text-slate-700">Геометрическая форма</td>
                        <td className="p-1 px-2.5 font-semibold text-blue-600">{isSphere ? '🟢 Упругая сфера (Шар)' : '🔷 Цилиндрический стержень'}</td>
                      </tr>
                      <tr className="bg-white">
                        <td className="p-1 px-2.5 text-slate-700">Продольная скорость звука V<sub>prod</sub></td>
                        <td className="p-1 px-2.5 font-semibold">{material.vProd} м/с</td>
                      </tr>
                      <tr className="bg-slate-50">
                        <td className="p-1 px-2.5 text-slate-700">Сдвиговая скорость звука V<sub>sdvig</sub></td>
                        <td className="p-1 px-2.5 font-semibold">{Math.round(material.vProd * material.vSdivgRatio)} м/с (коэф. {material.vSdivgRatio.toFixed(3)})</td>
                      </tr>
                      <tr className="bg-white">
                        <td className="p-1 px-2.5 text-slate-700">Плотность материала ρ</td>
                        <td className="p-1 px-2.5">{material.density} кг/м³</td>
                      </tr>
                      <tr className="bg-slate-50">
                        <td className="p-1 px-2.5 text-slate-700">Модуль Юнга E | Коэф. Пуассона ν</td>
                        <td className="p-1 px-2.5">{material.youngModulusGpa} ГПа | ν = {material.poissonRatio || 0.28}</td>
                      </tr>
                      <tr className="bg-white">
                        <td className="p-1 px-2.5 text-slate-700">Тип механического закрепления</td>
                        <td className="p-1 px-2.5 font-semibold text-blue-600">{fixType}</td>
                      </tr>
                      <tr className="bg-slate-50">
                        <td className="p-1 px-2.5 text-slate-700">Режим сведения типов волн</td>
                        <td className="p-1 px-2.5 font-semibold">{getWaveTypeTitle(waveType, isSphere)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* 2. Оптимальная геометрия и резонансные параметры (ГЛАВНЫЙ РЕЖИМ) */}
                <div className="mb-4">
                  <h2 className="text-[11px] sm:text-xs font-bold text-slate-800 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 inline-block"></span>
                    2. Оптимальная геометрия и резонансные параметры (ГЛАВНЫЙ РЕЖИМ)
                  </h2>
                  <table className="w-full border-collapse text-[10px] border border-slate-300">
                    <thead>
                      <tr className="bg-blue-600 text-white text-left">
                        <th className="p-1.5 px-2.5 w-[50%] font-semibold">Характеристика</th>
                        <th className="p-1.5 px-2.5 w-[50%] font-semibold">Расчетный показатель</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {isSphere ? (
                        <>
                          <tr className="bg-white">
                            <td className="p-1 px-2.5 font-medium text-slate-700">Расчетный диаметр сферы D</td>
                            <td className="p-1 px-2.5 font-bold text-slate-900">{bestMatch.opt_D.toFixed(2)} мм (R = {(bestMatch.opt_D / 2).toFixed(2)} мм)</td>
                          </tr>
                          <tr className="bg-slate-50">
                            <td className="p-1 px-2.5 text-slate-700">Объем и площадь поверхности</td>
                            <td className="p-1 px-2.5">V = {bestMatch.volumeCm3.toFixed(2)} см³ | S = {bestMatch.surfaceAreaCm2.toFixed(1)} см²</td>
                          </tr>
                        </>
                      ) : (
                        <>
                          <tr className="bg-white">
                            <td className="p-1 px-2.5 font-medium text-slate-700">Расчетная длина L</td>
                            <td className="p-1 px-2.5 font-bold text-slate-900">{bestMatch.opt_L.toFixed(2)} мм</td>
                          </tr>
                          <tr className="bg-slate-50">
                            <td className="p-1 px-2.5 font-medium text-slate-700">Расчетный диаметр D</td>
                            <td className="p-1 px-2.5 font-bold text-slate-900">{bestMatch.opt_D.toFixed(2)} мм</td>
                          </tr>
                          <tr className="bg-white">
                            <td className="p-1 px-2.5 text-slate-700">Отношение геометрии L / D</td>
                            <td className="p-1 px-2.5">{(bestMatch.opt_L / bestMatch.opt_D).toFixed(2)}</td>
                          </tr>
                        </>
                      )}
                      <tr className={isSphere ? 'bg-white' : 'bg-slate-50'}>
                        <td className="p-1 px-2.5 text-slate-700">Масса {isSphere ? 'сферы' : 'стержня'}</td>
                        <td className="p-1 px-2.5 font-semibold">{bestMatch.massGrams.toFixed(2)} г</td>
                      </tr>
                      <tr className={isSphere ? 'bg-slate-50' : 'bg-white'}>
                        <td className="p-1 px-2.5 font-medium text-slate-700">Резонансные моды {isSphere ? '(S₀ / S₂ / T₂)' : '(П / С / И)'}</td>
                        <td className="p-1 px-2.5 font-bold text-blue-600">{isSphere ? `S₀:${bestMatch.n} / S₂:${bestMatch.m} / T₂:${bestMatch.k}` : `П:${bestMatch.n} / С:${bestMatch.m} / И:${bestMatch.k}`}</td>
                      </tr>
                      <tr className={isSphere ? 'bg-white' : 'bg-slate-50'}>
                        <td className="p-1 px-2.5 font-medium text-slate-700">Частота сведения резонанса</td>
                        <td className="p-1 px-2.5 font-bold text-emerald-600">{avgBestFreq.toLocaleString('ru-RU')} Гц</td>
                      </tr>
                      <tr className={isSphere ? 'bg-slate-50' : 'bg-white'}>
                        <td className="p-1 px-2.5 text-slate-700">Численное схождение частот (Δf)</td>
                        <td className="p-1 px-2.5 font-semibold text-emerald-600">{(100 - bestMatch.match).toFixed(3)} %</td>
                      </tr>
                      <tr className={isSphere ? 'bg-white' : 'bg-slate-50'}>
                        <td className="p-1 px-2.5 font-medium text-slate-700">Точка / линия подвеса X</td>
                        <td className="p-1 px-2.5 font-bold text-amber-600">
                          {isSphere ? 'Узловая линия широты θ = ±54.7° (безимпедансный пояс)' : `${(bestMatch.best_x * bestMatch.opt_L).toFixed(1)} мм (${(bestMatch.best_x * 100).toFixed(1)}% от торца)`}
                        </td>
                      </tr>
                      <tr className={isSphere ? 'bg-slate-50' : 'bg-white'}>
                        <td className="p-1 px-2.5 text-slate-700">Согласованность узловых плоскостей</td>
                        <td className="p-1 px-2.5 font-semibold">{Math.round(bestMatch.node_score)} %</td>
                      </tr>
                      <tr className={isSphere ? 'bg-white' : 'bg-slate-50'}>
                        <td className="p-1 px-2.5 text-slate-700">Пространственная симметрия мод</td>
                        <td className={`p-1 px-2.5 font-semibold ${bestMatch.parityStatus === 'conflict' ? 'text-amber-600' : 'text-emerald-600'}`}>
                          {bestMatch.parityNote || (bestMatch.parityStatus === 'conflict' ? '⚠️ Несогласованная чётность' : '✅ Согласованная симметрия')}
                        </td>
                      </tr>
                      <tr className={isSphere ? 'bg-slate-50' : 'bg-white'}>
                        <td className="p-1 px-2.5 text-slate-700">Расчетная добротность Q</td>
                        <td className="p-1 px-2.5">~ {Math.round(bestMatch.estQFactor)}</td>
                      </tr>
                      <tr className={isSphere ? 'bg-white' : 'bg-slate-50'}>
                        <td className="p-1 px-2.5 text-slate-700">Время затухания сустейна τ</td>
                        <td className="p-1 px-2.5">~ {bestMatch.decayTimeSec >= 0.01 ? `${bestMatch.decayTimeSec.toFixed(2)} с` : `${(bestMatch.decayTimeSec * 1000).toFixed(1)} мс`}</td>
                      </tr>
                      {!isSphere && bestMatch.coilKExc !== undefined && !isNaN(bestMatch.coilKExc) && bestMatch.n !== '-' && (
                        <tr className="bg-white">
                          <td className="p-1 px-2.5 text-slate-700">КПД возбуждения катушкой K<sub>exc</sub></td>
                          <td className="p-1 px-2.5 font-semibold text-amber-600">
                            {bestMatch.coilKExc || 0}% (позиция F<sub>pos</sub>: {bestMatch.coilFPos || 0}%, ширина F<sub>width</sub>: {bestMatch.coilFWidth || 0}%)
                          </td>
                        </tr>
                      )}
                      <tr className="bg-blue-50">
                        <td className="p-1.5 px-2.5 font-bold text-blue-900">Итоговый полигармонический рейтинг</td>
                        <td className="p-1.5 px-2.5 font-extrabold text-blue-600">{bestMatch.joint_score.toFixed(1)} / 100</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* 3. Альтернативные точки резонанса */}
                <div className="mb-4">
                  <h2 className="text-[11px] sm:text-xs font-bold text-slate-800 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 inline-block"></span>
                    3. Альтернативные точки резонанса спектра
                  </h2>
                  <table className="w-full border-collapse text-[9px] border border-slate-300">
                    <thead>
                      <tr className="bg-slate-700 text-white text-left">
                        <th className="p-1 px-2">Узел</th>
                        <th className="p-1 px-2">Моды</th>
                        <th className="p-1 px-2">Частота</th>
                        <th className="p-1 px-2">Дельта %</th>
                        <th className="p-1 px-2">{isSphere ? 'Диаметр D' : 'L × D (мм)'}</th>
                        <th className="p-1 px-2">Подвес</th>
                        <th className="p-1 px-2">Рейтинг</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {allMatches.slice(0, 7).map((m, idx) => {
                        const freqs = [m.f_p, m.f_s, m.f_i].filter(f => typeof f === 'number') as number[];
                        const avgF = freqs.length > 0 ? Math.round(freqs.reduce((a, b) => a + b, 0) / freqs.length) : 0;
                        const modeLabel = isSphere ? `S₀:${m.n} S₂:${m.m} T₂:${m.k}` : `П:${m.n} С:${m.m} И:${m.k}`;
                        const dimLabel = isSphere ? `Ø ${m.opt_D.toFixed(1)} мм` : `${m.opt_L.toFixed(1)} × ${m.opt_D.toFixed(1)} мм`;
                        const podvesLabel = isSphere ? `θ = 54.7°` : `${(m.best_x * m.opt_L).toFixed(1)} мм`;
                        return (
                          <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                            <td className={`p-1 px-2 font-semibold ${idx === 0 ? 'text-blue-600' : 'text-slate-700'}`}>
                              {idx === 0 ? 'Главный' : `Узел ${idx}`}
                            </td>
                            <td className="p-1 px-2 font-mono">{modeLabel}</td>
                            <td className="p-1 px-2 font-semibold">{avgF.toLocaleString('ru-RU')} Гц</td>
                            <td className="p-1 px-2 text-emerald-600">{(100 - m.match).toFixed(3)} %</td>
                            <td className="p-1 px-2">{dimLabel}</td>
                            <td className="p-1 px-2 text-amber-600">{podvesLabel}</td>
                            <td className="p-1 px-2 font-bold text-blue-600">{m.joint_score.toFixed(1)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Подвал документа */}
                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between text-[8px] text-slate-400">
                  <span>Рассчитано по теории упругости Лэмба, Похгаммера-Кри и акустомагнитной модели Виллари-Джоуля.</span>
                  <span>Лист 1 / 1</span>
                </div>
              </div>
            </div>
          ) : (
            /* ======================================================== */
            /* ПРЕДПРОСМОТР ТАБЛИЦЫ EXCEL / CSV */
            /* ======================================================== */
            <div className="flex flex-col gap-3">
              {/* Карточка сводки метаданных экспорта */}
              <div className="bg-[#21252b] p-3 rounded-lg border border-[#3e4451] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: material.color3D || '#4c8edf' }} />
                  <span className="font-bold text-white">{material.nameRu}</span>
                  <span className="text-[#7d8590]">|</span>
                  <span className="text-[#abb2bf]">{isSphere ? 'Сфера' : 'Стержень'}</span>
                  <span className="text-[#7d8590]">|</span>
                  <span className="text-[#abb2bf]">{fixType}</span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#7d8590]">
                  <span>Записей: <strong className="text-white">{allMatches.length}</strong></span>
                  <span>Разделитель: <strong className="text-white">Точка с запятой (;)</strong></span>
                  <span>Кодировка: <strong className="text-emerald-400">UTF-8 with BOM</strong></span>
                </div>
              </div>

              {/* Таблица Excel */}
              <div className="border border-[#3e4451] rounded-lg overflow-x-auto bg-[#21252b] max-h-[55vh]">
                <table className="w-full text-xs text-left border-collapse whitespace-nowrap">
                  <thead className="sticky top-0 z-10 bg-[#282c34] text-[#abb2bf] text-[11px] font-semibold border-b border-[#3e4451] shadow-xs">
                    <tr>
                      <th className="p-2 border-r border-[#3e4451] text-center w-12">#</th>
                      <th className="p-2 border-r border-[#3e4451]">Ранг</th>
                      <th className="p-2 border-r border-[#3e4451]">{isSphere ? 'Моды (S₀ / S₂ / T₂)' : 'Моды (П / С / И)'}</th>
                      <th className="p-2 border-r border-[#3e4451] text-amber-300">Частота f_рез (Гц)</th>
                      <th className="p-2 border-r border-[#3e4451]">{isSphere ? 'Диаметр D (мм)' : 'L × D (мм)'}</th>
                      <th className="p-2 border-r border-[#3e4451]">Масса (г)</th>
                      <th className="p-2 border-r border-[#3e4451] text-emerald-400">Схождение Δ (%)</th>
                      <th className="p-2 border-r border-[#3e4451]">Узлы (%)</th>
                      <th className="p-2 border-r border-[#3e4451] text-amber-400">{isSphere ? 'Узел подвеса' : 'Подвес X (мм)'}</th>
                      <th className="p-2 border-r border-[#3e4451]">КПД K_exc</th>
                      <th className="p-2 border-r border-[#3e4451]">Добротность Q</th>
                      <th className="p-2 border-r border-[#3e4451]">Сустейн τ</th>
                      <th className="p-2 text-right pr-3 font-bold text-blue-400">Рейтинг</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#3e4451]/60 text-[11px] text-[#e6edf3]">
                    {allMatches.map((r, idx) => {
                      const isMain = idx === 0;
                      const matchFreq = typeof r.f_p === 'number' ? r.f_p : (typeof r.f_s === 'number' ? r.f_s : (typeof r.f_i === 'number' ? r.f_i : 0));
                      const modeLabel = isSphere ? `S₀:${r.n} S₂:${r.m} T₂:${r.k}` : `П:${r.n} С:${r.m} И:${r.k}`;
                      const dimLabel = isSphere ? `Ø ${r.opt_D.toFixed(2)}` : `${r.opt_L.toFixed(1)} × ${r.opt_D.toFixed(1)}`;
                      const podvesLabel = isSphere ? `θ = 54.7°` : `${(r.best_x * r.opt_L).toFixed(1)} мм`;

                      return (
                        <tr
                          key={idx}
                          className={`transition hover:bg-[#2c313a] ${
                            isMain ? 'bg-blue-600/15 font-semibold' : (idx % 2 === 0 ? 'bg-[#21252b]' : 'bg-[#1b1e23]')
                          }`}
                        >
                          <td className="p-2 border-r border-[#3e4451] text-center text-[#7d8590]">{idx + 1}</td>
                          <td className="p-2 border-r border-[#3e4451]">
                            {isMain ? (
                              <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/40 text-[10px] font-bold">
                                ГЛАВНЫЙ
                              </span>
                            ) : (
                              <span className="text-[#abb2bf]">Узел {idx}</span>
                            )}
                          </td>
                          <td className="p-2 border-r border-[#3e4451] font-mono text-[10.5px]">{modeLabel}</td>
                          <td className="p-2 border-r border-[#3e4451] font-mono font-bold text-amber-300">
                            {matchFreq > 0 ? Math.round(matchFreq).toLocaleString('ru-RU') : '-'}
                          </td>
                          <td className="p-2 border-r border-[#3e4451] font-mono">{dimLabel}</td>
                          <td className="p-2 border-r border-[#3e4451]">{r.massGrams.toFixed(1)}</td>
                          <td className="p-2 border-r border-[#3e4451] font-mono text-emerald-400">{(100 - r.match).toFixed(3)}%</td>
                          <td className="p-2 border-r border-[#3e4451]">{Math.round(r.node_score)}%</td>
                          <td className="p-2 border-r border-[#3e4451] text-amber-300">{podvesLabel}</td>
                          <td className="p-2 border-r border-[#3e4451] text-[#abb2bf]">{r.coilKExc !== undefined && r.n !== '-' ? `${r.coilKExc}%` : '-'}</td>
                          <td className="p-2 border-r border-[#3e4451]">~ {Math.round(r.estQFactor)}</td>
                          <td className="p-2 border-r border-[#3e4451]">{r.decayTimeSec >= 0.01 ? `${r.decayTimeSec.toFixed(2)} с` : `${(r.decayTimeSec * 1000).toFixed(1)} мс`}</td>
                          <td className="p-2 text-right pr-3 font-bold text-blue-400">{r.joint_score.toFixed(1)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Информационный бейдж про совместимость с Excel */}
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
                <Info className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>
                  Файл экспортируется в стандартном формате <strong>CSV (разделитель точка с запятой)</strong> с байтовой меткой <strong>UTF-8 BOM</strong>, что гарантирует корректное открытие русских символов и чисел в Microsoft Excel, LibreOffice Calc, Numbers и Google Таблицах.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Подвал модального окна с кнопками действий */}
        <div className="p-3 sm:p-4 bg-[#21252b] border-t border-[#3e4451] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-[#7d8590]">
            <span className="hidden sm:inline">Файл будет сформирован и сохранен на ваш диск</span>
          </div>

          <div className="flex items-center gap-2">
            {activeTab === 'pdf' ? (
              <>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-3 py-1.5 bg-[#282c34] hover:bg-[#3e4451] text-[#e6edf3] border border-[#3e4451] rounded-lg text-xs font-medium transition flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5 text-blue-400" />
                  <span>Печать</span>
                </button>
                <button
                  type="button"
                  onClick={onDownloadPDF}
                  disabled={isExportingPDF}
                  className="px-4 py-1.5 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Download className={`w-3.5 h-3.5 ${isExportingPDF ? 'animate-bounce' : ''}`} />
                  <span>{isExportingPDF ? 'Формирование PDF...' : '💾 Скачать PDF Паспорт'}</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleCopyTSV}
                  className="px-3 py-1.5 bg-[#282c34] hover:bg-[#3e4451] text-[#e6edf3] border border-[#3e4451] rounded-lg text-xs font-medium transition flex items-center gap-1.5 cursor-pointer"
                  title="Скопировать таблицу для прямой вставки (Ctrl+V) в Excel или Google Таблицы"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5 text-blue-400" />}
                  <span>{copied ? 'Скопировано!' : '📋 Копировать для Excel'}</span>
                </button>
                <button
                  type="button"
                  onClick={onDownloadCSV}
                  className="px-4 py-1.5 bg-green-600 hover:bg-green-500 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>📥 Скачать Excel (.CSV)</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 bg-[#282c34] hover:bg-[#3e4451] text-[#abb2bf] hover:text-white border border-[#3e4451] rounded-lg text-xs transition"
            >
              Закрыть
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
