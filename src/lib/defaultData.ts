import { FolderNode, LabProject, NetArtLink, SiteSettings, Workshop } from '../types/platform';

export const DEFAULT_ALLOWED_EXTENSIONS = [
  '.toe', '.tox', '.avc', '.avp', '.zip', '.rar', '.pdf', '.txt',
  '.html', '.glsl', '.js', '.png', '.jpg', '.jpeg', '.webp', '.gif',
  '.mp4', '.webm', '.mov', '.wav', '.mp3', '.obj', '.fbx', '.glb',
];

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 1,
  collective_name: 'TD.BIO + OPX SOCIETY CLUB',
  collective_tagline: 'EXPERIMENTAL AUDIOVISUAL ARCHIVE // NET ART PORTAL // DIGITAL OS',
  collective_description:
    'Independent experimental audiovisual collective dedicated to real-time visual synthesis, net art, spatial sound, open technical pedagogy, and collective digital archiving.',
  accent_color: '#FFFFFF',
  footer_text: 'TD.BIO + OPX SOCIETY CLUB — INDEPENDENT EXPERIMENTAL CYBERSPACE',
  logo_ascii: '┌─┐┌─┐─┐ ┬\n│ │├─┘┌┴┬┘\n└─┘┴  ┴ └─',
  max_file_size_bytes: 31457280,
  storage_quota_bytes: 1073741824,
  allowed_extensions: DEFAULT_ALLOWED_EXTENSIONS,
  uploads_enabled: true,
  contributor_uploads_enabled: true,
  public_downloads_enabled: true,
  contributor_downloads_enabled: true,
  collective_info: {
    statement:
      'Founded by independent media artists, sound designers, and creative coders, TD.BIO + OPX SOCIETY CLUB operates as an autonomous digital cyberspace for shared tools, live visual patches, and experimental internet culture.',
    members: [
      { name: 'M. Valenzuela', role: 'TouchDesigner / Systems', link: '' },
      { name: 'S. Kurosawa', role: 'GLSL / Shader Synthesis', link: '' },
      { name: 'A. Lindqvist', role: 'Resolume / Live Stage', link: '' },
      { name: 'C. Mendoza', role: 'Net Art / Spatial Audio', link: '' },
    ],
    collaborations: [
      'Laboratorio de Arte Sonoro — Buenos Aires',
      'Transmediale Off-Grid Signal Exchange',
      'Taller Experimental de Síntesis Visual',
    ],
    exhibitions: [
      { year: '2026', title: 'SIGNAL_DECAY_04', venue: 'Centro Cultural Metropolitano' },
      { year: '2025', title: 'MONOCHROME VECTOR STUDY', venue: 'Galeria Subterranea' },
    ],
    contact_email: 'archive@opxsociety.club',
    external_links: [
      { label: 'GitHub Repository', url: 'https://github.com' },
      { label: 'Are.na Research Channel', url: 'https://www.are.na' },
    ],
  },
  updated_at: new Date().toISOString(),
};

