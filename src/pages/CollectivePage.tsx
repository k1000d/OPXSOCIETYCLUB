import { sanitizeExternalUrl } from '../lib/formatters';
import { usePlatformData } from '../lib/platformDataContext';

export function CollectivePage() {
  const { settings } = usePlatformData();
  const info = settings.collective_info;

  return (
    <div className="space-y-10">
      <div className="border-b border-[#262626] pb-5">
        <p className="font-mono-tech text-[11px] text-[#8E8E8E]">
          DOSSIER // ARTISTIC PRACTICE & MEMBERS
        </p>
        <h1 className="mt-1 wrap-break-word font-display text-3xl font-bold text-white sm:text-4xl">
          {settings.collective_name}
        </h1>
      </div>

      {/* Artistic Statement & ASCII Emblem (no stock imagery) */}
      <section className="grid min-w-0 gap-6 border border-[#262626] bg-[#050505] p-4 sm:gap-8 sm:p-6 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="min-w-0 space-y-4">
          <p className="font-mono-tech text-[11px] tracking-widest text-[#8E8E8E]">
            01 // ARTISTIC STATEMENT
          </p>
          <p className="wrap-break-word font-display text-xl leading-snug text-white sm:text-2xl">
            {info.statement}
          </p>
          <p className="max-w-2xl font-mono-tech text-xs leading-relaxed text-[#A3A3A3]">
            {settings.collective_description}
          </p>
        </div>

        <div className="flex min-w-0 flex-col justify-between border border-[#262626] bg-black p-4 font-mono-tech text-xs sm:p-5">
          <pre className="text-white leading-tight" aria-hidden="true">
            {':)'}
          </pre>
          <div className="mt-6 space-y-1 border-t border-[#1F1F1F] pt-3 text-[11px] text-[#8E8E8E]">
            <p className="wrap-break-word">ENTITY: {settings.collective_name}</p>
            <p className="break-all">
              CONTACT:{' '}
              <a
                href={`mailto:${info.contact_email}`}
                className="text-white underline decoration-[#525252] hover:decoration-white"
              >
                {info.contact_email}
              </a>
            </p>
          </div>
        </div>
      </section>

      {/* Members Directory */}
      <section className="space-y-4 font-mono-tech">
        <h2 className="text-xs tracking-widest text-[#8E8E8E]">02 // CONTRIBUTORS & NODES</h2>
        <div className="divide-y divide-[#262626] border border-[#262626] bg-[#050505]">
          {info.members.map((member, idx) => {
            const safeLink = sanitizeExternalUrl(member.link);
            return (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs sm:gap-4"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 sm:gap-x-4">
                  <span className="text-[#525252]">[{String(idx + 1).padStart(2, '0')}]</span>
                  <span className="font-semibold text-white">{member.name}</span>
                  <span className="text-[#8E8E8E]">— {member.role}</span>
                </div>
                {safeLink && (
                  <a
                    href={safeLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-white underline decoration-[#525252] hover:bg-white hover:text-black"
                  >
                    site ↗
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Exhibitions & Collaborations */}
      <section className="grid min-w-0 gap-6 font-mono-tech text-xs sm:gap-8 lg:grid-cols-2">
        <div className="min-w-0 border border-[#262626] bg-[#050505] p-4 sm:p-5">
          <h2 className="border-b border-[#262626] pb-3 text-[11px] tracking-widest text-[#8E8E8E]">
            03 // EXHIBITIONS & PERFORMANCES
          </h2>
          <ul className="divide-y divide-[#1F1F1F]">
            {info.exhibitions.map((ex, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-3 sm:gap-4">
                <div className="min-w-0">
                  <p className="font-semibold text-white">{ex.title}</p>
                  <p className="mt-0.5 text-[#8E8E8E]">{ex.venue}</p>
                </div>
                <span className="shrink-0 text-[#D4D4D4]">[{ex.year}]</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0 border border-[#262626] bg-[#050505] p-4 sm:p-5">
          <h2 className="border-b border-[#262626] pb-3 text-[11px] tracking-widest text-[#8E8E8E]">
            04 // COLLABORATIONS & EXTERNAL LINKS
          </h2>
          <ul className="mt-3 space-y-2 text-[#D4D4D4]">
            {info.collaborations.map((col, i) => (
              <li key={i} className="border-b border-[#1F1F1F] pb-2">
                — {col}
              </li>
            ))}
          </ul>

          <div className="mt-5 flex flex-wrap gap-4 pt-2">
            {info.external_links.map((ext, i) => {
              const safe = sanitizeExternalUrl(ext.url);
              if (!safe) return null;
              return (
                <a
                  key={i}
                  href={safe}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white underline decoration-[#525252] hover:bg-white hover:text-black"
                >
                  {ext.label} ↗
                </a>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
