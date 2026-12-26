import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Chart, registerables } from 'chart.js';
import {
  MATERIALS,
  MaterialPreset,
  ResonanceResult,
  GeometryShape
} from './types';
import {
  getFlexFactor,
  parseRange,
  getNodesAndAntinodes,
  calculateCoilEfficiency,
  getCoilPresetPosition,
  getSphereRadialRoot,
  getSphereSpheroidalRoot,
  getSphereToroidalRoot
} from './utils/physics';
import { exportToCSV, exportToPDF } from './utils/exporter';
import {
  loadSettings,
  saveSettings,
  clearSettings,
  DEFAULT_SETTINGS,
  loadSavedProfiles,
  saveProfiles,
  SavedProfile,
  ResonatorSettings
} from './utils/storage';
import { RodVisualizer3D } from './components/RodVisualizer3D';
import { ProofsAndTestsModal } from './components/ProofsAndTestsModal';
import { KnowledgeWikiModal } from './components/KnowledgeWikiModal';
import { ExportPreviewModal } from './components/ExportPreviewModal';
import { KExcTooltip } from './components/KExcTooltip';
import {
  Sun,
  Moon,
  FileDown,
  FileSpreadsheet,
  Layers,
  Activity,
  Maximize2,
  Minimize2,
  HelpCircle,
  Volume2,
  Info,
  Radio,
  Zap,
  Sliders,
  AlertTriangle,
  RotateCcw,
  Save,
  Bookmark,
  Check,
  Download,
  Upload,
  X,
  Trash2,
  Clock,
  ShieldCheck,
  BookOpen,
  Wifi,
  WifiOff,
  CircleDot,
  ArrowLeft,
  FileText
} from 'lucide-react';

Chart.register(...registerables);