export const BUILTIN_LAB_PROJECTS: LabProject[] = [
  {
    id: 'builtin-glsl-interference',
    title: 'Phase Interference Field (GLSL)',
    creator_name: 'S. Kurosawa',
    description:
      'Monochrome moire interference wave generator with cursor-driven phase modulation running in an isolated WebGL fragment shader sandbox.',
    project_type: 'glsl',
    source_code: `precision highp float;
uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_mouse;

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.x, u_resolution.y);
  vec2 m = (u_mouse - 0.5) * 1.4;
  float d1 = length(uv - m * 0.4);
  float d2 = length(uv + m * 0.4);
  float wave = sin(d1 * 48.0 - u_time * 2.2) * cos(d2 * 48.0 + u_time * 1.7);
  float mask = smoothstep(-0.12, 0.12, wave);
  vec3 col = mix(vec3(0.0), vec3(0.95), mask);
  gl_FragColor = vec4(col, 1.0);
}`,
    external_url: null,
    is_public: true,
    created_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'builtin-canvas-lissajous',
    title: 'Lissajous Vector Scope (HTML/Canvas)',
    creator_name: 'M. Valenzuela',
    description:
      'Interactive XY oscilloscope trace simulating monochrome harmonic frequency ratios inside an origin-isolated sandboxed iframe.',
    project_type: 'visualizer',
    source_code: `<!doctype html>
<html>
<body style="margin:0;background:#000;color:#fff;font-family:monospace;overflow:hidden;">
<canvas id="c"></canvas>
<div style="position:fixed;bottom:12px;left:12px;font-size:11px;opacity:0.7;">MOVE POINTER TO MODULATE HARMONIC RATIO</div>
<script>
const c=document.getElementById("c"),ctx=c.getContext("2d");
let w,h,mx=0.5,my=0.5,t=0;
function resize(){w=c.width=innerWidth;h=c.height=innerHeight;}
addEventListener("resize",resize);resize();
addEventListener("pointermove",e=>{mx=e.clientX/w;my=e.clientY/h;});
function loop(){
  ctx.fillStyle="rgba(0,0,0,0.16)";ctx.fillRect(0,0,w,h);
  ctx.strokeStyle="#ffffff";ctx.lineWidth=1.25;ctx.beginPath();
  const fx=2+Math.floor(mx*6),fy=3+Math.floor(my*6);
  for(let i=0;i<=400;i++){
    const a=(i/400)*Math.PI*2;
    const x=w/2+Math.sin(a*fx+t)*Math.min(w,h)*0.34;
    const y=h/2+Math.cos(a*fy-t*0.7)*Math.min(w,h)*0.34;
    i===0?ctx.moveTo(x,y):ctx.lineTo(x,y);
  }
  ctx.stroke();t+=0.018;requestAnimationFrame(loop);
}
loop();
</script>
</body>
</html>`,
    external_url: null,
    is_public: true,
    created_at: '2026-12-03T00:00:00Z',
  },
  {
    id: 'builtin-webgl-feedback',
    title: 'Scanline Lattice Matrix (GLSL)',
    creator_name: 'A. Lindqvist',
    description:
      'Brutalist CRT raster distortion and horizontal sync drift shader designed for projection mapping tests.',
    project_type: 'glsl',
    source_code: `precision highp float;
uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_mouse;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float jitter = (hash(vec2(floor(uv.y * 90.0), floor(u_time * 12.0))) - 0.5) * 0.02 * u_mouse.x;
  vec2 p = vec2(uv.x + jitter, uv.y);
  float gridX = step(0.94, fract(p.x * 24.0));
  float gridY = step(0.94, fract(p.y * 16.0 + u_time * 0.2));
  float scan = 0.7 + 0.3 * sin(uv.y * u_resolution.y * 1.5);
  float intensity = max(gridX, gridY) * scan;
  vec3 col = mix(vec3(0.0), vec3(0.95), intensity);
  gl_FragColor = vec4(col, 1.0);
}`,
    external_url: null,
    is_public: true,
    created_at: '2026-12-05T00:00:00Z',
  },
];

export const BUILTIN_NET_ART_SEED: NetArtLink[] = [
  {
    id: 'seed-book-of-shaders',
    title: 'The Book of Shaders',
    artist_name: 'Patricio Gonzalez Vivo & Jen Lowe',
    description:
      'Gentle step-by-step guide through the abstract and complex universe of Fragment Shaders.',
    external_url: 'https://thebookofshaders.com',
    thumbnail_url: null,
    category: 'GLSL / Pedagogy',
    tags: ['glsl', 'shaders', 'education'],
    created_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'seed-rhizome',
    title: 'Rhizome ArtBase',
    artist_name: 'Rhizome Collective',
    description:
      'Archive of born-digital net art works spanning early browser interventions to generative systems.',
    external_url: 'https://artbase.rhizome.org',
    thumbnail_url: null,
    category: 'Archive',
    tags: ['net-art', 'history', 'preservation'],
    created_at: '2026-12-02T00:00:00Z',
  },
  {
    id: 'seed-hydra',
    title: 'Hydra Video Synth',
    artist_name: 'Olivia Jack',
    description:
      'Live-coding networked visual synthesizer inspired by analog modular video feedback.',
    external_url: 'https://hydra.ojack.xyz',
    thumbnail_url: null,
    category: 'Live Visuals',
    tags: ['hydra', 'live-coding', 'feedback'],
    created_at: '2026-12-04T00:00:00Z',
  },
];

export const BLUEPRINT_ARTE_DIGITAL_WORKSHOP: Workshop = {
  id: 'blueprint-arte-digital',
  slug: 'arte-digital-touchdesigner-resolume',
  title: 'ARTE DIGITAL — TOUCHDESIGNER + RESOLUME',
  workshop_date: '2026-12',
  description:
    'Intensive laboratory covering real-time procedural node networks in TouchDesigner, live audiovisual mixing and projection mapping workflows in Resolume Arena, custom GLSL shaders, and shared collective assets.',
  cover_image_url: null,
  is_public: true,
  root_folder_id: 'blueprint-ws-root',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

export const BLUEPRINT_WORKSHOP_FOLDERS: FolderNode[] = [
  '01_COURSE_MATERIALS',
  '02_TOUCHDESIGNER',
  '03_RESOLUME',
  '04_PARTICIPANT_PROJECTS',
  '05_TEXTURES_AND_RESOURCES',
  '06_EXPERIMENTS',
  '07_DOCUMENTATION',
].map((name, idx) => ({
  id: `blueprint-folder-${idx + 1}`,
  parent_id: 'blueprint-ws-root',
  workshop_id: 'blueprint-arte-digital',
  name,
  path: `/WORKSHOPS/arte-digital-touchdesigner-resolume/${name}`,
  is_public: true,
  sort_order: idx + 1,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}));
