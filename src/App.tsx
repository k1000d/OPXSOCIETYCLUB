import { useEffect, useState } from 'react';
import { AccessModal } from './components/AccessModal';
import { FileUploadModal } from './components/FileUploadModal';
import { Footer } from './components/Footer';
import { ArtworkMode, GenerativeBackdrop } from './components/GenerativeBackdrop';
import { Header } from './components/Header';
import { ConfirmProvider } from './components/ConfirmDialogContext';
import { PlatformDataProvider, usePlatformData } from './lib/platformDataContext';
import { SessionProvider } from './lib/sessionContext';
import { AdminPage } from './pages/AdminPage';
import { ArchivePage } from './pages/ArchivePage';
import { CollectivePage } from './pages/CollectivePage';
import { HomePage } from './pages/HomePage';
import { LabPage } from './pages/LabPage';
import { NetArtPage } from './pages/NetArtPage';
import { WorkshopsPage } from './pages/WorkshopsPage';
import { RouteSection } from './types/platform';

function parseHashRoute(): { section: RouteSection; param: string | null } {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [pathPart] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const head = (parts[0] || 'home') as RouteSection;
  const valid: RouteSection[] = [
    'home',
    'archive',
    'workshops',
    'lab',
    'net-art',
    'collective',
    'admin',
  ];
  return {
    section: valid.includes(head) ? head : 'home',
    param: parts[1] || null,
  };
}

function PlatformShell() {
  const { settings } = usePlatformData();
  const [route, setRoute] = useState(parseHashRoute);
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [uploadFolderId, setUploadFolderId] = useState<string | null>(null);
  const [artworkMode, setArtworkMode] = useState<ArtworkMode>('wave');
  const [generativeEnabled, setGenerativeEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return true;
  });

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = (section: RouteSection, param?: string) => {
    const nextHash = param ? `#/${section}/${param}` : `#/${section}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    } else {
      setRoute({ section, param: param || null });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isHome = route.section === 'home';

  return (
    <div className="relative flex min-h-screen flex-col bg-black text-white">
      <GenerativeBackdrop
        enabled={generativeEnabled}
        mode={isHome ? artworkMode : 'wave'}
        interactive={isHome}
        accentColor={settings.accent_color}
      />

      <Header
        activeSection={route.section}
        onNavigate={(s) => navigate(s)}
        onOpenAccessModal={() => setAccessModalOpen(true)}
      />

      <main className="relative z-10 mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-3 py-6 sm:px-6 sm:py-10">
        {route.section === 'home' && (
          <HomePage
            artworkMode={artworkMode}
            onChangeArtworkMode={(m) => {
              setArtworkMode(m);
              if (m !== 'off' && !generativeEnabled) setGenerativeEnabled(true);
            }}
            onNavigate={(s) => navigate(s)}
          />
        )}
        {route.section === 'archive' && (
          <ArchivePage
            onOpenUpload={(folderId) => setUploadFolderId(folderId)}
            onOpenAccess={() => setAccessModalOpen(true)}
          />
        )}
        {route.section === 'workshops' && (
          <WorkshopsPage
            initialSlug={route.param}
            onOpenUpload={(folderId) => setUploadFolderId(folderId)}
            onOpenAccess={() => setAccessModalOpen(true)}
          />
        )}
        {route.section === 'lab' && <LabPage />}
        {route.section === 'net-art' && <NetArtPage />}
        {route.section === 'collective' && <CollectivePage />}
        {route.section === 'admin' && (
          <AdminPage
            onOpenAccess={() => setAccessModalOpen(true)}
            onNavigate={(s) => navigate(s)}
          />
        )}
      </main>

      <Footer
        generativeEnabled={generativeEnabled}
        onToggleGenerative={() => setGenerativeEnabled((v) => !v)}
        onNavigate={(s) => navigate(s)}
      />

      <AccessModal
        open={accessModalOpen}
        onClose={() => setAccessModalOpen(false)}
        onNavigateAdmin={() => navigate('admin')}
      />

      {uploadFolderId !== null && (
        <FileUploadModal
          open={true}
          defaultFolderId={uploadFolderId}
          onClose={() => setUploadFolderId(null)}
          onOpenAccess={() => {
            setUploadFolderId(null);
            setAccessModalOpen(true);
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <PlatformDataProvider>
        <ConfirmProvider>
          <PlatformShell />
        </ConfirmProvider>
      </PlatformDataProvider>
    </SessionProvider>
  );
}
