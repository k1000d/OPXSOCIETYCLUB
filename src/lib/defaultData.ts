import {
  FolderNode,
  LabProject,
  NetArtLink,
  SharedResourceCategory,
  SharedResourceDirectorySettings,
  SharedResourceItem,
  SiteSettings,
  Workshop,
} from '../types/platform';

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
      'Independent audiovisual collective, open archive, and experimental cyberspace for real-time synthesis, tools, and networked culture.',
    secondary_description: '',
    logo_image_path: null,
    logo_size_bytes: 0,
    logo_image_url: null,
    members: [],
    collaborations: [],
    exhibitions: [],
    projects: [],
    residencies: [],
    contact_email: '',
    social_links: [],
    external_links: [],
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

export const DEFAULT_SHARED_RESOURCE_DIRECTORY: SharedResourceDirectorySettings = {
  id: 1,
  title: 'Shared Resources',
  description: 'Collaborative hyperlink directory shared across collective workshops.',
  ascii_art:
    '+------------------------------------------+\n| INDEX // SHARED_RESOURCES.DIR            |\n+------------------------------------------+',
  updated_at: '2026-12-01T00:00:00Z',
};

export const BUILTIN_SHARED_RESOURCE_CATEGORIES: SharedResourceCategory[] = [
  { id: 'seed-cat-3d', title: '3D & RESOURCES', description: '', ascii_art: '', sort_order: 0, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-cat-oss', title: 'OPEN SOURCE', description: '', ascii_art: '', sort_order: 1, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-cat-td', title: 'TOUCHDESIGNER MASTERS', description: '', ascii_art: '', sort_order: 2, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-cat-comm', title: 'COMMUNITIES', description: '', ascii_art: '', sort_order: 3, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-cat-cc', title: 'CREATIVE CODING & LIVE CODING', description: '', ascii_art: '', sort_order: 4, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-cat-weird', title: 'WEIRD INTERNET', description: '', ascii_art: '', sort_order: 5, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
];

export const BUILTIN_SHARED_RESOURCES: SharedResourceItem[] = [
  // 3D & RESOURCES
  { id: 'seed-res-1', category_id: 'seed-cat-3d', title: 'Meshy AI', url: 'https://www.meshy.ai/workspace', description: 'Generación de modelos 3D mediante IA. Consultar los límites gratuitos y la disponibilidad de Meshy 4.', contributor_name: null, sort_order: 0, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-2', category_id: 'seed-cat-3d', title: 'Poly Haven', url: 'https://polyhaven.com/hdris', description: 'Biblioteca de HDRI.', contributor_name: null, sort_order: 1, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  // OPEN SOURCE
  { id: 'seed-res-3', category_id: 'seed-cat-oss', title: 'TiXL', url: 'https://tixl.app/', description: 'Alternativa a TouchDesigner.', contributor_name: null, sort_order: 0, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-4', category_id: 'seed-cat-oss', title: 'Pure Data', url: 'https://puredata.info/', description: 'Programación visual para música interactiva y obras multimedia.', contributor_name: null, sort_order: 1, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-5', category_id: 'seed-cat-oss', title: 'PlugData', url: 'https://plugdata.org/', description: 'Interfaz moderna para Pure Data, similar a Max.', contributor_name: null, sort_order: 2, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-6', category_id: 'seed-cat-oss', title: 'Chataigne', url: 'https://benjamin.kuperberg.fr/chataigne/en#about', description: 'Conexión entre DMX, Arduino, TouchDesigner y otros sistemas audiovisuales.', contributor_name: null, sort_order: 3, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  // TOUCHDESIGNER MASTERS
  { id: 'seed-res-7', category_id: 'seed-cat-td', title: 'AllTD Japan', url: 'https://alltd.org/category/japanese/', description: 'Tutoriales de TouchDesigner.', contributor_name: null, sort_order: 0, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-8', category_id: 'seed-cat-td', title: 'Jascha Süss', url: 'https://youtube.com/@jaschasuess?si=42KbVXHXxQCbZ4Ng', description: '', contributor_name: null, sort_order: 1, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-9', category_id: 'seed-cat-td', title: 'Paketa', url: 'https://youtube.com/@paketa12?si=UdXIoD-oDT-Gd9ac', description: 'Texturas.', contributor_name: null, sort_order: 2, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-10', category_id: 'seed-cat-td', title: 'Gnomalab', url: 'https://www.youtube.com/@gnomalab', description: '', contributor_name: null, sort_order: 3, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-11', category_id: 'seed-cat-td', title: 'Blankensmithing', url: 'https://youtube.com/@blankensmithing?si=HmBgvUw37OzzC4k_', description: 'Interactividad.', contributor_name: null, sort_order: 4, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  // COMMUNITIES
  { id: 'seed-res-12', category_id: 'seed-cat-comm', title: 'Netseque', url: 'https://discord.com/invite/2vzaMhybyc', description: 'Comunidad de net art, HTML y jams.', contributor_name: null, sort_order: 0, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-13', category_id: 'seed-cat-comm', title: 'Pouët', url: 'https://www.pouet.net/faq.php', description: 'Comunidad demoscene.', contributor_name: null, sort_order: 1, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-14', category_id: 'seed-cat-comm', title: 'ShaderToy', url: 'https://www.shadertoy.com/', description: 'Comunidad de creación de shaders.', contributor_name: null, sort_order: 2, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  // CREATIVE CODING & LIVE CODING
  { id: 'seed-res-15', category_id: 'seed-cat-cc', title: 'p5.js', url: 'https://p5js.org/', description: '', contributor_name: null, sort_order: 0, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-16', category_id: 'seed-cat-cc', title: 'Hydra', url: 'https://hydra.ojack.xyz/', description: '', contributor_name: null, sort_order: 1, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-17', category_id: 'seed-cat-cc', title: 'Processing', url: 'https://processing.org/', description: '', contributor_name: null, sort_order: 2, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-18', category_id: 'seed-cat-cc', title: 'openFrameworks', url: 'https://openframeworks.cc/', description: '', contributor_name: null, sort_order: 3, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-19', category_id: 'seed-cat-cc', title: 'The Force', url: 'https://shawnlawson.github.io/The_Force/', description: 'Live coding.', contributor_name: null, sort_order: 4, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-20', category_id: 'seed-cat-cc', title: 'The Book of Shaders', url: 'https://thebookofshaders.com/', description: '', contributor_name: null, sort_order: 5, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-21', category_id: 'seed-cat-cc', title: 'Ilithya', url: 'https://www.ilithya.rocks/teaching/', description: 'Recursos educativos sobre shaders.', contributor_name: null, sort_order: 6, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  // WEIRD INTERNET
  { id: 'seed-res-22', category_id: 'seed-cat-weird', title: 'GifyPet', url: 'https://gifypet.neocities.org/', description: 'Crea tu propia mascota virtual.', contributor_name: null, sort_order: 0, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-23', category_id: 'seed-cat-weird', title: 'Blinkies Cafe', url: 'https://blinkies.cafe/?s=0093-cats', description: '', contributor_name: null, sort_order: 1, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-24', category_id: 'seed-cat-weird', title: 'PixelSynth', url: 'https://ojack.xyz/PIXELSYNTH/', description: '', contributor_name: null, sort_order: 2, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-25', category_id: 'seed-cat-weird', title: 'Forever Demoscene', url: 'https://forever.zeroteam.sk/download.htm', description: '', contributor_name: null, sort_order: 3, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
  { id: 'seed-res-26', category_id: 'seed-cat-weird', title: 'Chromaplane', url: 'https://koma-elektronik.com/chromaplane/chromaplane-tuning.html?note1=84&note2=92&note3=95&note4=90&note5=70&note6=73&note7=75&note8=47&note9=63&note10=66', description: '', contributor_name: null, sort_order: 4, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' },
];
