import React, { useState } from 'react';
import { Image as ImageIcon, Link2, ShieldCheck, Type, Video, X } from 'lucide-react';
import type { CommunityStory, StoryPrivacySetting } from '../../../types/community';
import { communityApi } from '../../../utils/communityClient';

interface StoryComposerModalProps {
  isStaffAdmin: boolean;
  onClose: () => void;
  onCreated: (story: CommunityStory) => void;
}

const GRADIENTS = [
  'linear-gradient(135deg, #064E3B 0%, #0D3A2D 55%, #8A6A2C 100%)',
  'linear-gradient(135deg, #0F172A 0%, #064E3B 60%, #10B981 100%)',
  'linear-gradient(135deg, #3B2F1E 0%, #8A6A2C 55%, #C8A85E 100%)',
  'linear-gradient(135deg, #1E1B4B 0%, #312E81 55%, #064E3B 100%)',
];

export const StoryComposerModal: React.FC<StoryComposerModalProps> = ({
  isStaffAdmin,
  onClose,
  onCreated,
}) => {
  const [mediaType, setMediaType] = useState<'text' | 'image' | 'video'>('text');
  const [text, setText] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [bgGradient, setBgGradient] = useState(GRADIENTS[0]);
  const [privacy, setPrivacy] = useState<StoryPrivacySetting>('all');
  const [isAdminStory, setIsAdminStory] = useState(false);
  const [durationHours, setDurationHours] = useState(48);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mediaType === 'text' && !text.trim()) {
      setError('Story matnini kiriting.');
      return;
    }
    if ((mediaType === 'image' || mediaType === 'video') && !mediaUrl.trim()) {
      setError('Rasm yoki video havolasini kiriting.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await communityApi.createStory({
        mediaType,
        text: text.trim() || undefined,
        mediaUrl: mediaUrl.trim() || undefined,
        bgGradient,
        linkUrl: linkUrl.trim() || undefined,
        linkLabel: linkLabel.trim() || undefined,
        privacy,
        isAdminStory: isStaffAdmin ? isAdminStory : false,
        durationHours: isStaffAdmin && isAdminStory ? durationHours : 24,
      });
      onCreated(res.story);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Story joylab boʻlmadi');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[125] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#0B1C16] border border-[#064E3B]/15 dark:border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#064E3B]/10 dark:border-white/10">
          <h3 className="font-serif text-lg font-bold text-[#091813] dark:text-[#F7F4EC]">
            Yangi Story qoʻshish
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Type selector */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'text', label: 'Matn', icon: Type },
              { id: 'image', label: 'Rasm', icon: ImageIcon },
              { id: 'video', label: 'Video', icon: Video },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMediaType(item.id as any)}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    mediaType === item.id
                      ? 'bg-[#064E3B] text-white border-[#064E3B]'
                      : 'border-stone-200 dark:border-white/15 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {mediaType === 'text' && (
            <div className="space-y-2">
              <div
                className="rounded-2xl p-6 min-h-[150px] flex items-center justify-center text-center text-white font-serif text-lg"
                style={{ background: bgGradient }}
              >
                {text.trim() || 'Story matningiz shu yerda koʻrinadi...'}
              </div>
              <div className="flex items-center gap-2">
                {GRADIENTS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setBgGradient(g)}
                    className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                      bgGradient === g ? 'border-[#C8A85E] scale-110' : 'border-transparent'
                    }`}
                    style={{ background: g }}
                    aria-label="Fon rangi"
                  />
                ))}
              </div>
            </div>
          )}

          {(mediaType === 'image' || mediaType === 'video') && (
            <div>
              <label className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                {mediaType === 'image' ? 'Rasm URL havolasi' : 'Video MP4 URL havolasi'}
              </label>
              <input
                type="url"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510] text-sm"
              />
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-stone-600 dark:text-stone-300">
              {mediaType === 'text' ? 'Story matni' : 'Izoh (ixtiyoriy)'}
            </label>
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              placeholder="Foydali fikr, eslatma yoki eʼlon yozing..."
              className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-stone-600 dark:text-stone-300 flex items-center gap-1">
                <Link2 className="w-3.5 h-3.5" />
                <span>Havola (ixtiyoriy)</span>
              </label>
              <input
                type="text"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="/community yoki https://..."
                className="mt-1 w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510] text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                Tugma nomi
              </label>
              <input
                type="text"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Batafsil"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510] text-xs"
              />
            </div>
          </div>

          {/* Privacy Setting */}
          {!isAdminStory && (
            <div>
              <label className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                Kimlar koʻra oladi? (24 soatdan keyin arxivingizda saqlanadi)
              </label>
              <select
                value={privacy}
                onChange={(e) => setPrivacy(e.target.value as StoryPrivacySetting)}
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510] text-sm"
              >
                <option value="all">Barcha foydalanuvchilar</option>
                <option value="followers">Faqat obunachilar</option>
                <option value="self">Faqat oʻzim (shaxsiy arxiv)</option>
              </select>
            </div>
          )}

          {/* Admin Story Toggle */}
          {isStaffAdmin && (
            <div className="p-3.5 rounded-2xl bg-[#064E3B]/8 dark:bg-[#C8A85E]/10 border border-[#064E3B]/20 dark:border-[#C8A85E]/25 space-y-2.5">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAdminStory}
                  onChange={(e) => setIsAdminStory(e.target.checked)}
                  className="w-4 h-4 accent-[#064E3B]"
                />
                <span className="text-xs font-bold text-[#064E3B] dark:text-[#C8A85E] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>ASAKA ZIYO Rasmiy Admin Story sifatida joylash</span>
                </span>
              </label>
              {isAdminStory && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-stone-600 dark:text-stone-300">Faollik muddati (soat):</span>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={durationHours}
                    onChange={(e) => setDurationHours(Number(e.target.value) || 48)}
                    className="w-20 px-2 py-1 rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#071510]"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-[#064E3B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Joylanmoqda...' : 'Storyni joylash'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
