-- ============================================================================
-- 0010_seed_shared_resources.sql
-- Idempotent initial seed for the global Shared Resources directory on the
-- Workshops page (#/workshops). Preserves existing user-added entries & edits
-- and prevents duplicate categories or links.
-- ============================================================================

INSERT INTO public.shared_resource_directory (id, title, description, ascii_art)
VALUES (
  1,
  'Shared Resources',
  'Collaborative hyperlink directory shared across collective workshops.',
  E'+------------------------------------------+\n| INDEX // SHARED_RESOURCES.DIR            |\n+------------------------------------------+'
)
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE
  v_cat_3d UUID;
  v_cat_oss UUID;
  v_cat_td UUID;
  v_cat_comm UUID;
  v_cat_cc UUID;
  v_cat_weird UUID;
BEGIN
  -- 1. 3D & RESOURCES
  SELECT id INTO v_cat_3d
  FROM public.shared_resource_categories
  WHERE lower(trim(title)) = lower('3D & RESOURCES')
  LIMIT 1;
  IF v_cat_3d IS NULL THEN
    SELECT category_id INTO v_cat_3d FROM public.shared_resources
    WHERE url IN ('https://www.meshy.ai/workspace', 'https://polyhaven.com/hdris') LIMIT 1;
  END IF;
  IF v_cat_3d IS NULL THEN
    INSERT INTO public.shared_resource_categories (title, description, ascii_art, sort_order)
    VALUES ('3D & RESOURCES', '', '', 0)
    RETURNING id INTO v_cat_3d;
  END IF;

  INSERT INTO public.shared_resources (category_id, title, url, description, sort_order)
  SELECT v_cat_3d, v.title, v.url, v.description, v.sort_order
  FROM (VALUES
    ('Meshy AI', 'https://www.meshy.ai/workspace', 'Generación de modelos 3D mediante IA. Consultar los límites gratuitos y la disponibilidad de Meshy 4.', 0),
    ('Poly Haven', 'https://polyhaven.com/hdris', 'Biblioteca de HDRI.', 1)
  ) AS v(title, url, description, sort_order)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.shared_resources r
    WHERE r.url = v.url
       OR (r.category_id = v_cat_3d AND lower(trim(r.title)) = lower(trim(v.title)))
  );

  -- 2. OPEN SOURCE
  SELECT id INTO v_cat_oss
  FROM public.shared_resource_categories
  WHERE lower(trim(title)) = lower('OPEN SOURCE')
  LIMIT 1;
  IF v_cat_oss IS NULL THEN
    SELECT category_id INTO v_cat_oss FROM public.shared_resources
    WHERE url IN ('https://tixl.app/', 'https://puredata.info/', 'https://plugdata.org/', 'https://benjamin.kuperberg.fr/chataigne/en#about') LIMIT 1;
  END IF;
  IF v_cat_oss IS NULL THEN
    INSERT INTO public.shared_resource_categories (title, description, ascii_art, sort_order)
    VALUES ('OPEN SOURCE', '', '', 1)
    RETURNING id INTO v_cat_oss;
  END IF;

  INSERT INTO public.shared_resources (category_id, title, url, description, sort_order)
  SELECT v_cat_oss, v.title, v.url, v.description, v.sort_order
  FROM (VALUES
    ('TiXL', 'https://tixl.app/', 'Alternativa a TouchDesigner.', 0),
    ('Pure Data', 'https://puredata.info/', 'Programación visual para música interactiva y obras multimedia.', 1),
    ('PlugData', 'https://plugdata.org/', 'Interfaz moderna para Pure Data, similar a Max.', 2),
    ('Chataigne', 'https://benjamin.kuperberg.fr/chataigne/en#about', 'Conexión entre DMX, Arduino, TouchDesigner y otros sistemas audiovisuales.', 3)
  ) AS v(title, url, description, sort_order)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.shared_resources r
    WHERE r.url = v.url
       OR (r.category_id = v_cat_oss AND lower(trim(r.title)) = lower(trim(v.title)))
  );

  -- 3. TOUCHDESIGNER MASTERS
  SELECT id INTO v_cat_td
  FROM public.shared_resource_categories
  WHERE lower(trim(title)) = lower('TOUCHDESIGNER MASTERS')
  LIMIT 1;
  IF v_cat_td IS NULL THEN
    SELECT category_id INTO v_cat_td FROM public.shared_resources
    WHERE url IN ('https://alltd.org/category/japanese/', 'https://youtube.com/@jaschasuess?si=42KbVXHXxQCbZ4Ng', 'https://youtube.com/@paketa12?si=UdXIoD-oDT-Gd9ac', 'https://www.youtube.com/@gnomalab', 'https://youtube.com/@blankensmithing?si=HmBgvUw37OzzC4k_') LIMIT 1;
  END IF;
  IF v_cat_td IS NULL THEN
    INSERT INTO public.shared_resource_categories (title, description, ascii_art, sort_order)
    VALUES ('TOUCHDESIGNER MASTERS', '', '', 2)
    RETURNING id INTO v_cat_td;
  END IF;

  INSERT INTO public.shared_resources (category_id, title, url, description, sort_order)
  SELECT v_cat_td, v.title, v.url, v.description, v.sort_order
  FROM (VALUES
    ('AllTD Japan', 'https://alltd.org/category/japanese/', 'Tutoriales de TouchDesigner.', 0),
    ('Jascha Süss', 'https://youtube.com/@jaschasuess?si=42KbVXHXxQCbZ4Ng', '', 1),
    ('Paketa', 'https://youtube.com/@paketa12?si=UdXIoD-oDT-Gd9ac', 'Texturas.', 2),
    ('Gnomalab', 'https://www.youtube.com/@gnomalab', '', 3),
    ('Blankensmithing', 'https://youtube.com/@blankensmithing?si=HmBgvUw37OzzC4k_', 'Interactividad.', 4)
  ) AS v(title, url, description, sort_order)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.shared_resources r
    WHERE r.url = v.url
       OR (r.category_id = v_cat_td AND lower(trim(r.title)) = lower(trim(v.title)))
  );

  -- 4. COMMUNITIES
  SELECT id INTO v_cat_comm
  FROM public.shared_resource_categories
  WHERE lower(trim(title)) = lower('COMMUNITIES')
  LIMIT 1;
  IF v_cat_comm IS NULL THEN
    SELECT category_id INTO v_cat_comm FROM public.shared_resources
    WHERE url IN ('https://discord.com/invite/2vzaMhybyc', 'https://www.pouet.net/faq.php', 'https://www.shadertoy.com/') LIMIT 1;
  END IF;
  IF v_cat_comm IS NULL THEN
    INSERT INTO public.shared_resource_categories (title, description, ascii_art, sort_order)
    VALUES ('COMMUNITIES', '', '', 3)
    RETURNING id INTO v_cat_comm;
  END IF;

  INSERT INTO public.shared_resources (category_id, title, url, description, sort_order)
  SELECT v_cat_comm, v.title, v.url, v.description, v.sort_order
  FROM (VALUES
    ('Netseque', 'https://discord.com/invite/2vzaMhybyc', 'Comunidad de net art, HTML y jams.', 0),
    ('Pouët', 'https://www.pouet.net/faq.php', 'Comunidad demoscene.', 1),
    ('ShaderToy', 'https://www.shadertoy.com/', 'Comunidad de creación de shaders.', 2)
  ) AS v(title, url, description, sort_order)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.shared_resources r
    WHERE r.url = v.url
       OR (r.category_id = v_cat_comm AND lower(trim(r.title)) = lower(trim(v.title)))
  );

  -- 5. CREATIVE CODING & LIVE CODING
  SELECT id INTO v_cat_cc
  FROM public.shared_resource_categories
  WHERE lower(trim(title)) = lower('CREATIVE CODING & LIVE CODING')
  LIMIT 1;
  IF v_cat_cc IS NULL THEN
    SELECT category_id INTO v_cat_cc FROM public.shared_resources
    WHERE url IN ('https://p5js.org/', 'https://hydra.ojack.xyz/', 'https://processing.org/', 'https://openframeworks.cc/', 'https://shawnlawson.github.io/The_Force/', 'https://thebookofshaders.com/', 'https://www.ilithya.rocks/teaching/') LIMIT 1;
  END IF;
  IF v_cat_cc IS NULL THEN
    INSERT INTO public.shared_resource_categories (title, description, ascii_art, sort_order)
    VALUES ('CREATIVE CODING & LIVE CODING', '', '', 4)
    RETURNING id INTO v_cat_cc;
  END IF;

  INSERT INTO public.shared_resources (category_id, title, url, description, sort_order)
  SELECT v_cat_cc, v.title, v.url, v.description, v.sort_order
  FROM (VALUES
    ('p5.js', 'https://p5js.org/', '', 0),
    ('Hydra', 'https://hydra.ojack.xyz/', '', 1),
    ('Processing', 'https://processing.org/', '', 2),
    ('openFrameworks', 'https://openframeworks.cc/', '', 3),
    ('The Force', 'https://shawnlawson.github.io/The_Force/', 'Live coding.', 4),
    ('The Book of Shaders', 'https://thebookofshaders.com/', '', 5),
    ('Ilithya', 'https://www.ilithya.rocks/teaching/', 'Recursos educativos sobre shaders.', 6)
  ) AS v(title, url, description, sort_order)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.shared_resources r
    WHERE r.url = v.url
       OR (r.category_id = v_cat_cc AND lower(trim(r.title)) = lower(trim(v.title)))
  );

  -- 6. WEIRD INTERNET
  SELECT id INTO v_cat_weird
  FROM public.shared_resource_categories
  WHERE lower(trim(title)) = lower('WEIRD INTERNET')
  LIMIT 1;
  IF v_cat_weird IS NULL THEN
    SELECT category_id INTO v_cat_weird FROM public.shared_resources
    WHERE url IN ('https://gifypet.neocities.org/', 'https://blinkies.cafe/?s=0093-cats', 'https://ojack.xyz/PIXELSYNTH/', 'https://forever.zeroteam.sk/download.htm', 'https://koma-elektronik.com/chromaplane/chromaplane-tuning.html?note1=84&note2=92&note3=95&note4=90&note5=70&note6=73&note7=75&note8=47&note9=63&note10=66') LIMIT 1;
  END IF;
  IF v_cat_weird IS NULL THEN
    INSERT INTO public.shared_resource_categories (title, description, ascii_art, sort_order)
    VALUES ('WEIRD INTERNET', '', '', 5)
    RETURNING id INTO v_cat_weird;
  END IF;

  INSERT INTO public.shared_resources (category_id, title, url, description, sort_order)
  SELECT v_cat_weird, v.title, v.url, v.description, v.sort_order
  FROM (VALUES
    ('GifyPet', 'https://gifypet.neocities.org/', 'Crea tu propia mascota virtual.', 0),
    ('Blinkies Cafe', 'https://blinkies.cafe/?s=0093-cats', '', 1),
    ('PixelSynth', 'https://ojack.xyz/PIXELSYNTH/', '', 2),
    ('Forever Demoscene', 'https://forever.zeroteam.sk/download.htm', '', 3),
    ('Chromaplane', 'https://koma-elektronik.com/chromaplane/chromaplane-tuning.html?note1=84&note2=92&note3=95&note4=90&note5=70&note6=73&note7=75&note8=47&note9=63&note10=66', '', 4)
  ) AS v(title, url, description, sort_order)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.shared_resources r
    WHERE r.url = v.url
       OR (r.category_id = v_cat_weird AND lower(trim(r.title)) = lower(trim(v.title)))
  );
END $$;
