import React from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Gift, X } from 'lucide-react';
import { LittlePearLogo } from './LittlePearLogo';
import { AuthState, Language } from '../types';

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  authState: AuthState;
  lang: Language;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onClose,
  authState,
  lang,
}) => {
  if (!isOpen || !authState.user) return null;

  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="luxury-glass-elevated relative w-full max-w-md rounded-3xl p-6 sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className={`absolute top-5 ${isAr ? 'left-5' : 'right-5'} rounded-full border border-white/10 p-2 text-[#94A3B8] transition hover:border-[#00E5FF]/50 hover:text-[#F1F5F9]`}
        >
          <X className="h-4 w-4" />
        </button>

        {/* Welcome Header */}
        <div className="mb-5 flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#00E5FF]/45 bg-gradient-to-br from-[#00E5FF]/25 to-transparent text-[#BAE6FD]">
            <Gift className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-semibold tracking-[0.2em] text-[#00E5FF] uppercase">
              {isAr ? 'مرحباً بك في Little Pear' : 'WELCOME TO LITTLE PEAR'}
            </span>
            <h2 className="mt-0.5 text-lg font-bold text-[#F1F5F9]">
              {isAr
                ? `أهلاً ${authState.user.name} — تفعيل الكوتا اليومية`
                : `Welcome ${authState.user.name} — Daily Free Credits`}
            </h2>
          </div>
        </div>

        {/* Question Card */}
        <div className="mb-6 space-y-3 rounded-2xl border border-[#00E5FF]/20 bg-black/45 p-4 text-sm leading-relaxed text-[#CBD5E1]">
          <p>
            {isAr ? (
              <>
                يمكنك تفعيل <strong className="text-[#7DD3FC]">نظام الكوتا اليومية المجانية</strong>{' '}
                الخاص بحسابك لتوليد وتعديل الصور بالذكاء الاصطناعي يومياً مجاناً والعودة تلقائياً
                إلى Little Pear.
              </>
            ) : (
              <>
                You can activate your personal{' '}
                <strong className="text-[#7DD3FC]">daily free credit quota</strong> for AI image
                generation and editing, and automatically return straight to Little Pear.
              </>
            )}
          </p>
          <p className="font-bold text-[#F1F5F9]">
            {isAr ? 'هل تود تفعيل نظام الكوتا اليومية المجانية الآن؟' : 'Would you like to activate your daily free credits now?'}
          </p>
        </div>

        {authState.providerConnected ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3.5 text-xs text-emerald-200">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                {isAr
                  ? 'تم تفعيل رصيدك اليومي المجاني بنجاح!'
                  : 'Your daily free credits are active!'}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-emerald-500/20 px-3 py-1 font-semibold hover:bg-emerald-500/30"
              >
                {isAr ? 'ابدأ الآن' : 'Start'}
              </button>
            </div>
            {authState.quota && (
              <div className="flex items-center justify-between rounded-xl border border-emerald-400/25 bg-black/30 px-3 py-2 text-[11px]">
                <span className="text-emerald-200/90">
                  {isAr ? 'الرصيد اليومي المتاح الآن:' : 'Available Daily Balance:'}
                </span>
                <span className="font-bold text-emerald-300" dir="ltr">
                  {authState.quota.remainingNeurons.toLocaleString()} /{' '}
                  {authState.quota.dailyLimit.toLocaleString()}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <a
              href="/api/auth/provider"
              className="btn-neon-luxury flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-extrabold"
            >
              <LittlePearLogo size={16} />
              <span>{isAr ? 'نعم، فعّل الكوتا اليومية المجانية' : 'Yes, Activate Daily Free Credits'}</span>
              <ArrowIcon className="h-4 w-4" />
            </a>

            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl border border-white/10 bg-white/[0.03] py-2.5 text-xs font-medium text-[#94A3B8] transition hover:border-white/25 hover:text-[#F1F5F9]"
            >
              {isAr ? 'لاحقاً — المتابعة إلى الاستوديو' : 'Later — Continue to Studio'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
