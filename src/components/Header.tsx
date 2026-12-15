import { LogOut, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { usePlatformData } from '../lib/platformDataContext';
import { useCollectiveSession } from '../lib/sessionContext';
import { RouteSection } from '../types/platform';

interface HeaderProps {
  activeSection: RouteSection;
  onNavigate: (section: RouteSection) => void;
  onOpenAccessModal: () => void;
}

const NAV_ITEMS: { id: RouteSection; label: string }[] = [
  { id: 'home', label: 'Index' },
  { id: 'archive', label: 'Archive' },
  { id: 'workshops', label: 'Workshops' },
  { id: 'lab', label: 'Lab' },
  { id: 'net-art', label: 'Net Art' },
  { id: 'collective', label: 'Collective' },
];

export function Header({ activeSection, onNavigate, onOpenAccessModal }: HeaderProps) {
  const { settings } = usePlatformData();
  const { session, signOut } = useCollectiveSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAuthenticated = session.role !== 'public';

  const actionLabel =
    session.role === 'admin'
      ? '[ADMIN]'
      : session.role === 'contributor'
        ? '[CONTRIBUTOR]'
        : session.role === 'workshop'
          ? '[UNLOCKED]'
          : '[ACCESS]';

  const handleLogOut = () => {
    signOut();
    setMobileMenuOpen(false);
    if (activeSection === 'admin') {
      onNavigate('home');
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#262626] bg-black/95">
      <div className="mx-auto flex h-12 max-w-[1440px] items-center justify-between gap-6 px-4 sm:px-6">
        {/* Zone 1: Single-line collective wordmark */}
        <a
          href="#/home"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('home');
          }}
          className="font-display text-base font-bold tracking-wider text-white hover:underline whitespace-nowrap shrink-0"
        >
          {settings.collective_name}
        </a>

        {/* Zone 2: Experimental underlined monospace navigation links */}
        <nav className="hidden md:flex items-center gap-6 font-mono-tech text-xs" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#/${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.id);
                }}
                className={`px-1 py-0.5 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-black font-semibold'
                    : 'text-[#A3A3A3] underline decoration-[#404040] underline-offset-4 hover:text-white hover:decoration-white'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Session role action + permanent visible LOG OUT when authenticated + mobile menu toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (session.role === 'admin') onNavigate('admin');
              else onOpenAccessModal();
            }}
            className="border border-[#404040] bg-black px-3 py-1 font-mono-tech text-xs text-white hover:border-white hover:bg-white hover:text-black transition-colors whitespace-nowrap shrink-0"
          >
            {actionLabel}
          </button>

          {isAuthenticated && (
            <button
              type="button"
              onClick={handleLogOut}
              aria-label="Log out and restore public access"
              className="flex items-center gap-1.5 border border-white bg-white px-2.5 py-1 font-mono-tech text-xs font-semibold text-black hover:bg-[#D4D4D4] transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3 w-3" aria-hidden="true" />
              LOG OUT
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center border border-[#262626] text-white md:hidden"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <nav
          className="border-t border-[#262626] bg-black px-4 py-3 md:hidden"
          aria-label="Mobile navigation"
        >
          <div className="grid grid-cols-2 gap-2 font-mono-tech text-xs">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`border px-3 py-2 text-left transition-colors ${
                  activeSection === item.id
                    ? 'border-white bg-white text-black font-semibold'
                    : 'border-[#262626] text-[#D4D4D4] underline decoration-[#404040]'
                }`}
              >
                /{item.label.toLowerCase()}
              </button>
            ))}
          </div>
          {isAuthenticated && (
            <button
              type="button"
              onClick={handleLogOut}
              className="mt-3 flex w-full items-center justify-center gap-2 border border-white bg-white py-2 font-mono-tech text-xs font-semibold text-black"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              LOG OUT ({session.role.toUpperCase()})
            </button>
          )}
        </nav>
      )}
    </header>
  );
}
