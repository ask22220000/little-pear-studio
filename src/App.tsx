import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  Download,
  Eraser,
  Languages,
  LogOut,
  Maximize2,
  Paintbrush,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Wand2,
  X,
} from 'lucide-react';
import { BouncingPearLoader, LittlePearLogo } from './components/LittlePearLogo';
import { LuxuryScene3D } from './components/LuxuryScene3D';
import { Tilt3DCard } from './components/Tilt3DCard';
import { MaskCanvasEditor } from './components/MaskCanvasEditor';
import { CompareSlider3D } from './components/CompareSlider3D';
import { OnboardingModal } from './components/OnboardingModal';
import { ReferenceDeck } from './components/ReferenceDeck';
import { ResolutionDropdown } from './components/ResolutionDropdown';
import { StyleThumbnail } from './components/StyleThumbnail';
import { compositeWithFeatheredMask } from './utils/compositeMask';
import { IMAGE_DIMENSIONS, SAMPLE_PROMPTS_AR, STYLE_PRESETS } from './data/presets';
import {
  ArtworkItem,
  AuthState,
  EditSubMode,
  EngineStatus,
  Language,
  ReferenceItem,
  StudioMode,
} from './types';

export default function App() {
  const [lang, setLang] = useState<Language>('ar');
  const [mode, setMode] = useState<StudioMode>('generate');
  const [editSubMode, setEditSubMode] = useState<EditSubMode>('restyle');

  // Prompt, multi-reference & generation parameters
  const [prompt, setPrompt] = useState(SAMPLE_PROMPTS_AR[0]);
  const [negativePrompt, setNegativePrompt] = useState(
    'blurry, low quality, distorted, watermark, ugly, oversaturated'
  );
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');
  const [references, setReferences] = useState<ReferenceItem[]>([]);
  const [steps, setSteps] = useState<number>(6);
  const [guidance, setGuidance] = useState<number>(7.5);
  const [strength, setStrength] = useState<number>(0.72);
  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 999999));
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Edit studio state
  const [sourceImage, setSourceImage] = useState<string | null>(null);
  const [preparedImage, setPreparedImage] = useState<string | null>(null);
  const [maskImage, setMaskImage] = useState<string | null>(null);
  const [highlightImage, setHighlightImage] = useState<string | null>(null);
  const [selectedDimensionId, setSelectedDimensionId] = useState<string>(IMAGE_DIMENSIONS[0].id);
  const [showCompare, setShowCompare] = useState(true);

  const selectedDimension =
    IMAGE_DIMENSIONS.find((d) => d.id === selectedDimensionId) || IMAGE_DIMENSIONS[0];

  // App status & outputs
  const stageRef = useRef<HTMLElement>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gallery, setGallery] = useState<ArtworkItem[]>([]);
  const [activeArtwork, setActiveArtwork] = useState<ArtworkItem | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Read-only backend status & user auth state (tokens stay strictly on the server)
  const [engineStatus, setEngineStatus] = useState<EngineStatus>({
    configured: false,
  });
  const [authState, setAuthState] = useState<AuthState>({
    user: null,
    providerConnected: false,
    googleOAuthReady: false,
    providerOAuthReady: false,
  });
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const refreshStatusAndAuth = async () => {
    try {
      const [statusRes, authRes] = await Promise.all([
        fetch('/api/status'),
        fetch('/api/auth/me'),
      ]);
      if (statusRes.ok) {
        setEngineStatus((await statusRes.json()) as EngineStatus);
      }
      if (authRes.ok) {
        const authData = (await authRes.json()) as AuthState;
        setAuthState(authData);
        return authData;
      }
    } catch {
      // Backend starting
    }
    return null;
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const welcomeGoogle = params.get('welcome') === 'google';
    const providerConnected =
      params.get('provider_connected') === '1' || params.get('cf_connected') === '1';
    const oauthErr =
      params.get('provider_error') || params.get('cf_error') || params.get('auth_error');

    refreshStatusAndAuth().then((authData) => {
      if (welcomeGoogle && authData?.user && !authData.providerConnected) {
        setOnboardingOpen(true);
      }
      if (providerConnected && authData?.providerConnected) {
        const quota = authData.quota;
        const remaining = quota ? quota.remainingNeurons.toLocaleString() : '10,000';
        const limit = quota ? quota.dailyLimit.toLocaleString() : '10,000';
        setAuthNotice(
          lang === 'ar'
            ? `تم تفعيل حسابك بنجاح! رصيدك اليومي المتاح الآن: ${remaining} / ${limit} وحدة ذكية (يتجدد تلقائياً كل 24 ساعة).`
            : `Account activated! Daily credits available now: ${remaining} / ${limit} AI units (resets every 24h).`
        );
      } else if (oauthErr) {
        setErrorMsg(
          lang === 'ar'
            ? `تعذّر إتمام التفعيل التلقائي حالياً (${oauthErr}). يمكنك إعادة المحاولة من زر التفعيل بالأعلى.`
            : `Could not complete activation (${oauthErr}). Please try again from the header.`
        );
      }
      if (welcomeGoogle || providerConnected || oauthErr) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    });
  }, []);

  const handleGoogleLogin = async () => {
    if (authState.googleOAuthReady) {
      window.location.href = '/api/auth/google';
      return;
    }
    try {
      const res = await fetch('/api/auth/preview-google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: lang === 'ar' ? 'ضيف Little Pear' : 'Little Pear Guest',
          email: 'guest@gmail.com',
        }),
      });
      if (res.ok) {
        await refreshStatusAndAuth();
        setOnboardingOpen(true);
      }
    } catch {
      // Ignore transient error
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setAuthNotice(null);
    setOnboardingOpen(false);
    await refreshStatusAndAuth();
  };

  const handleEnhancePrompt = async () => {
    if (!prompt.trim() || isEnhancing) return;
    setIsEnhancing(true);
    setErrorMsg(null);
    try {
      const preset = STYLE_PRESETS.find((p) => p.id === selectedPresetId);
      const res = await fetch('/api/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          styleHint: preset?.promptSuffix || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Enhance failed');
      if (data.enhancedPrompt) {
        setPrompt(data.enhancedPrompt);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not refine prompt');
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleRunAI = async () => {
    const isBrushEdit = mode === 'edit' && (editSubMode === 'brush' || editSubMode === 'erase');

    if ((mode === 'generate' || editSubMode !== 'erase') && !prompt.trim()) {
      setErrorMsg(
        lang === 'ar' ? 'اكتب وصفاً للصورة أولاً.' : 'Please enter a prompt first.'
      );
      return;
    }

    if (mode === 'edit' && !sourceImage) {
      setErrorMsg(
        lang === 'ar'
          ? 'ارفع صورة أو انقل صورة مولّدة إلى استوديو التعديل أولاً.'
          : 'Upload an image or send a generated artwork to the Edit Studio first.'
      );
      return;
    }

    if (isBrushEdit && !maskImage) {
      setErrorMsg(
        editSubMode === 'erase'
          ? lang === 'ar'
            ? 'لوّن بالفرشاة فوق العنصر الذي تريد حذفه من الصورة أولاً.'
            : 'Brush over the object you want to remove first.'
          : lang === 'ar'
            ? 'ارسم بالفرشاة فوق الجزء الذي تريد تعديله في الصورة.'
            : 'Paint over the region you want to modify using the brush.'
      );
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);

    const preset = STYLE_PRESETS.find((p) => p.id === selectedPresetId);
    const effectivePrompt =
      mode === 'edit' && editSubMode === 'erase'
        ? prompt.trim() || 'حذف العنصر المحدد وإكمال الخلفية بشكل طبيعي'
        : preset
          ? `${prompt.trim()}, ${preset.promptSuffix}`
          : prompt.trim();

    const refPayload = references.map((r) => ({ dataUrl: r.dataUrl, role: r.role }));

    try {
      const endpoint = mode === 'generate' ? '/api/generate' : '/api/edit';
      const payload =
        mode === 'generate'
          ? {
              prompt: effectivePrompt,
              rawPrompt: prompt.trim(),
              styleId: selectedPresetId,
              negativePrompt,
              references: refPayload,
              width: selectedDimension.width,
              height: selectedDimension.height,
              steps,
              seed,
            }
          : {
              prompt: effectivePrompt,
              rawPrompt: prompt.trim() || 'حذف العنصر المحدد',
              editAction: editSubMode,
              negativePrompt,
              imageDataUrl: preparedImage || sourceImage,
              maskDataUrl: isBrushEdit ? maskImage : undefined,
              highlightDataUrl: isBrushEdit ? highlightImage : undefined,
              references: refPayload,
              width: selectedDimension.width,
              height: selectedDimension.height,
              strength,
              guidance,
              steps: 20,
              seed,
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Synthesis failed');
      }

      let finalImageUrl: string = data.imageDataUrl;
      const fullResOriginal = sourceImage || preparedImage;
      if (isBrushEdit && !data.isDemo && fullResOriginal && maskImage) {
        finalImageUrl = await compositeWithFeatheredMask(
          fullResOriginal,
          data.imageDataUrl,
          maskImage,
          Number(data.width) || selectedDimension.width,
          Number(data.height) || selectedDimension.height
        );
      }

      const item: ArtworkItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        imageUrl: finalImageUrl,
        sourceImageUrl:
          mode === 'edit' && (preparedImage || sourceImage)
            ? preparedImage || sourceImage || undefined
            : undefined,
        prompt: prompt.trim(),
        enhancedPrompt: data.usedPrompt,
        mode: mode === 'generate' ? 'generate' : editSubMode,
        width: Number(data.width) || selectedDimension.width,
        height: Number(data.height) || selectedDimension.height,
        createdAt: new Date().toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        isDemo: Boolean(data.isDemo),
        seed,
      };

      setActiveArtwork(item);
      setGallery((prev) => [item, ...prev].slice(0, 18));
      setShowCompare(true);
      setSeed(Math.floor(Math.random() * 999999));
      stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      void refreshStatusAndAuth();
    } catch (err: any) {
      setErrorMsg(err.message || 'Unexpected error during synthesis');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSendToEdit = (artwork: ArtworkItem) => {
    setSourceImage(artwork.imageUrl);
    setMaskImage(null);
    setHighlightImage(null);
    setMode('edit');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDownload = (artwork: ArtworkItem) => {
    const a = document.createElement('a');
    a.href = artwork.imageUrl;
    a.download = `little-pear-${artwork.id}.png`;
    a.click();
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#05070B] text-[#F1F5F9]">
      {/* Subtle Film Grain + Ambient Electric Neon Blue Glows */}
      <div className="noise-overlay" />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(circle at 18% 15%, rgba(0,229,255,0.11), transparent 44%), radial-gradient(circle at 82% 80%, rgba(37,99,235,0.09), transparent 44%)',
        }}
      />

      {/* Interactive 3D WebGL Background */}
      <LuxuryScene3D isGenerating={isGenerating} />

      {/* Main Content Shell */}
      <div className="relative z-10 mx-auto max-w-[1440px] px-4 pt-5 pb-16 sm:px-6 lg:px-10">
        {/* Top Floating Studio Navigation */}
        <header className="luxury-glass sticky top-4 z-40 mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl px-4 py-3 sm:px-6">
          {/* Bespoke Little Pear Crest & Brand */}
          <div className="flex items-center gap-3.5">
            <div className="transition-transform duration-500 hover:scale-105 hover:-rotate-3">
              <LittlePearLogo
                size={48}
                className="drop-shadow-[0_6px_22px_rgba(0,229,255,0.42)]"
              />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-sans-clean text-neon-gradient text-xl font-extrabold tracking-[0.08em] sm:text-2xl">
                  Little Pear
                </h1>
                <span className="hidden rounded-full border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.18em] text-[#7DD3FC] sm:inline-block">
                  VISION AI STUDIO
                </span>
              </div>
              <p className="text-[11px] text-[#94A3B8]">
                {lang === 'ar'
                  ? 'ليتل بير — استوديو التصميم البصري الذكي وحفظ الملامح'
                  : 'Little Pear — Intelligent Visual Studio & Identity Preservation'}
              </p>
            </div>
          </div>

          {/* Center Spatial Mode Pill */}
          <nav className="flex items-center rounded-xl border border-white/10 bg-black/50 p-1">
            <button
              type="button"
              onClick={() => setMode('generate')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all duration-300 ${
                mode === 'generate'
                  ? 'bg-gradient-to-r from-[#7DD3FC] via-[#00E5FF] to-[#0284C7] text-slate-950 shadow-[0_4px_22px_rgba(0,229,255,0.42)]'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'توليد تحفة جديدة' : 'Create Artwork'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all duration-300 ${
                mode === 'edit'
                  ? 'bg-gradient-to-r from-[#7DD3FC] via-[#00E5FF] to-[#0284C7] text-slate-950 shadow-[0_4px_22px_rgba(0,229,255,0.42)]'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Paintbrush className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'استوديو التعديل' : 'Edit Studio'}</span>
            </button>
          </nav>

          {/* Right Controls: Language, Google Auth & Engine Status */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
              className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs font-medium text-[#CBD5E1] transition hover:border-[#00E5FF]/50 hover:text-[#BAE6FD]"
            >
              <Languages className="h-3.5 w-3.5 text-[#00E5FF]" />
              <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
            </button>

            {authState.user ? (
              <div className="flex items-center gap-2">
                {/* User avatar / name pill — clicking shows welcome info & daily balance */}
                <button
                  type="button"
                  onClick={() => setOnboardingOpen(true)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    authState.providerConnected
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                      : 'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#BAE6FD] hover:bg-[#00E5FF]/20'
                  }`}
                >
                  <CheckCircle2
                    className={`h-3.5 w-3.5 ${
                      authState.providerConnected ? 'text-emerald-400' : 'text-[#00E5FF]'
                    }`}
                  />
                  <span className="max-w-[130px] truncate">{authState.user.name}</span>
                  {authState.providerConnected && authState.quota ? (
                    <span className="hidden rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 sm:inline">
                      {authState.quota.remainingNeurons.toLocaleString()}{' '}
                      {lang === 'ar' ? 'وحدة' : 'units'}
                    </span>
                  ) : (
                    <span className="hidden text-[10px] text-[#7DD3FC] opacity-90 sm:inline">
                      • {lang === 'ar' ? 'تفعيل الكوتا' : 'Claim Quota'}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  title={lang === 'ar' ? 'تسجيل الخروج' : 'Sign out'}
                  className="rounded-xl border border-white/10 bg-black/40 p-2 text-[#94A3B8] transition hover:border-rose-400/40 hover:text-rose-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGoogleLogin}
                className="flex items-center gap-2 rounded-xl border border-[#00E5FF]/40 bg-black/50 px-3.5 py-2 text-xs font-semibold text-[#F1F5F9] transition hover:border-[#00E5FF] hover:bg-[#00E5FF]/15"
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
                <span>{lang === 'ar' ? 'دخول بحساب Google' : 'Sign in with Google'}</span>
              </button>
            )}

            {authState.providerConnected && authState.quota ? (
              <button
                type="button"
                onClick={() => setOnboardingOpen(true)}
                className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>
                  {lang === 'ar'
                    ? `الكوتا لديك: ${authState.quota.remainingNeurons.toLocaleString()} نقطة`
                    : `Your Quota: ${authState.quota.remainingNeurons.toLocaleString()} pts`}
                </span>
              </button>
            ) : authState.user ? (
              <button
                type="button"
                onClick={() => setOnboardingOpen(true)}
                className="flex items-center gap-2 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3.5 py-2 text-xs font-semibold text-[#7DD3FC] transition hover:bg-[#00E5FF]/20"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span>
                  {lang === 'ar'
                    ? 'الكوتا لديك: 0 نقطة • اضغط للتفعيل'
                    : 'Your Quota: 0 pts • Activate'}
                </span>
              </button>
            ) : (
              <div className="hidden items-center gap-2 rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3.5 py-2 text-xs font-semibold text-[#BAE6FD] xl:flex">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {lang === 'ar'
                    ? 'الكوتا لديك: سجّل الدخول للتفعيل'
                    : 'Your Quota: Sign in to activate'}
                </span>
              </div>
            )}
          </div>
        </header>

        {authNotice && (
          <div className="mb-6 flex items-center justify-between rounded-2xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 py-3 text-xs text-[#BAE6FD]">
            <span className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 text-[#00E5FF]" />
              {authNotice}
            </span>
            <button
              type="button"
              onClick={() => setAuthNotice(null)}
              className="text-[#7DD3FC] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Main 12-Col Spatial Workspace */}
        <main className="grid grid-cols-1 items-start gap-6 md:grid-cols-12">
          {/* LEFT / CONTROL MONOLITH (5 cols) */}
          <section className="md:col-span-5">
            <Tilt3DCard maxTilt={2.5} glare className="luxury-glass-elevated rounded-3xl p-5 sm:p-6">
              <div className="space-y-5">
                {/* Mode Header */}
                <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                  <div>
                    <span className="text-[10px] font-semibold tracking-[0.2em] text-[#00E5FF] uppercase">
                      {mode === 'generate'
                        ? lang === 'ar'
                          ? 'المرحلة الإبداعية 01'
                          : 'CREATIVE ENGINE 01'
                        : lang === 'ar'
                          ? 'الترميم والتعديل الدقيق 02'
                          : 'PRECISION EDITING 02'}
                    </span>
                    <h2 className="mt-0.5 text-lg font-bold text-[#F1F5F9]">
                      {mode === 'generate'
                        ? lang === 'ar'
                          ? 'صياغة المشهد البصري'
                          : 'Compose Your Vision'
                        : lang === 'ar'
                          ? 'تعديل وإعادة إخراج الصورة'
                          : 'Transform & Retouch'}
                    </h2>
                  </div>

                  <span className="rounded-full border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-2.5 py-1 text-[10px] font-medium text-[#7DD3FC]">
                    {lang === 'ar' ? 'اختيار ذكي تلقائي' : 'Auto-Calibrated'}
                  </span>
                </div>

                {/* EDIT MODE: Submode + Canvas */}
                {mode === 'edit' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-black/40 p-1">
                      <button
                        type="button"
                        onClick={() => setEditSubMode('restyle')}
                        className={`rounded-lg px-2 py-2 text-[11px] font-semibold transition ${
                          editSubMode === 'restyle'
                            ? 'border border-[#00E5FF]/45 bg-[#00E5FF]/15 text-[#BAE6FD]'
                            : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                        }`}
                      >
                        {lang === 'ar' ? 'تحويل الصورة' : 'Full Restyle'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditSubMode('brush')}
                        className={`rounded-lg px-2 py-2 text-[11px] font-semibold transition ${
                          editSubMode === 'brush'
                            ? 'border border-[#00E5FF]/45 bg-[#00E5FF]/15 text-[#BAE6FD]'
                            : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                        }`}
                      >
                        {lang === 'ar' ? 'تعديل بالفرشاة' : 'Smart Brush'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditSubMode('erase');
                          if (SAMPLE_PROMPTS_AR.includes(prompt)) setPrompt('');
                        }}
                        className={`flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-[11px] font-semibold transition ${
                          editSubMode === 'erase'
                            ? 'border border-rose-400/50 bg-rose-500/20 text-rose-200'
                            : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                        }`}
                      >
                        <Eraser className="h-3 w-3" />
                        <span>{lang === 'ar' ? 'حذف عنصر' : 'Remove Object'}</span>
                      </button>
                    </div>

                    <MaskCanvasEditor
                      sourceImage={sourceImage}
                      onSourceImageChange={setSourceImage}
                      onPreparedImageChange={setPreparedImage}
                      onMaskChange={setMaskImage}
                      onHighlightChange={setHighlightImage}
                      editType={editSubMode}
                      targetWidth={selectedDimension.width}
                      targetHeight={selectedDimension.height}
                      lang={lang}
                    />
                  </div>
                )}

                {/* Multi-Reference Images Deck (Up to 5 references with identity preservation) */}
                <ReferenceDeck
                  references={references}
                  onChange={setReferences}
                  lang={lang}
                />

                {/* Shared Output Resolution / Aspect Ratio Dropdown */}
                <ResolutionDropdown
                  options={IMAGE_DIMENSIONS}
                  selectedId={selectedDimensionId}
                  onChange={setSelectedDimensionId}
                  lang={lang}
                />

                {/* Prompt Composer */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#CBD5E1]">
                      {mode === 'generate'
                        ? lang === 'ar'
                          ? 'وصف المشهد (بالعربية أو الإنجليزية)'
                          : 'Scene Prompt'
                        : editSubMode === 'erase'
                          ? lang === 'ar'
                            ? 'توضيح الحذف (اختياري — أو اضغط تنفيذ مباشرة)'
                            : 'Removal Note (Optional)'
                          : lang === 'ar'
                            ? 'التعديل المطلوب على الصورة'
                            : 'Edit Instruction'}
                    </label>
                    <button
                      type="button"
                      onClick={handleEnhancePrompt}
                      disabled={isEnhancing || !prompt.trim()}
                      className="flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2.5 py-1 text-[11px] font-semibold text-[#BAE6FD] transition hover:bg-[#00E5FF]/25 disabled:opacity-40"
                    >
                      <LittlePearLogo size={15} className={isEnhancing ? 'animate-spin' : ''} />
                      <span>
                        {isEnhancing
                          ? lang === 'ar'
                            ? 'جاري الصياغة...'
                            : 'Refining...'
                          : lang === 'ar'
                            ? 'تحسين وصياغة ذكية'
                            : 'AI Prompt Director'}
                      </span>
                    </button>
                  </div>

                  <textarea
                    rows={3}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder={
                      mode === 'edit' && editSubMode === 'erase'
                        ? lang === 'ar'
                          ? 'مثال: احذف العنصر المحدد وأكمل الخلفية بشكل طبيعي (اختياري)...'
                          : 'Optional: e.g. remove the marked item and blend naturally...'
                        : references.length > 0
                          ? lang === 'ar'
                            ? 'اكتب المشهد المطلوب مع الإشارة للصور (#1، #2...) مع الحفاظ التام على الملامح...'
                            : 'Describe how to combine #1, #2... while preserving facial features...'
                          : lang === 'ar'
                            ? 'صف المشهد الذي تتخيله بدقة...'
                            : 'Describe the artwork you envision...'
                    }
                    className="w-full resize-none rounded-2xl border border-white/10 bg-black/55 p-3.5 text-sm leading-relaxed text-[#F1F5F9] placeholder-[#64748B] outline-none transition focus:border-[#00E5FF]/70 focus:shadow-[0_0_25px_rgba(0,229,255,0.16)]"
                  />

                  {mode === 'edit' && editSubMode === 'erase' && (
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        lang === 'ar'
                          ? 'احذف العنصر المحدد فقط واترك الشخص والمشهد كما هما'
                          : 'Remove only the marked item and keep person unchanged',
                        lang === 'ar' ? 'امسح هذا الجزء تماماً' : 'Erase marked region cleanly',
                      ].map((chip, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setPrompt(chip)}
                          className="rounded-full border border-rose-400/25 bg-rose-500/10 px-2.5 py-1 text-[10px] text-rose-200 transition hover:border-rose-400/50"
                        >
                          ✦ {chip}
                        </button>
                      ))}
                    </div>
                  )}

                  {mode === 'generate' && (
                    <div className="flex flex-wrap gap-1.5">
                      {SAMPLE_PROMPTS_AR.slice(0, 3).map((sample, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setPrompt(sample)}
                          className="max-w-[210px] truncate rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] text-[#94A3B8] transition hover:border-[#00E5FF]/45 hover:text-[#BAE6FD]"
                          title={sample}
                        >
                          ✦ {sample}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Aesthetic Signature Visual Thumbnails */}
                <div className="space-y-2.5">
                  <label className="text-xs font-semibold text-[#CBD5E1]">
                    {lang === 'ar' ? 'الهوية اللونية واللمسة الفنية' : 'Aesthetic Signature'}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedPresetId('')}
                      className={`group overflow-hidden rounded-xl border p-1.5 text-start transition-all duration-300 ${
                        selectedPresetId === ''
                          ? '-translate-y-0.5 border-[#00E5FF] bg-[#00E5FF]/15 text-[#E0F7FF] shadow-[0_8px_20px_-6px_rgba(0,229,255,0.45)]'
                          : 'border-white/10 bg-black/40 text-[#94A3B8] hover:border-white/25 hover:text-[#F1F5F9]'
                      }`}
                    >
                      <div className="h-12 w-full overflow-hidden rounded-lg border border-white/10 transition-transform duration-300 group-hover:scale-[1.03]">
                        <StyleThumbnail presetId="strict" />
                      </div>
                      <div className="mt-1.5 truncate px-0.5 text-[10px] font-semibold">
                        {lang === 'ar' ? 'التزام حرفي بالوصف' : 'Strict Fidelity'}
                      </div>
                    </button>
                    {STYLE_PRESETS.map((preset) => {
                      const active = selectedPresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setSelectedPresetId(active ? '' : preset.id)}
                          className={`group overflow-hidden rounded-xl border p-1.5 text-start transition-all duration-300 ${
                            active
                              ? '-translate-y-0.5 border-[#00E5FF] bg-[#00E5FF]/15 text-[#E0F7FF] shadow-[0_8px_20px_-6px_rgba(0,229,255,0.45)]'
                              : 'border-white/10 bg-black/40 text-[#94A3B8] hover:border-white/25 hover:text-[#F1F5F9]'
                          }`}
                        >
                          <div className="h-12 w-full overflow-hidden rounded-lg border border-white/10 transition-transform duration-300 group-hover:scale-[1.03]">
                            <StyleThumbnail presetId={preset.id} />
                          </div>
                          <div className="mt-1.5 truncate px-0.5 text-[10px] font-semibold">
                            {lang === 'ar' ? preset.labelAr : preset.labelEn}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Edit Strength / Guidance Sliders */}
                {mode === 'edit' && (
                  <div className="grid grid-cols-2 gap-4 rounded-2xl border border-white/10 bg-black/40 p-3.5">
                    <div>
                      <div className="mb-1.5 flex justify-between text-[11px]">
                        <span className="text-[#CBD5E1]">
                          {lang === 'ar' ? 'قوة التغيير' : 'Strength'}
                        </span>
                        <span className="font-mono text-[#7DD3FC]">{strength.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={0.95}
                        step={0.05}
                        value={strength}
                        onChange={(e) => setStrength(Number(e.target.value))}
                        className="neon-slider w-full"
                      />
                    </div>
                    <div>
                      <div className="mb-1.5 flex justify-between text-[11px]">
                        <span className="text-[#CBD5E1]">
                          {lang === 'ar' ? 'الالتزام بالوصف' : 'Guidance'}
                        </span>
                        <span className="font-mono text-[#7DD3FC]">{guidance.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        min={3}
                        max={14}
                        step={0.5}
                        value={guidance}
                        onChange={(e) => setGuidance(Number(e.target.value))}
                        className="neon-slider w-full"
                      />
                    </div>
                  </div>
                )}

                {/* Advanced Collapsible */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((s) => !s)}
                    className="flex items-center gap-1.5 text-[11px] font-medium text-[#94A3B8] transition hover:text-[#7DD3FC]"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'ar' ? 'ضبط دقيق للتفاصيل (اختياري)' : 'Fine Tuning (Optional)'}
                    </span>
                  </button>

                  {showAdvanced && (
                    <div className="mt-3 space-y-3 rounded-2xl border border-white/10 bg-black/45 p-3.5">
                      <div className="grid grid-cols-2 gap-3">
                        {mode === 'generate' && (
                          <div>
                            <div className="mb-1 flex justify-between text-[11px]">
                              <span className="text-[#94A3B8]">
                                {lang === 'ar' ? 'دقة التفاصيل' : 'Detail Depth'}
                              </span>
                              <span className="text-[#7DD3FC]">{steps}</span>
                            </div>
                            <input
                              type="range"
                              min={4}
                              max={8}
                              step={1}
                              value={steps}
                              onChange={(e) => setSteps(Number(e.target.value))}
                              className="neon-slider w-full"
                            />
                          </div>
                        )}
                        <div>
                          <div className="mb-1 flex justify-between text-[11px]">
                            <span className="text-[#94A3B8]">Seed</span>
                            <button
                              type="button"
                              onClick={() => setSeed(Math.floor(Math.random() * 999999))}
                              className="flex items-center gap-1 text-[#7DD3FC] hover:underline"
                            >
                              <Shuffle className="h-3 w-3" />
                              <span>{seed}</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] text-[#94A3B8]">
                          {lang === 'ar' ? 'عناصر مستبعدة' : 'Excluded Elements'}
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={negativePrompt}
                          onChange={(e) => setNegativePrompt(e.target.value)}
                          className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-[#CBD5E1] outline-none focus:border-[#00E5FF]/55"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {errorMsg && (
                  <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                    {errorMsg}
                  </div>
                )}

                {/* Primary Electric Neon Blue CTA */}
                <button
                  type="button"
                  onClick={handleRunAI}
                  disabled={isGenerating}
                  className="btn-neon-luxury flex w-full items-center justify-center gap-2.5 rounded-2xl px-6 py-4 text-sm font-extrabold tracking-wide disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isGenerating ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-950 border-t-transparent" />
                      <span>
                        {lang === 'ar'
                          ? 'جاري نسج التحفة الفنية بالذكاء الاصطناعي...'
                          : 'Synthesizing Your Artwork...'}
                      </span>
                    </>
                  ) : (
                    <>
                      {mode === 'generate' ? (
                        <Wand2 className="h-4 w-4" />
                      ) : editSubMode === 'erase' ? (
                        <Eraser className="h-4 w-4" />
                      ) : (
                        <Paintbrush className="h-4 w-4" />
                      )}
                      <span>
                        {mode === 'generate'
                          ? lang === 'ar'
                            ? 'توليد الصورة بالذكاء الاصطناعي'
                            : 'Generate Masterpiece'
                          : editSubMode === 'erase'
                            ? lang === 'ar'
                              ? 'حذف العنصر المحدد الآن'
                              : 'Remove Marked Object'
                            : lang === 'ar'
                              ? 'تنفيذ التعديل الذكي'
                              : 'Apply AI Transformation'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </Tilt3DCard>
          </section>

          {/* RIGHT / 3D EXHIBITION STAGE (7 cols) */}
          <section ref={stageRef} className="md:col-span-7">
            <Tilt3DCard
              maxTilt={7}
              glare
              className="luxury-glass-elevated relative overflow-hidden rounded-[28px] p-5 sm:p-7"
            >
              {/* Neon Blue Corner Brackets in 3D Depth */}
              <div className="pointer-events-none absolute top-4 left-4 h-6 w-6 rounded-tl-lg border-t-2 border-l-2 border-[#00E5FF]/55" />
              <div className="pointer-events-none absolute top-4 right-4 h-6 w-6 rounded-tr-lg border-t-2 border-r-2 border-[#00E5FF]/55" />
              <div className="pointer-events-none absolute bottom-4 left-4 h-6 w-6 rounded-bl-lg border-b-2 border-l-2 border-[#00E5FF]/55" />
              <div className="pointer-events-none absolute right-4 bottom-4 h-6 w-6 rounded-br-lg border-r-2 border-b-2 border-[#00E5FF]/55" />

              {/* Exhibition Stage Top Bar */}
              <div className="depth-layer-1 mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-block h-2 w-2 rounded-full bg-[#00E5FF] shadow-[0_0_10px_#00E5FF]" />
                  <span className="text-xs font-semibold tracking-wider text-[#7DD3FC] uppercase">
                    {lang === 'ar' ? 'منصة العرض ثلاثية الأبعاد' : '3D EXHIBITION STAGE'}
                  </span>
                </div>

                {activeArtwork && (
                  <div className="flex items-center gap-2">
                    {activeArtwork.sourceImageUrl && (
                      <button
                        type="button"
                        onClick={() => setShowCompare((c) => !c)}
                        className="flex items-center gap-1.5 rounded-full border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3 py-1 text-[11px] font-semibold text-[#BAE6FD] transition hover:bg-[#00E5FF]/20"
                      >
                        <ArrowRightLeft className="h-3 w-3" />
                        <span>
                          {showCompare
                            ? lang === 'ar'
                              ? 'عرض النتيجة فقط'
                              : 'Result Only'
                            : lang === 'ar'
                              ? 'مقارنة قبل / بعد'
                              : 'Compare Before/After'}
                        </span>
                      </button>
                    )}

                    <span
                      className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                        activeArtwork.isDemo
                          ? 'border-sky-400/35 bg-sky-500/10 text-sky-200'
                          : 'border-[#00E5FF]/45 bg-[#00E5FF]/10 text-[#7DD3FC]'
                      }`}
                    >
                      {activeArtwork.isDemo
                        ? lang === 'ar'
                          ? 'معاينة فنية'
                          : 'Studio Preview'
                        : lang === 'ar'
                          ? 'دقة استوديو فائقة'
                          : 'Studio Render'}
                    </span>
                  </div>
                )}
              </div>

              {/* Main Visual Viewport */}
              <div
                style={
                  activeArtwork?.width && activeArtwork?.height
                    ? { aspectRatio: `${activeArtwork.width} / ${activeArtwork.height}` }
                    : undefined
                }
                className={`depth-layer-2 relative mx-auto ${
                  activeArtwork?.width && activeArtwork?.height
                    ? 'max-h-[540px] w-auto max-w-full'
                    : 'aspect-square w-full max-w-[540px]'
                } overflow-hidden rounded-2xl border border-[#00E5FF]/30 bg-[#03050A] shadow-[0_30px_80px_rgba(0,0,0,0.92)]`}
              >
                {isGenerating && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/75 backdrop-blur-sm">
                    <div className="animate-scan-beam pointer-events-none absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-[#00E5FF]/40 to-transparent" />
                    <BouncingPearLoader size={78} />
                    <p className="mt-3 text-sm font-semibold tracking-wide text-[#BAE6FD]">
                      {lang === 'ar'
                        ? 'الذكاء الاصطناعي ينحت الإضاءة والتفاصيل...'
                        : 'Sculpting light and fine detail...'}
                    </p>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      {references.length > 0
                        ? lang === 'ar'
                          ? `دمج ${references.length} صور مرجعية مع حفظ الملامح...`
                          : `Fusing ${references.length} references with identity lock...`
                        : lang === 'ar'
                          ? 'توجيه ذكي تلقائي لطلبك...'
                          : 'Autonomous intelligent scene routing...'}
                    </p>
                  </div>
                )}

                {activeArtwork ? (
                  activeArtwork.sourceImageUrl && showCompare ? (
                    <CompareSlider3D
                      beforeUrl={activeArtwork.sourceImageUrl}
                      afterUrl={activeArtwork.imageUrl}
                      width={activeArtwork.width}
                      height={activeArtwork.height}
                      lang={lang}
                    />
                  ) : (
                    <img
                      src={activeArtwork.imageUrl}
                      alt={activeArtwork.prompt}
                      className="h-full w-full object-contain transition-transform duration-700 hover:scale-[1.03]"
                    />
                  )
                ) : (
                  <div className="animate-float-slow flex h-full w-full flex-col items-center justify-center p-8 text-center">
                    <div className="mb-5">
                      <LittlePearLogo
                        size={88}
                        className="drop-shadow-[0_0_38px_rgba(0,229,255,0.38)]"
                      />
                    </div>
                    <h3 className="font-sans-clean text-neon-gradient text-2xl font-bold sm:text-3xl">
                      {lang === 'ar'
                        ? 'تحفتك القادمة بانتظارك في Little Pear'
                        : 'Your Next Masterpiece Awaits'}
                    </h3>
                    <p className="mt-2.5 max-w-md text-xs leading-relaxed text-[#94A3B8] sm:text-sm">
                      {lang === 'ar'
                        ? 'اكتب وصفاً إبداعياً أو ارفع حتى 5 صور مرجعية (أشخاص بملامحهم، أماكن، ملابس، إكسسوارات) وسيتولى المحرك الذكي إخراجها بدقة فائقة.'
                        : 'Describe your vision or upload up to 5 reference images (people, places, outfits, accessories) with strict facial & identity preservation.'}
                    </p>
                  </div>
                )}
              </div>

              {/* Exhibition Action Dock */}
              {activeArtwork && (
                <div className="depth-layer-1 mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-[#F1F5F9]">
                      {activeArtwork.prompt}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                      {activeArtwork.createdAt}
                      {activeArtwork.width && activeArtwork.height && (
                        <>
                          {' '}• <span dir="ltr" className="text-[#7DD3FC]">{activeArtwork.width}×{activeArtwork.height}</span>
                        </>
                      )}
                      {' '}• Seed #{activeArtwork.seed}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSendToEdit(activeArtwork)}
                      className="flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3.5 py-2 text-xs font-semibold text-[#BAE6FD] transition hover:bg-[#00E5FF]/25"
                    >
                      <Paintbrush className="h-3.5 w-3.5" />
                      <span>{lang === 'ar' ? 'تعديل هذه الصورة' : 'Edit This'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      className="rounded-xl border border-white/10 bg-white/[0.04] p-2 text-[#CBD5E1] transition hover:border-[#00E5FF]/45 hover:text-[#BAE6FD]"
                      title={lang === 'ar' ? 'معاينة مكبرة' : 'Expand'}
                    >
                      <Maximize2 className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownload(activeArtwork)}
                      className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-[#F1F5F9] transition hover:border-[#00E5FF] hover:text-[#BAE6FD]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{lang === 'ar' ? 'تحميل' : 'Save'}</span>
                    </button>
                  </div>
                </div>
              )}
            </Tilt3DCard>
          </section>
        </main>

        {/* 3D ARCHIVE EXHIBITION GALLERY */}
        {gallery.length > 0 && (
          <section className="mt-12">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-semibold tracking-[0.22em] text-[#00E5FF] uppercase">
                  {lang === 'ar' ? 'المعرض الشخصي' : 'CURATED ARCHIVE'}
                </span>
                <h2 className="text-xl font-bold text-[#F1F5F9]">
                  {lang === 'ar' ? 'أعمالك المولّدة والمعدّلة' : 'Your Session Creations'}
                </h2>
              </div>
              <span className="rounded-full border border-[#00E5FF]/30 bg-black/50 px-3 py-1 text-xs text-[#7DD3FC]">
                {gallery.length} {lang === 'ar' ? 'أعمال' : 'Works'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {gallery.map((item) => {
                const isSelected = activeArtwork?.id === item.id;
                return (
                  <Tilt3DCard
                    key={item.id}
                    maxTilt={11}
                    glare
                    className={`luxury-glass cursor-pointer overflow-hidden rounded-2xl p-2 transition ${
                      isSelected ? 'ring-2 ring-[#00E5FF]' : ''
                    }`}
                  >
                    <div
                      onClick={() => {
                        setActiveArtwork(item);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <div className="aspect-square overflow-hidden rounded-xl bg-black">
                        <img
                          src={item.imageUrl}
                          alt={item.prompt}
                          className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                        />
                      </div>
                      <div className="mt-2 px-1">
                        <p className="truncate text-[11px] font-medium text-[#F1F5F9]">
                          {item.prompt}
                        </p>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-[#94A3B8]">
                          <span>{item.createdAt}</span>
                          <span className="text-[#7DD3FC]">
                            {item.mode === 'generate'
                              ? lang === 'ar'
                                ? 'إبداع'
                                : 'CREATE'
                              : lang === 'ar'
                                ? 'تعديل'
                                : 'EDIT'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </Tilt3DCard>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Lightbox Modal */}
      {lightboxOpen && activeArtwork && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-xl"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-6 right-6 rounded-full border border-white/20 bg-black/60 p-2.5 text-[#F1F5F9] hover:border-[#00E5FF]"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={activeArtwork.imageUrl}
            alt={activeArtwork.prompt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[92vw] rounded-2xl border border-[#00E5FF]/45 shadow-[0_0_80px_rgba(0,229,255,0.28)]"
          />
        </div>
      )}

      {/* Guided Free Credit Onboarding Modal (post Google Sign-In) */}
      <OnboardingModal
        isOpen={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        authState={authState}
        lang={lang}
      />
    </div>
  );
}
