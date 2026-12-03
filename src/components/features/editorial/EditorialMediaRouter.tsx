import React from 'react';
import { useTranslation } from 'react-i18next';
import { FavoriteItem, NavigationTab, SupportedLocale } from '../../../types';
import { MediaSubRoute } from '../../../utils/appRouter';
import { MediaSubNavRail, NotFoundPage } from './EditorialShared';
import { MediaPortalHubPage } from './MediaPortalHubPage';
import { ArticlesPortalPage } from './ArticlesPortalPage';
import { ArticleReaderPage } from './ArticleReaderPage';
import { NewsPortalPage, NewsDetailPage } from './NewsPortalPages';
import {
  AudioCenterPage,
  AudioDetailPage,
  ReelsFeedPage,
  GalleryPortalPage,
  GalleryDetailPage,
} from './AudioReelsGalleryPages';
import {
  AnnouncementsPortalPage,
  AnnouncementDetailPage,
  EventsPortalPage,
  EventDetailPage,
} from './AnnouncementsEventsPages';
import { MediaLentaPage } from './MediaLentaPage';
import { MediaPostsPage, MediaPostDetailPage } from './MediaPostsPages';

interface EditorialMediaRouterProps {
  currentPath: string;
  mediaRoute: MediaSubRoute;
  favorites: FavoriteItem[];
  onNavigatePath: (path: string) => void;
  onToggleFavorite: (item: {
    id: string;
    type: 'ayah' | 'hadith' | 'dhikr' | 'article';
    title: string;
    subtitle: string;
    snippet: string;
    routeTab: NavigationTab;
    routeId: string;
  }) => void;
  isFavorited: (id: string) => boolean;
}

class EditorialErrorBoundary extends React.Component<
  { children: React.ReactNode; onNavigatePath: (p: string) => void },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; onNavigatePath: (p: string) => void }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-xl mx-auto py-16 text-center space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[#091813] dark:text-[#F7F4EC]">
            Sahifani yuklashda xatolik yuz berdi
          </h2>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onNavigatePath('/media');
            }}
            className="px-4 py-2.5 rounded-xl bg-[#064E3B] text-white text-sm font-semibold cursor-pointer"
          >
            Media Markazga qaytish
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export const EditorialMediaRouter: React.FC<EditorialMediaRouterProps> = ({
  currentPath,
  mediaRoute,
  favorites,
  onNavigatePath,
  onToggleFavorite,
  isFavorited,
}) => {
  const { i18n } = useTranslation();
  const locale = (i18n.language as SupportedLocale) || 'uz-Latn';

  const renderContent = () => {
    switch (mediaRoute.view) {
      case 'hub':
        return <MediaPortalHubPage onNavigatePath={onNavigatePath} />;
      case 'lenta':
        return (
          <MediaLentaPage
            locale={locale}
            onNavigatePath={onNavigatePath}
            onToggleFavorite={onToggleFavorite}
            isFavorited={isFavorited}
          />
        );
      case 'posts':
        return (
          <MediaPostsPage
            initialTab={mediaRoute.initialTab || 'all'}
            locale={locale}
            onNavigatePath={onNavigatePath}
            onToggleFavorite={onToggleFavorite}
            isFavorited={isFavorited}
          />
        );
      case 'post_detail':
        return (
          <MediaPostDetailPage
            slug={mediaRoute.slug}
            locale={locale}
            onNavigatePath={onNavigatePath}
            onToggleFavorite={onToggleFavorite}
            isFavorited={isFavorited}
          />
        );
      case 'articles':
        return (
          <ArticlesPortalPage
            categorySlug={mediaRoute.categorySlug}
            sectionTag={mediaRoute.sectionTag}
            preset={mediaRoute.preset}
            favorites={favorites}
            onNavigatePath={onNavigatePath}
          />
        );
      case 'article_detail':
        return (
          <ArticleReaderPage
            slug={mediaRoute.slug}
            onNavigatePath={onNavigatePath}
            onToggleFavorite={onToggleFavorite}
            isFavorited={isFavorited}
          />
        );
      case 'news':
        return <NewsPortalPage locale={locale} onNavigatePath={onNavigatePath} />;
      case 'news_detail':
        return <NewsDetailPage slug={mediaRoute.slug} locale={locale} onNavigatePath={onNavigatePath} />;
      case 'audio':
        return <AudioCenterPage locale={locale} onNavigatePath={onNavigatePath} />;
      case 'audio_detail':
        return <AudioDetailPage slug={mediaRoute.slug} locale={locale} onNavigatePath={onNavigatePath} />;
      case 'reels':
        return <ReelsFeedPage locale={locale} onNavigatePath={onNavigatePath} />;
      case 'reel_detail':
        return <ReelsFeedPage slug={mediaRoute.slug} locale={locale} onNavigatePath={onNavigatePath} />;
      case 'gallery':
        return <GalleryPortalPage kind={mediaRoute.kind} locale={locale} onNavigatePath={onNavigatePath} />;
      case 'gallery_detail':
        return <GalleryDetailPage slug={mediaRoute.slug} locale={locale} onNavigatePath={onNavigatePath} />;
      case 'announcements':
        return <AnnouncementsPortalPage locale={locale} onNavigatePath={onNavigatePath} />;
      case 'announcement_detail':
        return <AnnouncementDetailPage slug={mediaRoute.slug} locale={locale} onNavigatePath={onNavigatePath} />;
      case 'events':
        return <EventsPortalPage locale={locale} onNavigatePath={onNavigatePath} />;
      case 'event_detail':
        return <EventDetailPage slug={mediaRoute.slug} locale={locale} onNavigatePath={onNavigatePath} />;
      default:
        return <NotFoundPage pathname={currentPath} onNavigatePath={onNavigatePath} />;
    }
  };

  return (
    <EditorialErrorBoundary onNavigatePath={onNavigatePath}>
      <div className="space-y-6">
        <MediaSubNavRail currentPath={currentPath} locale={locale} onNavigatePath={onNavigatePath} />
        {renderContent()}
      </div>
    </EditorialErrorBoundary>
  );
};
