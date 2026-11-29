export type StudioMode = 'generate' | 'edit';
export type EditSubMode = 'restyle' | 'brush' | 'erase';
export type Language = 'ar' | 'en';
export type ReferenceRole = 'person' | 'place' | 'clothing' | 'accessory' | 'element';

export interface ReferenceItem {
  id: string;
  dataUrl: string;
  role: ReferenceRole;
  name?: string;
}

export interface StylePreset {
  id: string;
  labelAr: string;
  labelEn: string;
  promptSuffix: string;
  swatch: string;
}

export interface DimensionOption {
  id: string;
  ratioLabel: string;
  labelAr: string;
  labelEn: string;
  width: number;
  height: number;
}

export interface ArtworkItem {
  id: string;
  imageUrl: string;
  sourceImageUrl?: string;
  prompt: string;
  enhancedPrompt?: string;
  mode: StudioMode | EditSubMode;
  width?: number;
  height?: number;
  createdAt: string;
  isDemo?: boolean;
  seed?: number;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  isPreview?: boolean;
}

export interface DailyQuotaInfo {
  dailyLimit: number;
  usedNeurons: number | null;
  remainingNeurons: number;
  verified: boolean;
}

export interface AuthState {
  user: AuthUser | null;
  providerConnected: boolean;
  googleOAuthReady: boolean;
  providerOAuthReady: boolean;
  quota?: DailyQuotaInfo | null;
}

export interface EngineStatus {
  configured: boolean;
  poolSize?: number;
  activeAccounts?: number;
}
