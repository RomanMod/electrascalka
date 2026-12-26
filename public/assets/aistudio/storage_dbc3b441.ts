import { GeometryShape } from '../types';

export interface ResonatorSettings {
  theme: 'dark' | 'light';
  geometryShape?: GeometryShape;
  selectedMaterialId: string;
  waveType: string;
  fixMode: string;
  targetMode: string;
  inputL: string;
  inputD: string;
  vProd: number;
  vSdivgRatio: number;
  density: number;
  fixType: string;
  spectrumLimit: number;
  showP: boolean;
  showS: boolean;
  showI: boolean;
  showConv: boolean;
  clampSliderVal: number;
  coilPreset: 'center' | 'left' | 'right' | 'custom';
  coilX0: number;
  coilW: number;
  showCoil: boolean;
  applyCoilToSpectrum: boolean;
  zoomPercent: number;
  panPercent: number;
  show3DVisualizer: boolean;
  minNodeMatch?: number;
}

export const DEFAULT_SETTINGS: ResonatorSettings = {
  theme: 'dark',
  geometryShape: 'rod',
  selectedMaterialId: 'steel_st3',
  waveType: '3',
  fixMode: 'free',
  targetMode: 'Auto',
  inputL: '250-300',
  inputD: '15-20',
  vProd: 5150,
  vSdivgRatio: 0.552,
  density: 7850,
  fixType: 'Свободный',
  spectrumLimit: 15,
  showP: true,
  showS: true,
  showI: true,
  showConv: true,
  clampSliderVal: 224,
  coilPreset: 'center',
  coilX0: 137.5,
  coilW: 20,
  showCoil: true,
  applyCoilToSpectrum: true,
  zoomPercent: 100,
  panPercent: 0,
  show3DVisualizer: true,
  minNodeMatch: 0
};

const STORAGE_KEY = 'resonator_calc_settings_v1';
const PROFILES_KEY = 'resonator_calc_profiles_v1';

export interface SavedProfile {
  id: string;
  name: string;
  date: string;
  settings: ResonatorSettings;
}

export function loadSettings(): ResonatorSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed
    };
  } catch (err) {
    console.warn('Failed to load settings from localStorage:', err);
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: ResonatorSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn('Failed to save settings to localStorage:', err);
  }
}

export function clearSettings(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to clear settings from localStorage:', err);
  }
}

export function loadSavedProfiles(): SavedProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveProfiles(profiles: SavedProfile[]): void {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  } catch (err) {
    console.warn('Failed to save profiles to localStorage:', err);
  }
}
