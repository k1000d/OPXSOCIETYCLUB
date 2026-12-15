import { ArtworkMode } from '../components/GenerativeBackdrop';
import { StorageMonitor } from '../components/StorageMonitor';
import { VirtualPetWidget } from '../components/VirtualPetWidget';
import { formatBytes, formatDateShort, sanitizeExternalUrl } from '../lib/formatters';
import { usePlatformData } from '../lib/platformDataContext';
import { RouteSection } from '../types/platform';

interface HomePageProps {
  artworkMode: ArtworkMode;
  onChangeArtworkMode: (mode: ArtworkMode) => void;
  onNavigate: (section: RouteSection) => void;
}

const DIRECTORY_NODES: { id: RouteSection; path: string; note: string }[] = [
  { id: 'archive', path: '/ARCHIVE', note: 'Digital repository, TouchDesigner patches & media explorer' },
  { id: 'workshops', path: '/WORKSHOPS', note: 'ARTE DIGITAL — TOUCHDESIGNER + RESOLUME & shared directories' },
  { id: 'lab', path: '/LAB', note: 'Sandboxed GLSL shaders, WebGL & HTML visualizers' },
  { id: 'net-art', path: '/NET_ART', note: 'Curated directory of online artworks & independent tools' },
  { id: 'collective', path: '/COLLECTIVE', note: 'Manifesto, contributors, exhibitions & links' },
];

