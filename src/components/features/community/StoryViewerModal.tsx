import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Flag,
  Pause,
  Play,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { CommunityStory } from '../../../types/community';
import { communityApi, formatTashkentDateTime, markStorySeenLocally } from '../../../utils/communityClient';

interface StoryViewerModalProps {
  stories: CommunityStory[];
  initialIndex: number;
  currentUserId: string;
  isStaffAdmin: boolean;
  onClose: () => void;
  onStoryUpdated: (story: CommunityStory) => void;
  onNavigatePath?: (path: string) => void;
}

const STORY_DURATION_MS = 6500;
const QUICK_REACTIONS = ['❤️', '🤲', '👏', '🔥', '✨'];

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  stories,
  initialIndex,
  currentUserId,
  isStaffAdmin,
  onClose,
  onStoryUpdated,
  onNavigatePath,
}) => {
  const [index, setIndex] = useState(Math.max(0, Math.min(initialIndex, stories.length - 1)));
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [showViewers, setShowViewers] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const viewedSetRef = useRef<Set<string>>(new Set());

  const story = stories[index];

  useEffect(() => {
    if (!story) return;
    setProgress(0);
    setShowViewers(false);
    markStorySeenLocally(story.id);
    if (!viewedSetRef.current.has(story.id)) {
      viewedSetRef.current.add(story.id);
      communityApi
        .viewStory(story.id)
        .then((res) => {
          if (res.story) onStoryUpdated(res.story);
        })
        .catch(() => {});
    }
  }, [story?.id]);

  useEffect(() => {
    if (!story || paused || showViewers) return;
    const stepMs = 80;
    const increment = (stepMs / STORY_DURATION_MS) * 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + increment >= 100) {
          if (index < stories.length - 1) {
            setIndex((i) => i + 1);
            return 0;
          }
          onClose();
          return 100;
        }
        return prev + increment;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [index, paused, showViewers, stories.length, story, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(stories.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
      if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, stories.length]);

  if (!story) return null;

  const canSeeViewerList = story.authorId === currentUserId || isStaffAdmin;

  const handleReact = async (emoji: string) => {
    try {
      const res = await communityApi.reactStory(story.id, emoji);
      if (res.story) onStoryUpdated(res.story);
      setFeedback(`Reaksiya yuborildi ${emoji}`);
      window.setTimeout(() => setFeedback(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      const res = await communityApi.replyStory(story.id, replyText.trim());
      if (res.story) onStoryUpdated(res.story);
      setReplyText('');
      setFeedback('Javobingiz yuborildi');
      window.setTimeout(() => setFeedback(null), 1800);
    } catch (err: any) {
      setFeedback(err?.message || 'Xatolik');
    } finally {
      setSendingReply(false);
    }
  };

  const handleReport = async () => {
    try {
      await communityApi.submitReport({
        targetType: 'story',
        targetId: story.id,
        reason: 'Nomaqbul Story kontenti',
      });
      setFeedback('Shikoyat moderatorlarga yuborildi.');
      window.setTimeout(() => setFeedback(null), 2200);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/92 backdrop-blur-md flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Story koʻrish"
    >
      <div className="relative w-full h-full sm:h-[90vh] sm:max-w-[430px] sm:rounded-3xl overflow-hidden bg-[#06140F] border border-white/10 flex flex-col shadow-2xl">
        {/* Progress Bars */}
        <div className="absolute top-0 inset-x-0 z-30 p-3 pt-3.5 bg-gradient-to-b from-black/70 via-black/30 to-transparent space-y-2.5">
          <div className="flex items-center gap-1">
            {stories.map((st, idx) => (
              <div key={st.id} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full bg-[#C8A85E] transition-all duration-75"
                  style={{
                    width: idx < index ? '100%' : idx === index ? `${progress}%` : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          {/* Header */}
          <div className="flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full overflow-hidden border border-[#C8A85E]/70 bg-[#064E3B] flex items-center justify-center shrink-0">
                {story.authorAvatarUrl ? (
                  <img src={story.authorAvatarUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-xs font-bold">{story.authorDisplayName.slice(0, 2).toUpperCase()}</span>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold truncate">{story.authorDisplayName}</span>
                  {story.isAdminStory && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#C8A85E] text-[#071410] text-[10px] font-bold">
                      <ShieldCheck className="w-3 h-3" />
                      Rasmiy
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-white/70">{formatTashkentDateTime(story.createdAt)}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center text-white cursor-pointer"
                aria-label={paused ? 'Davom ettirish' : 'Pauza'}
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleReport}
                className="w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center text-white/80 cursor-pointer"
                title="Shikoyat qilish"
              >
                <Flag className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center text-white cursor-pointer"
                aria-label="Yopish"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Main Story Canvas */}
        <div
          className="relative flex-1 flex items-center justify-center overflow-hidden select-none"
          style={
            story.mediaType === 'text'
              ? { background: story.bgGradient || 'linear-gradient(135deg, #064E3B 0%, #0D3A2D 55%, #8A6A2C 100%)' }
              : undefined
          }
        >
          {story.mediaType === 'image' && story.mediaUrl && (
            <img src={story.mediaUrl} alt={story.text || 'Story'} className="w-full h-full object-cover" />
          )}
          {story.mediaType === 'video' && story.mediaUrl && (
            <video
              src={story.mediaUrl}
              autoPlay
              playsInline
              loop
              controls
              className="w-full h-full object-contain bg-black"
            />
          )}
          {story.text && (
            <div
              className={
                story.mediaType === 'text'
                  ? 'px-7 text-center text-white font-serif text-xl sm:text-2xl leading-relaxed drop-shadow-md'
                  : 'absolute bottom-24 inset-x-4 p-3.5 rounded-2xl bg-black/55 backdrop-blur-md text-white text-sm text-center'
              }
            >
              {story.text}
            </div>
          )}

          {story.linkUrl && (
            <div className="absolute bottom-6 inset-x-4 z-20 flex justify-center">
              {story.linkUrl.startsWith('/') && onNavigatePath ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigatePath(story.linkUrl!);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C8A85E] text-[#071410] text-xs font-bold shadow-lg cursor-pointer"
                >
                  <span>{story.linkLabel || 'Batafsil koʻrish'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              ) : (
                <a
                  href={story.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C8A85E] text-[#071410] text-xs font-bold shadow-lg"
                >
                  <span>{story.linkLabel || 'Havolani ochish'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {/* Prev / Next Navigation Buttons */}
          {index > 0 && (
            <button
              type="button"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/35 hover:bg-black/60 text-white flex items-center justify-center cursor-pointer"
              aria-label="Oldingi Story"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          {index < stories.length - 1 && (
            <button
              type="button"
              onClick={() => setIndex((i) => Math.min(stories.length - 1, i + 1))}
              className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/35 hover:bg-black/60 text-white flex items-center justify-center cursor-pointer"
              aria-label="Keyingi Story"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Feedback Toast */}
        {feedback && (
          <div className="absolute top-24 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full bg-black/80 text-white text-xs font-medium">
            {feedback}
          </div>
        )}

        {/* Footer Controls: Reactions, Reply & Viewer List */}
        <div className="p-3 bg-[#071611] border-t border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => void handleReact(emoji)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-base flex items-center justify-center cursor-pointer transition-transform active:scale-90"
                >
                  {emoji}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => canSeeViewerList && setShowViewers((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs text-white/85 ${
                canSeeViewerList ? 'bg-white/10 hover:bg-white/20 cursor-pointer' : 'opacity-75 cursor-default'
              }`}
            >
              <Eye className="w-3.5 h-3.5 text-[#C8A85E]" />
              <span className="font-mono-numbers">{story.views.length}</span>
            </button>
          </div>

          <form onSubmit={handleSendReply} className="flex items-center gap-2">
            <input
              type="text"
              value={replyText}
              onFocus={() => setPaused(true)}
              onBlur={() => setPaused(false)}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Storyga javob yozing..."
              className="flex-1 px-3.5 py-2 min-h-[40px] rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/50 focus:outline-none focus:border-[#C8A85E]"
            />
            <button
              type="submit"
              disabled={sendingReply || !replyText.trim()}
              className="w-10 h-10 rounded-xl bg-[#064E3B] hover:bg-[#059669] text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
              aria-label="Yuborish"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Viewers Drawer (Author & Admin) */}
        {showViewers && canSeeViewerList && (
          <div className="absolute inset-x-0 bottom-0 z-40 max-h-[55%] bg-[#091C16] border-t border-white/15 rounded-t-2xl p-4 flex flex-col">
            <div className="flex items-center justify-between pb-2.5 border-b border-white/10">
              <h4 className="text-sm font-bold text-white">
                Koʻrganlar ({story.views.length}) · Reaksiyalar ({story.reactions.length})
              </h4>
              <button
                type="button"
                onClick={() => setShowViewers(false)}
                className="text-white/70 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto py-2 space-y-2 text-xs text-white/85">
              {story.views.length === 0 ? (
                <p className="text-white/50 py-3 text-center">Hozircha hech kim koʻrmagan.</p>
              ) : (
                story.views.map((v) => (
                  <div key={v.userId} className="flex items-center justify-between py-1">
                    <span className="font-medium">{v.displayName}</span>
                    <span className="text-white/50">{formatTashkentDateTime(v.viewedAt)}</span>
                  </div>
                ))
              )}
              {story.replies.length > 0 && (
                <div className="pt-2 border-t border-white/10 space-y-1.5">
                  <p className="font-bold text-[#C8A85E]">Javoblar ({story.replies.length})</p>
                  {story.replies.map((r) => (
                    <div key={r.id} className="p-2 rounded-lg bg-white/5">
                      <span className="font-semibold">{r.displayName}: </span>
                      <span>{r.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
