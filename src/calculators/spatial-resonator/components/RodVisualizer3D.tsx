import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ResonanceResult, GeometryShape } from '../types';
import { getDisplacementAt } from '../utils/physics';
import {
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  SkipBack,
  SkipForward,
  Film,
  Compass,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Zap,
  Cpu,
  Layers,
  Activity,
  ChevronDown,
  ChevronUp,
  CircleDot
} from 'lucide-react';

interface RodVisualizer3DProps {
  best: ResonanceResult | null;
  fixType: string;
  waveType: string;
  theme: 'dark' | 'light';
  geometryShape?: GeometryShape;
  materialColor?: string;
  coilX0?: number; // mm
  coilW?: number; // mm
  showCoil?: boolean;
  targetMode?: string;
  onTargetModeChange?: (mode: string) => void;
}

export type QualityMode = 'auto' | 'high' | 'balanced' | 'eco' | 'paused';

export const RodVisualizer3D: React.FC<RodVisualizer3DProps> = ({
  best,
  fixType,
  waveType,
  theme,
  geometryShape = 'rod',
  materialColor = '#5090ea',
  coilX0,
  coilW = 20,
  showCoil = true,
  targetMode = 'Auto',
  onTargetModeChange
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const isSphere = geometryShape === 'sphere' || best?.geometryShape === 'sphere';
  // Сворачивание / разворачивание блока 3D-симуляции (по умолчанию сохраняется в localStorage)
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('rod_3d_collapsed');
      return saved === null ? false : saved === 'true';
    } catch {
      return false;
    }
  });

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('rod_3d_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  const [isPlaying, setIsPlaying] = useState(false);
  const [amplitude, setAmplitude] = useState(1.2);
  const [speed, setSpeed] = useState(1.0);
  const [showPWave, setShowPWave] = useState<boolean>(true);
  const [showSWave, setShowSWave] = useState<boolean>(true);
  const [showIWave, setShowIWave] = useState<boolean>(true);
  const [showStressMap, setShowStressMap] = useState(true);
  const [showMeshWireframe, setShowMeshWireframe] = useState(false);
  
  // Покадровый просмотр и фаза (по умолчанию 90° — пик деформации стоячей волны на паузе)
  const [phaseDeg, setPhaseDeg] = useState<number>(90);
  const [frameStepDeg, setFrameStepDeg] = useState<number>(15);

  // Интеллектуальный контроль ресурсов и производительности (FPS & Adaptive LOD)
  const [qualityMode, setQualityMode] = useState<QualityMode>('auto');
  const [activeTier, setActiveTier] = useState<'high' | 'balanced' | 'eco' | 'paused'>('high');
  const [currentFps, setCurrentFps] = useState<number>(60);
  const [isAutoDegraded, setIsAutoDegraded] = useState<boolean>(false);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const originalPositionsRef = useRef<Float32Array | null>(null);
  const nodeMarkersRef = useRef<THREE.Group | null>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const timeRef = useRef<number>(Math.PI / 2);
  const isInteractingRef = useRef<boolean>(false);

  // FPS замер
  const fpsHistoryRef = useRef<number[]>([]);
  const lastFpsCheckTimeRef = useRef<number>(performance.now());
  const lastRenderTimeRef = useRef<number>(performance.now());
  const frameCountRef = useRef<number>(0);

  // Ракурс камеры
  const [activeCameraView, setActiveCameraView] = useState<'side' | 'iso' | 'top' | 'frontLeft' | 'frontRight' | 'angle34' | 'custom'>('side');
  const [autoRotate, setAutoRotate] = useState<boolean>(false);

  const [webglError, setWebglError] = useState<boolean>(false);

  // Текущий действующий профиль качества
  const effectiveTier = qualityMode === 'auto' ? activeTier : qualityMode;

  // Переключение ракурса камеры
  const setCameraView = (view: 'side' | 'iso' | 'top' | 'frontLeft' | 'frontRight' | 'angle34') => {
    if (!cameraRef.current || !controlsRef.current) return;
    const camera = cameraRef.current;
    const controls = controlsRef.current;

    setActiveCameraView(view);
    controls.target.set(0, 0, 0);

    switch (view) {
      case 'side':
        camera.position.set(0, 0.2, 5.2);
        break;
      case 'iso':
        camera.position.set(3.4, 2.4, 4.0);
        break;
      case 'top':
        camera.position.set(0, 5.6, 0.001);
        break;
      case 'frontLeft':
        camera.position.set(-5.4, 0.4, 0.001);
        break;
      case 'frontRight':
        camera.position.set(5.4, 0.4, 0.001);
        break;
      case 'angle34':
        camera.position.set(-3.2, 2.0, 3.8);
        break;
    }

    camera.lookAt(0, 0, 0);
    controls.update();
    if (rendererRef.current && sceneRef.current) {
      rendererRef.current.render(sceneRef.current, camera);
    }
  };

  // Синхронизация состояния волн при изменении глобального режима waveType
  useEffect(() => {
    if (waveType === '3') {
      setShowPWave(true);
      setShowSWave(true);
      setShowIWave(true);
    } else if (waveType === '2_ps') {
      setShowPWave(true);
      setShowSWave(true);
      setShowIWave(false);
    } else if (waveType === '2_pi') {
      setShowPWave(true);
      setShowSWave(false);
      setShowIWave(true);
    } else if (waveType === '2_si') {
      setShowPWave(false);
      setShowSWave(true);
      setShowIWave(true);
    } else if (waveType === '1_p') {
      setShowPWave(true);
      setShowSWave(false);
      setShowIWave(false);
    } else if (waveType === '1_s') {
      setShowPWave(false);
      setShowSWave(true);
      setShowIWave(false);
    } else if (waveType === '1_i') {
      setShowPWave(false);
      setShowSWave(false);
      setShowIWave(true);
    }
  }, [waveType]);

  // Зум ближе / дальше
  const handleZoom = (factor: number) => {
    if (!cameraRef.current || !controlsRef.current) return;
    const camera = cameraRef.current;
    const controls = controlsRef.current;

    camera.position.multiplyScalar(factor);
    controls.update();
    if (rendererRef.current && sceneRef.current) {
      rendererRef.current.render(sceneRef.current, camera);
    }
  };

  // Оптимизированная функция применения деформации стоячих волн
  const applyDeformationAtTime = useCallback((t: number) => {
    if (!meshRef.current || !originalPositionsRef.current || !best) return;
    const mesh = meshRef.current;
    const geom = mesh.geometry;
    const posAttr = geom.attributes.position;
    const colorAttr = geom.attributes.color;
    const origPos = originalPositionsRef.current;
    const count = posAttr.count;

    const modeN = typeof best.n === 'number' ? best.n : 1;
    const modeM = typeof best.m === 'number' ? best.m : 1;
    const modeK = typeof best.k === 'number' ? best.k : 1;

    const isP = showPWave;
    const isS = showSWave;
    const isI = showIWave;
    const scaleFactor = 0.28 * amplitude;
    const hasStress = showStressMap && !!colorAttr;

    const sinT = Math.sin(t);
    const sinTS = isS ? Math.sin(t + Math.PI / 4) : 0;

    if (isSphere) {
      // ==========================================
      // Сферические стоячие колебания (Теория Лэмба)
      // ==========================================
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const ox = origPos[i3];
        const oy = origPos[i3 + 1];
        const oz = origPos[i3 + 2];

        const r0 = Math.sqrt(ox * ox + oy * oy + oz * oz);
        if (r0 < 0.001) continue;

        const cosTheta = Math.max(-1, Math.min(1, oy / r0));
        const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
        const phi = Math.atan2(oz, ox);

        let dispP = 0; // Радиальное дыхание S_{0,n}
        let dispS = 0; // Квадрупольное сплющивание/вытягивание S_{2,m}
        let dispI = 0; // Тороидальное сдвиговое скручивание T_{2,k}

        if (isP) {
          // Радиальная дыхательная пульсация (равномерное расширение/сжатие)
          dispP = sinT * scaleFactor * 0.45;
        }

        if (isS) {
          // Квадрупольный сфероид: полином Лежандра P_2(cos theta) = 0.5 * (3*cos^2 theta - 1)
          const p2 = 0.5 * (3 * cosTheta * cosTheta - 1);
          dispS = p2 * Math.sin(t * (modeM % 2 === 0 ? 2 : 1)) * scaleFactor * 0.65;
        }

        if (isI) {
          // Тороидальное скручивание по азимуту в противофазе между северным и южным полушариями
          dispI = cosTheta * Math.sin(t * (modeK % 2 === 0 ? 2 : 1)) * scaleFactor * 0.75;
        }

        const rEff = Math.max(0.2, r0 + dispP + dispS);
        const phiEff = phi + dispI;

        const finalX = rEff * sinTheta * Math.cos(phiEff);
        const finalY = rEff * cosTheta;
        const finalZ = rEff * sinTheta * Math.sin(phiEff);

        posAttr.setXYZ(i, finalX, finalY, finalZ);

        // Карта напряжений сферы
        if (hasStress) {
          const strain = Math.abs(dispP * 2.0) + Math.abs(dispS * 2.5) + Math.abs(dispI * 1.8);
          const intensity = Math.min(1.0, strain * amplitude * 1.6);
          const r = 0.15 + intensity * 0.85;
          const g = 0.45 + (1 - intensity) * 0.35 - intensity * 0.35;
          const b = 0.95 - intensity * 0.75;
          colorAttr.setXYZ(i, r, g, b);
        }
      }
    } else {
      // ==========================================
      // Цилиндрический стержень
      // ==========================================
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const ox = origPos[i3];
        const oy = origPos[i3 + 1];
        const oz = origPos[i3 + 2];

        // Нормализованная координата вдоль стержня [0..1]
        const normX = (ox + 2.0) * 0.25;

        let finalX = ox;
        let finalY = oy;
        let finalZ = oz;
        let dispP = 0;
        let dispS = 0;
        let dispI = 0;

        if (isP) {
          dispP = getDisplacementAt('P', fixType, modeN, normX) * sinT;
          finalX += dispP * scaleFactor * 0.4;
        }

        if (isI) {
          dispI = getDisplacementAt('I', fixType, modeK, normX) * sinT;
          finalY += dispI * scaleFactor;
        }

        if (isS) {
          dispS = getDisplacementAt('S', fixType, modeM, normX) * sinTS;
          const angle = dispS * scaleFactor * 0.9;
          const cosA = Math.cos(angle);
          const sinA = Math.sin(angle);
          const rotY = finalY * cosA - finalZ * sinA;
          const rotZ = finalY * sinA + finalZ * cosA;
          finalY = rotY;
          finalZ = rotZ;
        }

        posAttr.setXYZ(i, finalX, finalY, finalZ);

        // Карта напряжений / деформации (Stress Map)
        if (hasStress) {
          const totalStrain = Math.abs(dispI * 0.6) + Math.abs(dispP * 0.3) + Math.abs(dispS * 0.2);
          const intensity = Math.min(1.0, totalStrain * amplitude);
          const r = 0.2 + intensity * 0.8;
          const g = 0.5 + (1 - intensity) * 0.3 - intensity * 0.3;
          const b = 0.9 - intensity * 0.7;
          colorAttr.setXYZ(i, r, g, b);
        }
      }
    }

    posAttr.needsUpdate = true;
    if (hasStress) colorAttr.needsUpdate = true;

    if (rendererRef.current && sceneRef.current && cameraRef.current) {
      rendererRef.current.render(sceneRef.current, cameraRef.current);
    }
  }, [amplitude, showPWave, showSWave, showIWave, showStressMap, best, fixType, isSphere]);

  // Переключение индивидуального типа волны (мультивыбор)
  const toggleWaveType = (type: 'P' | 'S' | 'I') => {
    let newP = showPWave;
    let newS = showSWave;
    let newI = showIWave;

    if (type === 'P') newP = !newP;
    if (type === 'S') newS = !newS;
    if (type === 'I') newI = !newI;

    // Не даем отключить все сразу (хотя бы одна должна быть активна)
    if (!newP && !newS && !newI) {
      if (type === 'P') newP = true;
      if (type === 'S') newS = true;
      if (type === 'I') newI = true;
    }

    setShowPWave(newP);
    setShowSWave(newS);
    setShowIWave(newI);
  };

  // Быстрый выбор комбинации (2 волны, все или 1)
  const setWaveCombo = (combo: 'all' | 'PS' | 'PI' | 'SI' | 'P' | 'S' | 'I') => {
    if (combo === 'all') {
      setShowPWave(true);
      setShowSWave(true);
      setShowIWave(true);
    } else if (combo === 'PS') {
      setShowPWave(true);
      setShowSWave(true);
      setShowIWave(false);
    } else if (combo === 'PI') {
      setShowPWave(true);
      setShowSWave(false);
      setShowIWave(true);
    } else if (combo === 'SI') {
      setShowPWave(false);
      setShowSWave(true);
      setShowIWave(true);
    } else if (combo === 'P') {
      setShowPWave(true);
      setShowSWave(false);
      setShowIWave(false);
    } else if (combo === 'S') {
      setShowPWave(false);
      setShowSWave(true);
      setShowIWave(false);
    } else if (combo === 'I') {
      setShowPWave(false);
      setShowSWave(false);
      setShowIWave(true);
    }
  };

  // Определение текущего комбо для селектора
  const currentComboKey = (() => {
    if (showPWave && showSWave && showIWave) return 'all';
    if (showPWave && showSWave && !showIWave) return 'PS';
    if (showPWave && !showSWave && showIWave) return 'PI';
    if (!showPWave && showSWave && showIWave) return 'SI';
    if (showPWave && !showSWave && !showIWave) return 'P';
    if (!showPWave && showSWave && !showIWave) return 'S';
    if (!showPWave && !showSWave && showIWave) return 'I';
    return 'custom';
  })();

  // Покадровый шаг назад
  const handleStepBack = () => {
    setIsPlaying(false);
    const radStep = (frameStepDeg * Math.PI) / 180;
    timeRef.current = Math.max(0, timeRef.current - radStep);
    const newDeg = Math.round(((timeRef.current % (2 * Math.PI)) / (2 * Math.PI)) * 360);
    setPhaseDeg(newDeg >= 0 ? newDeg : newDeg + 360);
    applyDeformationAtTime(timeRef.current);
  };

  // Покадровый шаг вперед
  const handleStepForward = () => {
    setIsPlaying(false);
    const radStep = (frameStepDeg * Math.PI) / 180;
    timeRef.current += radStep;
    const newDeg = Math.round(((timeRef.current % (2 * Math.PI)) / (2 * Math.PI)) * 360);
    setPhaseDeg(newDeg >= 0 ? newDeg : newDeg + 360);
    applyDeformationAtTime(timeRef.current);
  };

  // Переход к конкретной фазе
  const handleSetPhase = (deg: number) => {
    setIsPlaying(false);
    const normalizedDeg = ((deg % 360) + 360) % 360;
    setPhaseDeg(normalizedDeg);
    const rad = (normalizedDeg / 360) * 2 * Math.PI;
    timeRef.current = rad;
    applyDeformationAtTime(rad);
  };

  // Сброс фазы
  const handleResetPhase = () => {
    timeRef.current = 0;
    setPhaseDeg(0);
    applyDeformationAtTime(0);
  };

  // Инициализация Three.js
  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const width = container.clientWidth || 600;
    const height = container.clientHeight || 280;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: effectiveTier === 'high',
        alpha: true,
        powerPreference: 'high-performance'
      });
    } catch (err) {
      console.warn('WebGL initialization failed:', err);
      setWebglError(true);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme === 'dark' ? 0x171a1f : 0xf8f9fa);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 0.2, 5.2);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    renderer.setSize(width, height);
    const maxPR = effectiveTier === 'high' ? 1.5 : (effectiveTier === 'balanced' ? 1.0 : 0.85);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPR));
    renderer.shadowMap.enabled = effectiveTier === 'high';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.0;
    controls.maxDistance = 18.0;
    controls.target.set(0, 0, 0);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.8;
    controls.addEventListener('start', () => {
      isInteractingRef.current = true;
      setActiveCameraView('custom');
    });
    controls.addEventListener('end', () => {
      isInteractingRef.current = false;
    });
    controlsRef.current = controls;

    // Освещение
    const ambientLight = new THREE.AmbientLight(0xffffff, theme === 'dark' ? 0.8 : 1.2);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0xffffff, 1.4);
    dirLight1.position.set(5, 8, 5);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0x4c8edf, 0.8);
    dirLight2.position.set(-5, -4, -3);
    scene.add(dirLight2);

    // Сетка подложки
    const grid = new THREE.GridHelper(8, 16, theme === 'dark' ? 0x3e4451 : 0xced4da, theme === 'dark' ? 0x21252b : 0xe9ecef);
    grid.position.y = -1.2;
    scene.add(grid);

    // Группа для маркеров узлов/подвесов
    const nodeGroup = new THREE.Group();
    scene.add(nodeGroup);
    nodeMarkersRef.current = nodeGroup;

    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
      controls.dispose();
      renderer.dispose();
    };
  }, [theme, effectiveTier]);

  // Синхронизация авто-вращения OrbitControls
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Перестроение геометрии стержня при смене параметров или качества (LOD)
  useEffect(() => {
    if (!sceneRef.current || !best) return;
    const scene = sceneRef.current;

    if (meshRef.current) {
      scene.remove(meshRef.current);
      meshRef.current.geometry.dispose();
      (meshRef.current.material as THREE.Material).dispose();
      meshRef.current = null;
    }

    if (effectiveTier === 'paused') {
      return;
    }

    let geometry: THREE.BufferGeometry;
    let radius = 0.25;
    const rodLength = 4.0;
    const sphereRadius = 1.35;

    // Адаптивное число полигонов (Level of Detail)
    let radialSegments = 20;
    let heightSegments = 48;

    if (effectiveTier === 'balanced') {
      radialSegments = 14;
      heightSegments = 30;
    } else if (effectiveTier === 'eco') {
      radialSegments = 10;
      heightSegments = 18;
    }

    if (isSphere) {
      // Сферическая геометрия для упругого шара
      const widthSegs = effectiveTier === 'eco' ? 24 : (effectiveTier === 'balanced' ? 36 : 48);
      const heightSegs = effectiveTier === 'eco' ? 20 : (effectiveTier === 'balanced' ? 28 : 36);
      geometry = new THREE.SphereGeometry(sphereRadius, widthSegs, heightSegs);
      geometry.computeVertexNormals();
    } else {
      // Нормализованные пропорции для цилиндрического стержня
      radius = Math.max(0.12, Math.min(0.45, (best.opt_D / best.opt_L) * rodLength * 1.8));
      const cylGeo = new THREE.CylinderGeometry(radius, radius, rodLength, radialSegments, heightSegments, true);
      cylGeo.rotateZ(Math.PI / 2);
      cylGeo.computeVertexNormals();
      geometry = cylGeo;
    }

    const colors = new Float32Array(geometry.attributes.position.count * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(materialColor),
      metalness: 0.85,
      roughness: 0.25,
      wireframe: showMeshWireframe,
      vertexColors: showStressMap
    });

    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    meshRef.current = mesh;

    // Сохраняем исходные координаты вершин
    const pos = geometry.attributes.position.array;
    originalPositionsRef.current = new Float32Array(pos.length);
    originalPositionsRef.current.set(pos);

    // Отрисовка опор / нитей подвеса в 3D
    if (nodeMarkersRef.current) {
      const ng = nodeMarkersRef.current;
      while (ng.children.length > 0) {
        ng.remove(ng.children[0]);
      }

      if (isSphere) {
        // Узловые кольца подвеса сферы при углах тета = 54.7° и 125.3° (P_2(cos theta) = 0)
        // y = R * cos(54.7°) = R / sqrt(3) approx 0.78
        // r_ring = R * sin(54.7°) = R * sqrt(2/3) approx 1.10
        const ringY1 = sphereRadius / Math.sqrt(3);
        const ringY2 = -sphereRadius / Math.sqrt(3);
        const ringRadius = sphereRadius * Math.sqrt(2 / 3);
        const torusSegs = effectiveTier === 'eco' ? 8 : 16;

        [ringY1, ringY2].forEach(yPos => {
          const ringGeo = new THREE.TorusGeometry(ringRadius * 1.02, 0.022, torusSegs, torusSegs * 3);
          ringGeo.rotateX(Math.PI / 2);
          const ringMat = new THREE.MeshBasicMaterial({ color: 0xe5c07b, transparent: true, opacity: 0.85 });
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.position.set(0, yPos, 0);
          ng.add(ring);

          // Нити подвеса вверх
          if (yPos > 0) {
            const lineGeo = new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(0, 2.2, 0),
              new THREE.Vector3(0, yPos + 0.02, 0)
            ]);
            const lineMat = new THREE.LineBasicMaterial({ color: 0xe5c07b, linewidth: 2 });
            const line = new THREE.Line(lineGeo, lineMat);
            ng.add(line);
          }
        });
      } else {
        const isFreeWithStrings = fixType === "Свободный";
        const isConsole = fixType.includes("Консоль");

        if (isFreeWithStrings) {
          const xPos1 = -rodLength / 2 + best.best_x * rodLength;
          const xPos2 = rodLength / 2 - best.best_x * rodLength;

          [xPos1, xPos2].forEach(x => {
            const lineGeo = new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(x, 1.8, 0),
              new THREE.Vector3(x, radius, 0)
            ]);
            const lineMat = new THREE.LineBasicMaterial({ color: 0xe5c07b, linewidth: 2 });
            const line = new THREE.Line(lineGeo, lineMat);
            ng.add(line);

            // Кольцо / точка подвеса
            const torusSegs = effectiveTier === 'eco' ? 8 : 16;
            const ringGeo = new THREE.TorusGeometry(radius * 1.15, 0.02, torusSegs, torusSegs * 2);
            ringGeo.rotateY(Math.PI / 2);
            const ringMat = new THREE.MeshBasicMaterial({ color: 0xe5c07b });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.position.set(x, 0, 0);
            ng.add(ring);
          });
        } else if (isConsole) {
          const clampGeo = new THREE.BoxGeometry(0.3, radius * 3, radius * 3);
          const clampMat = new THREE.MeshStandardMaterial({ color: 0x8c2828, metalness: 0.5, roughness: 0.5 });
          const clamp = new THREE.Mesh(clampGeo, clampMat);
          clamp.position.set(-rodLength / 2, 0, 0);
          ng.add(clamp);
        }
      }

      // Отрисовка раскачивающей катушки индуктивности в 3D (для стержня)
      if (!isSphere && showCoil && best && coilX0 !== undefined && best.opt_L > 0) {
        const actualL = best.opt_L;
        const normCoilX = Math.max(0, Math.min(1, coilX0 / actualL));
        const normCoilW = Math.min(0.95, (coilW / actualL));
        
        const coil3DLength = normCoilW * rodLength;
        const coil3DX = -rodLength / 2 + normCoilX * rodLength;
        const coilRadius = radius * 1.35;
        const coilSegs = effectiveTier === 'eco' ? 12 : 24;

        // Внешний цилиндр обмотки
        const coilGeo = new THREE.CylinderGeometry(coilRadius, coilRadius, Math.max(0.12, coil3DLength), coilSegs, 1, true);
        coilGeo.rotateZ(Math.PI / 2);
        const coilMat = new THREE.MeshStandardMaterial({
          color: 0xdf843a,
          metalness: 0.85,
          roughness: 0.25,
          side: THREE.DoubleSide
        });
        const coilMesh = new THREE.Mesh(coilGeo, coilMat);
        coilMesh.position.set(coil3DX, 0, 0);
        ng.add(coilMesh);

        // Полупрозрачная аура электромагнитного поля
        const auraGeo = new THREE.CylinderGeometry(coilRadius * 1.3, coilRadius * 1.3, Math.max(0.18, coil3DLength * 1.15), coilSegs);
        auraGeo.rotateZ(Math.PI / 2);
        const auraMat = new THREE.MeshBasicMaterial({
          color: 0xfaad14,
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide
        });
        const auraMesh = new THREE.Mesh(auraGeo, auraMat);
        auraMesh.position.set(coil3DX, 0, 0);
        ng.add(auraMesh);

        // Торцевые фланцы
        [-coil3DLength / 2, coil3DLength / 2].forEach(fx => {
          const flangeGeo = new THREE.TorusGeometry(coilRadius * 1.05, 0.025, 8, coilSegs);
          flangeGeo.rotateY(Math.PI / 2);
          const flangeMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, metalness: 0.4 });
          const flange = new THREE.Mesh(flangeGeo, flangeMat);
          flange.position.set(coil3DX + fx, 0, 0);
          ng.add(flange);
        });
      }
    }

    // Первичный рендер кадра
    applyDeformationAtTime(timeRef.current);
  }, [best, fixType, waveType, materialColor, showMeshWireframe, showStressMap, showCoil, coilX0, coilW, effectiveTier, applyDeformationAtTime]);

  // При разворачивании панели актуализируем размеры canvas и рендерим кадр
  useEffect(() => {
    if (!isCollapsed) {
      const timer = setTimeout(() => {
        if (containerRef.current && rendererRef.current && cameraRef.current) {
          const w = containerRef.current.clientWidth;
          const h = containerRef.current.clientHeight;
          if (w > 0 && h > 0) {
            cameraRef.current.aspect = w / h;
            cameraRef.current.updateProjectionMatrix();
            rendererRef.current.setSize(w, h);
            applyDeformationAtTime(timeRef.current);
          }
        }
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [isCollapsed, applyDeformationAtTime]);

  // Анимационный цикл деформации стоячих волн с FPS-троттлингом и авто-подстройкой
  useEffect(() => {
    if (isCollapsed) {
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = null;
      }
      return;
    }

    let lastUiUpdate = 0;
    let targetInterval = 1000 / 60; // 60 FPS по умолчанию

    if (effectiveTier === 'balanced') {
      targetInterval = 1000 / 45; // 45 FPS
    } else if (effectiveTier === 'eco') {
      targetInterval = 1000 / 30; // 30 FPS
    }

    const animate = (timestamp: number) => {
      const elapsed = timestamp - lastRenderTimeRef.current;

      if (effectiveTier === 'paused') {
        animFrameIdRef.current = requestAnimationFrame(animate);
        return;
      }

      if (elapsed >= targetInterval) {
        lastRenderTimeRef.current = timestamp - (elapsed % targetInterval);
        frameCountRef.current++;

        if (controlsRef.current) {
          controlsRef.current.update();
        }

        if (isPlaying) {
          timeRef.current += 0.045 * speed;
          
          const now = performance.now();
          if (now - lastUiUpdate > 120) {
            lastUiUpdate = now;
            const curDeg = Math.round(((timeRef.current % (2 * Math.PI)) / (2 * Math.PI)) * 360);
            const normDeg = ((curDeg % 360) + 360) % 360;
            setPhaseDeg(normDeg);
          }
        }

        if (isPlaying || isInteractingRef.current || autoRotate) {
          applyDeformationAtTime(timeRef.current);
        }

        // Замер и мониторинг FPS каждые 1000 мс
        const now = performance.now();
        const timeDiff = now - lastFpsCheckTimeRef.current;
        if (timeDiff >= 1000) {
          const calculatedFps = Math.round((frameCountRef.current * 1000) / timeDiff);
          setCurrentFps(calculatedFps);
          fpsHistoryRef.current.push(calculatedFps);
          if (fpsHistoryRef.current.length > 5) fpsHistoryRef.current.shift();

          // Автоматическая адаптация ресурсов
          if (qualityMode === 'auto') {
            const avgFps = fpsHistoryRef.current.reduce((a, b) => a + b, 0) / fpsHistoryRef.current.length;
            
            if (avgFps < 26 && activeTier === 'high') {
              setActiveTier('balanced');
              setIsAutoDegraded(true);
            } else if (avgFps < 22 && activeTier === 'balanced') {
              setActiveTier('eco');
              setIsAutoDegraded(true);
            } else if (avgFps > 52 && activeTier === 'eco') {
              setActiveTier('balanced');
            }
          }

          frameCountRef.current = 0;
          lastFpsCheckTimeRef.current = now;
        }
      }

      animFrameIdRef.current = requestAnimationFrame(animate);
    };

    animFrameIdRef.current = requestAnimationFrame(animate);

    return () => {
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
    };
  }, [isPlaying, speed, applyDeformationAtTime, effectiveTier, autoRotate, qualityMode, activeTier]);

  // Физическое описание текущей фазы колебания
  const getPhaseDescription = (deg: number) => {
    const d = ((deg % 360) + 360) % 360;
    if (d <= 12 || d >= 348) return { label: '0° — Положение равновесия (максимум кинетической энергии частиц, v_max)', badge: 'E_кин max', color: 'text-green-400' };
    if (Math.abs(d - 90) <= 12) return { label: '90° — Пик растяжения / изгиба (максимум потенциальной упругой энергии, σ_max)', badge: 'E_пот (+) max', color: 'text-red-400' };
    if (Math.abs(d - 180) <= 12) return { label: '180° — Прохождение через ноль (обратный вектор скорости, v_max)', badge: 'E_кин max', color: 'text-green-400' };
    if (Math.abs(d - 270) <= 12) return { label: '270° — Пик сжатия / обратного изгиба (максимум сжимающих напряжений)', badge: 'E_пот (-) max', color: 'text-blue-400' };
    if (d < 90) return { label: `${d}° — Нарастание деформации (переход E_кин → E_пот)`, badge: 'Нарастание', color: 'text-amber-400' };
    if (d < 180) return { label: `${d}° — Спад деформации к нулю (переход E_пот → E_кин)`, badge: 'Релаксация', color: 'text-cyan-400' };
    if (d < 270) return { label: `${d}° — Рост отрицательной полуволны (переход E_кин → E_пот)`, badge: 'Сжатие', color: 'text-purple-400' };
    return { label: `${d}° — Возврат к исходному состоянию (переход E_пот → E_кин)`, badge: 'Возврат', color: 'text-emerald-400' };
  };

  const currentPhaseInfo = getPhaseDescription(phaseDeg);

  // Цвет индикатора FPS
  const getFpsBadge = () => {
    if (isCollapsed) {
      return { text: 'Свернуто • 0% GPU', bg: 'bg-zinc-800 text-zinc-400 border-zinc-700', icon: '💤' };
    }
    if (effectiveTier === 'paused') {
      return { text: '3D Пауза', bg: 'bg-zinc-800 text-zinc-400 border-zinc-700', icon: '⏸️' };
    }
    if (currentFps >= 48) {
      return { text: `${currentFps} FPS • Плавно`, bg: 'bg-emerald-950/60 text-emerald-300 border-emerald-600/40', icon: '🟢' };
    }
    if (currentFps >= 28) {
      return { text: `${currentFps} FPS • Норма`, bg: 'bg-blue-950/60 text-blue-300 border-blue-600/40', icon: '🔵' };
    }
    return { text: `${currentFps} FPS • Нагрузка`, bg: 'bg-amber-950/60 text-amber-300 border-amber-600/40', icon: '⚡' };
  };

  const fpsBadge = getFpsBadge();

  return (
    <div className={`flex flex-col gap-2.5 bg-[#21252b] border border-[#3e4451] rounded-lg transition-all ${isCollapsed ? 'p-2.5 hover:border-blue-500/50 shadow-sm' : 'p-3 shadow-md'}`}>
      {/* Шапка 3D панели с возможностью сворачивания */}
      <div className={`flex flex-wrap items-center justify-between gap-2 text-xs select-none ${!isCollapsed ? 'border-b border-[#3e4451] pb-2' : ''}`}>
        {/* Кликабельная надпись для быстрого сворачивания / разворачивания */}
        <button
          type="button"
          onClick={toggleCollapse}
          className="flex items-center gap-2 font-semibold text-[#e6edf3] hover:text-blue-300 transition text-left cursor-pointer group"
          title={isCollapsed ? 'Нажмите на надпись, чтобы развернуть 3D-симуляцию' : 'Нажмите на надпись, чтобы свернуть 3D-блок'}
        >
          <div className="p-1 rounded bg-blue-500/20 text-blue-400 group-hover:bg-blue-500/30 transition shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="group-hover:underline underline-offset-4 decoration-blue-400/50">
            3D-Симуляция стоячих мод и поля напряжений (WebGL)
          </span>
          <div className="flex items-center gap-1 text-[11px] font-normal px-2 py-0.5 rounded-full bg-[#1e2227] border border-[#3e4451] text-[#abb2bf] group-hover:border-blue-400/50 transition">
            {isCollapsed ? (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-blue-400 animate-pulse" />
                <span className="text-blue-300 font-medium">Развернуть 3D ▾</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-[#7d8590]" />
                <span>Свернуть ▴</span>
              </>
            )}
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {/* Индикатор ресурсов и режим производительности */}
          <div className="flex items-center gap-1.5 bg-[#1e2227] px-2 py-1 rounded border border-[#3e4451]">
            <div className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border ${fpsBadge.bg}`} title="Текущая частота кадров в секунду (FPS) и состояние рендерера">
              <span>{fpsBadge.icon}</span>
              <span>{fpsBadge.text}</span>
            </div>

            {!isCollapsed && (
              <>
                {/* Селектор профиля качества */}
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setQualityMode('auto');
                      setIsAutoDegraded(false);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition flex items-center gap-0.5 ${
                      qualityMode === 'auto'
                        ? 'bg-amber-600 text-white font-semibold shadow-sm'
                        : 'text-[#7d8590] hover:text-[#e6edf3] hover:bg-[#282c34]'
                    }`}
                    title="Авто-подстройка: автоматически снижает нагрузку на процессор/видеокарту при просадке FPS"
                  >
                    <Zap className="w-3 h-3" />
                    <span>Авто</span>
                  </button>

                  <select
                    value={qualityMode}
                    onChange={(e) => {
                      const val = e.target.value as QualityMode;
                      setQualityMode(val);
                      if (val !== 'auto') {
                        setActiveTier(val === 'paused' ? 'paused' : val);
                        setIsAutoDegraded(false);
                      }
                    }}
                    className="bg-[#282c34] border border-[#3e4451] text-[#e6edf3] rounded px-1 py-0.5 text-[10px] outline-none cursor-pointer"
                    title="Ручной выбор качества графики: Высокое (60 FPS), Баланс (45 FPS), Эко (30 FPS), Пауза (2D)"
                  >
                    <option value="auto">Авто (Умный LOD)</option>
                    <option value="high">Высокое (60 FPS)</option>
                    <option value="balanced">Баланс (45 FPS)</option>
                    <option value="eco">Эко / Ноутбук (30 FPS)</option>
                    <option value="paused">Пауза 3D (0% нагрузки)</option>
                  </select>
                </div>
              </>
            )}
          </div>

          {/* Быстрый выбор числа полуволн (продольная мода n) */}
          {!isCollapsed && onTargetModeChange && (
            <div className="flex items-center gap-1 bg-[#1e2227] px-2 py-0.5 rounded border border-[#3e4451]">
              <span className="text-[10px] text-amber-400 font-medium whitespace-nowrap">Полуволн (мода n):</span>
              <div className="flex items-center gap-0.5">
                {['Auto', '1', '2', '3', '4', '5', '6'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onTargetModeChange(m)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition ${
                      targetMode === m
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'text-[#7d8590] hover:text-[#e6edf3] hover:bg-[#282c34]'
                    }`}
                    title={m === 'Auto' ? 'Автоподбор оптимальной моды' : `${m} полуволн(а/ы) вдоль длины L`}
                  >
                    {m === 'Auto' ? 'Авто' : m}
                  </button>
                ))}
                <select
                  value={targetMode}
                  onChange={(e) => onTargetModeChange(e.target.value)}
                  className="bg-[#282c34] border border-[#3e4451] text-[#e6edf3] rounded px-1 py-0.5 text-[10px] outline-none cursor-pointer ml-0.5"
                  title="Выбрать любое число полуволн n от 1 до 12"
                >
                  <option value="Auto">Авто</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((num) => (
                    <option key={num} value={String(num)}>n={num} ({num} полуволн)</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Переключатель и мультивыбор визуализируемых волн */}
          {!isCollapsed && (
            <div className="flex flex-wrap items-center gap-1 bg-[#1e2227] p-1 rounded border border-[#3e4451]">
              <span className="text-[10px] text-[#abb2bf] font-medium px-1">Волны:</span>

              {/* Быстрые пресеты пар волн / всех */}
              <select
                value={currentComboKey}
                onChange={(e) => setWaveCombo(e.target.value as any)}
                className="bg-[#282c34] border border-[#3e4451] text-[#e6edf3] rounded px-1.5 py-0.5 text-[10px] outline-none cursor-pointer font-medium"
                title="Быстрый выбор любых 2 типов волн, всех 3 или только 1"
              >
                <option value="all">Все 3 волны (П + С + И)</option>
                <optgroup label="Пары волн (2 типа):">
                  <option value="PS">П + С (Продольная + Сдвиговая)</option>
                  <option value="PI">П + И (Продольная + Изгибная)</option>
                  <option value="SI">С + И (Сдвиговая + Изгибная)</option>
                </optgroup>
                <optgroup label="По одной волне:">
                  <option value="P">Только Продольная (П)</option>
                  <option value="S">Только Сдвиговая (С)</option>
                  <option value="I">Только Изгибная (И)</option>
                </optgroup>
                {currentComboKey === 'custom' && <option value="custom">Пользовательский набор</option>}
              </select>

              {/* Кнопки мультивыбора (клик включает / выключает конкретный компонент) */}
              <div className="flex items-center gap-0.5 ml-1 border-l border-[#3e4451] pl-1">
                <button
                  type="button"
                  onClick={() => toggleWaveType('P')}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition flex items-center gap-1 ${
                    showPWave
                      ? 'bg-blue-600 text-white shadow-sm ring-1 ring-blue-400'
                      : 'text-[#7d8590] hover:text-white bg-[#282c34]/60'
                  }`}
                  title={showPWave ? 'Продольная волна (П) ВКЛЮЧЕНА (клик для отключения)' : 'Продольная волна (П) ВЫКЛЮЧЕНА (клик для включения)'}
                >
                  <span>{showPWave ? '✓' : '○'}</span>
                  <span>Прод (П)</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleWaveType('S')}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition flex items-center gap-1 ${
                    showSWave
                      ? 'bg-green-600 text-white shadow-sm ring-1 ring-green-400'
                      : 'text-[#7d8590] hover:text-white bg-[#282c34]/60'
                  }`}
                  title={showSWave ? 'Сдвиговая волна (С) ВКЛЮЧЕНА (клик для отключения)' : 'Сдвиговая волна (С) ВЫКЛЮЧЕНА (клик для включения)'}
                >
                  <span>{showSWave ? '✓' : '○'}</span>
                  <span>Сдвиг (С)</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleWaveType('I')}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition flex items-center gap-1 ${
                    showIWave
                      ? 'bg-red-600 text-white shadow-sm ring-1 ring-red-400'
                      : 'text-[#7d8590] hover:text-white bg-[#282c34]/60'
                  }`}
                  title={showIWave ? 'Изгибная волна (И) ВКЛЮЧЕНА (клик для отключения)' : 'Изгибная волна (И) ВЫКЛЮЧЕНА (клик для включения)'}
                >
                  <span>{showIWave ? '✓' : '○'}</span>
                  <span>Изгиб (И)</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {!isCollapsed && (
        <>

      {/* Уведомление об авто-адаптации производительности */}
      {isAutoDegraded && qualityMode === 'auto' && (
        <div className="flex items-center justify-between px-2.5 py-1 bg-amber-950/40 border border-amber-600/40 rounded text-[11px] text-amber-200">
          <div className="flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>
              Включен адаптивный режим ({effectiveTier === 'balanced' ? 'Баланс 45 FPS' : 'Эко 30 FPS'}): снижена детализация сетки для идеальной плавности без подтормаживаний.
            </span>
          </div>
          <button
            onClick={() => {
              setQualityMode('high');
              setActiveTier('high');
              setIsAutoDegraded(false);
            }}
            className="text-[10px] text-amber-300 underline hover:text-white ml-2"
          >
            Вернуть Высокое
          </button>
        </div>
      )}

      {/* Панель ракурсов камеры и управления 3D обзором */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1e2227] px-2.5 py-1.5 rounded-lg border border-[#3e4451] text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 text-amber-400 font-medium text-[11px] mr-1">
            <Compass className="w-3.5 h-3.5 text-blue-400" />
            <span>Ракурс 3D:</span>
          </div>

          <button
            onClick={() => setCameraView('side')}
            className={`px-2 py-1 rounded text-[11px] font-medium transition flex items-center gap-1 ${
              activeCameraView === 'side'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-[#282c34] text-[#abb2bf] hover:text-white hover:bg-[#3e4451]'
            }`}
            title="Классический вид сбоку (виден весь профиль полуволн)"
          >
            Сбоку
          </button>

          <button
            onClick={() => setCameraView('iso')}
            className={`px-2 py-1 rounded text-[11px] font-medium transition flex items-center gap-1 ${
              activeCameraView === 'iso'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-[#282c34] text-[#abb2bf] hover:text-white hover:bg-[#3e4451]'
            }`}
            title="Объемная 3D изометрия (вид под углом 45°)"
          >
            3D Изометрия
          </button>

          <button
            onClick={() => setCameraView('top')}
            className={`px-2 py-1 rounded text-[11px] font-medium transition flex items-center gap-1 ${
              activeCameraView === 'top'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-[#282c34] text-[#abb2bf] hover:text-white hover:bg-[#3e4451]'
            }`}
            title="Вид строго сверху на плоскость колебаний"
          >
            Сверху
          </button>

          <button
            onClick={() => setCameraView('frontLeft')}
            className={`px-2 py-1 rounded text-[11px] font-medium transition flex items-center gap-1 ${
              activeCameraView === 'frontLeft'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-[#282c34] text-[#abb2bf] hover:text-white hover:bg-[#3e4451]'
            }`}
            title="Вид вдоль оси стержня с левого торца (отчетливо видны сдвиговые/крутильные деформации)"
          >
            С торца ◀
          </button>

          <button
            onClick={() => setCameraView('frontRight')}
            className={`px-2 py-1 rounded text-[11px] font-medium transition flex items-center gap-1 ${
              activeCameraView === 'frontRight'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-[#282c34] text-[#abb2bf] hover:text-white hover:bg-[#3e4451]'
            }`}
            title="Вид вдоль оси стержня с правого торца"
          >
            С торца ▶
          </button>

          <button
            onClick={() => setCameraView('angle34')}
            className={`px-2 py-1 rounded text-[11px] font-medium transition flex items-center gap-1 ${
              activeCameraView === 'angle34'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-[#282c34] text-[#abb2bf] hover:text-white hover:bg-[#3e4451]'
            }`}
            title="Перспектива 3/4 с угла"
          >
            3/4 Угол
          </button>

          {activeCameraView === 'custom' && (
            <span className="px-2 py-0.5 rounded text-[10px] bg-purple-900/40 text-purple-300 border border-purple-600/40">
              Свободный обзор (Мышь)
            </span>
          )}
        </div>

        {/* Дополнительные инструменты камеры (авто-вращение, зум, сброс) */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setAutoRotate(!autoRotate)}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition ${
              autoRotate
                ? 'bg-green-600/30 text-green-300 border-green-500 shadow-sm animate-pulse'
                : 'bg-[#282c34] text-[#abb2bf] border-[#3e4451] hover:text-white hover:bg-[#3e4451]'
            }`}
            title="Включить / выключить плавное 360° авто-вращение вокруг стержня"
          >
            <RotateCw className={`w-3.5 h-3.5 ${autoRotate ? 'animate-spin' : ''}`} />
            <span>{autoRotate ? 'Авто: ВКЛ' : 'Авто-вращение'}</span>
          </button>

          <div className="flex items-center gap-0.5 bg-[#282c34] rounded border border-[#3e4451] p-0.5">
            <button
              onClick={() => handleZoom(0.85)}
              className="p-1 text-[#abb2bf] hover:text-white hover:bg-[#3e4451] rounded"
              title="Приблизить (Зум +)"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => handleZoom(1.15)}
              className="p-1 text-[#abb2bf] hover:text-white hover:bg-[#3e4451] rounded"
              title="Отдалить (Зум −)"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setCameraView('side')}
              className="p-1 text-[#abb2bf] hover:text-white hover:bg-[#3e4451] rounded"
              title="Сбросить ракурс камеры"
            >
              <RotateCcw className="w-3.5 h-3.5 text-blue-400" />
            </button>
          </div>
        </div>
      </div>

      {/* 3D Canvas */}
      <div className="relative w-full h-[230px] sm:h-[280px] md:h-[320px] rounded-lg bg-[#171a1f] overflow-hidden border border-[#3e4451]/60">
        {webglError || effectiveTier === 'paused' ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-center p-4 text-[#7d8590] text-xs">
            <Cpu className="w-8 h-8 text-amber-400 mb-2 opacity-70" />
            <p className="text-white font-medium mb-1">
              {effectiveTier === 'paused' ? '3D-рендер временно приостановлен (Режим 0% нагрузки)' : '3D визуализация (WebGL) недоступна'}
            </p>
            <p className="text-[11px] max-w-md mb-3 text-[#abb2bf]">
              Все графики распределения волн $u(x)$, $\sigma(x)$, расчет точек подвеса и частоты продолжают работать в режиме реального времени.
            </p>
            {effectiveTier === 'paused' && (
              <button
                onClick={() => {
                  setQualityMode('auto');
                  setActiveTier('balanced');
                }}
                className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-semibold shadow transition"
              >
                Включить 3D (Оптимизированный режим)
              </button>
            )}
          </div>
        ) : (
          <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
        )}
        
        {/* Индикатор узлов */}
        <div className="absolute bottom-2 left-2 bg-[#1e2227]/85 backdrop-blur px-2.5 py-1 rounded text-[10px] text-[#e6edf3] border border-[#3e4451] flex items-center gap-3 pointer-events-none">
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-400 inline-block"></span>
            <span>Точки крепления</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-red-500 inline-block"></span>
            <span>Макс. напряжение</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-blue-400 inline-block"></span>
            <span>Узлы покоя</span>
          </div>
        </div>

        {/* Подсказка управления мышью / жестами на канвасе */}
        <div className="absolute bottom-2 right-2 bg-[#1e2227]/80 backdrop-blur px-2 py-0.5 rounded text-[9px] text-[#7d8590] border border-[#3e4451]/60 pointer-events-none hidden sm:flex items-center gap-1.5">
          <span>🖱️ ЛКМ: вращение 360°</span>
          <span>•</span>
          <span>ПКМ: перемещение</span>
          <span>•</span>
          <span>Колесико: зум</span>
        </div>

        {/* Плашка текущей фазы в верхнем углу канваса */}
        <div className="absolute top-2 right-2 bg-[#1e2227]/90 backdrop-blur px-2.5 py-1 rounded text-[10px] border border-[#3e4451] flex items-center gap-2">
          <span className="text-[#7d8590]">Фаза:</span>
          <span className="font-bold text-white">{phaseDeg}°</span>
          <span className="text-blue-300">({(phaseDeg / 360).toFixed(2)} T)</span>
          <span className={`px-1.5 py-0.2 rounded text-[9px] font-semibold bg-[#282c34] ${currentPhaseInfo.color}`}>
            {currentPhaseInfo.badge}
          </span>
        </div>
      </div>

      {/* Таймлайн покадрового просмотра и скраббер фазы */}
      <div className="bg-[#1e2227] p-2.5 rounded-lg border border-[#3e4451] flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 font-medium text-[#e6edf3]">
            <Film className="w-3.5 h-3.5 text-amber-400" />
            <span>Фазовый таймлайн периода (Scrubber):</span>
          </div>
          <div className="text-[11px] text-[#abb2bf] flex items-center gap-1">
            <span className={currentPhaseInfo.color}>{currentPhaseInfo.label}</span>
          </div>
        </div>

        {/* Интерактивный ползунок фазы 0..360° */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-[#7d8590] w-6 text-right">0°</span>
          <input
            type="range"
            min="0"
            max="360"
            step="1"
            value={phaseDeg}
            onChange={(e) => handleSetPhase(parseInt(e.target.value, 10))}
            className="flex-1 h-2 bg-[#3e4451] rounded-lg appearance-none cursor-pointer accent-amber-500 hover:accent-amber-400"
            title="Перетащите для покадрового просмотра колебания стержня в любой точке периода"
          />
          <span className="text-[10px] font-mono text-[#7d8590] w-7">360°</span>
        </div>

        {/* Кнопки опорных фаз (Keyframes) и покадровая навигация */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#3e4451]/60">
          {/* Кнопки управления воспроизведением и шагом */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              onClick={handleResetPhase}
              title="Сбросить в начальное положение (0°)"
              className="p-1.5 bg-[#282c34] hover:bg-[#3e4451] text-[#abb2bf] hover:text-white rounded border border-[#3e4451] transition touch-manipulation min-h-[28px] min-w-[28px] flex items-center justify-center"
            >
              <RotateCcw className="w-3.5 h-3.5 text-blue-400" />
            </button>

            <button
              onClick={handleStepBack}
              title={`Кадр назад (-${frameStepDeg}°)`}
              className="flex items-center gap-1 px-2 py-1 bg-[#282c34] hover:bg-[#3e4451] text-[#abb2bf] hover:text-white rounded border border-[#3e4451] text-xs font-medium transition touch-manipulation min-h-[28px]"
            >
              <SkipBack className="w-3.5 h-3.5 text-amber-400" />
              <span>Кадр −</span>
            </button>

            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="flex items-center gap-1 px-3 py-1 bg-[#282c34] hover:bg-[#3e4451] text-white rounded border border-[#3e4451] text-xs font-semibold transition touch-manipulation min-h-[28px]"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5 text-amber-400" /> : <Play className="w-3.5 h-3.5 text-green-400" />}
              <span>{isPlaying ? 'Пауза' : 'Пуск'}</span>
            </button>

            <button
              onClick={handleStepForward}
              title={`Кадр вперед (+${frameStepDeg}°)`}
              className="flex items-center gap-1 px-2 py-1 bg-[#282c34] hover:bg-[#3e4451] text-[#abb2bf] hover:text-white rounded border border-[#3e4451] text-xs font-medium transition touch-manipulation min-h-[28px]"
            >
              <span>Кадр +</span>
              <SkipForward className="w-3.5 h-3.5 text-amber-400" />
            </button>

            {/* Выбор величины шага */}
            <div className="flex items-center gap-1 ml-1 text-[11px] text-[#7d8590]">
              <span className="hidden sm:inline">Шаг:</span>
              <select
                value={frameStepDeg}
                onChange={(e) => setFrameStepDeg(parseInt(e.target.value, 10))}
                className="bg-[#282c34] border border-[#3e4451] text-[#e6edf3] rounded px-1.5 py-0.5 text-[11px] outline-none cursor-pointer touch-manipulation min-h-[28px]"
                title="Величина фазового шага при нажатии кнопок покадрового просмотра"
              >
                <option value={5}>5° (1/72 T)</option>
                <option value={15}>15° (1/24 T)</option>
                <option value={30}>30° (1/12 T)</option>
                <option value={45}>45° (1/8 T)</option>
                <option value={90}>90° (1/4 T)</option>
              </select>
            </div>
          </div>

          {/* Быстрые ключевые фазы (Keyframe points) */}
          <div className="flex items-center gap-1 text-[10px]">
            <span className="text-[#7d8590] hidden md:inline">Опорные точки:</span>
            <button
              onClick={() => handleSetPhase(0)}
              className={`px-1.5 py-0.5 rounded border touch-manipulation min-h-[26px] ${
                phaseDeg === 0 ? 'bg-amber-600/30 text-amber-300 border-amber-500' : 'bg-[#282c34] text-[#abb2bf] border-[#3e4451] hover:text-white'
              }`}
            >
              0° (0)
            </button>
            <button
              onClick={() => handleSetPhase(90)}
              className={`px-1.5 py-0.5 rounded border touch-manipulation min-h-[26px] ${
                phaseDeg === 90 ? 'bg-amber-600/30 text-amber-300 border-amber-500' : 'bg-[#282c34] text-[#abb2bf] border-[#3e4451] hover:text-white'
              }`}
            >
              90° (T/4)
            </button>
            <button
              onClick={() => handleSetPhase(180)}
              className={`px-1.5 py-0.5 rounded border touch-manipulation min-h-[26px] ${
                phaseDeg === 180 ? 'bg-amber-600/30 text-amber-300 border-amber-500' : 'bg-[#282c34] text-[#abb2bf] border-[#3e4451] hover:text-white'
              }`}
            >
              180° (T/2)
            </button>
            <button
              onClick={() => handleSetPhase(270)}
              className={`px-1.5 py-0.5 rounded border touch-manipulation min-h-[26px] ${
                phaseDeg === 270 ? 'bg-amber-600/30 text-amber-300 border-amber-500' : 'bg-[#282c34] text-[#abb2bf] border-[#3e4451] hover:text-white'
              }`}
            >
              270° (3T/4)
            </button>
          </div>
        </div>
      </div>

      {/* Панель параметров амплитуды и скорости */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center pt-1 text-xs text-[#abb2bf]">
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px]">
            <span>Амплитуда колебаний:</span>
            <span className="font-semibold text-blue-400">{amplitude.toFixed(1)}x</span>
          </div>
          <input
            type="range"
            min="0.2"
            max="3.0"
            step="0.1"
            value={amplitude}
            onChange={(e) => setAmplitude(parseFloat(e.target.value))}
            className="w-full h-1 bg-[#3e4451] rounded-lg appearance-none cursor-pointer"
          />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px]">
            <span>Скорость авто-анимации:</span>
            <span className="font-semibold text-green-400">{speed.toFixed(1)}x</span>
          </div>
          <input
            type="range"
            min="0.1"
            max="2.5"
            step="0.1"
            value={speed}
            onChange={(e) => setSpeed(parseFloat(e.target.value))}
            className="w-full h-1 bg-[#3e4451] rounded-lg appearance-none cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-start sm:justify-end gap-3">
          <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
            <input
              type="checkbox"
              checked={showStressMap}
              onChange={(e) => setShowStressMap(e.target.checked)}
              className="rounded bg-[#1e2227] border-[#3e4451]"
            />
            <span>Энергия (напряжение)</span>
          </label>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
