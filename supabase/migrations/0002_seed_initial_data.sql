-- ============================================================================
-- 0002_seed_initial_data.sql
-- Initial collective configuration, archive directory tree, initial workshop
-- ("ARTE DIGITAL — TOUCHDESIGNER + RESOLUME"), curated net art & lab demos.
-- ============================================================================

INSERT INTO public.site_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Archive root & subfolders
DO $$
DECLARE
  v_archive_root UUID;
  v_workshops_root UUID;
  v_arte_digital_id UUID;
  v_arte_digital_root UUID;
BEGIN
  INSERT INTO public.folders (name, path, is_public, sort_order)
  VALUES ('ARCHIVE', '/ARCHIVE', true, 1)
  ON CONFLICT (path) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_archive_root;

  INSERT INTO public.folders (parent_id, name, path, is_public, sort_order) VALUES
    (v_archive_root, '01_AUDIOVISUAL_PROJECTS', '/ARCHIVE/01_AUDIOVISUAL_PROJECTS', true, 1),
    (v_archive_root, '02_TOUCHDESIGNER', '/ARCHIVE/02_TOUCHDESIGNER', true, 2),
    (v_archive_root, '03_RESOLUME', '/ARCHIVE/03_RESOLUME', true, 3),
    (v_archive_root, '04_SHADERS', '/ARCHIVE/04_SHADERS', true, 4),
    (v_archive_root, '05_TEXTURES_AND_MEDIA', '/ARCHIVE/05_TEXTURES_AND_MEDIA', true, 5),
    (v_archive_root, '06_DOCUMENTATION', '/ARCHIVE/06_DOCUMENTATION', true, 6)
  ON CONFLICT (path) DO NOTHING;

  INSERT INTO public.folders (name, path, is_public, sort_order)
  VALUES ('WORKSHOPS', '/WORKSHOPS', true, 2)
  ON CONFLICT (path) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_workshops_root;

  -- Initial Workshop: ARTE DIGITAL — TOUCHDESIGNER + RESOLUME
  INSERT INTO public.workshops (slug, title, workshop_date, description, is_public)
  VALUES (
    'arte-digital-touchdesigner-resolume',
    'ARTE DIGITAL — TOUCHDESIGNER + RESOLUME',
    '2026-12',
    'Intensive laboratory covering real-time procedural node networks in TouchDesigner, live audiovisual mixing and projection mapping workflows in Resolume Arena, custom GLSL shaders, and shared collective assets.',
    true
  )
  ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title
  RETURNING id INTO v_arte_digital_id;

  INSERT INTO public.folders (parent_id, workshop_id, name, path, is_public, sort_order)
  VALUES (
    v_workshops_root,
    v_arte_digital_id,
    'ARTE_DIGITAL_TOUCHDESIGNER_RESOLUME',
    '/WORKSHOPS/arte-digital-touchdesigner-resolume',
    true,
    1
  )
  ON CONFLICT (path) DO UPDATE SET workshop_id = v_arte_digital_id
  RETURNING id INTO v_arte_digital_root;

  UPDATE public.workshops SET root_folder_id = v_arte_digital_root WHERE id = v_arte_digital_id;

  INSERT INTO public.folders (parent_id, workshop_id, name, path, is_public, sort_order) VALUES
    (v_arte_digital_root, v_arte_digital_id, '01_COURSE_MATERIALS', '/WORKSHOPS/arte-digital-touchdesigner-resolume/01_COURSE_MATERIALS', true, 1),
    (v_arte_digital_root, v_arte_digital_id, '02_TOUCHDESIGNER', '/WORKSHOPS/arte-digital-touchdesigner-resolume/02_TOUCHDESIGNER', true, 2),
    (v_arte_digital_root, v_arte_digital_id, '03_RESOLUME', '/WORKSHOPS/arte-digital-touchdesigner-resolume/03_RESOLUME', true, 3),
    (v_arte_digital_root, v_arte_digital_id, '04_PARTICIPANT_PROJECTS', '/WORKSHOPS/arte-digital-touchdesigner-resolume/04_PARTICIPANT_PROJECTS', true, 4),
    (v_arte_digital_root, v_arte_digital_id, '05_TEXTURES_AND_RESOURCES', '/WORKSHOPS/arte-digital-touchdesigner-resolume/05_TEXTURES_AND_RESOURCES', true, 5),
    (v_arte_digital_root, v_arte_digital_id, '06_EXPERIMENTS', '/WORKSHOPS/arte-digital-touchdesigner-resolume/06_EXPERIMENTS', true, 6),
    (v_arte_digital_root, v_arte_digital_id, '07_DOCUMENTATION', '/WORKSHOPS/arte-digital-touchdesigner-resolume/07_DOCUMENTATION', true, 7)
  ON CONFLICT (path) DO NOTHING;
END $$;

-- Initial Curated Net Art Directory Entries
INSERT INTO public.net_art_links (title, artist_name, description, external_url, category, tags)
SELECT * FROM (VALUES
  ('The Book of Shaders', 'Patricio Gonzalez Vivo & Jen Lowe', 'Gentle step-by-step guide through the abstract and complex universe of Fragment Shaders.', 'https://thebookofshaders.com', 'GLSL / Pedagogy', ARRAY['glsl', 'shaders', 'education']),
  ('Rhizome ArtBase', 'Rhizome Collective', 'Archive of born-digital net art works spanning early browser interventions to generative systems.', 'https://artbase.rhizome.org', 'Archive', ARRAY['net-art', 'history', 'preservation']),
  ('Shadertoy', 'Inigo Quilez & Pol Jeremias', 'Real-time WebGL fragment shader exchange and experimental raymarching research.', 'https://www.shadertoy.com', 'WebGL', ARRAY['webgl', 'raymarching', 'live-coding']),
  ('Hydra Video Synth', 'Olivia Jack', 'Live-coding networked visual synthesizer inspired by analog modular video feedback.', 'https://hydra.ojack.xyz', 'Live Visuals', ARRAY['hydra', 'live-coding', 'feedback'])
) AS v(title, artist_name, description, external_url, category, tags)
WHERE NOT EXISTS (SELECT 1 FROM public.net_art_links LIMIT 1);

-- Initial Sandboxed Lab Experiments
INSERT INTO public.lab_projects (title, creator_name, description, project_type, source_code, is_public)
SELECT * FROM (VALUES
  (
    'Phase Interference Field (GLSL)',
    'S. Kurosawa',
    'Monochrome moire interference wave generator with cursor-driven phase modulation.',
    'glsl',
    'precision highp float;
uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_mouse;

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.x, u_resolution.y);
  vec2 m = (u_mouse - 0.5) * 1.4;
  float d1 = length(uv - m * 0.4);
  float d2 = length(uv + m * 0.4);
  float wave = sin(d1 * 48.0 - u_time * 2.2) * cos(d2 * 48.0 + u_time * 1.7);
  float mask = smoothstep(-0.15, 0.15, wave);
  vec3 col = mix(vec3(0.0), vec3(0.95), mask);
  gl_FragColor = vec4(col, 1.0);
}',
    true
  ),
  (
    'Lissajous Vector Scope (HTML/Canvas)',
    'M. Valenzuela',
    'Interactive XY oscilloscope trace simulating harmonic frequency ratios in browser canvas.',
    'visualizer',
    '<!doctype html>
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
</html>',
    true
  )
) AS v(title, creator_name, description, project_type, source_code, is_public)
WHERE NOT EXISTS (SELECT 1 FROM public.lab_projects LIMIT 1);
