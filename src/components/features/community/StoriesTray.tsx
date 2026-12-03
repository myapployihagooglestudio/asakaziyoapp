import React, { useCallback, useEffect, useState } from 'react';
import { Plus, ShieldCheck, Sparkles } from 'lucide-react';
import type { CommunityStory } from '../../../types/community';
import {
  communityApi,
  getOrCreateLocalCommunityIdentity,
  getSeenStoryIds,
} from '../../../utils/communityClient';
import { StoryViewerModal } from './StoryViewerModal';
import { StoryComposerModal } from './StoryComposerModal';

interface StoriesTrayProps {
  compact?: boolean;
  onNavigatePath?: (path: string) => void;
  externalStories?: CommunityStory[];
  externalIsStaffAdmin?: boolean;
  onStoriesChange?: (stories: CommunityStory[]) => void;
}

export const StoriesTray: React.FC<StoriesTrayProps> = ({
  compact = false,
  onNavigatePath,
  externalStories,
  externalIsStaffAdmin,
  onStoriesChange,
}) => {
  const [stories, setStories] = useState<CommunityStory[]>(externalStories || []);
  const [isStaffAdmin, setIsStaffAdmin] = useState(Boolean(externalIsStaffAdmin));
  const [seenIds, setSeenIds] = useState<Set<string>>(() => getSeenStoryIds());
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);

  const identity = getOrCreateLocalCommunityIdentity();

  const loadStories = useCallback(async () => {
    try {
      const boot = await communityApi.bootstrap();
      setStories(boot.stories || []);
      setIsStaffAdmin(Boolean(boot.isStaffAdmin));
      onStoriesChange?.(boot.stories || []);
    } catch {
      // keep existing stories gracefully
    }
  }, [onStoriesChange]);

  useEffect(() => {
    if (externalStories) {
      setStories(externalStories);
      if (typeof externalIsStaffAdmin === 'boolean') setIsStaffAdmin(externalIsStaffAdmin);
      return;
    }
    void loadStories();
  }, [externalStories, externalIsStaffAdmin, loadStories]);

  const handleStoryUpdated = (updated: CommunityStory) => {
    setStories((prev) => {
      const next = prev.map((s) => (s.id === updated.id ? updated : s));
      onStoriesChange?.(next);
      return next;
    });
    setSeenIds(getSeenStoryIds());
  };

  const handleCreated = (created: CommunityStory) => {
    setStories((prev) => {
      const next = [created, ...prev];
      onStoriesChange?.(next);
      return next;
    });
  };

  return (
    <section
      aria-label="Hamjamiyat Stories"
      className={
        compact
          ? 'w-full'
          : 'rounded-2xl border border-[#064E3B]/12 dark:border-white/[0.08] bg-white/90 dark:bg-[#0B1C16]/90 p-3.5 sm:p-4 shadow-sm'
      }
    >
      <div className="flex items-center justify-between mb-2.5 px-1">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#C8A85E]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#064E3B] dark:text-[#C8A85E]">
            ASAKA ZIYO Stories
          </span>
        </div>
        {onNavigatePath && !compact && (
          <button
            type="button"
            onClick={() => onNavigatePath('/community')}
            className="text-xs font-semibold text-[#064E3B] dark:text-[#5EEAD4] hover:underline cursor-pointer"
          >
            Hamjamiyatga oʻtish →
          </button>
        )}
      </div>

      <div className="flex items-start gap-3.5 overflow-x-auto pb-1 scrollbar-thin">
        {/* Add Story Button */}
        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          className="flex flex-col items-center gap-1.5 shrink-0 w-[72px] group cursor-pointer"
        >
          <div className="w-[62px] h-[62px] rounded-full p-[2.5px] border-2 border-dashed border-[#064E3B]/45 dark:border-[#C8A85E]/55 group-hover:border-[#064E3B] dark:group-hover:border-[#C8A85E] transition-colors flex items-center justify-center bg-[#064E3B]/6 dark:bg-white/[0.04]">
            <Plus className="w-6 h-6 text-[#064E3B] dark:text-[#C8A85E]" />
          </div>
          <span className="text-[11px] font-semibold text-[#091813] dark:text-[#EAE6DB] truncate w-full text-center">
            Qoʻshish
          </span>
        </button>

        {/* Story Items */}
        {stories.map((story, idx) => {
          const isSeen = seenIds.has(story.id) || story.views.some((v) => v.userId === identity.userId);
          return (
            <button
              key={story.id}
              type="button"
              onClick={() => setViewerIndex(idx)}
              className="flex flex-col items-center gap-1.5 shrink-0 w-[74px] group cursor-pointer"
            >
              <div
                className={`relative w-[62px] h-[62px] rounded-full p-[2.5px] transition-transform group-hover:scale-105 ${
                  story.isAdminStory
                    ? 'bg-gradient-to-tr from-[#064E3B] via-[#C8A85E] to-[#10B981]'
                    : isSeen
                    ? 'bg-stone-300 dark:bg-white/20'
                    : 'bg-gradient-to-tr from-[#059669] via-[#10B981] to-[#C8A85E]'
                }`}
              >
                <div className="w-full h-full rounded-full overflow-hidden border-2 border-white dark:border-[#0B1C16] bg-[#064E3B] flex items-center justify-center">
                  {story.mediaType === 'image' && story.mediaUrl ? (
                    <img src={story.mediaUrl} alt={story.authorDisplayName} className="w-full h-full object-cover" />
                  ) : story.authorAvatarUrl ? (
                    <img src={story.authorAvatarUrl} alt={story.authorDisplayName} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xs font-bold text-[#F7F4EC]">
                      {story.authorDisplayName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                {story.isAdminStory && (
                  <span
                    className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#C8A85E] text-[#071410] border-2 border-white dark:border-[#0B1C16] flex items-center justify-center"
                    title="Rasmiy ASAKA ZIYO Story"
                  >
                    <ShieldCheck className="w-3 h-3" />
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium text-[#2A3F38] dark:text-[#C5D5CE] truncate w-full text-center">
                {story.isAdminStory ? 'ASAKA ZIYO' : story.authorDisplayName}
              </span>
            </button>
          );
        })}
      </div>

      {viewerIndex !== null && stories.length > 0 && (
        <StoryViewerModal
          stories={stories}
          initialIndex={viewerIndex}
          currentUserId={identity.userId}
          isStaffAdmin={isStaffAdmin}
          onClose={() => {
            setViewerIndex(null);
            setSeenIds(getSeenStoryIds());
          }}
          onStoryUpdated={handleStoryUpdated}
          onNavigatePath={onNavigatePath}
        />
      )}

      {composerOpen && (
        <StoryComposerModal
          isStaffAdmin={isStaffAdmin}
          onClose={() => setComposerOpen(false)}
          onCreated={handleCreated}
        />
      )}
    </section>
  );
};
