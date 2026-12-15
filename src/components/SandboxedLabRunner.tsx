import { ExternalLink, Play, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { sanitizeExternalUrl } from '../lib/formatters';
import { LabProject } from '../types/platform';

interface SandboxedLabRunnerProps {
  project: LabProject;
}

function buildGlslHarness(fragmentCode: string): string {
  const safeFrag = JSON.stringify(fragmentCode);
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline';" />
<style>
  html,body,canvas{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#000000;display:block;}
  #err{position:fixed;inset:12px;color:#e5e5e5;font:12px/1.5 monospace;white-space:pre-wrap;pointer-events:none;}
</style>
</head>
<body>
<canvas id="gl"></canvas>
<pre id="err"></pre>
<script>
const canvas = document.getElementById('gl');
const errEl = document.getElementById('err');
const gl = canvas.getContext('webgl');
if (!gl) {
  errEl.textContent = 'WebGL unavailable in this browser.';
} else {
  const vsSrc = 'attribute vec2 a_pos; void main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }';
  const fsSrc = ${safeFrag};
  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s) || 'Shader compile error');
    }
    return s;
  }
  try {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog) || 'Program link error');
    }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uRes = gl.getUniformLocation(prog, 'u_resolution');
    const uMouse = gl.getUniformLocation(prog, 'u_mouse');
    let mx = 0.5, my = 0.5;
    window.addEventListener('pointermove', (e) => {
      mx = e.clientX / Math.max(window.innerWidth, 1);
      my = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
    });
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    window.addEventListener('resize', resize);
    resize();
    const start = performance.now();
    function frame(now) {
      if (uTime) gl.uniform1f(uTime, (now - start) * 0.001);
      if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height);
      if (uMouse) gl.uniform2f(uMouse, mx, my);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  } catch (e) {
    errEl.textContent = e && e.message ? e.message : String(e);
  }
}
</script>
</body>
</html>`;
}

export function SandboxedLabRunner({ project }: SandboxedLabRunnerProps) {
  const [externalLoaded, setExternalLoaded] = useState(false);

  const srcDoc = useMemo(() => {
    if (project.project_type === 'glsl') {
      return buildGlslHarness(project.source_code || '');
    }
    if (project.project_type !== 'external') {
      const raw =
        project.source_code ||
        '<!doctype html><html><body style="background:#000;color:#8e8e8e;font-family:monospace;padding:20px;">Empty sketch</body></html>';
      return raw;
    }
    return '';
  }, [project]);

  const safeExternal = sanitizeExternalUrl(project.external_url);

  if (project.project_type === 'external') {
    if (!safeExternal) {
      return (
        <div className="flex h-[300px] items-center justify-center border border-[#262626] bg-black p-6 font-mono-tech text-xs text-[#D4D4D4] sm:h-[420px]">
          Invalid or unsafe external project URL.
        </div>
      );
    }
    if (!externalLoaded) {
      return (
        <div className="flex min-h-[300px] flex-col items-center justify-center border border-[#262626] bg-black p-4 text-center font-mono-tech sm:h-[420px] sm:p-6">
          <p className="text-xs text-[#8E8E8E]">EXTERNAL SANDBOXED EMBED (ON-DEMAND LOAD)</p>
          <p className="mt-2 max-w-full break-all text-xs text-white sm:max-w-md">{safeExternal}</p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setExternalLoaded(true)}
              className="flex min-h-9 items-center gap-2 bg-white px-4 py-2 text-xs font-semibold text-black"
            >
              <Play className="h-3.5 w-3.5" />
              MOUNT EMBED
            </button>
            <a
              href={safeExternal}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-9 items-center gap-1.5 border border-[#404040] px-3 py-2 text-xs text-white hover:bg-white hover:text-black"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              OPEN EXTERNAL
            </a>
          </div>
        </div>
      );
    }
    return (
      <div className="relative h-[300px] w-full border border-[#262626] bg-black sm:h-[420px]">
        <iframe
          title={project.title}
          src={safeExternal}
          sandbox="allow-scripts allow-same-origin"
          referrerPolicy="no-referrer"
          className="h-full w-full border-0"
        />
      </div>
    );
  }

  return (
    <div className="min-w-0 border border-[#333333] bg-black font-mono-tech">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] bg-[#080808] px-3 py-1.5 text-[11px] text-[#8E8E8E]">
        <span className="flex min-w-0 items-center gap-1.5">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-white" />
          <span className="wrap-break-word">SANDBOX://OPAQUE_ORIGIN (NO STORAGE OR ADMIN ACCESS)</span>
        </span>
        <span className="shrink-0 uppercase text-white">[{project.project_type}]</span>
      </div>
      <iframe
        title={project.title}
        srcDoc={srcDoc}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        className="h-[300px] w-full border-0 bg-black sm:h-[420px]"
      />
    </div>
  );
}
