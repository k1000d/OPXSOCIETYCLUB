import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { CollectiveIdentityEditor } from '../components/collective/CollectiveIdentityEditor';
import {
  CollaborationsEditor,
  CollectiveLinksEditor,
  ExhibitionsEditor,
  ProjectsEditor,
  ResidenciesEditor,
} from '../components/collective/CollectiveListEditors';
import { CollectiveMemberEditor } from '../components/collective/CollectiveMemberEditor';
import { useConfirm } from '../components/ConfirmDialogContext';
import { sanitizeExternalUrl } from '../lib/formatters';
import { usePlatformData } from '../lib/platformDataContext';
import { useCollectiveSession } from '../lib/sessionContext';
import { callEdgeFunction, storageProvider } from '../lib/storageProvider';
import { CollectiveInfo, CollectiveMember } from '../types/platform';

type EditableSection =
  | 'identity'
  | 'exhibitions'
  | 'collaborations'
  | 'projects'
  | 'residencies'
  | 'links'
  | null;

function isValidEmail(email: string | undefined): boolean {
  if (!email) return false;
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email.trim());
}

export function CollectivePage() {
  const {
    configured,
    settings,
    collectiveMediaUrls,
    refreshAll,
    refreshStorageStats,
  } = usePlatformData();
  const { session, token } = useCollectiveSession();
  const confirmAction = useConfirm();

  const isAdmin = session.role === 'admin' && Boolean(token);
  const info = settings.collective_info;

  const [editingSection, setEditingSection] = useState<EditableSection>(null);
  const [editingMemberTarget, setEditingMemberTarget] = useState<number | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const notifySuccess = (msg: string) => {
    setErrMsg(null);
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 5000);
  };

  const notifyError = (err: unknown) => {
    setStatusMsg(null);
    setErrMsg(err instanceof Error ? err.message : 'Failed to save collective changes.');
  };

  const assertAdminReady = () => {
    if (!configured) {
      throw new Error('Supabase configuration is required before saving changes permanently.');
    }
    if (!isAdmin || !token) {
      throw new Error('Administrator session required.');
    }
  };

  const saveCollectiveInfo = async (
    nextInfo: CollectiveInfo,
    extraSettings?: {
      collective_name?: string;
      collective_description?: string;
      logo_ascii?: string;
    },
    successText = 'Collective dossier saved.',
  ) => {
    assertAdminReady();
    setSaving(true);
    try {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'update_site_settings',
          ...(extraSettings ?? {}),
          collective_info: nextInfo,
        },
        token,
      );
      await Promise.all([refreshAll(), refreshStorageStats()]);
      notifySuccess(successText);
    } catch (err) {
      notifyError(err);
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveIdentity = async (payload: {
    collectiveName: string;
    collectiveDescription: string;
    logoAscii: string;
    statement: string;
    secondaryDescription: string;
    contactEmail: string;
    logoImagePath: string | null;
    logoSizeBytes: number;
    logoImageUrl: string | null;
    socialLinks: { label: string; url: string }[];
    externalLinks: { label: string; url: string }[];
    pendingLogoFile: File | null;
  }) => {
    assertAdminReady();
    setSaving(true);
    try {
      let finalLogoPath = payload.logoImagePath;
      let finalLogoSize = payload.logoSizeBytes;
      let finalLogoUrl = payload.logoImageUrl;

      if (payload.pendingLogoFile && token) {
        const uploaded = await storageProvider.uploadCollectiveMedia({
          scope: 'logo',
          file: payload.pendingLogoFile,
          replacingPath: info.logo_image_path ?? null,
          sessionToken: token,
        });
        finalLogoPath = uploaded.storagePath;
        finalLogoSize = uploaded.sizeBytes;
        finalLogoUrl = null;
      }

      const nextInfo: CollectiveInfo = {
        ...info,
        statement: payload.statement,
        secondary_description: payload.secondaryDescription,
        contact_email: payload.contactEmail,
        logo_image_path: finalLogoPath,
        logo_size_bytes: finalLogoSize,
        logo_image_url: finalLogoUrl,
        social_links: payload.socialLinks,
        external_links: payload.externalLinks,
      };

      await callEdgeFunction(
        'admin-manage',
        {
          op: 'update_site_settings',
          collective_name: payload.collectiveName,
          collective_description: payload.collectiveDescription,
          logo_ascii: payload.logoAscii,
          collective_info: nextInfo,
        },
        token,
      );
      await Promise.all([refreshAll(), refreshStorageStats()]);
      setEditingSection(null);
      notifySuccess('Collective identity and statement saved.');
    } catch (err) {
      notifyError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMember = async (payload: {
    member: CollectiveMember;
    pendingFile: File | null;
    clearStoredImage: boolean;
  }) => {
    assertAdminReady();
    setSaving(true);
    try {
      const existingMember =
        typeof editingMemberTarget === 'number' ? info.members[editingMemberTarget] : null;
      const memberId = payload.member.id || crypto.randomUUID();
      let finalImagePath = payload.clearStoredImage ? null : payload.member.image_path ?? null;
      let finalImageSize = payload.clearStoredImage ? 0 : payload.member.image_size_bytes ?? 0;
      let finalImageUrl = payload.member.image_url ?? null;

      if (payload.pendingFile && token) {
        const uploaded = await storageProvider.uploadCollectiveMedia({
          scope: 'member',
          file: payload.pendingFile,
          memberId,
          replacingPath: existingMember?.image_path ?? null,
          sessionToken: token,
        });
        finalImagePath = uploaded.storagePath;
        finalImageSize = uploaded.sizeBytes;
        finalImageUrl = null;
      }

      const savedMember: CollectiveMember = {
        ...payload.member,
        id: memberId,
        image_path: finalImagePath,
        image_size_bytes: finalImageSize,
        image_url: finalImageUrl,
      };

      const nextMembers =
        editingMemberTarget === 'new' || editingMemberTarget === null
          ? [...info.members, savedMember]
          : info.members.map((m, i) => (i === editingMemberTarget ? savedMember : m));

      await callEdgeFunction(
        'admin-manage',
        {
          op: 'update_site_settings',
          collective_info: { ...info, members: nextMembers },
        },
        token,
      );
      await Promise.all([refreshAll(), refreshStorageStats()]);
      setEditingMemberTarget(null);
      notifySuccess(
        editingMemberTarget === 'new'
          ? `Member "${savedMember.name}" added.`
          : `Member "${savedMember.name}" updated.`,
      );
    } catch (err) {
      notifyError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMember = async (index: number) => {
    const member = info.members[index];
    if (!member) return;
    const confirmed = await confirmAction({
      title: 'Delete Member',
      message: `Remove "${member.name}" from Contributors & Nodes? Any uploaded portrait image in private storage will also be deleted.`,
      confirmLabel: 'DELETE',
    });
    if (!confirmed) return;

    const nextMembers = info.members.filter((_, i) => i !== index);
    await saveCollectiveInfo(
      { ...info, members: nextMembers },
      undefined,
      `Member "${member.name}" removed.`,
    ).catch(() => {});
  };

  const handleMoveMember = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= info.members.length) return;
    const nextMembers = [...info.members];
    const [moved] = nextMembers.splice(index, 1);
    nextMembers.splice(target, 0, moved);
    await saveCollectiveInfo(
      { ...info, members: nextMembers },
      undefined,
      'Member order updated.',
    ).catch(() => {});
  };

  const socialLinks = info.social_links ?? [];
  const externalLinks = info.external_links ?? [];
  const projects = info.projects ?? [];
  const residencies = info.residencies ?? [];

  const resolvedLogoSrc =
    (info.logo_image_path ? collectiveMediaUrls[info.logo_image_path] : null) ||
    sanitizeExternalUrl(info.logo_image_url);

  const showMembersSection = isAdmin || info.members.length > 0;
  const showExhibitionsCard = isAdmin || info.exhibitions.length > 0;
  const showCollaborationsCard = isAdmin || info.collaborations.length > 0;
  const showProjectsCard = isAdmin || projects.length > 0;
  const showResidenciesCard = isAdmin || residencies.length > 0;
  const showLinksCard = isAdmin || externalLinks.length > 0 || socialLinks.length > 0;

  const secondaryCardsCount = [
    showExhibitionsCard,
    showCollaborationsCard,
    showProjectsCard,
    showResidenciesCard,
    showLinksCard,
  ].filter(Boolean).length;

  return (
    <div className="min-w-0 space-y-10">
      <div className="border-b border-[#262626] pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono-tech text-[11px] text-[#8E8E8E]">
            DOSSIER // ARTISTIC PRACTICE &amp; MEMBERS
          </p>
          {isAdmin && (
            <span className="border border-white px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-white">
              ADMIN_EDIT_MODE
            </span>
          )}
        </div>
        <h1 className="mt-1 wrap-break-word font-display text-3xl font-bold text-white sm:text-4xl">
          {settings.collective_name}
        </h1>
      </div>

      {isAdmin && statusMsg && (
        <div className="border border-white bg-white px-4 py-2 font-mono-tech text-xs font-semibold text-black wrap-break-word">
          &gt; {statusMsg}
        </div>
      )}
      {isAdmin && errMsg && (
        <div className="border border-red-500/60 bg-red-500/10 px-4 py-2 font-mono-tech text-xs text-red-400 wrap-break-word">
          ERROR: {errMsg}
        </div>
      )}

      {/* 01 // Artistic Statement, Identity, Contact & Logo */}
      <section className="min-w-0 border border-[#262626] bg-[#050505] p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#1F1F1F] pb-3">
          <p className="font-mono-tech text-[11px] tracking-widest text-[#8E8E8E]">
            01 // ARTISTIC STATEMENT
          </p>
          {isAdmin && editingSection !== 'identity' && (
            <button
              type="button"
              onClick={() => {
                setEditingSection('identity');
                setEditingMemberTarget(null);
              }}
              className="inline-flex min-h-8 items-center gap-1 border border-[#404040] bg-black px-2.5 py-1 font-mono-tech text-[11px] text-white hover:bg-white hover:text-black"
            >
              <Pencil className="h-3 w-3" />
              EDIT
            </button>
          )}
        </div>

        {isAdmin && editingSection === 'identity' ? (
          <CollectiveIdentityEditor
            settings={settings}
            signedUrlMap={collectiveMediaUrls}
            saving={saving}
            onCancel={() => setEditingSection(null)}
            onSave={handleSaveIdentity}
          />
        ) : (
          <div className="grid min-w-0 gap-6 sm:gap-8 lg:grid-cols-[1.35fr_0.65fr]">
            <div className="min-w-0 space-y-4">
              {info.statement && (
                <p className="wrap-break-word font-display text-xl leading-snug text-white sm:text-2xl">
                  {info.statement}
                </p>
              )}
              {settings.collective_description && (
                <p className="max-w-2xl font-mono-tech text-xs leading-relaxed text-[#A3A3A3] wrap-break-word">
                  {settings.collective_description}
                </p>
              )}
              {info.secondary_description && (
                <p className="max-w-2xl font-mono-tech text-xs leading-relaxed text-[#8E8E8E] wrap-break-word">
                  {info.secondary_description}
                </p>
              )}
            </div>

            <div className="flex min-w-0 flex-col justify-between border border-[#262626] bg-black p-4 font-mono-tech text-xs sm:p-5">
              {resolvedLogoSrc ? (
                <div className="flex items-center justify-center py-2">
                  <img
                    src={resolvedLogoSrc}
                    alt={`${settings.collective_name} emblem`}
                    className="max-h-44 max-w-full border border-[#262626] object-contain"
                  />
                </div>
              ) : (
                <pre
                  className="max-w-full overflow-x-auto text-white leading-tight"
                  aria-hidden="true"
                >
                  {settings.logo_ascii || ':)'}
                </pre>
              )}

              <div className="mt-6 space-y-1.5 border-t border-[#1F1F1F] pt-3 text-[11px] text-[#8E8E8E]">
                <p className="wrap-break-word">ENTITY: {settings.collective_name}</p>
                {isValidEmail(info.contact_email) && (
                  <p className="break-all">
                    CONTACT:{' '}
                    <a
                      href={`mailto:${info.contact_email.trim()}`}
                      className="text-white underline decoration-[#525252] hover:decoration-white"
                    >
                      {info.contact_email.trim()}
                    </a>
                  </p>
                )}
                {socialLinks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
                    <span>SOCIAL:</span>
                    {socialLinks.map((s, i) => {
                      const safe = sanitizeExternalUrl(s.url);
                      if (!safe) return null;
                      return (
                        <a
                          key={i}
                          href={safe}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-white underline decoration-[#525252] hover:bg-white hover:text-black"
                        >
                          {s.label} ↗
                        </a>
                      );
                    })}
                  </div>
                )}
                {externalLinks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
                    <span>WEB:</span>
                    {externalLinks.map((ext, i) => {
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
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 02 // Contributors & Nodes (Members Directory) */}
      {showMembersSection && (
        <section className="min-w-0 space-y-4 font-mono-tech">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs tracking-widest text-[#8E8E8E]">02 // CONTRIBUTORS &amp; NODES</h2>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setEditingSection(null);
                  setEditingMemberTarget('new');
                }}
                className="inline-flex min-h-8 items-center gap-1 border border-[#404040] bg-black px-2.5 py-1 text-[11px] text-white hover:bg-white hover:text-black"
              >
                <Plus className="h-3 w-3" />
                ADD MEMBER
              </button>
            )}
          </div>

          {isAdmin && editingMemberTarget === 'new' && (
            <CollectiveMemberEditor
              initialMember={null}
              signedUrlMap={collectiveMediaUrls}
              saving={saving}
              onCancel={() => setEditingMemberTarget(null)}
              onSave={handleSaveMember}
            />
          )}

          {info.members.length === 0 ? (
            isAdmin && (
              <div className="border border-dashed border-[#262626] bg-[#050505] p-5 text-xs text-[#737373]">
                No members configured yet — hidden from public visitors. Click ADD MEMBER to create
                the collective directory.
              </div>
            )
          ) : (
            <div className="divide-y divide-[#262626] border border-[#262626] bg-[#050505]">
              {info.members.map((member, idx) => {
                const safeWebsite = sanitizeExternalUrl(member.link);
                const memberSocials = (member.social_links ?? [])
                  .map((s) => ({ label: s.label, safe: sanitizeExternalUrl(s.url) }))
                  .filter((s): s is { label: string; safe: string } => Boolean(s.safe));
                const avatarSrc =
                  (member.image_path ? collectiveMediaUrls[member.image_path] : null) ||
                  sanitizeExternalUrl(member.image_url);

                if (isAdmin && editingMemberTarget === idx) {
                  return (
                    <div key={member.id || idx} className="p-3 sm:p-4">
                      <CollectiveMemberEditor
                        initialMember={member}
                        signedUrlMap={collectiveMediaUrls}
                        saving={saving}
                        onCancel={() => setEditingMemberTarget(null)}
                        onSave={handleSaveMember}
                      />
                    </div>
                  );
                }

                return (
                  <div
                    key={member.id || idx}
                    className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 text-xs sm:gap-4"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="pt-0.5 text-[#525252] shrink-0">
                        [{String(idx + 1).padStart(2, '0')}]
                      </span>
                      {avatarSrc && (
                        <img
                          src={avatarSrc}
                          alt={member.name}
                          className="h-12 w-12 shrink-0 border border-[#262626] object-cover grayscale"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="font-semibold text-white wrap-break-word">
                            {member.name}
                          </span>
                          {member.role && (
                            <span className="text-[#8E8E8E] wrap-break-word">
                              — {member.role}
                            </span>
                          )}
                        </div>
                        {member.bio && (
                          <p className="mt-1.5 max-w-2xl text-[11px] leading-relaxed text-[#A3A3A3] wrap-break-word">
                            {member.bio}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 shrink-0">
                      {safeWebsite && (
                        <a
                          href={safeWebsite}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-1 text-white underline decoration-[#525252] hover:bg-white hover:text-black"
                        >
                          site ↗
                        </a>
                      )}
                      {memberSocials.map((s, sIdx) => (
                        <a
                          key={sIdx}
                          href={s.safe}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-1 text-[#D4D4D4] underline decoration-[#525252] hover:bg-white hover:text-black"
                        >
                          {s.label} ↗
                        </a>
                      ))}

                      {isAdmin && (
                        <div className="flex items-center gap-1 border-l border-[#262626] pl-2">
                          <button
                            type="button"
                            disabled={idx === 0 || saving}
                            onClick={() => handleMoveMember(idx, -1)}
                            className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#A3A3A3] hover:text-white disabled:opacity-30"
                            aria-label={`Move ${member.name} up`}
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === info.members.length - 1 || saving}
                            onClick={() => handleMoveMember(idx, 1)}
                            className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#A3A3A3] hover:text-white disabled:opacity-30"
                            aria-label={`Move ${member.name} down`}
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              setEditingSection(null);
                              setEditingMemberTarget(idx);
                            }}
                            className="inline-flex min-h-8 items-center gap-1 border border-[#333333] px-2 text-[11px] text-white hover:bg-white hover:text-black"
                            aria-label={`Edit ${member.name}`}
                          >
                            <Pencil className="h-3 w-3" />
                            EDIT
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleDeleteMember(idx)}
                            className="inline-flex min-h-8 items-center gap-1 border border-[#333333] px-2 text-[11px] text-[#A3A3A3] hover:border-white hover:text-white"
                            aria-label={`Delete ${member.name}`}
                          >
                            <Trash2 className="h-3 w-3" />
                            DELETE
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 03–07 // Exhibitions, Collaborations, Projects, Residencies & Links */}
      {secondaryCardsCount > 0 && (
        <section
          className={`grid min-w-0 gap-6 font-mono-tech text-xs sm:gap-8 ${
            secondaryCardsCount === 1 ? 'lg:grid-cols-1' : 'lg:grid-cols-2'
          }`}
        >
          {/* 03 // Exhibitions & Performances */}
          {showExhibitionsCard && (
            <div className="min-w-0 border border-[#262626] bg-[#050505] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-3">
                <h2 className="text-[11px] tracking-widest text-[#8E8E8E]">
                  03 // EXHIBITIONS &amp; PERFORMANCES
                </h2>
                {isAdmin && editingSection !== 'exhibitions' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSection('exhibitions');
                      setEditingMemberTarget(null);
                    }}
                    className="inline-flex min-h-8 items-center gap-1 border border-[#404040] bg-black px-2 py-0.5 text-[11px] text-white hover:bg-white hover:text-black"
                  >
                    <Pencil className="h-3 w-3" />
                    EDIT
                  </button>
                )}
              </div>

              {isAdmin && editingSection === 'exhibitions' ? (
                <ExhibitionsEditor
                  items={info.exhibitions}
                  saving={saving}
                  onCancel={() => setEditingSection(null)}
                  onSave={async (nextExhibitions) => {
                    await saveCollectiveInfo(
                      { ...info, exhibitions: nextExhibitions },
                      undefined,
                      'Exhibitions & performances saved.',
                    );
                    setEditingSection(null);
                  }}
                />
              ) : info.exhibitions.length === 0 ? (
                <p className="pt-3 text-[#737373]">
                  Empty — hidden from public visitors. Click EDIT to add exhibitions.
                </p>
              ) : (
                <ul className="divide-y divide-[#1F1F1F]">
                  {info.exhibitions.map((ex, i) => {
                    const safeUrl = sanitizeExternalUrl(ex.url);
                    return (
                      <li
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 sm:gap-4"
                      >
                        <div className="min-w-0">
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-white underline decoration-[#525252] hover:bg-white hover:text-black wrap-break-word"
                            >
                              {ex.title} ↗
                            </a>
                          ) : (
                            <p className="font-semibold text-white wrap-break-word">{ex.title}</p>
                          )}
                          {ex.venue && (
                            <p className="mt-0.5 text-[#8E8E8E] wrap-break-word">{ex.venue}</p>
                          )}
                        </div>
                        {ex.year && <span className="shrink-0 text-[#D4D4D4]">[{ex.year}]</span>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* 04 // Collaborations */}
          {showCollaborationsCard && (
            <div className="min-w-0 border border-[#262626] bg-[#050505] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-3">
                <h2 className="text-[11px] tracking-widest text-[#8E8E8E]">04 // COLLABORATIONS</h2>
                {isAdmin && editingSection !== 'collaborations' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSection('collaborations');
                      setEditingMemberTarget(null);
                    }}
                    className="inline-flex min-h-8 items-center gap-1 border border-[#404040] bg-black px-2 py-0.5 text-[11px] text-white hover:bg-white hover:text-black"
                  >
                    <Pencil className="h-3 w-3" />
                    EDIT
                  </button>
                )}
              </div>

              {isAdmin && editingSection === 'collaborations' ? (
                <CollaborationsEditor
                  items={info.collaborations}
                  saving={saving}
                  onCancel={() => setEditingSection(null)}
                  onSave={async (nextCollaborations) => {
                    await saveCollectiveInfo(
                      { ...info, collaborations: nextCollaborations },
                      undefined,
                      'Collaborations saved.',
                    );
                    setEditingSection(null);
                  }}
                />
              ) : info.collaborations.length === 0 ? (
                <p className="pt-3 text-[#737373]">
                  Empty — hidden from public visitors. Click EDIT to add collaborations.
                </p>
              ) : (
                <ul className="mt-3 space-y-2 text-[#D4D4D4]">
                  {info.collaborations.map((col, i) => (
                    <li key={i} className="border-b border-[#1F1F1F] pb-2 wrap-break-word">
                      — {col}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* 05 // Collective Projects */}
          {showProjectsCard && (
            <div className="min-w-0 border border-[#262626] bg-[#050505] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-3">
                <h2 className="text-[11px] tracking-widest text-[#8E8E8E]">
                  05 // COLLECTIVE PROJECTS
                </h2>
                {isAdmin && editingSection !== 'projects' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSection('projects');
                      setEditingMemberTarget(null);
                    }}
                    className="inline-flex min-h-8 items-center gap-1 border border-[#404040] bg-black px-2 py-0.5 text-[11px] text-white hover:bg-white hover:text-black"
                  >
                    <Pencil className="h-3 w-3" />
                    EDIT
                  </button>
                )}
              </div>

              {isAdmin && editingSection === 'projects' ? (
                <ProjectsEditor
                  items={projects}
                  saving={saving}
                  onCancel={() => setEditingSection(null)}
                  onSave={async (nextProjects) => {
                    await saveCollectiveInfo(
                      { ...info, projects: nextProjects },
                      undefined,
                      'Collective projects saved.',
                    );
                    setEditingSection(null);
                  }}
                />
              ) : projects.length === 0 ? (
                <p className="pt-3 text-[#737373]">
                  Empty — hidden from public visitors. Click EDIT to add projects.
                </p>
              ) : (
                <ul className="divide-y divide-[#1F1F1F]">
                  {projects.map((pr, i) => {
                    const safeUrl = sanitizeExternalUrl(pr.url);
                    return (
                      <li key={i} className="space-y-1 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-white underline decoration-[#525252] hover:bg-white hover:text-black wrap-break-word"
                            >
                              {pr.title} ↗
                            </a>
                          ) : (
                            <p className="font-semibold text-white wrap-break-word">{pr.title}</p>
                          )}
                          {pr.year && <span className="shrink-0 text-[#D4D4D4]">[{pr.year}]</span>}
                        </div>
                        {pr.description && (
                          <p className="text-[11px] leading-relaxed text-[#8E8E8E] wrap-break-word">
                            {pr.description}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* 06 // Artistic Residencies */}
          {showResidenciesCard && (
            <div className="min-w-0 border border-[#262626] bg-[#050505] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-3">
                <h2 className="text-[11px] tracking-widest text-[#8E8E8E]">
                  06 // ARTISTIC RESIDENCIES
                </h2>
                {isAdmin && editingSection !== 'residencies' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSection('residencies');
                      setEditingMemberTarget(null);
                    }}
                    className="inline-flex min-h-8 items-center gap-1 border border-[#404040] bg-black px-2 py-0.5 text-[11px] text-white hover:bg-white hover:text-black"
                  >
                    <Pencil className="h-3 w-3" />
                    EDIT
                  </button>
                )}
              </div>

              {isAdmin && editingSection === 'residencies' ? (
                <ResidenciesEditor
                  items={residencies}
                  saving={saving}
                  onCancel={() => setEditingSection(null)}
                  onSave={async (nextResidencies) => {
                    await saveCollectiveInfo(
                      { ...info, residencies: nextResidencies },
                      undefined,
                      'Artistic residencies saved.',
                    );
                    setEditingSection(null);
                  }}
                />
              ) : residencies.length === 0 ? (
                <p className="pt-3 text-[#737373]">
                  Empty — hidden from public visitors. Click EDIT to add residencies.
                </p>
              ) : (
                <ul className="divide-y divide-[#1F1F1F]">
                  {residencies.map((rs, i) => {
                    const safeUrl = sanitizeExternalUrl(rs.url);
                    return (
                      <li key={i} className="space-y-1 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            {safeUrl ? (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-white underline decoration-[#525252] hover:bg-white hover:text-black wrap-break-word"
                              >
                                {rs.institution} ↗
                              </a>
                            ) : (
                              <p className="font-semibold text-white wrap-break-word">
                                {rs.institution}
                              </p>
                            )}
                            {rs.location && (
                              <p className="mt-0.5 text-[#8E8E8E] wrap-break-word">{rs.location}</p>
                            )}
                          </div>
                          {rs.year && <span className="shrink-0 text-[#D4D4D4]">[{rs.year}]</span>}
                        </div>
                        {rs.description && (
                          <p className="text-[11px] leading-relaxed text-[#A3A3A3] wrap-break-word">
                            {rs.description}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* 07 // External Links & Social Media */}
          {showLinksCard && (
            <div className="min-w-0 border border-[#262626] bg-[#050505] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-3">
                <h2 className="text-[11px] tracking-widest text-[#8E8E8E]">
                  07 // EXTERNAL LINKS &amp; SOCIAL MEDIA
                </h2>
                {isAdmin && editingSection !== 'links' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSection('links');
                      setEditingMemberTarget(null);
                    }}
                    className="inline-flex min-h-8 items-center gap-1 border border-[#404040] bg-black px-2 py-0.5 text-[11px] text-white hover:bg-white hover:text-black"
                  >
                    <Pencil className="h-3 w-3" />
                    EDIT
                  </button>
                )}
              </div>

              {isAdmin && editingSection === 'links' ? (
                <CollectiveLinksEditor
                  socialLinks={socialLinks}
                  externalLinks={externalLinks}
                  saving={saving}
                  onCancel={() => setEditingSection(null)}
                  onSave={async (next) => {
                    await saveCollectiveInfo(
                      {
                        ...info,
                        social_links: next.socialLinks,
                        external_links: next.externalLinks,
                      },
                      undefined,
                      'Social media and external links saved.',
                    );
                    setEditingSection(null);
                  }}
                />
              ) : socialLinks.length === 0 && externalLinks.length === 0 ? (
                <p className="pt-3 text-[#737373]">
                  Empty — hidden from public visitors. Click EDIT to add social channels or websites.
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  {socialLinks.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[10px] tracking-widest text-[#737373]">SOCIAL CHANNELS</p>
                      <div className="flex flex-wrap gap-x-5 gap-y-2">
                        {socialLinks.map((s, i) => {
                          const safe = sanitizeExternalUrl(s.url);
                          if (!safe) return null;
                          return (
                            <a
                              key={i}
                              href={safe}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="py-1 text-white underline decoration-[#525252] hover:bg-white hover:text-black"
                            >
                              {s.label} ↗
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {externalLinks.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[10px] tracking-widest text-[#737373]">EXTERNAL WEBSITES</p>
                      <div className="flex flex-wrap gap-x-5 gap-y-2">
                        {externalLinks.map((ext, i) => {
                          const safe = sanitizeExternalUrl(ext.url);
                          if (!safe) return null;
                          return (
                            <a
                              key={i}
                              href={safe}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="py-1 text-white underline decoration-[#525252] hover:bg-white hover:text-black"
                            >
                              {ext.label} ↗
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
