import { Code2, Eye, Plus, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import { useConfirm } from '../components/ConfirmDialogContext';
import { SandboxedLabRunner } from '../components/SandboxedLabRunner';
import { usePlatformData } from '../lib/platformDataContext';
import { useCollectiveSession } from '../lib/sessionContext';
import { callEdgeFunction } from '../lib/storageProvider';
import { LabProject } from '../types/platform';

export function LabPage() {
  const { configured, labProjects, refreshAll } = usePlatformData();
  const { token, session } = useCollectiveSession();
  const confirmAction = useConfirm();

  const [selectedId, setSelectedId] = useState<string>(labProjects[0]?.id || '');
  const [showCode, setShowCode] = useState(false);
  const [creating, setCreating] = useState(false);

  const [title, setTitle] = useState('');
  const [creatorName, setCreatorName] = useState('');
  const [description, setDescription] = useState('');
  const [projectType, setProjectType] = useState<LabProject['project_type']>('glsl');
  const [sourceCode, setSourceCode] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);

  const activeProject = labProjects.find((p) => p.id === selectedId) ?? labProjects[0] ?? null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || session.role !== 'admin') return;
    setSaveError(null);
    try {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'upsert_lab_project',
          title,
          creatorName,
          description,
          projectType,
          sourceCode: projectType === 'external' ? null : sourceCode,
          externalUrl: projectType === 'external' ? externalUrl : null,
          isPublic: true,
        },
        token,
      );
      setCreating(false);
      setTitle('');
      setDescription('');
      setSourceCode('');
      setExternalUrl('');
      await refreshAll();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save lab project');
    }
  };

  const handleDelete = async (id: string) => {
    if (!token || session.role !== 'admin') return;
    const confirmed = await confirmAction({
      title: 'OPX_LAB://DELETE_EXPERIMENT',
      message: 'Delete this lab experiment?',
      confirmLabel: 'DELETE',
    });
    if (!confirmed) return;
    try {
      await callEdgeFunction('admin-manage', { op: 'delete_lab_project', id }, token);
      await refreshAll();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to delete lab project');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#262626] pb-5">
        <div>
          <p className="font-mono-tech text-[11px] text-[#8E8E8E]">
            ISOLATED AUDIOVISUAL SANDBOX // GLSL / WEBGL / HTML
          </p>
          <h1 className="mt-1 font-display text-4xl font-bold text-white">Lab</h1>
        </div>

        {session.role === 'admin' && configured && (
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="flex items-center gap-2 bg-white px-4 py-2 font-mono-tech text-xs font-semibold text-black"
          >
            <Plus className="h-3.5 w-3.5" />
            ADD EXPERIMENT
          </button>
        )}
      </div>

      {creating && (
        <form
          onSubmit={handleSave}
          className="space-y-4 border border-[#404040] bg-[#080808] p-5 font-mono-tech text-xs"
        >
          <p className="font-semibold text-white">NEW SANDBOXED EXPERIMENT</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Experiment title"
              className="border border-[#333333] bg-black px-3 py-2 text-white"
              required
            />
            <input
              type="text"
              value={creatorName}
              onChange={(e) => setCreatorName(e.target.value)}
              placeholder="Creator name"
              className="border border-[#333333] bg-black px-3 py-2 text-white"
            />
            <select
              value={projectType}
              onChange={(e) => setProjectType(e.target.value as LabProject['project_type'])}
              className="border border-[#333333] bg-black px-3 py-2 text-white"
            >
              <option value="glsl">GLSL Fragment Shader</option>
              <option value="html">HTML / JS Sketch</option>
              <option value="webgl">WebGL Project</option>
              <option value="visualizer">Generative Visualizer</option>
              <option value="external">External Embedded Project</option>
            </select>
          </div>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief technical description"
            className="w-full border border-[#333333] bg-black px-3 py-2 text-white"
          />
          {projectType === 'external' ? (
            <input
              type="url"
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://..."
              className="w-full border border-[#333333] bg-black px-3 py-2 text-white"
              required
            />
          ) : (
            <textarea
              rows={8}
              value={sourceCode}
              onChange={(e) => setSourceCode(e.target.value)}
              placeholder={
                projectType === 'glsl'
                  ? 'precision highp float;\nuniform float u_time;\nuniform vec2 u_resolution;\nvoid main() { ... }'
                  : '<!doctype html><html>...</html>'
              }
              className="w-full border border-[#333333] bg-black p-3 text-white"
              required
            />
          )}
          {saveError && <p className="text-[#D4D4D4]">ERROR: {saveError}</p>}
          <div className="flex gap-2">
            <button type="submit" className="bg-white px-4 py-2 font-semibold text-black">
              PUBLISH
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="border border-[#333333] px-4 py-2 text-[#8E8E8E]"
            >
              CANCEL
            </button>
          </div>
        </form>
      )}

      <div className="grid min-w-0 gap-6 lg:grid-cols-[290px_1fr]">
        <aside className="min-w-0 space-y-1.5 border border-[#262626] bg-[#050505] p-3 font-mono-tech">
          <p className="border-b border-[#1F1F1F] pb-1.5 text-[11px] text-[#737373]">
            EXPERIMENTS://
          </p>
          {labProjects.map((proj, idx) => {
            const active = activeProject?.id === proj.id;
            return (
              <div
                key={proj.id}
                className={`border p-3 transition-colors ${
                  active
                    ? 'border-white bg-white text-black'
                    : 'border-[#1F1F1F] bg-black text-white hover:border-[#404040]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(proj.id);
                      setShowCode(false);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className={`text-[10px] uppercase ${active ? 'text-black/70' : 'text-[#8E8E8E]'}`}>
                      0{idx + 1} // {proj.project_type}
                    </p>
                    <p className="mt-1 wrap-break-word text-xs font-semibold underline decoration-[#525252]">
                      {proj.title}
                    </p>
                    <p className={`mt-1 truncate text-[11px] ${active ? 'text-black/80' : 'text-[#737373]'}`}>
                      {proj.creator_name || 'TD.BIO + OPX SOCIETY CLUB'}
                    </p>
                  </button>
                  {session.role === 'admin' && configured && !proj.id.startsWith('builtin-') && (
                    <button
                      type="button"
                      onClick={() => handleDelete(proj.id)}
                      aria-label={`Delete ${proj.title}`}
                      className="shrink-0 p-1.5 opacity-70 hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </aside>

        {activeProject && (
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#262626] bg-[#080808] p-4">
              <div className="min-w-0 flex-1">
                <h2 className="wrap-break-word font-display text-xl font-bold text-white sm:text-2xl">
                  {activeProject.title}
                </h2>
                <p className="mt-1 font-mono-tech text-xs text-[#A3A3A3]">
                  {activeProject.description}
                </p>
              </div>
              {activeProject.source_code && (
                <button
                  type="button"
                  onClick={() => setShowCode((v) => !v)}
                  className="flex min-h-9 shrink-0 items-center gap-1.5 border border-[#404040] px-3 py-1.5 font-mono-tech text-xs text-white hover:bg-white hover:text-black"
                >
                  {showCode ? <Eye className="h-3.5 w-3.5" /> : <Code2 className="h-3.5 w-3.5" />}
                  {showCode ? 'RUN SANDBOX' : 'VIEW SOURCE'}
                </button>
              )}
            </div>

            {showCode && activeProject.source_code ? (
              <pre className="max-h-[460px] max-w-full overflow-auto border border-[#262626] bg-black p-4 font-mono-tech text-xs leading-relaxed text-[#E5E5E5]">
                {activeProject.source_code}
              </pre>
            ) : (
              <SandboxedLabRunner project={activeProject} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
