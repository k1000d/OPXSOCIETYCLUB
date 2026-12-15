import { usePlatformData } from '../lib/platformDataContext';
import { RouteSection } from '../types/platform';

interface FooterProps {
  generativeEnabled: boolean;
  onToggleGenerative: () => void;
  onNavigate: (section: RouteSection) => void;
}

export function Footer({ generativeEnabled, onToggleGenerative, onNavigate }: FooterProps) {
  const { settings } = usePlatformData();

  return (
    <footer className="relative z-10 border-t border-[#262626] bg-black py-6 font-mono-tech text-xs">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0 space-y-1">
          <p className="wrap-break-word text-[#E5E5E5]">{settings.footer_text}</p>
          <p className="text-[#737373]">
            Contact:{' '}
            <a
              href="https://www.instagram.com/td_bio.tox/"
              target="_blank"
              rel="noopener noreferrer"
              className="break-all underline decoration-[#525252] hover:text-white hover:decoration-white"
            >
              https://www.instagram.com/td_bio.tox/
            </a>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <button
            type="button"
            onClick={onToggleGenerative}
            className="py-1 text-[#A3A3A3] underline decoration-[#404040] underline-offset-4 hover:text-white hover:decoration-white whitespace-nowrap shrink-0"
          >
            [Procedural Canvas: {generativeEnabled ? 'ON' : 'OFF'}]
          </button>

          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="py-1 text-[#A3A3A3] underline decoration-[#404040] underline-offset-4 hover:text-white hover:decoration-white whitespace-nowrap shrink-0"
          >
            [Admin]
          </button>
        </div>
      </div>
    </footer>
  );
}
