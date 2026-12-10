import React, { Suspense, lazy } from 'react';
import type { ZiyoSubRoute } from '../../../types/ziyoDigitalLife';
import { ZiyoDigitalLifeHubView } from './ZiyoDigitalLifeHubView';

const ZiyoBookingView = lazy(() => import('./ZiyoBookingView').then((m) => ({ default: m.ZiyoBookingView })));
const ZiyoLanguagesView = lazy(() => import('./ZiyoLanguagesView').then((m) => ({ default: m.ZiyoLanguagesView })));
const ZiyoMahallaView = lazy(() => import('./ZiyoMahallaView').then((m) => ({ default: m.ZiyoMahallaView })));
const ZiyoVolunteerView = lazy(() => import('./ZiyoVolunteerView').then((m) => ({ default: m.ZiyoVolunteerView })));
const ZiyoKidsView = lazy(() => import('./ZiyoKidsView').then((m) => ({ default: m.ZiyoKidsView })));
const ZiyoFinanceView = lazy(() => import('./ZiyoFinanceView').then((m) => ({ default: m.ZiyoFinanceView })));
const ZiyoVaultView = lazy(() => import('./ZiyoVaultView').then((m) => ({ default: m.ZiyoVaultView })));

export const ZiyoDigitalLifeRouter: React.FC<{
  route: ZiyoSubRoute;
  onNavigatePath: (path: string) => void;
}> = ({ route, onNavigatePath }) => {
  if (route.view === 'hub') {
    return <ZiyoDigitalLifeHubView onNavigatePath={onNavigatePath} />;
  }

  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 py-12 space-y-4">
          <div className="h-8 w-56 rounded-lg bg-stone-200/60 dark:bg-white/5 animate-pulse" />
          <div className="h-44 rounded-xl bg-stone-200/60 dark:bg-white/5 animate-pulse" />
        </div>
      }
    >
      {route.view === 'booking' && <ZiyoBookingView onNavigatePath={onNavigatePath} />}
      {route.view === 'languages' && <ZiyoLanguagesView onNavigatePath={onNavigatePath} />}
      {route.view === 'mahalla' && <ZiyoMahallaView onNavigatePath={onNavigatePath} />}
      {route.view === 'volunteer' && <ZiyoVolunteerView onNavigatePath={onNavigatePath} />}
      {route.view === 'kids' && <ZiyoKidsView onNavigatePath={onNavigatePath} />}
      {route.view === 'finance' && <ZiyoFinanceView onNavigatePath={onNavigatePath} />}
      {route.view === 'vault' && <ZiyoVaultView onNavigatePath={onNavigatePath} />}
    </Suspense>
  );
};