export function HomePage({
  artworkMode,
  onChangeArtworkMode,
  onNavigate,
}: HomePageProps) {
  const { configured, settings, files, netArtLinks, workshops } = usePlatformData();

  const recentFiles = files.slice(0, 6);
  const latestLinks = netArtLinks.slice(0, 5);

  return (
    <div className="space-y-12">
      {/* Experimental Asymmetric Artwork & Cyberspace Entry */}
      <section className="relative min-w-0 border border-[#262626] bg-black/55 p-4 sm:p-8">
        {/* Top Procedural Artwork Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262626] pb-3 font-mono-tech text-[11px] text-[#8E8E8E]">
          <span className="min-w-0 wrap-break-word">
            INTERACTIVE_CANVAS:// CLICK FIELD TO INJECT SIGNAL · MOVE POINTER TO MODULATE
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'wave', label: '01:WAVE' },
                { id: 'ascii', label: '02:ASCII' },
                { id: 'raster', label: '03:RASTER' },
                { id: 'off', label: 'OFF' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeArtworkMode(m.id)}
                className={`min-h-7 px-2 py-0.5 transition-colors ${
                  artworkMode === m.id
                    ? 'bg-white text-black font-semibold'
                    : 'text-[#8E8E8E] underline decoration-[#404040] hover:text-white'
                }`}
              >
                [{m.label}]
              </button>
            ))}
          </div>
        </div>

        {/* Asymmetric Typographic Composition */}
        <div className="mt-6 grid min-w-0 gap-8 sm:mt-8 sm:gap-10 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="min-w-0 space-y-6">
            <div className="flex flex-wrap items-start gap-4 sm:gap-6">
              <pre
                aria-hidden="true"
                className="border border-[#262626] bg-black/80 px-3 py-2.5 font-mono-tech text-base leading-none text-white sm:px-4 sm:py-3 sm:text-lg"
              >
                {':)'}
              </pre>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="wrap-break-word font-mono-tech text-[11px] tracking-widest text-[#8E8E8E]">
                  {settings.collective_tagline}
                </p>
                <h1 className="wrap-break-word font-display text-3xl font-bold leading-none tracking-tight text-white sm:text-5xl lg:text-6xl text-balance">
                  {settings.collective_name}
                </h1>
              </div>
            </div>

            <p className="max-w-2xl font-mono-tech text-xs leading-relaxed text-[#D4D4D4] sm:text-sm">
              {settings.collective_description}
            </p>

            {/* Underlined Hypertext Entry Links */}
            <div className="flex flex-wrap items-center gap-3 pt-2 font-mono-tech text-xs sm:gap-5">
              <a
                href="#/archive"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('archive');
                }}
                className="min-h-9 inline-flex items-center bg-white px-3.5 py-2 font-semibold text-black hover:bg-[#D4D4D4] transition-colors whitespace-nowrap shrink-0"
              >
                ENTER /ARCHIVE →
              </a>
              <a
                href="#/workshops"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('workshops');
                }}
                className="py-1 text-white underline decoration-[#737373] underline-offset-4 hover:decoration-white whitespace-nowrap shrink-0"
              >
                /WORKSHOPS ({workshops.length})
              </a>
              <a
                href="#/lab"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('lab');
                }}
                className="py-1 text-white underline decoration-[#737373] underline-offset-4 hover:decoration-white whitespace-nowrap shrink-0"
              >
                /LAB_SANDBOX
              </a>
              <a
                href="#/net-art"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('net-art');
                }}
                className="py-1 text-white underline decoration-[#737373] underline-offset-4 hover:decoration-white whitespace-nowrap shrink-0"
              >
                /NET_ART
              </a>
            </div>
          </div>

          {/* Right Column: ASCII System Directory Tree */}
          <div className="min-w-0 border border-[#262626] bg-black/80 p-4 font-mono-tech text-xs">
            <p className="border-b border-[#262626] pb-2 text-[11px] text-[#8E8E8E]">
              DIRECTORY_INDEX://
            </p>
            <ul className="mt-3 space-y-2.5">
              {DIRECTORY_NODES.map((node, idx) => {
                const branch = idx === DIRECTORY_NODES.length - 1 ? '└──' : '├──';
                return (
                  <li key={node.id} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onNavigate(node.id)}
                      className="group flex w-full min-w-0 flex-col py-0.5 text-left"
                    >
                      <span className="flex items-center gap-2 text-white group-hover:bg-white group-hover:text-black px-1 -mx-1 transition-colors">
                        <span className="shrink-0 text-[#525252] group-hover:text-black">{branch}</span>
                        <span className="underline decoration-[#525252] underline-offset-4 group-hover:no-underline">
                          {node.path}
                        </span>
                      </span>
                      <span className="wrap-break-word pl-5 text-[11px] text-[#737373] sm:pl-7">
                        {node.note}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>

      {/* Permanent Segmented Storage Monitor */}
      <section aria-label="Collective Storage Capacity">
        <StorageMonitor />
      </section>

      {/* Asymmetric Log, Net Art Hyperlink Index & Virtual Pet */}
      <section className="grid min-w-0 gap-6 sm:gap-8 lg:grid-cols-[1.1fr_0.9fr] xl:grid-cols-[1fr_0.9fr_auto] xl:items-start">
        {/* Recently Uploaded Log */}
        <div className="min-w-0 border border-[#262626] bg-black/80 p-4 sm:p-5">
          <div className="flex items-center justify-between border-b border-[#262626] pb-3 font-mono-tech">
            <h2 className="text-xs font-semibold tracking-wider text-white">
              LOG://RECENT_ARCHIVE_FILES
            </h2>
            <a
              href="#/archive"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('archive');
              }}
              className="text-xs text-[#A3A3A3] underline decoration-[#525252] hover:text-white"
            >
              [open explorer]
            </a>
          </div>

          {recentFiles.length === 0 ? (
            <div className="py-8 font-mono-tech text-xs text-[#737373]">
              {configured
                ? '> 0 files indexed. Unlock Contributor Access to upload to /ARCHIVE.'
                : '> Awaiting Supabase storage connection to index live archive files.'}
            </div>
          ) : (
            <ul className="divide-y divide-[#1F1F1F] font-mono-tech text-xs">
              {recentFiles.map((file) => (
                <li
                  key={file.id}
                  className="flex items-center justify-between gap-3 py-2.5 hover:bg-[#0A0A0A] sm:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onNavigate('archive')}
                      className="block w-full truncate text-left text-white underline decoration-[#404040] hover:decoration-white"
                    >
                      {file.title}
                    </button>
                    <p className="mt-0.5 truncate text-[11px] text-[#737373]">
                      {file.extension.toUpperCase()} / {file.contributor_name || 'anonymous'} /{' '}
                      {formatDateShort(file.created_at)}
                    </p>
                  </div>
                  <span className="shrink-0 text-[#A3A3A3]">{formatBytes(file.size_bytes)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Latest Net Art Hyperlinks */}
        <div className="min-w-0 border border-[#262626] bg-black/80 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#262626] pb-3 font-mono-tech">
            <h2 className="text-xs font-semibold tracking-wider text-white">
              INDEX://NET_ART_DIRECTORY
            </h2>
            <a
              href="#/net-art"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('net-art');
              }}
              className="shrink-0 text-xs text-[#A3A3A3] underline decoration-[#525252] hover:text-white"
            >
              [all entries]
            </a>
          </div>

          <ul className="divide-y divide-[#1F1F1F] font-mono-tech text-xs">
            {latestLinks.map((link) => {
              const safeUrl = sanitizeExternalUrl(link.external_url);
              return (
                <li key={link.id} className="flex items-center justify-between gap-3 py-2.5 sm:gap-4">
                  <div className="min-w-0 flex-1">
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block w-full truncate text-white underline decoration-[#525252] hover:bg-white hover:text-black"
                      >
                        {link.title} ↗
                      </a>
                    ) : (
                      <span className="block truncate text-white">{link.title}</span>
                    )}
                    <p className="mt-0.5 truncate text-[11px] text-[#737373]">
                      {link.artist_name} · {link.category}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-[#525252]">
                    {formatDateShort(link.created_at)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* NODE_001:// VIRTUAL PET */}
        <div className="flex min-w-0 justify-center lg:col-start-2 lg:justify-start xl:col-start-auto">
          <VirtualPetWidget />
        </div>
      </section>
    </div>
  );
}