export default function App() {
  const initialSettings = useMemo(() => loadSettings(), []);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => initialSettings.theme || 'dark');
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(() => initialSettings.selectedMaterialId || 'steel_st3');
  const [geometryShape, setGeometryShape] = useState<GeometryShape>(() => initialSettings.geometryShape || 'rod');

  // Параметры геометрии и акустики
  const [waveType, setWaveType] = useState<string>(() => initialSettings.waveType || '3');
  const [fixMode, setFixMode] = useState<string>(() => initialSettings.fixMode || 'free');
  const [targetMode, setTargetMode] = useState<string>(() => initialSettings.targetMode || 'Auto');
  const [minNodeMatch, setMinNodeMatch] = useState<number>(() => initialSettings.minNodeMatch ?? 0);
  const [inputL, setInputL] = useState<string>(() => initialSettings.inputL || '250-300');
  const [inputD, setInputD] = useState<string>(() => initialSettings.inputD || '15-20');
  const [vProd, setVProd] = useState<number>(() => initialSettings.vProd || 5150);
  const [vSdivgRatio, setVSdivgRatio] = useState<number>(() => initialSettings.vSdivgRatio || 0.552);
  const [density, setDensity] = useState<number>(() => initialSettings.density || 7850);
  const [fixType, setFixType] = useState<string>(() => initialSettings.fixType || 'Свободный');
  const [spectrumLimit, setSpectrumLimit] = useState<number>(() => initialSettings.spectrumLimit || 15);

  // Чекбоксы отображения волн
  const [showP, setShowP] = useState<boolean>(() => initialSettings.showP ?? true);
  const [showS, setShowS] = useState<boolean>(() => initialSettings.showS ?? true);
  const [showI, setShowI] = useState<boolean>(() => initialSettings.showI ?? true);
  const [showConv, setShowConv] = useState<boolean>(() => initialSettings.showConv ?? true);

  // Слайдер зажима / положения нитей
  const [clampSliderVal, setClampSliderVal] = useState<number>(() => initialSettings.clampSliderVal || 224);

  // Параметры катушки раскачки (магнитострикция / электроакустика)
  const [coilPreset, setCoilPreset] = useState<'center' | 'left' | 'right' | 'custom'>(() => initialSettings.coilPreset || 'center');
  const [coilX0, setCoilX0] = useState<number>(() => initialSettings.coilX0 || 137.5); // мм (центр катушки)
  const [coilW, setCoilW] = useState<number>(() => initialSettings.coilW || 20); // мм (ширина намотки катушки)
  const [showCoil, setShowCoil] = useState<boolean>(() => initialSettings.showCoil ?? true);
  const [applyCoilToSpectrum, setApplyCoilToSpectrum] = useState<boolean>(() => initialSettings.applyCoilToSpectrum ?? true);

  // Масштабирование графика
  const [zoomPercent, setZoomPercent] = useState<number>(() => initialSettings.zoomPercent || 100);
  const [panPercent, setPanPercent] = useState<number>(() => initialSettings.panPercent || 0);
  const [chartInfoText, setChartInfoText] = useState<string>('Нажмите на любой столбец графика, чтобы увидеть детали');

  // Флаг отображения 3D
  const [show3DVisualizer, setShow3DVisualizer] = useState<boolean>(() => initialSettings.show3DVisualizer ?? true);

  // Статус автосохранения и модальное окно профилей
  const [saveTime, setSaveTime] = useState<string>('');
  const [showProfilesModal, setShowProfilesModal] = useState<boolean>(false);
  const [showProofsModal, setShowProofsModal] = useState<boolean>(false);
  const [showWikiModal, setShowWikiModal] = useState<boolean>(false);
  const [wikiInitialArticle, setWikiInitialArticle] = useState<string | null>(null);
  const [savedProfiles, setSavedProfiles] = useState<SavedProfile[]>(() => loadSavedProfiles());
  const [newProfileName, setNewProfileName] = useState<string>('');
  const [showResetConfirm, setShowResetConfirm] = useState<boolean>(false);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [exportModalTab, setExportModalTab] = useState<'pdf' | 'excel'>('pdf');
  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(() => typeof navigator !== 'undefined' ? navigator.onLine : true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openWiki = (articleId?: string) => {
    setWikiInitialArticle(articleId || null);
    setShowWikiModal(true);
  };

  // Отслеживание онлайн/офлайн статуса
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Refs
  const rodCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstanceRef = useRef<Chart | null>(null);

  // Отслеживание изменения размеров окна для плавной перерисовки Canvas на мобильных и планшетах
  const [canvasDimensions, setCanvasDimensions] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  useEffect(() => {
    const updateSize = () => {
      if (rodCanvasRef.current) {
        setCanvasDimensions({
          width: rodCanvasRef.current.clientWidth,
          height: rodCanvasRef.current.clientHeight
        });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    window.addEventListener('orientationchange', updateSize);
    return () => {
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('orientationchange', updateSize);
    };
  }, []);

  // Применение темы к root элементу
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  // Автоматическое сохранение всех настроек в localStorage
  useEffect(() => {
    saveSettings({
      theme,
      selectedMaterialId,
      geometryShape,
      waveType,
      fixMode,
      targetMode,
      inputL,
      inputD,
      vProd,
      vSdivgRatio,
      density,
      fixType,
      spectrumLimit,
      showP,
      showS,
      showI,
      showConv,
      clampSliderVal,
      coilPreset,
      coilX0,
      coilW,
      showCoil,
      applyCoilToSpectrum,
      zoomPercent,
      panPercent,
      show3DVisualizer,
      minNodeMatch
    });

    const now = new Date();
    setSaveTime(`${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`);
  }, [
    theme,
    selectedMaterialId,
    geometryShape,
    waveType,
    fixMode,
    targetMode,
    minNodeMatch,
    inputL,
    inputD,
    vProd,
    vSdivgRatio,
    density,
    fixType,
    spectrumLimit,
    showP,
    showS,
    showI,
    showConv,
    clampSliderVal,
    coilPreset,
    coilX0,
    coilW,
    showCoil,
    applyCoilToSpectrum,
    zoomPercent,
    panPercent,
    show3DVisualizer
  ]);

  // Текущий выбранный материал (всегда строго синхронизирован с пользовательскими параметрами vProd, density, vSdivgRatio)
  const currentMaterial: MaterialPreset = useMemo(() => {
    const found = MATERIALS.find(m => m.id === selectedMaterialId);
    const base = found || {
      id: 'custom',
      name: 'Custom',
      nameRu: 'Пользовательский материал',
      vProd,
      vSdivgRatio,
      density,
      youngModulusGpa: 200,
      poissonRatio: 0.28,
      internalQ: 1500,
      description: 'Пользовательские физико-механические параметры'
    };

    // Проверяем, изменились ли физические параметры относительно исходного пресета
    const isModified = found ? (
      Math.abs(found.vProd - vProd) > 0.1 ||
      Math.abs(found.vSdivgRatio - vSdivgRatio) > 0.001 ||
      Math.abs(found.density - density) > 0.1
    ) : true;

    // Рассчитываем актуальный модуль Юнга: E = rho * vProd^2 (в ГПа)
    const calcYoungGpa = (density > 0 && vProd > 0)
      ? Math.round((density * vProd * vProd) / 1e9)
      : base.youngModulusGpa;

    return {
      ...base,
      id: isModified ? 'custom' : base.id,
      nameRu: isModified ? (found ? `${found.nameRu} (модиф.)` : 'Пользовательский материал') : base.nameRu,
      vProd,
      vSdivgRatio,
      density,
      youngModulusGpa: calcYoungGpa > 0 ? calcYoungGpa : base.youngModulusGpa
    };
  }, [selectedMaterialId, vProd, vSdivgRatio, density]);

  // Смена материала
  const handleMaterialChange = (matId: string) => {
    setSelectedMaterialId(matId);
    const m = MATERIALS.find(mat => mat.id === matId);
    if (m && m.id !== 'custom') {
      setVProd(m.vProd);
      setVSdivgRatio(m.vSdivgRatio);
      setDensity(m.density);
    }
  };

  // Переключение темы
  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
  };

  // Шаговые стрелки
  const adjustValue = (type: 'L' | 'D' | 'V', direction: number) => {
    if (type === 'L') {
      const step = 1.0;
      if (inputL.includes('-')) {
        const parts = inputL.split('-');
        let min = parseFloat(parts[0]);
        let max = parseFloat(parts[1]);
        if (!isNaN(min) && !isNaN(max)) {
          min = Math.max(0.1, min + direction * step);
          max = Math.max(min + 0.1, max + direction * step);
          setInputL(`${min.toFixed(1)}-${max.toFixed(1)}`);
        }
      } else {
        const val = parseFloat(inputL);
        if (!isNaN(val)) setInputL(Math.max(0.1, val + direction * step).toFixed(1));
      }
    } else if (type === 'D') {
      const step = 0.1;
      if (inputD.includes('-')) {
        const parts = inputD.split('-');
        let min = parseFloat(parts[0]);
        let max = parseFloat(parts[1]);
        if (!isNaN(min) && !isNaN(max)) {
          min = Math.max(0.1, min + direction * step);
          max = Math.max(min + 0.1, max + direction * step);
          setInputD(`${min.toFixed(1)}-${max.toFixed(1)}`);
        }
      } else {
        const val = parseFloat(inputD);
        if (!isNaN(val)) setInputD(Math.max(0.1, val + direction * step).toFixed(1));
      }
    } else if (type === 'V') {
      setVProd(prev => Math.max(500, prev + direction * 50));
      setSelectedMaterialId('custom');
    }
  };

  // Обновление строк ввода при переключении режима фиксации L/D
  const handleFixModeChange = (newMode: string) => {
    setFixMode(newMode);
    let valL = inputL.trim();
    let valD = inputD.trim();

    if (newMode === 'L') {
      if (valL.includes('-')) setInputL(valL.split('-')[0]);
      if (!valD.includes('-')) {
        const numD = parseFloat(valD) || 15;
        setInputD(`${numD}-${numD + 5}`);
      }
    } else if (newMode === 'D') {
      if (valD.includes('-')) setInputD(valD.split('-')[0]);
      if (!valL.includes('-')) {
        const numL = parseFloat(valL) || 250;
        setInputL(`${numL}-${numL + 50}`);
      }
    } else {
      if (!valL.includes('-')) {
        const numL = parseFloat(valL) || 250;
        setInputL(`${numL}-${numL + 50}`);
      }
      if (!valD.includes('-')) {
        const numD = parseFloat(valD) || 15;
        setInputD(`${numD}-${numD + 5}`);
      }
    }
  };

  // Применение полного набора настроек
  const applySettings = (s: Partial<ResonatorSettings>) => {
    if (s.theme) setTheme(s.theme);
    if (s.selectedMaterialId) setSelectedMaterialId(s.selectedMaterialId);
    if (s.geometryShape) setGeometryShape(s.geometryShape);
    if (s.waveType) setWaveType(s.waveType);
    if (s.fixMode) setFixMode(s.fixMode);
    if (s.targetMode) setTargetMode(s.targetMode);
    if (s.minNodeMatch !== undefined) setMinNodeMatch(s.minNodeMatch);
    if (s.inputL) setInputL(s.inputL);
    if (s.inputD) setInputD(s.inputD);
    if (s.vProd !== undefined) setVProd(s.vProd);
    if (s.vSdivgRatio !== undefined) setVSdivgRatio(s.vSdivgRatio);
    if (s.density !== undefined) setDensity(s.density);
    if (s.fixType) setFixType(s.fixType);
    if (s.spectrumLimit !== undefined) setSpectrumLimit(s.spectrumLimit);
    if (s.showP !== undefined) setShowP(s.showP);
    if (s.showS !== undefined) setShowS(s.showS);
    if (s.showI !== undefined) setShowI(s.showI);
    if (s.showConv !== undefined) setShowConv(s.showConv);
    if (s.clampSliderVal !== undefined) setClampSliderVal(s.clampSliderVal);
    if (s.coilPreset) setCoilPreset(s.coilPreset);
    if (s.coilX0 !== undefined) setCoilX0(s.coilX0);
    if (s.coilW !== undefined) setCoilW(s.coilW);
    if (s.showCoil !== undefined) setShowCoil(s.showCoil);
    if (s.applyCoilToSpectrum !== undefined) setApplyCoilToSpectrum(s.applyCoilToSpectrum);
    if (s.zoomPercent !== undefined) setZoomPercent(s.zoomPercent);
    if (s.panPercent !== undefined) setPanPercent(s.panPercent);
    if (s.show3DVisualizer !== undefined) setShow3DVisualizer(s.show3DVisualizer);
  };

  // Сброс всех настроек к заводским
  const handleResetDefaults = () => {
    clearSettings();
    applySettings(DEFAULT_SETTINGS);
    setShowResetConfirm(false);
  };

  // Сохранение именованного профиля
  const handleSaveCurrentProfile = () => {
    if (!newProfileName.trim()) return;
    const newProf: SavedProfile = {
      id: 'prof_' + Date.now(),
      name: newProfileName.trim(),
      date: new Date().toLocaleDateString('ru-RU') + ' ' + new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
      settings: {
        theme,
        selectedMaterialId,
        geometryShape,
        waveType,
        fixMode,
        targetMode,
        inputL,
        inputD,
        vProd,
        vSdivgRatio,
        density,
        fixType,
        spectrumLimit,
        showP,
        showS,
        showI,
        showConv,
        clampSliderVal,
        coilPreset,
        coilX0,
        coilW,
        showCoil,
        applyCoilToSpectrum,
        zoomPercent,
        panPercent,
        show3DVisualizer,
        minNodeMatch
      }
    };
    const updated = [newProf, ...savedProfiles];
    setSavedProfiles(updated);
    saveProfiles(updated);
    setNewProfileName('');
  };

  // Удаление профиля
  const handleDeleteProfile = (id: string) => {
    const updated = savedProfiles.filter(p => p.id !== id);
    setSavedProfiles(updated);
    saveProfiles(updated);
  };

  // Экспорт настроек в JSON
  const handleExportJSON = () => {
    const data = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      currentSettings: {
        theme,
        selectedMaterialId,
        geometryShape,
        waveType,
        fixMode,
        targetMode,
        minNodeMatch,
        inputL,
        inputD,
        vProd,
        vSdivgRatio,
        density,
        fixType,
        spectrumLimit,
        showP,
        showS,
        showI,
        showConv,
        clampSliderVal,
        coilPreset,
        coilX0,
        coilW,
        showCoil,
        applyCoilToSpectrum,
        zoomPercent,
        panPercent,
        show3DVisualizer
      },
      profiles: savedProfiles
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resonator_settings_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Импорт настроек из JSON
  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        if (parsed.currentSettings) {
          applySettings(parsed.currentSettings);
        }
        if (Array.isArray(parsed.profiles)) {
          setSavedProfiles(parsed.profiles);
          saveProfiles(parsed.profiles);
        }
      } catch (err) {
        console.error('Ошибка при чтении JSON:', err);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Экспорт подробного PDF-паспорта
  const handleExportPDF = async () => {
    if (!bestMatch || isExportingPDF) return;
    setIsExportingPDF(true);
    try {
      await exportToPDF(bestMatch, calculationResults.bestMatches, currentMaterial, fixType, waveType, geometryShape);
    } catch (err) {
      console.error('Ошибка экспорта PDF:', err);
    } finally {
      setIsExportingPDF(false);
    }
  };

  // Оптимизированный расчет акустических резонансных мод стержня (геометрия L, D, узлы)
  const rawCalculationResults = useMemo(() => {
    const isSingleP = waveType === "1_p";
    const isSingleS = waveType === "1_s";
    const isSingleI = waveType === "1_i";
    const isProdSvig = waveType === "2_ps";
    const isProdIzgib = waveType === "2_pi";
    const isSvigIzgib = waveType === "2_si";
    const isThreeWaves = !isSingleP && !isSingleS && !isSingleI && !isProdSvig && !isProdIzgib && !isSvigIzgib;

    const boundsL = parseRange(inputL);
    const boundsD = parseRange(inputD);

    if (isNaN(boundsL.min) || isNaN(boundsD.min) || isNaN(vProd) || boundsL.min <= 0 || boundsD.min <= 0 || vProd <= 0) {
      return { bestMatches: [], best: null, f1_prod: 0, f1_shear: 0, f1_bend: 0 };
    }

    const v_sdvig = vProd * vSdivgRatio;
    const matches: ResonanceResult[] = [];
    const isFree = fixType.includes("Свободный");
    const isConsole = fixType.includes("Консоль");
    const isZadelka = fixType.includes("Заделка");

    if (geometryShape === 'sphere') {
      const nu = currentMaterial.poissonRatio || 0.28;
      const baseDiameter = (boundsD.min + boundsD.max) / 2;

      // Фундаментальные 1-е моды сферы
      const f1_prod = Math.round((getSphereRadialRoot(1, nu) * vProd) / (Math.PI * boundsD.min));
      const f1_shear = Math.round((getSphereSpheroidalRoot(1, nu) * v_sdvig) / (Math.PI * boundsD.min));
      const f1_bend = Math.round((getSphereToroidalRoot(1) * v_sdvig) / (Math.PI * boundsD.min));

      const n_max = (targetMode !== "Auto" && !isNaN(parseInt(targetMode))) ? parseInt(targetMode) : 10;
      const n_min = (targetMode !== "Auto" && !isNaN(parseInt(targetMode))) ? parseInt(targetMode) : 1;

      for (let n = n_min; n <= n_max; n++) {
        for (let m = 1; m <= 12; m++) {
          for (let k = 1; k <= 12; k++) {
            const rootP = getSphereRadialRoot(n, nu);
            const rootS = getSphereSpheroidalRoot(m, nu);
            const rootI = getSphereToroidalRoot(k);

            const f_p = (rootP * vProd) / (Math.PI * baseDiameter);
            const f_s = isProdIzgib ? 0 : (rootS * v_sdvig) / (Math.PI * baseDiameter);
            const f_i = isProdSvig ? 0 : (rootI * v_sdvig) / (Math.PI * baseDiameter);

            let match_percent = 0;
            if (isThreeWaves) {
              const avg = (f_p + f_s + f_i) / 3;
              match_percent = (1 - (Math.max(Math.abs(f_p - avg), Math.abs(f_s - avg), Math.abs(f_i - avg)) / avg)) * 100;
            } else if (isProdSvig) {
              match_percent = (1 - (Math.abs(f_p - f_s) / ((f_p + f_s) / 2))) * 100;
            } else if (isProdIzgib) {
              match_percent = (1 - (Math.abs(f_p - f_i) / ((f_p + f_i) / 2))) * 100;
            } else if (isSvigIzgib) {
              match_percent = (1 - (Math.abs(f_s - f_i) / ((f_s + f_i) / 2))) * 100;
            } else if (isSingleP || isSingleS || isSingleI) {
              match_percent = 100;
            }

            if (match_percent < 20 && !isSingleP && !isSingleS && !isSingleI) continue;

            const radius_m = baseDiameter / 2;
            const volume_m3 = (4 / 3) * Math.PI * Math.pow(radius_m, 3);
            const volumeCm3 = volume_m3 * 1e6;
            const massGrams = volume_m3 * density * 1000;
            const surfaceAreaCm2 = 4 * Math.PI * Math.pow(radius_m, 2) * 1e4;

            const baseQ = currentMaterial.internalQ || 2200;
            const estQFactor = Math.round(baseQ * 1.15);
            const avgFreq = (f_p + (f_s || f_p) + (f_i || f_p)) / 3;
            const decayTimeSec = estQFactor / (Math.PI * Math.max(100, avgFreq));
            const radiationLossW = Math.max(0.0005, (surfaceAreaCm2 / 100) * (avgFreq / 1000) * 0.008);

            const isParityMatched = (n % 2 === m % 2);
            const node_score = isParityMatched ? 96 : 75;
            const joint_score = match_percent * 0.6 + node_score * 0.4;

            matches.push({
              n: isSingleS || isSingleI ? "-" : n,
              m: isSingleP || isSingleI || isProdIzgib ? "-" : m,
              k: isSingleP || isSingleS || isProdSvig ? "-" : k,
              f_p: isSingleS || isSingleI ? "-" : f_p,
              f_s: isSingleP || isSingleI || isProdIzgib ? "-" : f_s,
              f_i: isSingleP || isSingleS || isProdSvig ? "-" : f_i,
              opt_L: baseDiameter * 1000,
              opt_D: baseDiameter * 1000,
              geometryShape: 'sphere',
              match: match_percent,
              node_score,
              node_error: 0,
              best_x: 0.224, // Узловой пояс θ ≈ 54.7°
              joint_score,
              massGrams,
              volumeCm3,
              surfaceAreaCm2,
              estQFactor,
              decayTimeSec,
              radiationLossW,
              coilFPos: 0,
              coilFWidth: 0,
              coilKExc: 0,
              parityStatus: isParityMatched ? 'matched' : 'conflict',
              parityNote: isParityMatched ? 'Сферическая гармоника (Лэмб): симметрия согласована' : 'Сферическая гармоника: разные четности мод'
            });
          }
        }
      }

      const validMatches = minNodeMatch > 0 ? matches.filter(m => m.node_score >= minNodeMatch) : matches;
      validMatches.sort((a, b) => b.joint_score - a.joint_score);
      const best = validMatches.length > 0 ? validMatches[0] : (matches.length > 0 ? matches[0] : null);
      return { bestMatches: (validMatches.length > 0 ? validMatches : matches).slice(0, 30), best, f1_prod, f1_shear, f1_bend };
    }

    if (isSingleP) {
      let n_start = 1, n_end = 25;
      if (targetMode !== "Auto" && !isNaN(parseInt(targetMode))) {
        n_start = parseInt(targetMode);
        n_end = parseInt(targetMode);
      }
      for (let n = n_start; n <= n_end; n++) {
        const opt_L = fixMode === 'L' ? boundsL.min : (boundsL.min + boundsL.max) / 2;
        const opt_D = fixMode === 'D' ? boundsD.min : (boundsD.min + boundsD.max) / 2;
        const f_p = (n * vProd) / (2 * opt_L);
        const pNodes = getNodesAndAntinodes('P', fixType, n).nodes;
        let optimalX = 0.224;
        let node_score = 100;
        if (isFree) {
          if (pNodes.length > 0) optimalX = pNodes[0];
        } else if (isConsole) {
          optimalX = 0.0;
          node_score = 90;
        } else if (isZadelka) {
          optimalX = 0.5;
        }
        const radius_m = opt_D / 2;
        const length_m = opt_L;
        const volume_m3 = Math.PI * Math.pow(radius_m, 2) * length_m;
        const volumeCm3 = volume_m3 * 1e6;
        const massGrams = volume_m3 * density * 1000;
        const surfaceAreaCm2 = (2 * Math.PI * radius_m * length_m + 2 * Math.PI * Math.pow(radius_m, 2)) * 1e4;
        const baseQ = currentMaterial.internalQ || 1800;
        const estQFactor = Math.round(baseQ);
        const decayTimeSec = estQFactor / (Math.PI * Math.max(100, f_p));
        const radiationLossW = Math.max(0.001, (surfaceAreaCm2 / 100) * (f_p / 1000) * 0.015);
        matches.push({
          n,
          m: "-",
          k: "-",
          f_p,
          f_s: "-",
          f_i: "-",
          opt_L: opt_L * 1000,
          opt_D: opt_D * 1000,
          match: 100,
          node_score,
          node_error: 0,
          best_x: optimalX,
          joint_score: 100 * 0.55 + node_score * 0.45,
          massGrams,
          volumeCm3,
          surfaceAreaCm2,
          estQFactor,
          decayTimeSec,
          radiationLossW,
          coilFPos: 0,
          coilFWidth: 0,
          coilKExc: 0,
          parityStatus: 'single',
          parityNote: 'Одиночная мода (П)'
        });
      }
    } else if (isSingleS) {
      let m_start = 1, m_end = 25;
      if (targetMode !== "Auto" && !isNaN(parseInt(targetMode))) {
        m_start = parseInt(targetMode);
        m_end = parseInt(targetMode);
      }
      for (let m = m_start; m <= m_end; m++) {
        const opt_L = fixMode === 'L' ? boundsL.min : (boundsL.min + boundsL.max) / 2;
        const opt_D = fixMode === 'D' ? boundsD.min : (boundsD.min + boundsD.max) / 2;
        const f_s = (m * v_sdvig) / (2 * opt_L);
        const sNodes = getNodesAndAntinodes('S', fixType, m).nodes;
        let optimalX = 0.224;
        let node_score = 100;
        if (isFree) {
          if (sNodes.length > 0) optimalX = sNodes[0];
        } else if (isConsole) {
          optimalX = 0.0;
          node_score = 90;
        } else if (isZadelka) {
          optimalX = 0.5;
        }
        const radius_m = opt_D / 2;
        const length_m = opt_L;
        const volume_m3 = Math.PI * Math.pow(radius_m, 2) * length_m;
        const volumeCm3 = volume_m3 * 1e6;
        const massGrams = volume_m3 * density * 1000;
        const surfaceAreaCm2 = (2 * Math.PI * radius_m * length_m + 2 * Math.PI * Math.pow(radius_m, 2)) * 1e4;
        const baseQ = currentMaterial.internalQ || 1800;
        const estQFactor = Math.round(baseQ);
        const decayTimeSec = estQFactor / (Math.PI * Math.max(100, f_s));
        const radiationLossW = Math.max(0.001, (surfaceAreaCm2 / 100) * (f_s / 1000) * 0.015);
        matches.push({
          n: "-",
          m,
          k: "-",
          f_p: "-",
          f_s,
          f_i: "-",
          opt_L: opt_L * 1000,
          opt_D: opt_D * 1000,
          match: 100,
          node_score,
          node_error: 0,
          best_x: optimalX,
          joint_score: 100 * 0.55 + node_score * 0.45,
          massGrams,
          volumeCm3,
          surfaceAreaCm2,
          estQFactor,
          decayTimeSec,
          radiationLossW,
          coilFPos: 0,
          coilFWidth: 0,
          coilKExc: 0,
          parityStatus: 'single',
          parityNote: 'Одиночная мода (С)'
        });
      }
    } else if (isSingleI) {
      let k_start = 1, k_end = 25;
      if (targetMode !== "Auto" && !isNaN(parseInt(targetMode))) {
        k_start = parseInt(targetMode);
        k_end = parseInt(targetMode);
      }
      for (let k = k_start; k <= k_end; k++) {
        const opt_L = fixMode === 'L' ? boundsL.min : (boundsL.min + boundsL.max) / 2;
        const opt_D = fixMode === 'D' ? boundsD.min : (boundsD.min + boundsD.max) / 2;
        const K_factor = getFlexFactor(k, fixType);
        const f_i = (K_factor * opt_D * vProd) / (opt_L * opt_L);
        const iNodes = getNodesAndAntinodes('I', fixType, k).nodes;
        let optimalX = 0.224;
        let node_score = 100;
        if (isFree) {
          if (iNodes.length > 0) optimalX = iNodes[0];
        } else if (isConsole) {
          optimalX = 0.0;
          node_score = 90;
        } else if (isZadelka) {
          optimalX = 0.5;
        }
        const radius_m = opt_D / 2;
        const length_m = opt_L;
        const volume_m3 = Math.PI * Math.pow(radius_m, 2) * length_m;
        const volumeCm3 = volume_m3 * 1e6;
        const massGrams = volume_m3 * density * 1000;
        const surfaceAreaCm2 = (2 * Math.PI * radius_m * length_m + 2 * Math.PI * Math.pow(radius_m, 2)) * 1e4;
        const baseQ = currentMaterial.internalQ || 1800;
        const estQFactor = Math.round(baseQ);
        const decayTimeSec = estQFactor / (Math.PI * Math.max(100, f_i));
        const radiationLossW = Math.max(0.001, (surfaceAreaCm2 / 100) * (f_i / 1000) * 0.015);
        matches.push({
          n: "-",
          m: "-",
          k,
          f_p: "-",
          f_s: "-",
          f_i,
          opt_L: opt_L * 1000,
          opt_D: opt_D * 1000,
          match: 100,
          node_score,
          node_error: 0,
          best_x: optimalX,
          joint_score: 100 * 0.55 + node_score * 0.45,
          massGrams,
          volumeCm3,
          surfaceAreaCm2,
          estQFactor,
          decayTimeSec,
          radiationLossW,
          coilFPos: 0,
          coilFWidth: 0,
          coilKExc: 0,
          parityStatus: 'single',
          parityNote: 'Одиночная мода (И)'
        });
      }
    } else if (isSvigIzgib) {
      let m_start = 1, m_end = 25;
      if (targetMode !== "Auto" && !isNaN(parseInt(targetMode))) {
        m_start = parseInt(targetMode);
        m_end = parseInt(targetMode);
      }
      for (let m = m_start; m <= m_end; m++) {
        for (let k = 1; k <= 40; k++) {
          const K_factor = getFlexFactor(k, fixType);
          const target_ratio = (m * v_sdvig) / (2 * K_factor * vProd);
          let opt_L: number, opt_D: number;

          if (fixMode === 'L') {
            opt_L = boundsL.min;
            opt_D = Math.max(boundsD.min, Math.min(boundsD.max, opt_L * target_ratio));
          } else if (fixMode === 'D') {
            opt_D = boundsD.min;
            opt_L = Math.max(boundsL.min, Math.min(boundsL.max, opt_D / target_ratio));
          } else {
            const ideal_L_minD = boundsD.min / target_ratio;
            const ideal_L_maxD = boundsD.max / target_ratio;
            const valid_minL = Math.max(boundsL.min, Math.min(ideal_L_minD, ideal_L_maxD));
            const valid_maxL = Math.min(boundsL.max, Math.max(ideal_L_minD, ideal_L_maxD));

            if (valid_minL <= valid_maxL) {
              opt_L = (valid_minL + valid_maxL) / 2;
              opt_D = opt_L * target_ratio;
            } else {
              if (boundsL.max * target_ratio < boundsD.min) {
                opt_L = boundsL.max;
                opt_D = boundsD.min;
              } else {
                opt_L = boundsL.min;
                opt_D = boundsD.max;
              }
            }
          }

          const f_s = (m * v_sdvig) / (2 * opt_L);
          const f_i = (K_factor * opt_D * vProd) / (opt_L * opt_L);
          const match_percent = (1 - (Math.abs(f_s - f_i) / ((f_s + f_i) / 2))) * 100;

          if (match_percent < 30) continue;

          const sNodes = getNodesAndAntinodes('S', fixType, m).nodes;
          const iNodes = getNodesAndAntinodes('I', fixType, k).nodes;

          // Проверка пространственной симметрии (чётности мод)
          const isParityMatched = (m % 2) === (k % 2);

          let optimalX = 0.224;
          let node_score = 100;

          if (isFree) {
            let minWeightedError = 1.0;
            for (let x = 0.10; x <= 0.40; x += 0.002) {
              const dS = sNodes.length > 0 ? Math.min(...sNodes.map(node => Math.abs(x - node))) : 0;
              const dI = iNodes.length > 0 ? Math.min(...iNodes.map(node => Math.abs(x - node))) : 0;
              const weightedError = dI * 0.95 + dS * 0.05;
              if (weightedError < minWeightedError) {
                minWeightedError = weightedError;
                optimalX = x;
              }
            }

            let minMutualDist = 1.0;
            for (const sn of sNodes) {
              for (const inod of iNodes) {
                const dist = Math.abs(sn - inod);
                if (dist < minMutualDist) minMutualDist = dist;
              }
            }

            let baseScore = Math.max(0, 100 - (minMutualDist * 1800));
            if (!isParityMatched) {
              baseScore = Math.round(baseScore * 0.40); // Штраф за конфликт симметрии
            }
            node_score = baseScore;
          } else if (isConsole) {
            let bestInternalX = 0.0;
            let minInternalError = 1.0;
            for (let x = 0.15; x <= 0.88; x += 0.002) {
              const dS = sNodes.length > 0 ? Math.min(...sNodes.map(node => Math.abs(x - node))) : 0;
              const dI = iNodes.length > 0 ? Math.min(...iNodes.map(node => Math.abs(x - node))) : 0;
              const weightedError = dI * 0.90 + dS * 0.10;
              if (weightedError < minInternalError) {
                minInternalError = weightedError;
                bestInternalX = x;
              }
            }
            const criticalError = iNodes.length > 0 ? Math.min(...iNodes.map(node => Math.abs(bestInternalX - node))) : 0;
            if (criticalError < 0.05) {
              optimalX = bestInternalX;
              node_score = Math.max(40, 100 - (criticalError * 1200));
            } else {
              optimalX = 0.0;
              node_score = 45;
            }
            if (!isParityMatched) {
              node_score = Math.round(node_score * 0.60);
            }
          } else if (isZadelka) {
            optimalX = 0.5;
            node_score = isParityMatched ? 100 : 45;
          }

          const parityStatus: 'matched' | 'conflict' = isParityMatched ? 'matched' : 'conflict';
          const parityNote = isParityMatched
            ? (m % 2 !== 0 ? `✅ Обе нечётные (С:${m}, И:${k}) — симметрия` : `✅ Обе чётные (С:${m}, И:${k}) — антисимметрия`)
            : `⚠️ Конфликт чётности (С:${m} ${m % 2 !== 0 ? 'нечёт' : 'чёт'} vs И:${k} ${k % 2 !== 0 ? 'нечёт' : 'чёт'})`;

          const joint_score = match_percent * 0.55 + node_score * 0.45;
          const radius_m = opt_D / 2;
          const length_m = opt_L;
          const volume_m3 = Math.PI * Math.pow(radius_m, 2) * length_m;
          const volumeCm3 = volume_m3 * 1e6;
          const massGrams = volume_m3 * density * 1000;
          const surfaceAreaCm2 = (2 * Math.PI * radius_m * length_m + 2 * Math.PI * Math.pow(radius_m, 2)) * 1e4;
          const baseQ = currentMaterial.internalQ || 1800;
          const nodeDampingFactor = Math.pow(node_score / 100, 2);
          const estQFactor = Math.round(baseQ * nodeDampingFactor);
          const avgFreq = (f_s + f_i) / 2;
          const decayTimeSec = estQFactor / (Math.PI * Math.max(100, avgFreq));
          const radiationLossW = Math.max(0.001, (surfaceAreaCm2 / 100) * (avgFreq / 1000) * 0.015);

          matches.push({
            n: "-",
            m,
            k,
            f_p: "-",
            f_s,
            f_i,
            opt_L: opt_L * 1000,
            opt_D: opt_D * 1000,
            match: match_percent,
            node_score,
            node_error: 0,
            best_x: optimalX,
            joint_score,
            massGrams,
            volumeCm3,
            surfaceAreaCm2,
            estQFactor,
            decayTimeSec,
            radiationLossW,
            coilFPos: 0,
            coilFWidth: 0,
            coilKExc: 0,
            parityStatus,
            parityNote
          });
        }
      }
    } else {
      // 3 волны (П + С + И), 2 волны (П + С) или 2 волны (П + И)
      let n_start = 1, n_end = 25;
      if (targetMode !== "Auto" && !isNaN(parseInt(targetMode))) {
        n_start = parseInt(targetMode);
        n_end = parseInt(targetMode);
      }

      for (let n = n_start; n <= n_end; n++) {
        const m_limit = isProdIzgib ? 1 : 40;
        for (let m = 1; m <= m_limit; m++) {
          const ratio = (n * vProd) / (m * v_sdvig);
          if (isProdIzgib || isProdSvig || (ratio > 0.6 && ratio < 1.4) || fixMode !== 'free') {
            const k_start = 1, k_end = isProdSvig ? 1 : 45;
            for (let k = k_start; k <= k_end; k++) {
              const K_factor = isProdSvig ? 0 : getFlexFactor(k, fixType);
              let opt_L: number, opt_D: number;

              if (fixMode === 'L') {
                opt_L = boundsL.min;
                if (isProdSvig) {
                  opt_D = boundsD.min;
                } else {
                  const target_ratio = isProdIzgib
                    ? (n / (2 * K_factor))
                    : ((n * vProd + m * v_sdvig) / (4 * K_factor * vProd));
                  opt_D = Math.max(boundsD.min, Math.min(boundsD.max, opt_L * target_ratio));
                }
              } else if (fixMode === 'D') {
                opt_D = boundsD.min;
                if (isProdSvig) {
                  opt_L = boundsL.min;
                } else {
                  const target_ratio = isProdIzgib
                    ? (n / (2 * K_factor))
                    : ((n * vProd + m * v_sdvig) / (4 * K_factor * vProd));
                  opt_L = Math.max(boundsL.min, Math.min(boundsL.max, opt_D / target_ratio));
                }
              } else {
                // free
                if (isProdSvig) {
                  opt_L = boundsL.min;
                  opt_D = boundsD.min;
                } else {
                  const target_ratio = isProdIzgib
                    ? (n / (2 * K_factor))
                    : ((n * vProd + m * v_sdvig) / (4 * K_factor * vProd));
                  const ideal_L_minD = boundsD.min / target_ratio;
                  const ideal_L_maxD = boundsD.max / target_ratio;
                  const valid_minL = Math.max(boundsL.min, Math.min(ideal_L_minD, ideal_L_maxD));
                  const valid_maxL = Math.min(boundsL.max, Math.max(ideal_L_minD, ideal_L_maxD));

                  if (valid_minL <= valid_maxL) {
                    opt_L = (valid_minL + valid_maxL) / 2;
                    opt_D = opt_L * target_ratio;
                  } else {
                    if (boundsL.max * target_ratio < boundsD.min) {
                      opt_L = boundsL.max;
                      opt_D = boundsD.min;
                    } else {
                      opt_L = boundsL.min;
                      opt_D = boundsD.max;
                    }
                  }
                }
              }

              const f_p = (n * vProd) / (2 * opt_L);
              const f_s = isProdIzgib ? 0 : (m * v_sdvig) / (2 * opt_L);
              const f_i = isProdSvig ? 0 : (K_factor * opt_D * vProd) / (opt_L * opt_L);

              let match_percent = 0;
              if (isThreeWaves) {
                const avg = (f_p + f_s + f_i) / 3;
                match_percent = (1 - (Math.max(Math.abs(f_p - avg), Math.abs(f_s - avg), Math.abs(f_i - avg)) / avg)) * 100;
              } else if (isProdSvig) {
                match_percent = (1 - (Math.abs(f_p - f_s) / ((f_p + f_s) / 2))) * 100;
              } else if (isProdIzgib) {
                match_percent = (1 - (Math.abs(f_p - f_i) / ((f_p + f_i) / 2))) * 100;
              }

              const threshold = (fixMode !== 'free' || targetMode !== 'Auto') ? 25 : 75;
              if (match_percent < threshold) continue;

              const pNodes = getNodesAndAntinodes('P', fixType, n).nodes;
              const sNodes = isProdIzgib ? [] : getNodesAndAntinodes('S', fixType, m).nodes;
              const iNodes = isProdSvig ? [] : getNodesAndAntinodes('I', fixType, k).nodes;

              // Расчет пространственной симметрии и чётности мод
              let isParityMatched = true;
              let parityStatus: 'matched' | 'conflict' = 'matched';
              let parityNote = '';

              if (isProdSvig) {
                isParityMatched = (n % 2) === (m % 2);
                parityStatus = isParityMatched ? 'matched' : 'conflict';
                parityNote = isParityMatched
                  ? (n % 2 !== 0 ? `✅ Обе нечётные (П:${n}, С:${m}) — зеркальная симметрия` : `✅ Обе чётные (П:${n}, С:${m}) — антисимметрия`)
                  : `⚠️ Конфликт чётности (П:${n} ${n % 2 !== 0 ? 'нечёт' : 'чёт'} vs С:${m} ${m % 2 !== 0 ? 'нечёт' : 'чёт'}) — противофаза в центре L/2`;
              } else if (isProdIzgib) {
                isParityMatched = (n % 2) === (k % 2);
                parityStatus = isParityMatched ? 'matched' : 'conflict';
                parityNote = isParityMatched
                  ? (n % 2 !== 0 ? `✅ Обе нечётные (П:${n}, И:${k}) — симметрия` : `✅ Обе чётные (П:${n}, И:${k}) — антисимметрия`)
                  : `⚠️ Конфликт чётности (П:${n} ${n % 2 !== 0 ? 'нечёт' : 'чёт'} vs И:${k} ${k % 2 !== 0 ? 'нечёт' : 'чёт'})`;
              } else if (isThreeWaves) {
                const pOdd = (n % 2 !== 0);
                const sOdd = (m % 2 !== 0);
                const iOdd = (k % 2 !== 0);
                isParityMatched = (pOdd === sOdd) && (sOdd === iOdd);
                parityStatus = isParityMatched ? 'matched' : 'conflict';
                parityNote = isParityMatched
                  ? (pOdd ? `✅ Все 3 нечётные (П:${n}, С:${m}, И:${k}) — идеальная симметрия` : `✅ Все 3 чётные (П:${n}, С:${m}, И:${k}) — антисимметрия`)
                  : `⚠️ Конфликт чётности (П:${n}, С:${m}, И:${k}) — несовпадение симметрий`;
              }

              let optimalX = 0.224;
              let node_score = 100;
              let minMutualDist = 0.0;

              if (isFree) {
                let minWeightedError = 1.0;
                for (let x = 0.10; x <= 0.40; x += 0.002) {
                  const dP = pNodes.length > 0 ? Math.min(...pNodes.map(node => Math.abs(x - node))) : 0;
                  const dS = sNodes.length > 0 ? Math.min(...sNodes.map(node => Math.abs(x - node))) : 0;
                  const dI = iNodes.length > 0 ? Math.min(...iNodes.map(node => Math.abs(x - node))) : 0;

                  let weightedError = 0;
                  if (isThreeWaves) {
                    weightedError = dI * 0.90 + dP * 0.05 + dS * 0.05;
                  } else if (isProdSvig) {
                    weightedError = dP * 0.50 + dS * 0.50;
                  } else if (isProdIzgib) {
                    weightedError = dI * 0.90 + dP * 0.10;
                  }
                  
                  if (weightedError < minWeightedError) {
                    minWeightedError = weightedError;
                    optimalX = x;
                  }
                }

                minMutualDist = 1.0;
                if (isProdSvig) {
                  for (const pn of pNodes) {
                    for (const sn of sNodes) {
                      const dist = Math.abs(pn - sn);
                      if (dist < minMutualDist) minMutualDist = dist;
                    }
                  }
                } else if (isProdIzgib) {
                  for (const pn of pNodes) {
                    for (const inod of iNodes) {
                      const dist = Math.abs(pn - inod);
                      if (dist < minMutualDist) minMutualDist = dist;
                    }
                  }
                } else {
                  for (const inod of iNodes) {
                    const dP = pNodes.length > 0 ? Math.min(...pNodes.map(node => Math.abs(inod - node))) : 0;
                    const dS = sNodes.length > 0 ? Math.min(...sNodes.map(node => Math.abs(inod - node))) : 0;
                    const dist = dP * 0.5 + dS * 0.5;
                    if (dist < minMutualDist) minMutualDist = dist;
                  }
                }

                let baseScore = Math.max(0, 100 - (minMutualDist * 1800));
                if (!isParityMatched) {
                  baseScore = Math.round(baseScore * 0.40); // Строгий физический штраф за разную чётность
                }
                node_score = baseScore;
              } else if (isConsole) {
                let bestInternalX = 0.0;
                let minInternalError = 1.0;

                for (let x = 0.15; x <= 0.88; x += 0.002) {
                  const dP = pNodes.length > 0 ? Math.min(...pNodes.map(node => Math.abs(x - node))) : 0;
                  const dS = sNodes.length > 0 ? Math.min(...sNodes.map(node => Math.abs(x - node))) : 0;
                  const dI = iNodes.length > 0 ? Math.min(...iNodes.map(node => Math.abs(x - node))) : 0;

                  const weightedError = dI * 0.90 + dP * 0.05 + dS * 0.05;
                  if (weightedError < minInternalError) {
                    minInternalError = weightedError;
                    bestInternalX = x;
                  }
                }

                const criticalError = iNodes.length > 0 ? Math.min(...iNodes.map(node => Math.abs(bestInternalX - node))) : 0;
                if (criticalError < 0.05) {
                  optimalX = bestInternalX;
                  node_score = Math.max(40, 100 - (criticalError * 1200));
                } else {
                  optimalX = 0.0;
                  node_score = 45;
                }

                if (!isParityMatched) {
                  node_score = Math.round(node_score * 0.60);
                }
              } else if (isZadelka) {
                optimalX = 0.5;
                node_score = isParityMatched ? 100 : 45;
              }

              const joint_score = match_percent * 0.55 + node_score * 0.45;

              const radius_m = (opt_D / 2);
              const length_m = opt_L;
              const volume_m3 = Math.PI * Math.pow(radius_m, 2) * length_m;
              const volumeCm3 = volume_m3 * 1e6;
              const massGrams = volume_m3 * density * 1000;
              const surfaceAreaCm2 = (2 * Math.PI * radius_m * length_m + 2 * Math.PI * Math.pow(radius_m, 2)) * 1e4;

              const baseQ = currentMaterial.internalQ || 1800;
              const nodeDampingFactor = Math.pow(node_score / 100, 2);
              const estQFactor = Math.round(baseQ * nodeDampingFactor);
              const avgFreq = (f_p + (typeof f_s === 'number' ? f_s : f_p) + (typeof f_i === 'number' ? f_i : f_p)) / 3;
              const decayTimeSec = (estQFactor / (Math.PI * Math.max(100, avgFreq)));
              
              const radiationLossW = Math.max(0.001, (surfaceAreaCm2 / 100) * (avgFreq / 1000) * 0.015);

              matches.push({
                n: n,
                m: isProdIzgib ? "-" : m,
                k: isProdSvig ? "-" : k,
                f_p: f_p,
                f_s: isProdIzgib ? "-" : f_s,
                f_i: isProdSvig ? "-" : f_i,
                opt_L: opt_L * 1000,
                opt_D: opt_D * 1000,
                match: match_percent,
                node_score: node_score,
                node_error: minMutualDist,
                best_x: optimalX,
                joint_score: joint_score,
                massGrams,
                volumeCm3,
                surfaceAreaCm2,
                estQFactor,
                decayTimeSec,
                radiationLossW,
                coilFPos: 0,
                coilFWidth: 0,
                coilKExc: 0,
                parityStatus,
                parityNote
              });
            }
          }
        }
      }
    }

    let filtered = matches.filter(m => (100 - m.match) <= 8.0 && (minNodeMatch === 0 || m.node_score >= minNodeMatch));
    if (filtered.length === 0 && matches.length > 0) {
      filtered = matches.filter(m => minNodeMatch === 0 || m.node_score >= minNodeMatch);
      if (filtered.length === 0) {
        filtered = matches.slice(0, 20);
      }
    }
    filtered.sort((a, b) => b.joint_score - a.joint_score);

    if (filtered.length === 0) {
      return { bestMatches: [], best: null, f1_prod: 0, f1_shear: 0, f1_bend: 0 };
    }

    const best = filtered[0];
    const L_m = best.opt_L / 1000;
    const D_m = best.opt_D / 1000;
    const f1_prod = Math.round(vProd / (2 * L_m));
    const f1_shear = Math.round(v_sdvig / (2 * L_m));
    const f1_bend = Math.round((getFlexFactor(1, fixType) * D_m * vProd) / (L_m * L_m));

    return { bestMatches: filtered, best, f1_prod, f1_shear, f1_bend };
  }, [geometryShape, waveType, fixMode, targetMode, minNodeMatch, inputL, inputD, vProd, vSdivgRatio, density, fixType, currentMaterial]);

  // Мгновенный расчет параметров возбуждения катушкой магнитострикции (без блокировки)
  const calculationResults = useMemo(() => {
    if (!rawCalculationResults.best || rawCalculationResults.bestMatches.length === 0) {
      return rawCalculationResults;
    }

    const bestL = rawCalculationResults.best.opt_L;
    const actualCoilPos = getCoilPresetPosition(coilPreset, bestL, coilW, coilX0);

    const enrichedMatches = rawCalculationResults.bestMatches.map(m => {
      const coilEff = calculateCoilEfficiency(m.n, m.opt_L, actualCoilPos, coilW);
      return {
        ...m,
        coilFPos: coilEff.fPos,
        coilFWidth: coilEff.fWidth,
        coilKExc: coilEff.kExc,
        coilWarning: coilEff.warning
      };
    });

    return {
      ...rawCalculationResults,
      bestMatches: enrichedMatches,
      best: enrichedMatches[0] || null
    };
  }, [rawCalculationResults, coilPreset, coilX0, coilW]);

  const [selectedMatchIdx, setSelectedMatchIdx] = useState<number>(0);

  // Сбрасываем выбранный индекс при смене диапазона или материала
  useEffect(() => {
    if (calculationResults.bestMatches && calculationResults.bestMatches.length > 0) {
      if (selectedMatchIdx >= calculationResults.bestMatches.length) {
        setSelectedMatchIdx(0);
      }
    }
  }, [calculationResults.bestMatches, selectedMatchIdx]);

  // Активное выбранное решение (ГЛАВНЫЙ [0] или Узел 1 [1], Узел 2 [2], ...)
  const activeMatch = useMemo(() => {
    if (!calculationResults.bestMatches || calculationResults.bestMatches.length === 0) {
      return calculationResults.best || null;
    }
    const idx = Math.min(Math.max(0, selectedMatchIdx), calculationResults.bestMatches.length - 1);
    return calculationResults.bestMatches[idx] || calculationResults.best || null;
  }, [calculationResults.bestMatches, calculationResults.best, selectedMatchIdx]);

  // Синхронизируем все компоненты (2D Canvas, 3D, подвес, расчеты) с активным узлом
  const bestMatch = activeMatch;

  // Расчет всех идеальных акустических точек подвеса / узлов для текущей моды
  const idealSuspensionPoints = useMemo(() => {
    if (!bestMatch || fixType !== "Свободный") return [];
    const isProdSvig = waveType === "2_ps";
    const isProdIzgib = waveType === "2_pi";

    const pNodes = getNodesAndAntinodes('P', fixType, bestMatch.n).nodes;
    const sNodes = isProdIzgib ? [] : getNodesAndAntinodes('S', fixType, bestMatch.m).nodes;
    const iNodes = isProdSvig ? [] : getNodesAndAntinodes('I', fixType, bestMatch.k).nodes;

    const candidates: Array<{ ratio: number; label: string; score: number; type: string }> = [];

    // 1. Расчетное оптимальное место (best_x) из физического решателя
    const optRatio = Math.max(0.01, Math.min(0.49, bestMatch.best_x));
    candidates.push({
      ratio: optRatio,
      label: `Главный узел (${(optRatio * 100).toFixed(1)}%)`,
      score: bestMatch.node_score || 95,
      type: 'optimal'
    });

    // 2. Ищем точки схождения изгибных, сдвиговых и продольных узлов в диапазоне [0.05, 0.48]
    const checkZone = (x: number) => {
      const dP = pNodes.length > 0 ? Math.min(...pNodes.map(n => Math.abs(x - n))) : 0;
      const dS = sNodes.length > 0 ? Math.min(...sNodes.map(n => Math.abs(x - n))) : 0;
      const dI = iNodes.length > 0 ? Math.min(...iNodes.map(n => Math.abs(x - n))) : 0;
      return { dP, dS, dI, maxDist: Math.max(dP, dS, dI) };
    };

    // Сбор узлов из всех типов волн на левой половине
    const allUniqueNodes: number[] = [];
    [...iNodes, ...pNodes, ...sNodes].forEach(n => {
      const symN = n > 0.5 ? 1 - n : n;
      if (symN >= 0.05 && symN <= 0.48 && !allUniqueNodes.some(u => Math.abs(u - symN) < 0.015)) {
        allUniqueNodes.push(symN);
      }
    });

    allUniqueNodes.sort((a, b) => a - b).forEach(nodeX => {
      if (Math.abs(nodeX - optRatio) > 0.02) {
        const { maxDist } = checkZone(nodeX);
        const score = Math.max(40, Math.round(100 - maxDist * 1200));
        candidates.push({
          ratio: parseFloat(nodeX.toFixed(3)),
          label: `Узел ${(nodeX * 100).toFixed(1)}%`,
          score,
          type: 'node'
        });
      }
    });

    // Добавляем симметричный правый край для каждого кандидата в виде зеркала при необходимости
    return candidates.sort((a, b) => b.score - a.score);
  }, [bestMatch, fixType, waveType]);

  // Переключение на следующее идеальное место подвеса
  const handleCycleNextIdealSpot = () => {
    if (idealSuspensionPoints.length === 0) return;
    const currentRatio = clampSliderVal / 1000;
    const symCurrent = currentRatio > 0.5 ? 1 - currentRatio : currentRatio;

    // Находим текущий индекс среди идеальных точек
    const currentIndex = idealSuspensionPoints.findIndex(
      p => Math.abs(p.ratio - symCurrent) < 0.015
    );

    const nextIndex = (currentIndex + 1) % idealSuspensionPoints.length;
    const targetPoint = idealSuspensionPoints[nextIndex];
    if (targetPoint) {
      setClampSliderVal(Math.round(targetPoint.ratio * 1000));
    }
  };

  // Обработчик прямого выбора узла из таблицы
  const handleSelectMatchRow = (idx: number) => {
    setSelectedMatchIdx(idx);
    const m = calculationResults.bestMatches[idx];
    if (m) {
      setClampSliderVal(Math.round(m.best_x * 1000));
    }
  };

  // Быстрое переключение пресета катушки без каскадных задержек
  const handleSelectCoilPreset = (preset: 'center' | 'left' | 'right' | 'custom') => {
    setCoilPreset(preset);
    if (bestMatch && preset !== 'custom') {
      const pos = getCoilPresetPosition(preset, bestMatch.opt_L, coilW);
      setCoilX0(pos);
    }
  };

  // Автоматическая синхронизация положения катушки при изменении длины стержня или пресета
  useEffect(() => {
    if (bestMatch && coilPreset !== 'custom') {
      const pos = getCoilPresetPosition(coilPreset, bestMatch.opt_L, coilW);
      setCoilX0(prev => (Math.abs(prev - pos) > 0.05 ? pos : prev));
    }
  }, [bestMatch?.opt_L, coilPreset, coilW]);

  // Автоматическая подстройка слайдера при смене главного решения
  useEffect(() => {
    if (bestMatch) {
      setClampSliderVal(Math.round(bestMatch.best_x * 1000));
      const nodeTitle = selectedMatchIdx === 0 ? 'ГЛАВНЫЙ' : `Узел ${selectedMatchIdx}`;
      const delta = (100 - bestMatch.match).toFixed(3);
      const matchFreq = typeof bestMatch.f_p === 'number' ? bestMatch.f_p : (typeof bestMatch.f_s === 'number' ? bestMatch.f_s : (typeof bestMatch.f_i === 'number' ? bestMatch.f_i : 0));
      const freqStr = matchFreq > 0 ? Math.round(matchFreq).toLocaleString('ru-RU') : '-';
      const harmonicsStr = `П:${bestMatch.n}, С:${bestMatch.m}, И:${bestMatch.k}`;
      setChartInfoText(
        `🎯 Точка схождения [${nodeTitle} / ${selectedMatchIdx + 1} место в рейтинге]: Гармоники (${harmonicsStr}) | Частота: ${freqStr} Гц | Ошибка Δ: ${delta}% | Кликните на любой столбец для перехода`
      );
    }
  }, [bestMatch, selectedMatchIdx]);

  // Отрисовка 2D схемы стержня (Canvas)
  useEffect(() => {
    const canvas = rodCanvasRef.current;
    if (!canvas || !bestMatch) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    canvas.width = width * window.devicePixelRatio;
    canvas.height = height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    const isProdSvig = waveType === "2_ps";
    const isProdIzgib = waveType === "2_pi";

    const clampSliderRatio = clampSliderVal / 1000;
    const isFreeWithStrings = fixType === "Свободный";
    const isNoSuspension = fixType.includes("без подвесов");
    const isFree = fixType.includes("Свободный");
    const isConsole = fixType.includes("Консоль");
    const edgeOffsetRatio = isFree ? (clampSliderRatio > 0.5 ? 1 - clampSliderRatio : clampSliderRatio) : clampSliderRatio;

    ctx.clearRect(0, 0, width, height);

    const rodX = 28;
    const rodY = 30;
    const rodW = width - 56;
    const rodH = 26;

    if (isConsole) {
      ctx.fillStyle = theme === 'dark' ? '#4d2024' : '#e06c75';
      ctx.fillRect(0, rodY - 15, rodX, rodH + 30);
    } else if (fixType.includes("Заделка")) {
      ctx.fillStyle = theme === 'dark' ? '#3e4451' : '#adb5bd';
      ctx.fillRect(0, rodY - 15, rodX, rodH + 30);
      ctx.fillRect(rodX + rodW, rodY - 15, width - (rodX + rodW), rodH + 30);
    }

    ctx.fillStyle = theme === 'dark' ? '#21252b' : '#dee2e6';
    ctx.strokeStyle = theme === 'dark' ? '#3e4451' : '#ced4da';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(rodX, rodY, rodW, rodH, 4);
    ctx.fill();
    ctx.stroke();

    // Разделительные тонкие осевые линии дорожек волн (П, С, И)
    ctx.strokeStyle = theme === 'dark' ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.04)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rodX + 2, rodY + 9);
    ctx.lineTo(rodX + rodW - 2, rodY + 9);
    ctx.moveTo(rodX + 2, rodY + 17);
    ctx.lineTo(rodX + rodW - 2, rodY + 17);
    ctx.stroke();

    const pData = getNodesAndAntinodes('P', fixType, bestMatch.n);
    const sData = isProdIzgib ? { nodes: [], antinodes: [] } : getNodesAndAntinodes('S', fixType, bestMatch.m);
    const iData = isProdSvig ? { nodes: [], antinodes: [] } : getNodesAndAntinodes('I', fixType, bestMatch.k);

    const getTolerance = (modeNum: number | string) => {
      const mode = typeof modeNum === 'number' ? modeNum : parseInt(modeNum) || 1;
      return Math.min(0.045, 0.25 / mode);
    };

    const toleranceP = getTolerance(bestMatch.n);
    const toleranceS = isProdIzgib ? 0.045 : getTolerance(bestMatch.m);
    const toleranceI = 0.015;

    // Пучности
    const drawAntinodes = (data: { antinodes: number[] }, color: string, active: boolean, tol: number) => {
      if (!active) return;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.14;
      data.antinodes.forEach(x => {
        const cx = rodX + x * rodW;
        ctx.fillRect(cx - (tol * rodW), rodY + 1, (tol * 2 * rodW), rodH - 2);
      });
      ctx.globalAlpha = 1.0;
    };

    drawAntinodes(pData, '#61afef', showP, toleranceP);
    drawAntinodes(sData, '#98c379', showS && !isProdIzgib, toleranceS);
    drawAntinodes(iData, '#e06c75', showI && !isProdSvig, toleranceI);

    // Узлы (Круглые четкие маркеры с белой контрастной обводкой на 3 уровнях дорожек)
    const drawNodes = (data: { nodes: number[] }, color: string, offset: number, active: boolean) => {
      if (!active) return;
      data.nodes.forEach(x => {
        const cx = rodX + x * rodW;
        ctx.beginPath();
        ctx.arc(cx, rodY + offset, 3.8, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });
    };

    // Верхняя дорожка (offset=5): Продольная П (Синяя)
    drawNodes(pData, '#61afef', 5, showP);
    // Средняя дорожка (offset=13): Скручивание С (Зеленая)
    drawNodes(sData, '#98c379', 13, showS && !isProdIzgib);
    // Нижняя дорожка (offset=21): Изгибная И (Красная)
    drawNodes(iData, '#e06c75', 21, showI && !isProdSvig);

    // Точки тройного / двойного схождения узлов (фиолетово-золотистый нимб)
    if (showConv) {
      const activeNodeLists: number[][] = [];
      if (showP) activeNodeLists.push(pData.nodes);
      if (showS && !isProdIzgib) activeNodeLists.push(sData.nodes);
      if (showI && !isProdSvig) activeNodeLists.push(iData.nodes);

      if (activeNodeLists.length >= 2) {
        const firstList = activeNodeLists[0];
        firstList.forEach(x1 => {
          const isCommon = activeNodeLists.slice(1).every(list => list.some(x2 => Math.abs(x1 - x2) <= 0.025));
          if (isCommon) {
            const cx = rodX + x1 * rodW;
            // Вертикальный маркер схождения узлов
            ctx.strokeStyle = 'rgba(198, 120, 221, 0.85)';
            ctx.lineWidth = 1.8;
            ctx.setLineDash([3, 2]);
            ctx.beginPath();
            ctx.moveTo(cx, rodY - 4);
            ctx.lineTo(cx, rodY + rodH + 4);
            ctx.stroke();
            ctx.setLineDash([]);

            // Маркерные ромбы на концах
            ctx.fillStyle = '#c678dd';
            ctx.beginPath();
            ctx.arc(cx, rodY + rodH + 4, 3, 0, 2 * Math.PI);
            ctx.fill();
          }
        });
      }
    }

    // Опоры
    ctx.strokeStyle = '#e5c07b';
    ctx.fillStyle = '#e5c07b';

    if (isFreeWithStrings) {
      const leftClampX = rodX + edgeOffsetRatio * rodW;
      const rightClampX = rodX + (1 - edgeOffsetRatio) * rodW;

      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(leftClampX, 0);
      ctx.lineTo(leftClampX, rodY);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(rightClampX, 0);
      ctx.lineTo(rightClampX, rodY);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(leftClampX, rodY, 3.5, 0, 2 * Math.PI);
      ctx.arc(rightClampX, rodY, 3.5, 0, 2 * Math.PI);
      ctx.fill();
    } else if (!isNoSuspension) {
      if (!isConsole || clampSliderRatio >= 0.05) {
        const clampX = rodX + clampSliderRatio * rodW;
        ctx.lineWidth = 2.5;

        ctx.beginPath();
        ctx.moveTo(clampX, rodY - 6);
        ctx.lineTo(clampX, rodY + rodH + 6);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(clampX, rodY - 6, 3.5, 0, 2 * Math.PI);
        ctx.arc(clampX, rodY + rodH + 6, 3.5, 0, 2 * Math.PI);
        ctx.fill();
      }
    }

    // Отрисовка катушки возбуждения (2D Canvas)
    if (showCoil && bestMatch && bestMatch.opt_L > 0) {
      const actualL = bestMatch.opt_L;
      const actualX0 = getCoilPresetPosition(coilPreset, actualL, coilW, coilX0);
      const coilNormX = Math.max(0, Math.min(1, actualX0 / actualL));
      const coilNormW = Math.min(0.95, coilW / actualL);

      const coilCenterX = rodX + coilNormX * rodW;
      const coilPixelW = Math.max(8, coilNormW * rodW);
      const coilLeftX = coilCenterX - coilPixelW / 2;
      const coilH = rodH + 16;
      const coilTopY = rodY - 8;

      // Магнитная аура
      ctx.fillStyle = 'rgba(250, 173, 20, 0.15)';
      ctx.fillRect(coilLeftX - 4, coilTopY - 4, coilPixelW + 8, coilH + 8);

      // Тело катушки
      ctx.fillStyle = theme === 'dark' ? 'rgba(217, 130, 43, 0.75)' : 'rgba(190, 100, 30, 0.85)';
      ctx.strokeStyle = '#faad14';
      ctx.lineWidth = 1.5;
      ctx.fillRect(coilLeftX, coilTopY, coilPixelW, coilH);
      ctx.strokeRect(coilLeftX, coilTopY, coilPixelW, coilH);

      // Штриховка витков катушки
      ctx.strokeStyle = theme === 'dark' ? 'rgba(255, 235, 180, 0.6)' : 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 1;
      const turns = Math.max(3, Math.min(12, Math.round(coilPixelW / 5)));
      const step = coilPixelW / turns;
      for (let i = 1; i < turns; i++) {
        const tx = coilLeftX + i * step;
        ctx.beginPath();
        ctx.moveTo(tx, coilTopY);
        ctx.lineTo(tx, coilTopY + coilH);
        ctx.stroke();
      }

      // Центральный маркер катушки и подпись
      ctx.strokeStyle = '#fa8c16';
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(coilCenterX, coilTopY - 12);
      ctx.lineTo(coilCenterX, coilTopY + coilH + 12);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#faad14';
      ctx.font = '9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Катушка (${coilW}мм)`, coilCenterX, coilTopY - 14);
    }
  }, [bestMatch, fixType, waveType, showP, showS, showI, showConv, clampSliderVal, theme, showCoil, coilPreset, coilX0, coilW, canvasDimensions]);

  // Построение спектрального графика (Chart.js)
  useEffect(() => {
    const canvas = chartCanvasRef.current;
    if (!canvas || !bestMatch) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isProdSvig = waveType === "2_ps";
    const isProdIzgib = waveType === "2_pi";

    const v_sdvig = vProd * vSdivgRatio;
    const currentL = bestMatch.opt_L / 1000;
    const currentD = bestMatch.opt_D / 1000;

    const dataP: Array<{ x: number; y: number; harmonic: number }> = [];
    const dataS: Array<{ x: number; y: number; harmonic: number }> = [];
    const dataI: Array<{ x: number; y: number; harmonic: number }> = [];
    const dataConvergence: Array<{ x: number; y: number; deltaText: string; place: number }> = [];

    const modeN = typeof bestMatch.n === 'number' ? bestMatch.n : (parseInt(String(bestMatch.n)) || 0);
    const modeM = typeof bestMatch.m === 'number' ? bestMatch.m : (parseInt(String(bestMatch.m)) || 0);
    const modeK = typeof bestMatch.k === 'number' ? bestMatch.k : (parseInt(String(bestMatch.k)) || 0);
    const maxHarmonicVal = Math.max(spectrumLimit || 10, modeN, modeM, modeK, 10);

    const actualCoilPos = getCoilPresetPosition(coilPreset, currentL * 1000, coilW, coilX0);

    for (let step = 1; step <= maxHarmonicVal; step++) {
      let ampP = 100 / step;
      const ampS = 90 / step;
      const ampI = 100 / (step * step);

      // Модуляция продольной волны эффективностью катушки возбуждения
      let coilExcInfo: any = null;
      if (applyCoilToSpectrum && showCoil) {
        const eff = calculateCoilEfficiency(step, currentL * 1000, actualCoilPos, coilW);
        ampP = ampP * (eff.kExc / 100);
        coilExcInfo = eff;
      }

      if (showP) dataP.push({
        x: Math.round((step * vProd) / (2 * currentL)),
        y: Math.max(0, Math.round(ampP)),
        harmonic: step,
        coilExcInfo
      } as any);

      if (!isProdIzgib && showS) dataS.push({ x: Math.round((step * v_sdvig) / (2 * currentL)), y: Math.round(ampS), harmonic: step });
      if (!isProdSvig && showI) dataI.push({ x: Math.round((getFlexFactor(step, fixType) * currentD * vProd) / (currentL * currentL)), y: Math.round(ampI), harmonic: step });
    }

    calculationResults.bestMatches.slice(0, 8).forEach((node, idx) => {
      const validFreqs = [node.f_p, node.f_s, node.f_i].filter(f => typeof f === 'number') as number[];
      const freq = validFreqs.length > 0 ? Math.round(validFreqs.reduce((a, b) => a + b, 0) / validFreqs.length) : 0;
      const nodeTitle = idx === 0 ? 'ГЛАВНЫЙ' : `Узел ${idx}`;
      dataConvergence.push({
        x: freq,
        y: 100 - (100 - node.match) * 5,
        deltaText: (100 - node.match).toFixed(3) + "%",
        place: idx + 1,
        matchIdx: idx,
        nodeTitle,
        n: node.n,
        m: node.m,
        k: node.k,
        f_p: typeof node.f_p === 'number' ? Math.round(node.f_p) : null,
        f_s: typeof node.f_s === 'number' ? Math.round(node.f_s) : null,
        f_i: typeof node.f_i === 'number' ? Math.round(node.f_i) : null,
        node_score: Math.round(node.node_score),
        best_x_pct: (node.best_x * 100).toFixed(1)
      } as any);
    });

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    const textThemeColor = theme === 'dark' ? '#abb2bf' : '#495057';
    const gridThemeColor = theme === 'dark' ? '#3e4451' : '#ced4da';

    const datasets: any[] = [];

    if (showConv && dataConvergence.length) {
      datasets.push({
        type: 'bar',
        label: 'Точка схождения (Узел)',
        data: dataConvergence,
        backgroundColor: theme === 'dark' ? 'rgba(198, 120, 221, 0.25)' : 'rgba(166, 38, 164, 0.15)',
        borderColor: '#c678dd',
        borderWidth: 1,
        barThickness: 14
      });
    }

    if (showP && dataP.length) datasets.push({ type: 'bar', label: 'Продольная (П)', data: dataP, backgroundColor: '#61afef', borderColor: '#61afef', barThickness: 2 });
    if (!isProdIzgib && showS && dataS.length) datasets.push({ type: 'bar', label: 'Сдвиговая (С)', data: dataS, backgroundColor: '#98c379', borderColor: '#98c379', barThickness: 2 });
    if (!isProdSvig && showI && dataI.length) datasets.push({ type: 'bar', label: 'Изгибная (И)', data: dataI, backgroundColor: '#e06c75', borderColor: '#e06c75', barThickness: 2 });

    const allFreqs = [
      ...dataP.map(d => d.x),
      ...dataS.map(d => d.x),
      ...dataI.map(d => d.x),
      ...dataConvergence.map(d => d.x)
    ].filter(x => typeof x === 'number' && !isNaN(x) && x > 0);

    const maxFreqFound = allFreqs.length > 0 ? Math.max(...allFreqs, 30000) : 30000;
    const globalMaxX = maxFreqFound * 1.15;

    const viewWindowWidth = globalMaxX * (zoomPercent / 100);
    const maxStart = globalMaxX - viewWindowWidth;
    const currentStart = maxStart * (panPercent / 100);

    const staticLabelsPlugin = {
      id: 'staticLabelsPlugin',
      afterDatasetsDraw(chart: any) {
        if (!showConv) return;
        const { ctx } = chart;
        chart.data.datasets.forEach((dataset: any, datasetIndex: number) => {
          if (dataset.label === 'Точка схождения (Узел)') {
            chart.getDatasetMeta(datasetIndex).data.forEach((bar: any, index: number) => {
              const rawData = dataset.data[index];
              if (bar.x < chart.chartArea.left || bar.x > chart.chartArea.right) return;
              const isCurrentSelected = rawData.matchIdx === selectedMatchIdx;
              ctx.fillStyle = isCurrentSelected ? '#61afef' : (rawData.place === 1 ? '#98c379' : textThemeColor);
              ctx.font = isCurrentSelected ? 'bold 10px sans-serif' : 'bold 9px sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'bottom';
              const topLabel = rawData.place === 1 ? `★ ${rawData.deltaText}` : rawData.deltaText;
              ctx.fillText(topLabel, bar.x, bar.y - 2);
            });
          }
        });
      }
    };

    chartInstanceRef.current = new Chart(ctx, {
      data: { datasets },
      plugins: [staticLabelsPlugin],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'nearest', intersect: false, axis: 'x' },
        onClick: (_event, elements) => {
          if (elements && elements.length > 0) {
            const element = elements[0];
            const datasetIndex = element.datasetIndex;
            const dataIndex = element.index;
            const dataset = chartInstanceRef.current?.data.datasets[datasetIndex];
            if (dataset) {
              const rawPoint = dataset.data[dataIndex] as any;
              const freq = Math.round(rawPoint.x);
              if (dataset.label === 'Точка схождения (Узел)') {
                handleSelectMatchRow(rawPoint.matchIdx);
                const freqStr = freq.toLocaleString('ru-RU');
                const harmonicsStr = `П:${rawPoint.n}, С:${rawPoint.m}, И:${rawPoint.k}`;
                setChartInfoText(
                  `🎯 Точка схождения [${rawPoint.nodeTitle} / ${rawPoint.place} место в рейтинге]: Гармоники (${harmonicsStr}) | Частота: ${freqStr} Гц | Ошибка Δ: ${rawPoint.deltaText} | Совпадение узлов: ${rawPoint.node_score}% (подвес: ${rawPoint.best_x_pct}%)`
                );
              } else if (rawPoint.coilExcInfo) {
                const eff = rawPoint.coilExcInfo;
                setChartInfoText(
                  `🔹 Продольная (П): Частота ${freq.toLocaleString('ru-RU')} Гц | Мода/Гармоника № ${rawPoint.harmonic} (n=${rawPoint.harmonic}) | Раскачка катушкой: КПД K_exc = ${eff.kExc}% (Положение F_pos = ${eff.fPos}%, Ширина F_width = ${eff.fWidth}%)${eff.warning ? ` — ⚠️ ${eff.warning}` : ''}`
                );
              } else {
                const dsLabel = dataset.label ?? '';
                const modeSymbol = dsLabel.includes('Продольная') ? 'n' : dsLabel.includes('Сдвиговая') ? 'm' : 'k';
                setChartInfoText(`🔹 ${dsLabel}: Частота ${freq.toLocaleString('ru-RU')} Гц | Мода/Гармоника № ${rawPoint.harmonic} (${modeSymbol}=${rawPoint.harmonic})`);
              }
            }
          }
        },
        scales: {
          x: {
            type: 'linear',
            min: currentStart,
            max: currentStart + viewWindowWidth,
            ticks: { color: textThemeColor, font: { size: 10 } },
            grid: { color: gridThemeColor }
          },
          y: {
            min: 0,
            max: 110,
            ticks: { color: textThemeColor, font: { size: 10 } },
            grid: { color: gridThemeColor }
          }
        },
        plugins: {
          legend: { labels: { color: textThemeColor, font: { size: 10 } } },
          tooltip: { enabled: false }
        }
      }
    });

    return () => {
      if (chartInstanceRef.current) chartInstanceRef.current.destroy();
    };
  }, [bestMatch, calculationResults.bestMatches, selectedMatchIdx, showP, showS, showI, showConv, spectrumLimit, vProd, vSdivgRatio, fixType, waveType, zoomPercent, panPercent, theme, showCoil, applyCoilToSpectrum, coilPreset, coilX0, coilW]);

  // Расчет конфликта демпфирования опор
  const clampAnalysis = useMemo(() => {
    if (!bestMatch) return null;
    const isProdSvig = waveType === "2_ps";
    const isProdIzgib = waveType === "2_pi";

    const clampSliderRatio = clampSliderVal / 1000;
    const isFree = fixType.includes("Свободный");
    const isConsole = fixType.includes("Консоль");
    const edgeOffsetRatio = isFree ? (clampSliderRatio > 0.5 ? 1 - clampSliderRatio : clampSliderRatio) : clampSliderRatio;

    const pData = getNodesAndAntinodes('P', fixType, bestMatch.n);
    const sData = isProdIzgib ? { nodes: [], antinodes: [] } : getNodesAndAntinodes('S', fixType, bestMatch.m);
    const iData = isProdSvig ? { nodes: [], antinodes: [] } : getNodesAndAntinodes('I', fixType, bestMatch.k);

    const getTol = (modeNum: number | string) => {
      const mode = typeof modeNum === 'number' ? modeNum : parseInt(modeNum) || 1;
      return Math.min(0.045, 0.25 / mode);
    };

    const toleranceP = getTol(bestMatch.n);
    const toleranceS = isProdIzgib ? 0.045 : getTol(bestMatch.m);
    const toleranceI = 0.015;

    if (fixType === "Свободный (без подвесов)") {
      return {
        p: { text: showP ? "✅ Свободный стержень: механические подвесы отсутствуют, добротность Q максимальна." : "Волна отключена", status: showP ? "success" : "muted" },
        s: { text: (showS && !isProdIzgib) ? "✅ Без демпфирования: волна кручения не испытывает потерь на опорах." : "Волна отключена", status: (showS && !isProdIzgib) ? "success" : "muted" },
        i: { text: (showI && !isProdSvig) ? "✅ Без демпфирования: изгибная волна свободна от внешних потерь." : "Волна отключена", status: (showI && !isProdSvig) ? "success" : "muted" },
        edgeOffsetRatio: 0
      };
    }

    if (isConsole) {
      return {
        p: { text: showP ? "📌 Консоль: Торец x=0 — жесткий узел смещения, торец x=L — свободная пучность." : "Волна отключена", status: showP ? "neutral" : "muted" },
        s: { text: (showS && !isProdIzgib) ? "📌 Консоль: Торец x=0 — жесткий узел кручения." : "Волна отключена", status: (showS && !isProdIzgib) ? "neutral" : "muted" },
        i: { text: (showI && !isProdSvig) ? "📌 Консоль: Жесткая заделка торца x=0 (нулевое смещение и угол наклона)." : "Волна отключена", status: (showI && !isProdSvig) ? "neutral" : "muted" },
        edgeOffsetRatio: 0
      };
    }

    if (fixType.includes("Заделка")) {
      return {
        p: { text: showP ? "📌 Заделка: Узлы смещения зафиксированы на обоих торцах (x=0 и x=L)." : "Волна отключена", status: showP ? "neutral" : "muted" },
        s: { text: (showS && !isProdIzgib) ? "📌 Заделка: Узлы кручения на обоих зажатых торцах." : "Волна отключена", status: (showS && !isProdIzgib) ? "neutral" : "muted" },
        i: { text: (showI && !isProdSvig) ? "📌 Заделка: Жесткое защемление обоих концов стержня (x=0 и x=L)." : "Волна отключена", status: (showI && !isProdSvig) ? "neutral" : "muted" },
        edgeOffsetRatio: 0
      };
    }

    const checkWave = (data: { nodes: number[]; antinodes: number[] }, name: string, active: boolean, tol: number) => {
      if (!active) return { text: "Волна отключена", status: "muted" };
      const checkNode = (r: number) => data.nodes.some(n => Math.abs(r - n) <= tol);
      const checkAntinode = (r: number) => data.antinodes.some(a => Math.abs(r - a) <= tol);

      const isNode = checkNode(edgeOffsetRatio) && checkNode(1 - edgeOffsetRatio);
      const isAntinode = checkAntinode(edgeOffsetRatio) || checkAntinode(1 - edgeOffsetRatio);

      if (isNode) {
        return {
          text: "✅ ИДЕАЛЬНО: обе нити точно в акустических узлах! Долгий глубокий сустейн.",
          status: "success"
        };
      } else if (isAntinode) {
        if (name === "Продольная" || name === "Сдвиговая") {
          return {
            text: `⚠️ Пучность на нити. Для ${name.toLowerCase()} волны затухание пренебрежимо мало (сустейн сохранен).`,
            status: "warning"
          };
        }
        return {
          text: "⚠️ КРИТИЧЕСКИЙ КОНФЛИКТ: Подвесы глушат пучности! Звук мгновенно затухнет.",
          status: "danger"
        };
      } else {
        return {
          text: "◽ Нейтральная зона (средний уровень демпфирования колебаний)",
          status: "neutral"
        };
      }
    };

    return {
      p: checkWave(pData, "Продольная", showP, toleranceP),
      s: checkWave(sData, "Сдвиговая", showS && !isProdIzgib, toleranceS),
      i: checkWave(iData, "Изгибная", showI && !isProdSvig, toleranceI),
      edgeOffsetRatio
    };
  }, [bestMatch, clampSliderVal, fixType, waveType, showP, showS, showI]);

  return (
    <div className={`min-h-screen p-2 sm:p-4 transition-colors duration-200 ${theme === 'dark' ? 'bg-[#141619] text-[#abb2bf]' : 'bg-[#f4f5f6] text-[#495057]'}`}>
      <div className={`max-w-5xl mx-auto rounded-lg sm:rounded-xl border shadow-xl p-2.5 sm:p-4 md:p-5 relative ${theme === 'dark' ? 'bg-[#1e2227] border-[#3e4451]' : 'bg-white border-[#ced4da]'}`}>
        
        {/* Верхняя шапка */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <Activity className="w-4 h-4 sm:w-5 sm:h-5 text-blue-500 shrink-0" />
            <h1 className="text-[11px] sm:text-xs md:text-sm font-bold tracking-wide uppercase text-white bg-[#2b303a] px-2.5 py-1 sm:py-1.5 rounded border border-[#3e4451] truncate max-w-full">
              Калькулятор Пространственного Резонатора
            </h1>
            {/* Индикатор автосохранения */}
            <div
              className="flex items-center gap-1 px-1.5 py-0.5 sm:px-2 sm:py-1 rounded bg-[#21252b] border border-[#3e4451] text-[9px] sm:text-[10px] text-green-400"
              title="Все изменения мгновенно сохраняются в локальном хранилище браузера (localStorage) и не сбрасываются при перезагрузке"
            >
              <Check className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-green-400" />
              <span className="hidden xs:inline">Автосохранение</span>
              {saveTime && <span className="text-[#7d8590] hidden sm:inline">{saveTime}</span>}
            </div>

            {/* Индикатор автономного / офлайн режима */}
            <div
              className="flex items-center gap-1 px-1.5 py-0.5 sm:px-2 sm:py-1 rounded bg-[#21252b] border border-[#3e4451] text-[9px] sm:text-[10px]"
              title="100% Автономная работа: все физические формулы, 3D/2D графика, генератор звука и экспорт отчетов работают полностью локально на вашем компьютере без интернета"
            >
              {isOnline ? (
                <>
                  <Wifi className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-cyan-400" />
                  <span className="text-cyan-300">Offline Ready</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-400" />
                  <span className="text-amber-300 font-medium">Офлайн</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
            {/* Мини-Википедия & База знаний */}
            <button
              onClick={() => openWiki()}
              className="flex items-center gap-1 text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 rounded font-medium bg-[#282c34] hover:bg-blue-500/20 text-blue-300 border border-blue-500/50 hover:border-blue-400 transition shadow-sm touch-manipulation min-h-[30px]"
              title="Мини-Википедия и база знаний: разъяснение терминов (П/С/И волны, магнитоупругость vs ЭМВ, время сустейна τ, добротность Q, узлы)"
            >
              <BookOpen className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>Википедия</span>
            </button>

            {/* Доказательная база и верификационные тесты */}
            <button
              onClick={() => setShowProofsModal(true)}
              className="flex items-center gap-1 text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 rounded font-medium bg-[#282c34] hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 hover:border-emerald-400 transition shadow-sm touch-manipulation min-h-[30px]"
              title="Доказательная база: формулы, стандарты ГОСТ, академические первоисточники и автоматические тесты сходимости"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="hidden sm:inline">Тесты & ГОСТ</span>
              <span className="sm:hidden">Тесты</span>
            </button>

            {/* Профили / Пресеты */}
            <button
              onClick={() => setShowProfilesModal(true)}
              className="flex items-center gap-1 text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 rounded font-medium bg-[#282c34] hover:bg-[#3e4451] text-amber-300 border border-amber-500/40 hover:border-amber-500 transition touch-manipulation min-h-[30px]"
              title="Управление профилями настроек, сохранение и загрузка конфигураций"
            >
              <Bookmark className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Профили</span>
              {savedProfiles.length > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-500/30 text-[9px] font-bold text-amber-300">
                  {savedProfiles.length}
                </span>
              )}
            </button>

            {/* Сброс настроек */}
            <button
              onClick={() => setShowResetConfirm(true)}
              className="flex items-center gap-1 text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 rounded font-medium bg-[#282c34] hover:bg-red-500/20 text-[#abb2bf] hover:text-red-300 border border-[#3e4451] hover:border-red-500/50 transition touch-manipulation min-h-[30px]"
              title="Сбросить все параметры к заводским значениям по умолчанию"
            >
              <RotateCcw className="w-3.5 h-3.5 text-red-400 shrink-0" />
              <span className="hidden md:inline">Сброс</span>
            </button>

            {/* Экспорт PDF с предпросмотром */}
            <button
              onClick={() => {
                setExportModalTab('pdf');
                setShowExportModal(true);
              }}
              disabled={!bestMatch}
              className="flex items-center gap-1 text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 rounded font-medium bg-[#282c34] hover:bg-[#3e4451] text-[#e6edf3] border border-[#3e4451] transition disabled:opacity-50 touch-manipulation min-h-[30px]"
              title="Предпросмотр и экспорт подробного PDF-паспорта изделия"
            >
              <FileDown className="w-3.5 h-3.5 text-red-400 shrink-0" />
              <span>PDF</span>
            </button>

            {/* Экспорт Excel/CSV с предпросмотром */}
            <button
              onClick={() => {
                setExportModalTab('excel');
                setShowExportModal(true);
              }}
              disabled={calculationResults.bestMatches.length === 0}
              className="flex items-center gap-1 text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 rounded font-medium bg-[#282c34] hover:bg-[#3e4451] text-[#e6edf3] border border-[#3e4451] transition disabled:opacity-50 touch-manipulation min-h-[30px]"
              title="Предпросмотр и экспорт данных таблицы в Excel / CSV"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-green-400 shrink-0" />
              <span className="hidden xs:inline">Excel</span>
            </button>

            {/* Инструкция v10 (PDF) */}
            <a
              href="/assets/aistudio/___________v10_6fcf3474.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 rounded font-medium bg-[#282c34] hover:bg-[#3e4451] text-sky-300 border border-[#3e4451] hover:border-sky-400/60 transition touch-manipulation min-h-[30px]"
              title="Открыть инструкцию v10 (PDF)"
            >
              <FileText className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="hidden sm:inline">Инструкция</span>
            </a>

            {/* Переключатель темы */}
            <button
              onClick={toggleTheme}
              className="flex items-center gap-1 text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 rounded font-medium bg-[#282c34] hover:bg-[#3e4451] text-[#e6edf3] border border-[#3e4451] transition touch-manipulation min-h-[30px]"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-yellow-400" /> : <Moon className="w-3.5 h-3.5 text-blue-500" />}
              <span>{theme === 'dark' ? '☀️' : '🌙'}</span>
            </button>

            {/* На главную (каталог) */}
            <button
              type="button"
              onClick={() => {
                if (window.parent && window.parent !== window) {
                  window.parent.postMessage({ type: 'COIL_SWITCH_MODULE', moduleId: 'home' }, window.location.origin);
                } else {
                  window.location.href = '/';
                }
              }}
              className="flex items-center gap-1 text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 rounded font-medium bg-[#282c34] hover:bg-[#3e4451] text-[#e6edf3] border border-[#3e4451] hover:border-sky-400/60 transition touch-manipulation min-h-[30px] cursor-pointer"
              title="Вернуться в общий каталог калькуляторов"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>На главную</span>
            </button>
          </div>
        </div>

        {/* Скрытый input для импорта JSON */}
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleImportJSON}
          accept=".json"
          className="hidden"
        />

        {/* Панель выбора материалов и пресетов */}
        <div className="bg-[#282c34] border border-[#3e4451] rounded-lg p-2.5 mb-3">
          <div className="flex flex-col gap-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#e6edf3]">
                <Layers className="w-4 h-4 text-purple-400 shrink-0" />
                <span>Материал резонатора:</span>
                <button
                  type="button"
                  onClick={() => openWiki('materials-selection')}
                  className="text-[10px] text-purple-400 hover:text-purple-300 flex items-center gap-0.5 ml-1 underline cursor-pointer"
                  title="Открыть свойства и сравнение материалов в Википедии"
                >
                  <HelpCircle className="w-3 h-3" />
                  <span>Свойства</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 overflow-x-auto pb-0.5 max-w-full">
                {MATERIALS.map(m => {
                  const isMain = m.id === 'steel_st3';
                  const isFerrite = m.id.startsWith('ferrite');
                  const isSelected = selectedMaterialId === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => handleMaterialChange(m.id)}
                      className={`text-[10px] sm:text-[11px] px-2 sm:px-2.5 py-1 rounded transition border flex items-center gap-1.5 shrink-0 touch-manipulation min-h-[28px] ${
                        isSelected
                          ? isFerrite
                            ? 'bg-amber-600/30 text-amber-300 border-amber-500 font-semibold shadow-xs'
                            : 'bg-blue-600/30 text-blue-300 border-blue-500 font-semibold shadow-xs'
                          : 'bg-[#21252b] text-[#abb2bf] border-[#3e4451] hover:text-white hover:border-[#5c6370]'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full inline-block shrink-0"
                        style={{ backgroundColor: m.color3D || '#4c8edf' }}
                      />
                      <span>{m.nameRu}</span>
                      {isMain && (
                        <span className="text-[8px] sm:text-[9px] px-1 py-0.2 rounded bg-blue-500/30 text-blue-300 border border-blue-400/40">
                          Базовый
                        </span>
                      )}
                      {isFerrite && (
                        <span className="text-[8px] sm:text-[9px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30">
                          Феррит
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Описание выбранного материала */}
            <div className="text-[10px] sm:text-[11px] text-[#abb2bf] bg-[#21252b] px-2.5 py-1.5 rounded border border-[#3e4451]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
              <span className="truncate">
                <strong className="text-white">{currentMaterial.nameRu}:</strong> {currentMaterial.description}
              </span>
              <span className="text-[9px] sm:text-[10px] text-[#7d8590] whitespace-nowrap">
                E = {currentMaterial.youngModulusGpa} ГПа | ν = {currentMaterial.poissonRatio}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 mt-2 pt-2 border-t border-[#3e4451]/60 text-[10px] sm:text-[11px] text-[#7d8590]">
            <div>• Скорость звука: <span className="font-semibold text-[#e6edf3]">{vProd} м/с</span></div>
            <div>• Сдвиг. скорость: <span className="font-semibold text-[#e6edf3]">{Math.round(vProd * vSdivgRatio)} м/с</span></div>
            <div>• Плотность: <span className="font-semibold text-[#e6edf3]">{density} кг/м³</span></div>
            <div>• Базовая добротность Q: <span className="font-semibold text-[#e6edf3]">~ {currentMaterial.internalQ}</span></div>
          </div>
        </div>

        {/* Панель выбора формы резонатора */}
        <div className="bg-[#282c34] border border-[#3e4451] rounded-lg p-2 sm:p-2.5 mb-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#e6edf3]">
            <CircleDot className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>Геометрическая форма:</span>
          </div>
          <div className="flex items-center gap-1.5 w-full sm:w-auto">
            <button
              onClick={() => setGeometryShape('rod')}
              className={`flex-1 sm:flex-none text-xs px-3 py-1.5 rounded transition border flex items-center justify-center gap-1.5 touch-manipulation font-medium ${
                geometryShape === 'rod'
                  ? 'bg-blue-600/30 text-blue-300 border-blue-500 shadow-xs'
                  : 'bg-[#21252b] text-[#abb2bf] border-[#3e4451] hover:text-white hover:border-[#5c6370]'
              }`}
            >
              <span>🥢 Цилиндрический стержень</span>
            </button>
            <button
              onClick={() => setGeometryShape('sphere')}
              className={`flex-1 sm:flex-none text-xs px-3 py-1.5 rounded transition border flex items-center justify-center gap-1.5 touch-manipulation font-medium ${
                geometryShape === 'sphere'
                  ? 'bg-cyan-600/30 text-cyan-300 border-cyan-400 shadow-xs'
                  : 'bg-[#21252b] text-[#abb2bf] border-[#3e4451] hover:text-white hover:border-[#5c6370]'
              }`}
            >
              <span>🔮 Сфера (Шар по Лэмбу)</span>
            </button>
          </div>
        </div>

        {/* Сетка параметров ввода */}
        <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-2 sm:gap-2.5 mb-3 text-xs">
          {/* Тип синхронизации */}
          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-[#7d8590] truncate flex items-center justify-between">
              <span className="flex items-center gap-1">
                <span>Тип синхронизации:</span>
                <button
                  type="button"
                  onClick={() => openWiki('waves-nature')}
                  className="text-blue-400 hover:text-blue-300 transition"
                  title="Подробная справка в Википедии: от чего зависят частоты волн"
                >
                  <HelpCircle className="w-3 h-3 inline" />
                </button>
              </span>
              <span className="flex items-center gap-1 text-[10px]">
                {(waveType === '3' || waveType === '2_ps' || waveType === '2_pi' || waveType === '1_p') && (
                  <span
                    className="inline-flex items-center px-1 rounded bg-[#61afef]/20 text-[#61afef] font-bold border border-[#61afef]/40 cursor-help"
                    title={geometryShape === 'sphere' ? "Радиальная мода S₀: зависит от диаметра D и V_p" : "Продольная волна (П): зависит от длины L (1/L) и слабо от D (поправка Релея)"}
                  >
                    {geometryShape === 'sphere' ? 'S₀' : 'П'}
                  </span>
                )}
                {(waveType === '3' || waveType === '2_ps' || waveType === '2_si' || waveType === '1_s') && (
                  <span
                    className="inline-flex items-center px-1 rounded bg-[#98c379]/20 text-[#98c379] font-bold border border-[#98c379]/40 cursor-help"
                    title={geometryShape === 'sphere' ? "Квадрупольная мода S₂: зависит от диаметра D и V_s" : "Сдвиговая / Крутильная (С): зависит строго от длины L (1/L), от диаметра D не зависит"}
                  >
                    {geometryShape === 'sphere' ? 'S₂' : 'С'}
                  </span>
                )}
                {(waveType === '3' || waveType === '2_pi' || waveType === '2_si' || waveType === '1_i') && (
                  <span
                    className="inline-flex items-center px-1 rounded bg-[#e06c75]/20 text-[#e06c75] font-bold border border-[#e06c75]/40 cursor-help"
                    title={geometryShape === 'sphere' ? "Тороидальная мода T₂: зависит от диаметра D и V_s" : "Изгибная волна (И): сильно зависит от диаметра D (прямо) и длины L (обратно 1/L²)"}
                  >
                    {geometryShape === 'sphere' ? 'T₂' : 'И'}
                  </span>
                )}
              </span>
            </label>
            <div className="relative group">
              <select
                value={waveType}
                onChange={(e) => setWaveType(e.target.value)}
                className="w-full bg-[#21252b] border border-[#3e4451] text-[#e6edf3] rounded px-2 py-1 h-[32px] sm:h-[28px] outline-none focus:border-blue-500 font-medium text-xs touch-manipulation"
              >
                <optgroup label="🔵 🟢 🔴 3 типа волн (Полное схождение)" className="bg-[#1e2227] text-[#abb2bf] font-bold">
                  <option value="3" className="bg-[#21252b] text-[#e6edf3]" title="Сведение всех трёх мод: П (от L), С (от L), И (от D и L²)">
                    🔵🟢🔴 3 волны: Продольная + Сдвиг + Изгиб (П+С+И)
                  </option>
                </optgroup>
                <optgroup label="✨ 2 типа волн (Парная синхронизация)" className="bg-[#1e2227] text-[#abb2bf] font-bold">
                  <option value="2_ps" className="bg-[#21252b] text-[#61afef]" title="Продольная (от L) + Сдвиговая (от L)">
                    🔵🟢 2 волны: Продольная + Сдвиг / Кручение (П + С)
                  </option>
                  <option value="2_pi" className="bg-[#21252b] text-[#c678dd]" title="Продольная (от L) + Изгибная (от D и L²)">
                    🔵🔴 2 волны: Продольная + Изгибная (П + И)
                  </option>
                  <option value="2_si" className="bg-[#21252b] text-[#e5c07b]" title="Сдвиговая (от L) + Изгибная (от D и L²)">
                    🟢🔴 2 волны: Сдвиг / Кручение + Изгибная (С + И)
                  </option>
                </optgroup>
                <optgroup label="🎯 1 тип волны (Одиночный резонанс)" className="bg-[#1e2227] text-[#abb2bf] font-bold">
                  <option value="1_p" className="bg-[#21252b] text-[#61afef]" title="Только продольная мода (зависит от длины L)">
                    🔵 1 волна: Только Продольная (П)
                  </option>
                  <option value="1_s" className="bg-[#21252b] text-[#98c379]" title="Только сдвиговая/крутильная мода (зависит строго от длины L)">
                    🟢 1 волна: Только Сдвиг / Кручение (С)
                  </option>
                  <option value="1_i" className="bg-[#21252b] text-[#e06c75]" title="Только изгибная мода (зависит от диаметра D и квадрата длины 1/L²)">
                    🔴 1 волна: Только Изгибная (И)
                  </option>
                </optgroup>
              </select>
            </div>
            {/* Быстрая строка-подсказка зависимости под селектором */}
            <div className="text-[10px] text-[#7d8590] leading-tight flex items-center gap-1 mt-0.5">
              <span className="text-[#abb2bf] font-mono">ℹ️</span>
              {waveType === '3' && (
                <span>П и С зависят от <strong>L</strong>; Изгиб (И) — от <strong>D</strong> и <strong>1/L²</strong></span>
              )}
              {waveType === '2_ps' && (
                <span>П и С зависят от <strong>L</strong> (1/L) и скорости звука V</span>
              )}
              {waveType === '2_pi' && (
                <span>П зависит от <strong>L</strong>; Изгиб (И) — от <strong>D</strong> и <strong>1/L²</strong></span>
              )}
              {waveType === '2_si' && (
                <span>С зависит от <strong>L</strong>; Изгиб (И) — от <strong>D</strong> и <strong>1/L²</strong></span>
              )}
              {waveType === '1_p' && (
                <span>П: частота ∝ <strong>1/L</strong> (модуль Юнга E, Релей поправка от D)</span>
              )}
              {waveType === '1_s' && (
                <span>С: частота ∝ <strong>1/L</strong> (от диаметра D не зависит)</span>
              )}
              {waveType === '1_i' && (
                <span>И: частота ∝ <strong>D / L²</strong> (прямо от диаметра D)</span>
              )}
            </div>
          </div>

          {/* Режим фиксации */}
          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-[#7d8590] truncate">Режим фиксации:</label>
            <select
              value={fixMode}
              onChange={(e) => handleFixModeChange(e.target.value)}
              className="bg-[#21252b] border border-[#3e4451] text-[#e6edf3] rounded px-2 py-1 h-[32px] sm:h-[28px] outline-none focus:border-blue-500 text-xs touch-manipulation"
            >
              <option value="L">Фикс Длины (L)</option>
              <option value="D">Фикс Диаметра (D)</option>
              <option value="free">Свободный поиск</option>
            </select>
          </div>

          {/* Целевая мода n */}
          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-[#7d8590] truncate" title="Число полуволн продольного стоячего колебания вдоль длины L">
              Целевая мода n (число полуволн):
            </label>
            <select
              value={targetMode}
              onChange={(e) => setTargetMode(e.target.value)}
              className="bg-[#21252b] border border-[#3e4451] text-[#e6edf3] rounded px-2 py-1 h-[32px] sm:h-[28px] outline-none focus:border-blue-500 font-medium text-xs touch-manipulation"
            >
              <option value="Auto">Автоподбор</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => (
                <option key={n} value={n}>{n} полуволн{n === 1 ? 'а' : (n < 5 ? 'ы' : '')} (n={n})</option>
              ))}
            </select>
          </div>

          {/* Совпадение узлов (фильтр отсечения) */}
          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-[#7d8590] truncate flex items-center justify-between" title="Минимально допустимое совмещение узлов стоячих волн в пространстве">
              <span className="flex items-center gap-1">
                <span>Совпадение узлов:</span>
                {minNodeMatch > 0 && (
                  <span className="text-[10px] text-green-400 font-semibold">≥{minNodeMatch}%</span>
                )}
              </span>
              <button
                type="button"
                onClick={() => openWiki('modes-and-harmonics')}
                className="text-[10px] text-blue-400 hover:text-blue-300 flex items-center gap-0.5"
                title="Что такое узловое совмещение и почему оно важно для добротности? Справка"
              >
                <HelpCircle className="w-3 h-3 inline" />
              </button>
            </label>
            <select
              value={minNodeMatch}
              onChange={(e) => setMinNodeMatch(parseInt(e.target.value))}
              className="bg-[#21252b] border border-[#3e4451] text-[#e6edf3] rounded px-2 py-1 h-[32px] sm:h-[28px] outline-none focus:border-blue-500 font-medium text-xs touch-manipulation"
            >
              <option value={0}>Все варианты (без фильтра)</option>
              <option value={60}>Базовое (≥ 60%)</option>
              <option value={75}>Хорошее (≥ 75%)</option>
              <option value={85}>Высокое (≥ 85%)</option>
              <option value={95}>Идеальное (≥ 95%)</option>
              <option value={100}>Только 100% (Точное схождение)</option>
            </select>
          </div>

          {/* Диапазон L */}
          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-[#7d8590] truncate">
              {fixMode === 'L' ? 'Фиксированная L (мм):' : 'Диапазон L МИН - МАК (мм):'}
            </label>
            <div className="relative flex items-center">
              <input
                type="text"
                value={inputL}
                onChange={(e) => setInputL(e.target.value)}
                className="bg-[#21252b] border border-[#3e4451] text-[#e6edf3] rounded px-2 py-1 h-[32px] sm:h-[28px] w-full pr-7 outline-none focus:border-blue-500 text-xs"
              />
              <div className="absolute right-0.5 top-0.5 bottom-0.5 w-5 flex flex-col border-l border-[#3e4451] bg-[#282c34] rounded-r overflow-hidden text-[8px] text-[#7d8590]">
                <button onClick={() => adjustValue('L', 1)} className="flex-1 flex items-center justify-center hover:bg-[#3e4451] hover:text-white touch-manipulation">▲</button>
                <button onClick={() => adjustValue('L', -1)} className="flex-1 flex items-center justify-center hover:bg-[#3e4451] hover:text-white touch-manipulation">▼</button>
              </div>
            </div>
          </div>

          {/* Диапазон D */}
          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-[#7d8590] truncate">
              {fixMode === 'D' ? 'Фиксированный D (мм):' : 'Диапазон D МИН - МАК (мм):'}
            </label>
            <div className="relative flex items-center">
              <input
                type="text"
                value={inputD}
                onChange={(e) => setInputD(e.target.value)}
                className="bg-[#21252b] border border-[#3e4451] text-[#e6edf3] rounded px-2 py-1 h-[32px] sm:h-[28px] w-full pr-7 outline-none focus:border-blue-500 text-xs"
              />
              <div className="absolute right-0.5 top-0.5 bottom-0.5 w-5 flex flex-col border-l border-[#3e4451] bg-[#282c34] rounded-r overflow-hidden text-[8px] text-[#7d8590]">
                <button onClick={() => adjustValue('D', 1)} className="flex-1 flex items-center justify-center hover:bg-[#3e4451] hover:text-white touch-manipulation">▲</button>
                <button onClick={() => adjustValue('D', -1)} className="flex-1 flex items-center justify-center hover:bg-[#3e4451] hover:text-white touch-manipulation">▼</button>
              </div>
            </div>
          </div>

          {/* Скорость звука V_prod */}
          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-[#7d8590] truncate">Скорость V_prod (м/с):</label>
            <div className="relative flex items-center">
              <input
                type="number"
                value={vProd}
                onChange={(e) => {
                  setVProd(parseFloat(e.target.value) || 0);
                  setSelectedMaterialId('custom');
                }}
                className="bg-[#21252b] border border-[#3e4451] text-[#e6edf3] rounded px-2 py-1 h-[32px] sm:h-[28px] w-full pr-7 outline-none focus:border-blue-500 text-xs"
              />
              <div className="absolute right-0.5 top-0.5 bottom-0.5 w-5 flex flex-col border-l border-[#3e4451] bg-[#282c34] rounded-r overflow-hidden text-[8px] text-[#7d8590]">
                <button onClick={() => adjustValue('V', 1)} className="flex-1 flex items-center justify-center hover:bg-[#3e4451] hover:text-white touch-manipulation">▲</button>
                <button onClick={() => adjustValue('V', -1)} className="flex-1 flex items-center justify-center hover:bg-[#3e4451] hover:text-white touch-manipulation">▼</button>
              </div>
            </div>
          </div>

          {/* Тип закрепления */}
          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-[#7d8590] truncate">Тип закрепления:</label>
            <select
              value={fixType}
              onChange={(e) => setFixType(e.target.value)}
              className="bg-[#21252b] border border-[#3e4451] text-[#e6edf3] rounded px-2 py-1 h-[32px] sm:h-[28px] outline-none focus:border-blue-500 text-xs touch-manipulation"
            >
              <option value="Свободный">Свободный (на нитях подвеса)</option>
              <option value="Свободный (без подвесов)">Свободный (без подвесов / в левитации)</option>
              <option value="Консоль">Жесткая консоль</option>
              <option value="Заделка">Жесткая заделка</option>
            </select>
          </div>

          {/* Глубина спектра */}
          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-[#7d8590] truncate">Глубина спектра:</label>
            <select
              value={spectrumLimit}
              onChange={(e) => setSpectrumLimit(parseInt(e.target.value))}
              className="bg-[#21252b] border border-[#3e4451] text-[#e6edf3] rounded px-2 py-1 h-[32px] sm:h-[28px] outline-none focus:border-blue-500 text-xs touch-manipulation"
            >
              {[5, 10, 15, 20, 25, 30].map(val => (
                <option key={val} value={val}>{val} гармоник</option>
              ))}
            </select>
          </div>
        </div>

        {/* Секция управления катушкой возбуждения (Магнитострикция / Электроакустика) */}
        <div className="bg-[#282c34] p-3 rounded-lg border border-amber-500/40 bg-amber-500/5 mb-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-2 border-b border-[#3e4451]">
            <div className="flex flex-wrap items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <span className="font-bold text-[#e6edf3]">
                Раскачивающая катушка возбуждения (Магнитострикционный узел):
              </span>
              <button
                type="button"
                onClick={() => openWiki('magnetostriction-vs-em')}
                className="text-[10px] text-amber-400 hover:text-amber-300 flex items-center gap-0.5 underline cursor-pointer"
                title="Почему в стержне возникает магнитоупругая волна, а не электромагнитная? Нажмите для справки"
              >
                <HelpCircle className="w-3 h-3" />
                <span>Почему магнитоупругая, а не ЭМВ?</span>
              </button>
              <button
                type="button"
                onClick={() => openWiki('villari-dynamic-permeability-grating')}
                className="text-[10px] text-yellow-300 hover:text-yellow-200 flex items-center gap-0.5 underline cursor-pointer ml-1"
                title="Эффект Виллари: как зоны сжатия/растяжения модулируют магнитную проницаемость μ(x) и создают 'магнитную решетку'"
              >
                <HelpCircle className="w-3 h-3" />
                <span>Эффект Виллари и модуляция μ(x)</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 cursor-pointer text-[#abb2bf] hover:text-white">
                <input
                  type="checkbox"
                  checked={showCoil}
                  onChange={(e) => setShowCoil(e.target.checked)}
                  className="rounded border-[#3e4451]"
                />
                <span>Показывать катушку (2D/3D)</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-amber-300 hover:text-amber-200">
                <input
                  type="checkbox"
                  checked={applyCoilToSpectrum}
                  onChange={(e) => setApplyCoilToSpectrum(e.target.checked)}
                  className="rounded border-[#3e4451]"
                />
                <KExcTooltip onOpenWiki={openWiki}>
                  <span className="flex items-center gap-1">
                    <span>Модулировать спектр КПД (K_exc)</span>
                    <HelpCircle className="w-3 h-3 text-amber-400" />
                  </span>
                </KExcTooltip>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
            {/* Пресет позиции */}
            <div className="flex flex-col gap-1">
              <label className="text-[11px] text-[#7d8590]">Положение катушки:</label>
              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={() => handleSelectCoilPreset('left')}
                  className={`px-1.5 py-1 rounded text-[11px] border font-medium truncate ${
                    coilPreset === 'left'
                      ? 'bg-amber-600/30 text-amber-300 border-amber-500'
                      : 'bg-[#21252b] text-[#abb2bf] border-[#3e4451] hover:text-white'
                  }`}
                  title="Крайний левый торец (x0 = w/2)"
                >
                  Крайний лев.
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectCoilPreset('center')}
                  className={`px-1.5 py-1 rounded text-[11px] border font-medium truncate ${
                    coilPreset === 'center'
                      ? 'bg-amber-600/30 text-amber-300 border-amber-500'
                      : 'bg-[#21252b] text-[#abb2bf] border-[#3e4451] hover:text-white'
                  }`}
                  title="По центру стержня (x0 = L/2)"
                >
                  По центру
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectCoilPreset('right')}
                  className={`px-1.5 py-1 rounded text-[11px] border font-medium truncate ${
                    coilPreset === 'right'
                      ? 'bg-amber-600/30 text-amber-300 border-amber-500'
                      : 'bg-[#21252b] text-[#abb2bf] border-[#3e4451] hover:text-white'
                  }`}
                  title="Крайний правый торец (x0 = L - w/2)"
                >
                  Крайний прав.
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectCoilPreset('custom')}
                  className={`px-1.5 py-1 rounded text-[11px] border font-medium truncate ${
                    coilPreset === 'custom'
                      ? 'bg-amber-600/30 text-amber-300 border-amber-500'
                      : 'bg-[#21252b] text-[#abb2bf] border-[#3e4451] hover:text-white'
                  }`}
                  title="Ручная настройка ползунком x0"
                >
                  Ползунок
                </button>
              </div>
            </div>

            {/* Координата x0 */}
            <div className="flex flex-col gap-1">
              <div className="flex justify-between items-center text-[11px]">
                <span className="text-[#7d8590]">Центр катушки x₀:</span>
                <span className="text-amber-400 font-bold">
                  {coilX0.toFixed(1)} мм {bestMatch ? `(${((coilX0 / bestMatch.opt_L) * 100).toFixed(1)}% L)` : ''}
                </span>
              </div>
              <input
                type="range"
                min={coilW / 2}
                max={bestMatch ? Math.max(coilW / 2 + 1, bestMatch.opt_L - coilW / 2) : 300}
                step={0.5}
                value={coilX0}
                onChange={(e) => {
                  setCoilPreset('custom');
                  setCoilX0(parseFloat(e.target.value));
                }}
                className="h-1.5 bg-[#3e4451] rounded-lg appearance-none cursor-pointer"
              />
            </div>

            {/* Ширина намотки w */}
            <div className="flex flex-col gap-1">
              <div className="flex justify-between items-center text-[11px]">
                <span className="text-[#7d8590]">Ширина намотки w:</span>
                <span className="text-[#61afef] font-bold">{coilW} мм</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="2"
                  max="120"
                  step="1"
                  value={coilW}
                  onChange={(e) => setCoilW(parseInt(e.target.value) || 5)}
                  className="flex-1 h-1.5 bg-[#3e4451] rounded-lg appearance-none cursor-pointer"
                />
                <input
                  type="number"
                  min="2"
                  max="150"
                  value={coilW}
                  onChange={(e) => setCoilW(Math.max(2, parseInt(e.target.value) || 2))}
                  className="w-14 bg-[#21252b] border border-[#3e4451] text-[#e6edf3] rounded px-1.5 py-0.5 text-center text-xs outline-none"
                />
              </div>
            </div>

            {/* Сводка эффективности текущей моды */}
            {bestMatch && (
              <div className="bg-[#21252b] p-2 rounded border border-[#3e4451] flex flex-col justify-center gap-0.5 text-[11px]">
                <div className="flex justify-between items-center">
                  <span className="text-[#7d8590]">{bestMatch.n !== '-' ? `КПД моды n=${bestMatch.n}:` : 'КПД возбуждения (n=-):'}</span>
                  <KExcTooltip
                    kExc={bestMatch.coilKExc || 0}
                    fPos={bestMatch.coilFPos}
                    fWidth={bestMatch.coilFWidth}
                    harmonic={bestMatch.n}
                    onOpenWiki={openWiki}
                  >
                    <span className={`font-bold border-b border-dotted cursor-help flex items-center gap-1 ${(bestMatch.coilKExc || 0) > 60 ? 'text-green-400 border-green-400' : ((bestMatch.coilKExc || 0) > 20 ? 'text-yellow-400 border-yellow-400' : 'text-red-400 border-red-400')}`}>
                      {bestMatch.coilKExc || 0}% K_exc
                      <HelpCircle className="w-3 h-3 opacity-80" />
                    </span>
                  </KExcTooltip>
                </div>
                <div className="flex justify-between text-[10px] text-[#abb2bf]">
                  <span>Позиция F_pos: <strong>{bestMatch.coilFPos || 0}%</strong></span>
                  <span>Ширина F_width: <strong>{bestMatch.coilFWidth || 0}%</strong></span>
                </div>
                {bestMatch.coilWarning && (
                  <div className="text-[9px] text-amber-400 truncate flex items-center gap-1 mt-0.5">
                    <AlertTriangle className="w-3 h-3 flex-shrink-0 text-amber-400" />
                    <span className="truncate">{bestMatch.coilWarning}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Фундаментальные 1-е моды */}
        <div className="grid grid-cols-3 gap-2 mb-3 text-center text-xs">
          <div className="p-1.5 rounded border border-[#3e4451] bg-[#282c34]">
            <span className="text-[#7d8590]">Прод. 1-я мода:</span>{' '}
            <span className="text-[#61afef] font-bold">{calculationResults.f1_prod || '-'} Гц</span>
          </div>
          <div className="p-1.5 rounded border border-[#3e4451] bg-[#282c34]">
            <span className="text-[#7d8590]">Сдвиг 1-я мода:</span>{' '}
            <span className="text-[#98c379] font-bold">{calculationResults.f1_shear || '-'} Гц</span>
          </div>
          <div className="p-1.5 rounded border border-[#3e4451] bg-[#282c34]">
            <span className="text-[#7d8590]">Изгиб 1-я мода:</span>{' '}
            <span className="text-[#e06c75] font-bold">{calculationResults.f1_bend || '-'} Гц</span>
          </div>
        </div>

        {/* Таблица Главного / Выбранного Решения */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5 px-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#e6edf3]">
              {selectedMatchIdx === 0 ? 'ГЛАВНОЕ РЕШЕНИЕ (Ранг 1)' : `ВЫБРАННЫЙ РЕЖИМ: УЗЕЛ ${selectedMatchIdx} (П:${bestMatch?.n}, С:${bestMatch?.m}, И:${bestMatch?.k})`}
            </span>
            {selectedMatchIdx > 0 && (
              <button
                onClick={() => handleSelectMatchRow(0)}
                className="text-[10px] px-2 py-0.5 rounded bg-blue-600/30 text-blue-300 hover:bg-blue-600/50 border border-blue-500 transition cursor-pointer"
                title="Вернуться к основному топ-1 решению"
              >
                ↩ Вернуться к Главному
              </button>
            )}
          </div>
          <span className="text-[11px] text-[#abb2bf]">
            {selectedMatchIdx === 0
              ? 'Оптимальное сочетание мод и узлов'
              : `Схема, 3D-модель и подвес синхронизированы с выбранным Узлом ${selectedMatchIdx}`}
          </span>
        </div>

        <div className="overflow-x-auto mb-3 scrollbar-thin scrollbar-thumb-[#3e4451]">
          <table className="w-full text-xs text-center border-collapse bg-[#282c34] rounded-lg border border-[#3e4451] overflow-hidden min-w-[580px]">
            <thead>
              <tr className="bg-black/20 text-[#7d8590]">
                <th className="p-2 border border-[#3e4451]">Параметр</th>
                <th
                  className="p-2 border border-[#3e4451] text-[#61afef] cursor-pointer hover:bg-[#61afef]/10 transition"
                  onClick={() => openWiki('longitudinal-wave')}
                  title="Нажмите, чтобы открыть статью о Продольной волне в Википедии"
                >
                  <span className="flex items-center justify-center gap-1">
                    Продольная (П)
                    <HelpCircle className="w-3 h-3 text-[#61afef]/70" />
                  </span>
                </th>
                <th
                  className="p-2 border border-[#3e4451] text-[#98c379] cursor-pointer hover:bg-[#98c379]/10 transition"
                  onClick={() => openWiki('shear-wave')}
                  title="Нажмите, чтобы открыть статью о Сдвиговой (крутильной) волне в Википедии"
                >
                  <span className="flex items-center justify-center gap-1">
                    Сдвиг / Кручение (С)
                    <HelpCircle className="w-3 h-3 text-[#98c379]/70" />
                  </span>
                </th>
                <th
                  className="p-2 border border-[#3e4451] text-[#e06c75] cursor-pointer hover:bg-[#e06c75]/10 transition"
                  onClick={() => openWiki('bending-wave')}
                  title="Нажмите, чтобы открыть статью об Изгибной волне в Википедии"
                >
                  <span className="flex items-center justify-center gap-1">
                    Изгибная (И)
                    <HelpCircle className="w-3 h-3 text-[#e06c75]/70" />
                  </span>
                </th>
                <th className="p-2 border border-[#3e4451]">Показатели качества</th>
                <th className="p-2 border border-[#3e4451]">Физические характеристики</th>
              </tr>
            </thead>
            <tbody>
              {bestMatch ? (
                <>
                  <tr>
                    <td className="p-1.5 font-bold border border-[#3e4451]">Оптимальная мода</td>
                    <td className="p-1.5 bg-[#61afef]/10 text-[#61afef] font-bold border border-[#3e4451]">{bestMatch.n}</td>
                    <td className="p-1.5 bg-[#98c379]/10 text-[#98c379] font-bold border border-[#3e4451]">{bestMatch.m}</td>
                    <td className="p-1.5 bg-[#e06c75]/10 text-[#e06c75] font-bold border border-[#3e4451]">{bestMatch.k}</td>
                    <td rowSpan={2} className="p-2 text-left text-[11px] leading-relaxed border border-[#3e4451]">
                      • Числ. схождение: <span className="font-bold text-green-400">{(100 - bestMatch.match).toFixed(3)} %</span><br />
                      • Совпадение узлов:{' '}
                      <span
                        className="font-bold text-yellow-400 cursor-pointer hover:underline"
                        onClick={() => openWiki('nodes-and-antinodes')}
                        title="Подробнее об узлах и пучностях стоячей волны"
                      >
                        {Math.round(bestMatch.node_score)} % ℹ️
                      </span><br />
                      • Симметрия:{' '}
                      <span
                        className={`font-bold cursor-pointer hover:underline ${bestMatch.parityStatus === 'conflict' ? 'text-amber-400' : 'text-emerald-400'}`}
                        onClick={() => openWiki('mode-symmetry-parity')}
                        title="Нажмите, чтобы прочитать о правиле сведения и чётности мод в Википедии"
                      >
                        {bestMatch.parityStatus === 'conflict' ? '⚠️ Несогласована' : (bestMatch.parityStatus === 'single' ? 'Одиночная' : '✅ Согласована')} ℹ️
                      </span><br />
                      {geometryShape !== 'sphere' && bestMatch.n !== '-' && (
                        <>
                          • КПД катушки (K_exc):{' '}
                          <KExcTooltip
                            kExc={bestMatch.coilKExc || 0}
                            fPos={bestMatch.coilFPos}
                            fWidth={bestMatch.coilFWidth}
                            harmonic={bestMatch.n}
                            onOpenWiki={openWiki}
                          >
                            <span
                              className={`font-bold border-b border-dotted cursor-help ${(bestMatch.coilKExc || 0) > 60 ? 'text-green-400' : ((bestMatch.coilKExc || 0) > 20 ? 'text-yellow-400' : 'text-red-400')}`}
                            >
                              {bestMatch.coilKExc || 0}% ℹ️
                            </span>
                          </KExcTooltip>
                          <br />
                        </>
                      )}
                      • Рейтинг резонанса: <span className="font-bold text-blue-400">{bestMatch.joint_score.toFixed(1)} / 100</span>
                    </td>
                    <td rowSpan={2} className="p-2 text-left text-[11px] leading-relaxed border border-[#3e4451]">
                      • Масса стержня: <span className="font-bold text-[#e6edf3]">{bestMatch.massGrams.toFixed(1)} г</span><br />
                      • Добротность Q:{' '}
                      <span
                        className="font-bold text-green-400 cursor-pointer hover:underline"
                        onClick={() => openWiki('sustain-tau-q')}
                        title="Подробнее о механической добротности Q и времени затухания"
                      >
                        ~ {bestMatch.estQFactor} ℹ️
                      </span><br />
                      • Время сустейна τ:{' '}
                      <span
                        className="font-bold text-purple-400 cursor-pointer hover:underline"
                        onClick={() => openWiki('sustain-tau-q')}
                        title="Что такое время сустейна τ? Нажмите для справки в Википедии"
                      >
                        {bestMatch.decayTimeSec >= 0.01 ? `${bestMatch.decayTimeSec.toFixed(2)} с` : `${(bestMatch.decayTimeSec * 1000).toFixed(1)} мс`} ℹ️
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td className="p-1.5 font-bold border border-[#3e4451]">Частота (Гц)</td>
                    <td className="p-1.5 bg-[#61afef]/10 text-[#61afef] font-bold border border-[#3e4451]">{typeof bestMatch.f_p === 'number' ? Math.round(bestMatch.f_p) : '-'}</td>
                    <td className="p-1.5 bg-[#98c379]/10 text-[#98c379] font-bold border border-[#3e4451]">{typeof bestMatch.f_s === 'number' ? Math.round(bestMatch.f_s) : '-'}</td>
                    <td className="p-1.5 bg-[#e06c75]/10 text-[#e06c75] font-bold border border-[#3e4451]">{typeof bestMatch.f_i === 'number' ? Math.round(bestMatch.f_i) : '-'}</td>
                  </tr>
                  <tr>
                    <td className="p-1.5 font-bold border border-[#3e4451]">Геометрия</td>
                    <td colSpan={3} className="p-1.5 font-bold text-[#e6edf3] bg-white/5 border border-[#3e4451]">
                      Длина L: {bestMatch.opt_L.toFixed(2)} мм | Диаметр D: {bestMatch.opt_D.toFixed(2)} мм (L/D: {(bestMatch.opt_L / bestMatch.opt_D).toFixed(2)})
                    </td>
                    <td colSpan={2} className="p-1.5 font-bold text-[#abb2bf] border border-[#3e4451]">
                      Подвес: {(bestMatch.best_x * bestMatch.opt_L).toFixed(1)} мм ({(bestMatch.best_x * 100).toFixed(1)}% от краев)
                    </td>
                  </tr>
                </>
              ) : (
                <tr>
                  <td colSpan={6} className="p-4 text-red-400 font-bold">
                    НЕТ ТОЧНОГО СХОЖДЕНИЯ В ЗАДАННЫХ ГРАНИЦАХ ❌ (Попробуйте расширить диапазон L или D)
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Информационная плашка чётности и симметрии мод */}
        {bestMatch && bestMatch.parityNote && (
          <div className={`p-2 px-3 rounded-lg text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border mb-3 ${bestMatch.parityStatus === 'conflict' ? 'bg-amber-950/30 border-amber-500/40 text-amber-300' : (bestMatch.parityStatus === 'matched' ? 'bg-emerald-950/25 border-emerald-500/30 text-emerald-300' : 'bg-[#282c34] border-[#3e4451] text-[#abb2bf]')}`}>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-white">Пространственная симметрия:</span>
              <span>{bestMatch.parityNote}</span>
            </div>
            <button
              onClick={() => openWiki('mode-symmetry-parity')}
              className="text-[11px] underline opacity-90 hover:opacity-100 flex items-center gap-1 shrink-0 text-blue-300 hover:text-blue-200"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Справка о чётности в Вики
            </button>
          </div>
        )}

        {/* 3D Визуализатор стоячих волн */}
        <div className="mb-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-bold text-[#d8dee9]">ИНТЕРАКТИВНОЕ 3D-МОДЕЛИРОВАНИЕ ДЕФОРМАЦИИ И УЗЛОВ</span>
            <button
              onClick={() => setShow3DVisualizer(!show3DVisualizer)}
              className="text-[11px] text-blue-400 hover:underline flex items-center gap-1"
            >
              {show3DVisualizer ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
              <span>{show3DVisualizer ? 'Свернуть 3D' : 'Развернуть 3D'}</span>
            </button>
          </div>

          {show3DVisualizer && (
            <RodVisualizer3D
              best={bestMatch}
              fixType={fixType}
              waveType={waveType}
              theme={theme}
              geometryShape={geometryShape}
              materialColor={currentMaterial.color3D || '#4c8edf'}
              coilX0={getCoilPresetPosition(coilPreset, bestMatch?.opt_L || 280, coilW, coilX0)}
              coilW={coilW}
              showCoil={showCoil}
              targetMode={targetMode}
              onTargetModeChange={setTargetMode}
            />
          )}
        </div>

        {/* 2D Интерактивный анализатор точек зажима */}
        <div className="bg-[#282c34] p-3 rounded-lg border border-[#3e4451] mb-3">
          {/* Информационная шапка текущего режима */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[#3e4451]/70">
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                selectedMatchIdx === 0
                  ? 'bg-green-600/30 text-green-300 border border-green-500/60'
                  : 'bg-cyan-600/30 text-cyan-300 border border-cyan-400/60'
              }`}>
                {selectedMatchIdx === 0 ? 'ГЛАВНЫЙ РЕЖИМ' : `УЗЕЛ ${selectedMatchIdx}`}
              </span>
              <span className="text-xs font-mono font-bold text-white">
                П:{bestMatch?.n} С:{bestMatch?.m} И:{bestMatch?.k}
              </span>
              <span className="text-xs text-amber-300 font-mono font-semibold">
                f_рез = {bestMatch ? (
                  (typeof bestMatch.f_p === 'number' ? Math.round(bestMatch.f_p) : (typeof bestMatch.f_s === 'number' ? Math.round(bestMatch.f_s) : (typeof bestMatch.f_i === 'number' ? Math.round(bestMatch.f_i) : 0))).toLocaleString('ru-RU')
                ) : '-'} Гц
              </span>
            </div>
            <div className="flex items-center gap-2">
              {selectedMatchIdx > 0 && (
                <button
                  type="button"
                  onClick={() => handleSelectMatchRow(0)}
                  className="text-[11px] px-2 py-0.5 rounded bg-blue-600/30 text-blue-300 hover:bg-blue-600/50 border border-blue-500/70 transition cursor-pointer flex items-center gap-1"
                  title="Вернуться к Главному резонансу"
                >
                  ↩ К Главному
                </button>
              )}
              <span className="text-[11px] text-[#7d8590]">
                {selectedMatchIdx === 0 ? 'Топ-1 гармоника' : `Альтернативная гармоника #${selectedMatchIdx}`}
              </span>
            </div>
          </div>

          {/* Секция управления положением нитей подвеса (отображается ТОЛЬКО для режима 'Свободный на нитях') */}
          {fixType === "Свободный" ? (
            <>
              <div className="flex flex-wrap justify-between items-center text-xs gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#e6edf3]">
                    Положение нитей подвеса:
                  </span>
                  <span className="text-blue-400 font-bold">
                    {bestMatch ? `${((clampAnalysis?.edgeOffsetRatio || 0.224) * bestMatch.opt_L).toFixed(1)} мм (${((clampAnalysis?.edgeOffsetRatio || 0.224) * 100).toFixed(1)}%)` : '-'}
                  </span>
                </div>

                {/* Кнопка циклического переключения идеальных мест подвеса */}
                {idealSuspensionPoints.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCycleNextIdealSpot}
                      className="px-2.5 py-1 text-[11px] font-medium rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/50 transition cursor-pointer flex items-center gap-1.5 shadow-sm active:scale-95"
                      title="Найти и переключить на следующее идеальное место подвеса (узловую точку без затухания)"
                    >
                      <span>✨ Идеальное место ({idealSuspensionPoints.length})</span>
                      <span className="text-[10px] bg-amber-500/30 px-1 rounded text-amber-200">↻ след.</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-[10px] text-[#7d8590]">0 (Край)</span>
                <input
                  type="range"
                  min="0"
                  max="1000"
                  value={clampSliderVal}
                  onChange={(e) => setClampSliderVal(parseInt(e.target.value))}
                  className="flex-1 h-1.5 bg-[#3e4451] rounded-lg appearance-none cursor-pointer"
                />
                <span className="text-[10px] text-[#7d8590]">L (Край)</span>
              </div>

              {/* Быстрые кнопки перехода по всем найденным идеальным позициям */}
              {idealSuspensionPoints.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                  <span className="text-[10px] text-[#7d8590]">Идеальные точки:</span>
                  {idealSuspensionPoints.map((point, pIdx) => {
                    const currentRatio = clampSliderVal / 1000;
                    const symCurrent = currentRatio > 0.5 ? 1 - currentRatio : currentRatio;
                    const isSelected = Math.abs(point.ratio - symCurrent) < 0.015;

                    return (
                      <button
                        key={`ideal_spot_${pIdx}`}
                        type="button"
                        onClick={() => setClampSliderVal(Math.round(point.ratio * 1000))}
                        className={`px-2 py-0.5 text-[10px] rounded border transition cursor-pointer ${
                          isSelected
                            ? 'bg-amber-500 text-black font-bold border-amber-400 shadow-sm'
                            : 'bg-[#21252b] hover:bg-[#2c313a] text-[#e6edf3] border-[#3e4451]'
                        }`}
                      >
                        {point.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="mb-2.5 px-2.5 py-1.5 rounded bg-[#21252b] border border-[#3e4451] text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-bold text-amber-300">
                  {fixType === "Консоль"
                    ? "📌 Жесткая консоль:"
                    : fixType.includes("Заделка")
                      ? "📌 Жесткая заделка:"
                      : "🕊️ Свободный резонатор:"}
                </span>
                <span className="text-[#abb2bf] text-[11px]">
                  {fixType === "Консоль"
                    ? "Стержень жестко закреплен на левом торце (x = 0 мм). Промежуточные нити подвеса не используются."
                    : fixType.includes("Заделка")
                      ? "Стержень зажат с обоих торцов (x = 0 и x = L). Нити подвеса не требуются."
                      : "Режим левитации без внешних механических нитей и опор (отсутствуют потери энергии на подвесе)."}
                </span>
              </div>
              <span className="text-[10px] text-blue-400 font-mono">
                {fixType === "Консоль" ? "Зажим: x=0" : fixType.includes("Заделка") ? "Зажим: x=0, x=L" : "Подвес: отсутствует"}
              </span>
            </div>
          )}

          <div className="relative h-[95px] w-full bg-[#21252b] rounded border border-[#3e4451] overflow-hidden mb-1.5">
            <canvas ref={rodCanvasRef} className="w-full h-full block" />
          </div>

          {/* Легенда дорожек узлов */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 px-1 mb-2 text-[10px] text-[#abb2bf] bg-[#21252b]/60 py-1 px-2 rounded border border-[#3e4451]/50">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1 font-medium text-[#61afef]">
                <span className="w-2 h-2 rounded-full bg-[#61afef] border border-white inline-block shadow-sm"></span>
                Верхний ряд: Продольная (П:{bestMatch?.n || '-'})
              </span>
              <span className="flex items-center gap-1 font-medium text-[#98c379]">
                <span className="w-2 h-2 rounded-full bg-[#98c379] border border-white inline-block shadow-sm"></span>
                Средний ряд: Сдвиг / Кручение (С:{bestMatch?.m || '-'})
              </span>
              <span className="flex items-center gap-1 font-medium text-[#e06c75]">
                <span className="w-2 h-2 rounded-full bg-[#e06c75] border border-white inline-block shadow-sm"></span>
                Нижний ряд: Изгибная (И:{bestMatch?.k || '-'})
              </span>
              {showConv && (
                <span className="flex items-center gap-1 font-medium text-purple-300">
                  <span className="w-2 h-2 rounded-full bg-purple-500 border border-white inline-block"></span>
                  Фиолетовый пунктир: Общие узлы
                </span>
              )}
            </div>
            <span className="text-[#7d8590] hidden sm:inline">
              {fixType === "Свободный" 
                ? `Желтые нити: Подвес ${(clampSliderVal / 10).toFixed(1)}% L` 
                : fixType.includes("без подвесов") 
                  ? `Резонатор без внешних опор` 
                  : fixType === "Консоль"
                    ? `Заделка x=0 (торец слева)`
                    : `Заделка x=0, x=L (оба торца)`}
            </span>
          </div>

          {clampAnalysis && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px]">
              <div className={`p-1.5 rounded border ${clampAnalysis.p.status === 'success' ? 'bg-green-500/10 border-green-500 text-green-300' : (clampAnalysis.p.status === 'danger' ? 'bg-red-500/10 border-red-500 text-red-300' : 'bg-[#21252b] border-[#3e4451]')}`}>
                <span className="text-blue-400 font-bold">П-Волна:</span><br />
                {clampAnalysis.p.text}
              </div>
              <div className={`p-1.5 rounded border ${clampAnalysis.s.status === 'success' ? 'bg-green-500/10 border-green-500 text-green-300' : (clampAnalysis.s.status === 'danger' ? 'bg-red-500/10 border-red-500 text-red-300' : 'bg-[#21252b] border-[#3e4451]')}`}>
                <span className="text-green-400 font-bold">С-Волна:</span><br />
                {clampAnalysis.s.text}
              </div>
              <div className={`p-1.5 rounded border ${clampAnalysis.i.status === 'success' ? 'bg-green-500/10 border-green-500 text-green-300' : (clampAnalysis.i.status === 'danger' ? 'bg-red-500/10 border-red-500 text-red-300' : 'bg-[#21252b] border-[#3e4451]')}`}>
                <span className="text-red-400 font-bold">И-Волна:</span><br />
                {clampAnalysis.i.text}
              </div>
            </div>
          )}
        </div>

        {/* Альтернативные точки резонанса */}
        <div className="mb-3">
          <div className="text-center font-bold text-xs bg-[#2e3440] text-[#d8dee9] py-1 px-2 rounded border border-[#3e4451] mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span>АЛЬТЕРНАТИВНЫЕ ТОЧКИ РЕЗОНАНСА (Соседние гармоники и частоты)</span>
              <button
                onClick={() => openWiki('modes-and-harmonics')}
                className="text-[10px] text-blue-400 hover:text-blue-300 underline inline-flex items-center gap-0.5"
                title="Что такое моды (П/С/И) и гармоники в резонаторе?"
              >
                <HelpCircle className="w-3 h-3" />
                <span>Что такое мода и гармоника?</span>
              </button>
            </div>
            <span className="text-[10px] text-amber-300 font-medium">
              👉 Кликните на любую строку (ГЛАВНЫЙ, Узел 1, Узел 2...), чтобы отобразить её узлы на схеме и в 3D
            </span>
          </div>
          <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-[#3e4451]">
            <table className="w-full text-xs text-center border-collapse bg-[#282c34] rounded border border-[#3e4451] min-w-[700px]">
              <thead>
                <tr className="bg-black/20 text-[#7d8590]">
                  <th className="p-1.5 border border-[#3e4451]">Узел</th>
                  <th className="p-1.5 border border-[#3e4451]">
                    <div className="flex items-center justify-center gap-1">
                      <span>Моды (П/С/И)</span>
                      <button
                        onClick={() => openWiki('modes-and-harmonics')}
                        className="text-blue-400 hover:text-blue-300 inline-block"
                        title="Подробнее о модах П (продольная n), С (сдвиг m), И (изгиб k)"
                      >
                        <HelpCircle className="w-3 h-3" />
                      </button>
                    </div>
                  </th>
                  <th className="p-1.5 border border-[#3e4451] text-amber-300">Частота f_рез (Гц)</th>
                  <th className="p-1.5 border border-[#3e4451] text-[#abb2bf]">Частоты (П / С / И)</th>
                  <th className="p-1.5 border border-[#3e4451]">Схождение</th>
                  <th className="p-1.5 border border-[#3e4451]">Узлы</th>
                  <th className="p-1.5 border border-[#3e4451]">
                    <div className="flex items-center justify-center">
                      <KExcTooltip onOpenWiki={openWiki}>
                        <span className="flex items-center justify-center gap-1 text-amber-300 hover:text-amber-200 font-semibold cursor-help">
                          <span>K_exc</span>
                          <HelpCircle className="w-3 h-3 text-amber-400" />
                        </span>
                      </KExcTooltip>
                    </div>
                  </th>
                  <th className="p-1.5 border border-[#3e4451]">L x D (мм)</th>
                  <th className="p-1.5 border border-[#3e4451]">Масса</th>
                  <th className="p-1.5 border border-[#3e4451]">Рейтинг</th>
                </tr>
              </thead>
              <tbody>
                {calculationResults.bestMatches.slice(0, 8).map((m, idx) => {
                  const isSelected = selectedMatchIdx === idx;
                  const matchFreq = typeof m.f_p === 'number' ? m.f_p : (typeof m.f_s === 'number' ? m.f_s : (typeof m.f_i === 'number' ? m.f_i : 0));
                  return (
                    <tr
                      key={idx}
                      onClick={() => handleSelectMatchRow(idx)}
                      title={`Кликните, чтобы выбрать ${idx === 0 ? 'ГЛАВНЫЙ резонанс' : `Узел ${idx}`} (П:${m.n}, С:${m.m}, И:${m.k}) и отобразить его на 2D-схеме и в 3D`}
                      className={`cursor-pointer transition ${
                        isSelected
                          ? 'bg-blue-600/30 font-bold text-white ring-1 ring-blue-400'
                          : (idx === 0 ? 'bg-green-600/15 text-green-300 hover:bg-green-600/25' : 'hover:bg-[#3e4451]/50 hover:text-white')
                      }`}
                    >
                      <td className="p-1.5 border border-[#3e4451]">
                        <div className="flex items-center justify-center gap-1">
                          <span className={isSelected ? 'text-cyan-300 font-bold' : ''}>
                            {idx === 0 ? 'ГЛАВНЫЙ' : `Узел ${idx}`}
                          </span>
                          {isSelected && (
                            <span className="text-[9px] px-1 py-0.2 rounded bg-cyan-500/30 text-cyan-200 border border-cyan-400/50">
                              ✓ ВЫБРАН
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-1.5 border border-[#3e4451] font-mono">
                        <span className="text-[#61afef] font-semibold">П:{m.n}</span>{' '}
                        <span className="text-[#98c379] font-semibold">С:{m.m}</span>{' '}
                        <span className="text-[#e06c75] font-semibold">И:{m.k}</span>
                      </td>
                      <td className="p-1.5 border border-[#3e4451] font-bold text-amber-300 font-mono">
                        {matchFreq > 0 ? `${Math.round(matchFreq).toLocaleString('ru-RU')} Гц` : '-'}
                      </td>
                      <td className="p-1.5 border border-[#3e4451] text-[11px] font-mono whitespace-nowrap text-left px-2">
                        <div className="flex items-center gap-1.5 justify-center">
                          <span className="text-[#61afef]" title="Продольная частота">П: {typeof m.f_p === 'number' ? Math.round(m.f_p) : '-'}</span>
                          <span className="text-[#98c379]" title="Сдвиговая частота">С: {typeof m.f_s === 'number' ? Math.round(m.f_s) : '-'}</span>
                          <span className="text-[#e06c75]" title="Изгибная частота">И: {typeof m.f_i === 'number' ? Math.round(m.f_i) : '-'}</span>
                        </div>
                      </td>
                      <td className="p-1.5 border border-[#3e4451]">{(100 - m.match).toFixed(2)}% Δ</td>
                      <td className={`p-1.5 border border-[#3e4451] ${m.node_score > 75 ? 'text-green-400' : 'text-red-400'}`}>
                        {Math.round(m.node_score)}% <span className="text-[10px] text-[#7d8590]">({(m.best_x * 100).toFixed(1)}%)</span>
                      </td>
                      <td className={`p-1.5 border border-[#3e4451] font-bold ${(m.coilKExc || 0) > 60 ? 'text-green-400' : ((m.coilKExc || 0) > 20 ? 'text-yellow-400' : 'text-red-400')}`}>
                        <KExcTooltip
                          kExc={m.coilKExc || 0}
                          fPos={m.coilFPos}
                          fWidth={m.coilFWidth}
                          harmonic={m.n}
                          onOpenWiki={openWiki}
                        >
                          <span className="cursor-help hover:underline decoration-dotted">
                            {m.coilKExc || 0}%
                          </span>
                        </KExcTooltip>
                      </td>
                      <td className="p-1.5 border border-[#3e4451] font-mono">{m.opt_L.toFixed(1)} x {m.opt_D.toFixed(1)}</td>
                      <td className="p-1.5 border border-[#3e4451]">{m.massGrams.toFixed(1)} г</td>
                      <td className="p-1.5 font-bold text-blue-400 border border-[#3e4451]">{m.joint_score.toFixed(1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Чекбоксы отображения на спектре */}
        <div className="flex flex-wrap items-center justify-center gap-3 text-xs mb-2">
          <label className="flex items-center gap-1 text-[#61afef] cursor-pointer">
            <input type="checkbox" checked={showP} onChange={(e) => setShowP(e.target.checked)} />
            <span>Продольная (П)</span>
          </label>
          <label className="flex items-center gap-1 text-[#98c379] cursor-pointer" title="Сдвиговая (крутильная / скручивание) волна С">
            <input type="checkbox" checked={showS} onChange={(e) => setShowS(e.target.checked)} />
            <span>Сдвиг / Кручение (С)</span>
          </label>
          <label className="flex items-center gap-1 text-[#e06c75] cursor-pointer">
            <input type="checkbox" checked={showI} onChange={(e) => setShowI(e.target.checked)} />
            <span>Изгибная (И)</span>
          </label>
          <label className="flex items-center gap-1 text-purple-400 pl-3 border-l border-[#3e4451] cursor-pointer">
            <input type="checkbox" checked={showConv} onChange={(e) => setShowConv(e.target.checked)} />
            <span>Точки схождения (Узлы)</span>
          </label>
          <button
            onClick={() => openWiki('modes-and-harmonics')}
            className="text-[10px] text-blue-400 hover:text-blue-300 underline inline-flex items-center gap-1 ml-2 pl-3 border-l border-[#3e4451]"
            title="Открыть статью 'Мода колебаний и Гармоника' в справочнике"
          >
            <HelpCircle className="w-3 h-3" />
            <span>Справка: мода & гармоника</span>
          </button>
        </div>

        {/* Спектральный график */}
        <div className="relative h-[230px] w-full bg-[#282c34] border border-[#3e4451] rounded-lg p-2 mb-2">
          <canvas ref={chartCanvasRef} />
        </div>

        {/* Инфопанель графика */}
        <div className="bg-[#21252b] border border-dashed border-[#3e4451] p-1.5 rounded flex flex-wrap items-center justify-between gap-2 text-xs text-[#abb2bf] mb-2 px-2.5">
          <div className="flex-1 text-left sm:text-center">{chartInfoText}</div>
          <button
            onClick={() => openWiki('modes-and-harmonics')}
            className="text-[10px] text-blue-400 hover:text-blue-300 underline shrink-0 inline-flex items-center gap-0.5"
            title="Узнать больше о модах и гармониках в Википедии"
          >
            <BookOpen className="w-3 h-3" />
            <span>Вики: Моды & Гармоники</span>
          </button>
        </div>

        {/* Управление масштабом и панорамированием */}
        <div className="bg-[#282c34] p-2.5 rounded-lg border border-[#3e4451] grid grid-cols-1 sm:grid-cols-3 gap-3 items-center text-xs">
          <label className="flex flex-col gap-1">
            <span>🔍 Ширина обзора (Зум):</span>
            <input
              type="range"
              min="5"
              max="100"
              value={zoomPercent}
              onChange={(e) => setZoomPercent(parseFloat(e.target.value))}
              className="h-1 bg-[#3e4451] rounded appearance-none cursor-pointer"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span>↔ Прокрутка по частоте (Сдвиг):</span>
            <input
              type="range"
              min="0"
              max="100"
              value={panPercent}
              onChange={(e) => setPanPercent(parseFloat(e.target.value))}
              className="h-1 bg-[#3e4451] rounded appearance-none cursor-pointer"
            />
          </label>

          <div className="flex justify-end">
            <button
              onClick={() => { setZoomPercent(100); setPanPercent(0); }}
              className="px-3 py-1 bg-[#21252b] hover:bg-[#3e4451] text-white rounded border border-[#3e4451] font-bold text-xs transition"
            >
              Сбросить зум
            </button>
          </div>
        </div>

        {/* Информационный блок доказательной базы и фундаментальных законов акустики */}
        <div className="bg-[#282c34] p-3 rounded-lg border border-emerald-500/40 mt-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start sm:items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-white flex items-center gap-2">
                <span>Доказательная база & Автоматическая верификация вычислений</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono">
                  100% Верифицировано
                </span>
              </div>
              <p className="text-[11px] text-[#abb2bf] mt-0.5">
                Все формулы калькулятора строго выведены из волнового уравнения Даламбера, теории балок Эйлера-Бернулли, интегралов Рэлея, функций Крылова и стандартов ГОСТ 8.010 / ГОСТ 25.101.
              </p>
            </div>
          </div>

          <button
            onClick={() => setShowProofsModal(true)}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-semibold text-xs transition shrink-0 flex items-center gap-1.5 shadow"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Открыть тесты и вывод формул</span>
          </button>
        </div>

        {/* Модальное окно подтверждения сброса настроек */}
        {showResetConfirm && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-[#1e2227] border border-red-500/50 rounded-xl p-5 max-w-sm w-full shadow-2xl">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 rounded-full bg-red-500/20 flex items-center justify-center text-red-400">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-sm">Сбросить все параметры?</h3>
                  <p className="text-[11px] text-[#7d8590]">Будут восстановлены заводские настройки</p>
                </div>
              </div>
              <p className="text-xs text-[#abb2bf] mb-4">
                Все текущие диапазоны (L, D), материал, положение катушки и масштабы вернутся к базовому состоянию (Сталь Ст3, 250-300 мм).
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => setShowResetConfirm(false)}
                  className="px-3 py-1.5 rounded text-xs bg-[#282c34] hover:bg-[#3e4451] text-[#e6edf3] border border-[#3e4451]"
                >
                  Отмена
                </button>
                <button
                  onClick={handleResetDefaults}
                  className="px-3 py-1.5 rounded text-xs bg-red-600 hover:bg-red-500 text-white font-semibold flex items-center gap-1.5 shadow"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Да, сбросить</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Модальное окно управления профилями и пресетами */}
        {showProfilesModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-[#1e2227] border border-amber-500/40 rounded-xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
              {/* Шапка модального окна */}
              <div className="flex items-center justify-between p-3.5 bg-[#282c34] border-b border-[#3e4451]">
                <div className="flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-amber-400" />
                  <h3 className="font-bold text-white text-sm">Профили и Резервное Копирование</h3>
                </div>
                <button
                  onClick={() => setShowProfilesModal(false)}
                  className="w-6 h-6 rounded flex items-center justify-center text-[#7d8590] hover:text-white hover:bg-[#3e4451]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Тело модального окна */}
              <div className="p-4 overflow-y-auto flex flex-col gap-4 text-xs">
                {/* Сохранение текущего профиля */}
                <div className="bg-[#21252b] p-3 rounded-lg border border-[#3e4451]">
                  <label className="font-semibold text-[#e6edf3] block mb-1.5">
                    Сохранить текущую настройку как профиль:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Например: Мой стержень Ст3 (280х18)"
                      value={newProfileName}
                      onChange={(e) => setNewProfileName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSaveCurrentProfile()}
                      className="flex-1 bg-[#171a1f] border border-[#3e4451] text-[#e6edf3] rounded px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                    />
                    <button
                      onClick={handleSaveCurrentProfile}
                      disabled={!newProfileName.trim()}
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-black font-bold rounded flex items-center gap-1 transition"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Сохранить</span>
                    </button>
                  </div>
                </div>

                {/* Сохраненные профили */}
                <div>
                  <h4 className="font-semibold text-[#abb2bf] mb-2 flex items-center justify-between">
                    <span>Сохраненные профили ({savedProfiles.length}):</span>
                  </h4>
                  {savedProfiles.length === 0 ? (
                    <div className="p-4 text-center text-[#7d8590] bg-[#21252b] rounded border border-[#3e4451]/60">
                      У вас пока нет сохраненных профилей. Текущая конфигурация автоматически сохраняется в браузере.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 max-h-44 overflow-y-auto pr-1">
                      {savedProfiles.map(prof => (
                        <div
                          key={prof.id}
                          className="flex items-center justify-between p-2.5 bg-[#21252b] rounded border border-[#3e4451] hover:border-[#5c6370] transition"
                        >
                          <div>
                            <div className="font-semibold text-white text-xs">{prof.name}</div>
                            <div className="text-[10px] text-[#7d8590] flex items-center gap-1 mt-0.5">
                              <Clock className="w-3 h-3" />
                              <span>{prof.date}</span>
                              <span>• L: {prof.settings.inputL} мм</span>
                              <span>• D: {prof.settings.inputD} мм</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                applySettings(prof.settings);
                                setShowProfilesModal(false);
                              }}
                              className="px-2.5 py-1 bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 border border-blue-500/50 rounded font-medium text-[11px] transition"
                            >
                              Загрузить
                            </button>
                            <button
                              onClick={() => handleDeleteProfile(prof.id)}
                              className="p-1 text-[#7d8590] hover:text-red-400 hover:bg-red-500/10 rounded transition"
                              title="Удалить профиль"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Готовые лабораторные шаблоны */}
                <div>
                  <h4 className="font-semibold text-[#abb2bf] mb-2">Лабораторные готовые пресеты:</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      onClick={() => {
                        applySettings({
                          selectedMaterialId: 'steel_st3',
                          inputL: '250-300',
                          inputD: '15-20',
                          vProd: 5150,
                          vSdivgRatio: 0.552,
                          density: 7850,
                          waveType: '3',
                          fixMode: 'free',
                          targetMode: 'Auto',
                          fixType: 'Свободный',
                          coilPreset: 'center',
                          coilW: 20
                        });
                        setShowProfilesModal(false);
                      }}
                      className="p-2 bg-[#21252b] hover:bg-[#282c34] text-left border border-[#3e4451] rounded transition flex flex-col"
                    >
                      <span className="font-semibold text-blue-300">Базовый стержень Ст3</span>
                      <span className="text-[10px] text-[#7d8590]">L = 250–300 мм, D = 15–20 мм, 3 волны</span>
                    </button>

                    <button
                      onClick={() => {
                        applySettings({
                          selectedMaterialId: 'ferrite_rod',
                          inputL: '140-180',
                          inputD: '8-12',
                          vProd: 5760,
                          vSdivgRatio: 0.582,
                          density: 4850,
                          waveType: '3',
                          fixMode: 'free',
                          targetMode: 'Auto',
                          fixType: 'Свободный',
                          coilPreset: 'left',
                          coilW: 15
                        });
                        setShowProfilesModal(false);
                      }}
                      className="p-2 bg-[#21252b] hover:bg-[#282c34] text-left border border-[#3e4451] rounded transition flex flex-col"
                    >
                      <span className="font-semibold text-amber-300">Магнитостриктор Феррит 600НН</span>
                      <span className="text-[10px] text-[#7d8590]">L = 140–180 мм, D = 8–12 мм, торец</span>
                    </button>

                    <button
                      onClick={() => {
                        applySettings({
                          selectedMaterialId: 'titanium_vt6',
                          inputL: '180-220',
                          inputD: '12-16',
                          vProd: 4980,
                          vSdivgRatio: 0.584,
                          density: 4430,
                          waveType: '3',
                          fixMode: 'free',
                          targetMode: 'Auto',
                          fixType: 'Свободный',
                          coilPreset: 'center',
                          coilW: 18
                        });
                        setShowProfilesModal(false);
                      }}
                      className="p-2 bg-[#21252b] hover:bg-[#282c34] text-left border border-[#3e4451] rounded transition flex flex-col"
                    >
                      <span className="font-semibold text-purple-300">Титан ВТ6 (Высокая добротность Q)</span>
                      <span className="text-[10px] text-[#7d8590]">L = 180–220 мм, D = 12–16 мм</span>
                    </button>

                    <button
                      onClick={() => {
                        applySettings({
                          selectedMaterialId: 'duralumin_d16t',
                          inputL: '200-260',
                          inputD: '10-15',
                          vProd: 5080,
                          vSdivgRatio: 0.612,
                          density: 2780,
                          waveType: '3',
                          fixMode: 'free',
                          targetMode: 'Auto',
                          fixType: 'Свободный',
                          coilPreset: 'center',
                          coilW: 20
                        });
                        setShowProfilesModal(false);
                      }}
                      className="p-2 bg-[#21252b] hover:bg-[#282c34] text-left border border-[#3e4451] rounded transition flex flex-col"
                    >
                      <span className="font-semibold text-emerald-300">Дюралюминий Д16Т</span>
                      <span className="text-[10px] text-[#7d8590]">L = 200–260 мм, D = 10–15 мм</span>
                    </button>
                  </div>
                </div>

                {/* Экспорт и импорт файла */}
                <div className="pt-2 border-t border-[#3e4451] flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-[#7d8590]">Файловое резервирование:</div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleExportJSON}
                      className="px-2.5 py-1 bg-[#282c34] hover:bg-[#3e4451] text-[#e6edf3] border border-[#3e4451] rounded flex items-center gap-1 text-xs"
                    >
                      <Download className="w-3.5 h-3.5 text-blue-400" />
                      <span>Экспорт JSON</span>
                    </button>
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 bg-[#282c34] hover:bg-[#3e4451] text-[#e6edf3] border border-[#3e4451] rounded flex items-center gap-1 text-xs"
                    >
                      <Upload className="w-3.5 h-3.5 text-green-400" />
                      <span>Импорт JSON</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Модальное окно доказательной базы и автоматической верификации */}
        <ProofsAndTestsModal
          isOpen={showProofsModal}
          onClose={() => setShowProofsModal(false)}
          vProd={vProd}
          vSdivgRatio={vSdivgRatio}
        />

        {/* Модальное окно мини-википедии и базы знаний физики */}
        <KnowledgeWikiModal
          isOpen={showWikiModal}
          onClose={() => setShowWikiModal(false)}
          initialArticleId={wikiInitialArticle}
        />

        {/* Модальное окно предпросмотра экспорта (PDF и Excel/CSV) */}
        <ExportPreviewModal
          isOpen={showExportModal}
          onClose={() => setShowExportModal(false)}
          initialTab={exportModalTab}
          bestMatch={bestMatch}
          allMatches={calculationResults.bestMatches}
          material={currentMaterial}
          fixType={fixType}
          waveType={waveType}
          geometryShape={geometryShape}
          onDownloadPDF={handleExportPDF}
          onDownloadCSV={() => calculationResults.bestMatches.length > 0 && exportToCSV(calculationResults.bestMatches, currentMaterial, fixType, geometryShape)}
          isExportingPDF={isExportingPDF}
        />

      </div>
    </div>
  );
}
