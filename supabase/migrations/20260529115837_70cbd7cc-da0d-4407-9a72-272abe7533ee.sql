
-- Helper function first (idempotent)
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger LANGUAGE plpgsql SET search_path = public
AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- ENUMS
CREATE TYPE public.pipeline_status AS ENUM
  ('pending','analyzing','briefing','writing','completed','failed');
CREATE TYPE public.chapter_status AS ENUM
  ('pending','generating','completed','failed');
CREATE TYPE public.prompt_step_type AS ENUM
  ('astro_analysis','questionnaire_analysis','summary_brief',
   'chapter_1','chapter_2','chapter_3','chapter_4',
   'chapter_5','chapter_6','chapter_7');
CREATE TYPE public.prompt_offer_level AS ENUM
  ('decouverte','approfondie','signature','all');
CREATE TYPE public.edit_actor AS ENUM ('admin','client');

ALTER TABLE public.submissions
  ADD COLUMN IF NOT EXISTS pipeline_status public.pipeline_status NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS error_message text;

-- prompt_templates
CREATE TABLE public.prompt_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  step_type public.prompt_step_type NOT NULL,
  offer_level public.prompt_offer_level NOT NULL,
  system_prompt text NOT NULL DEFAULT '',
  user_prompt_template text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
CREATE UNIQUE INDEX prompt_templates_active_uniq
  ON public.prompt_templates (step_type, offer_level) WHERE is_active = true;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prompt_templates TO authenticated;
GRANT ALL ON public.prompt_templates TO service_role;
ALTER TABLE public.prompt_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage prompt templates" ON public.prompt_templates
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER trg_prompt_templates_updated BEFORE UPDATE ON public.prompt_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- report_inputs
CREATE TABLE public.report_inputs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL UNIQUE REFERENCES public.submissions(id) ON DELETE CASCADE,
  astro_analysis text,
  questionnaire_analysis text,
  chapter_briefs jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.report_inputs TO authenticated;
GRANT ALL ON public.report_inputs TO service_role;
ALTER TABLE public.report_inputs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage report inputs" ON public.report_inputs
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER trg_report_inputs_updated BEFORE UPDATE ON public.report_inputs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- report_chapters
CREATE TABLE public.report_chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.submissions(id) ON DELETE CASCADE,
  chapter_index int NOT NULL CHECK (chapter_index BETWEEN 1 AND 7),
  chapter_title text NOT NULL DEFAULT '',
  chapter_content text NOT NULL DEFAULT '',
  chapter_brief jsonb,
  prompt_template_id uuid REFERENCES public.prompt_templates(id),
  status public.chapter_status NOT NULL DEFAULT 'pending',
  generated_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (submission_id, chapter_index)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.report_chapters TO authenticated;
GRANT SELECT ON public.report_chapters TO anon;
GRANT ALL ON public.report_chapters TO service_role;
ALTER TABLE public.report_chapters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage report chapters" ON public.report_chapters
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Public read chapters" ON public.report_chapters
  FOR SELECT TO anon, authenticated USING (true);
CREATE TRIGGER trg_report_chapters_updated BEFORE UPDATE ON public.report_chapters
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- chapter_edit_history
CREATE TABLE public.chapter_edit_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.report_chapters(id) ON DELETE CASCADE,
  previous_content text NOT NULL,
  new_content text NOT NULL,
  user_instruction text NOT NULL,
  modified_by public.edit_actor NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chapter_edit_history TO authenticated;
GRANT ALL ON public.chapter_edit_history TO service_role;
ALTER TABLE public.chapter_edit_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage edit history" ON public.chapter_edit_history
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- SEED 27 prompt templates
DO $$
DECLARE
  tone_d text := E'OFFRE Découverte (140€). Astrologue bienveillant et accessible. Analyse claire, chaleureuse, centrée sur la compréhension de soi. Style sensible, contemplatif, inspirant. ~3-4 pages par chapitre.';
  tone_a text := E'OFFRE Approfondie (197€). Astrologue expert. Analyse en profondeur avec clés concrètes et actionnables, exemples du quotidien, exercices pratiques d''alignement. ~4-5 pages par chapitre.';
  tone_s text := E'OFFRE Signature (333€). Astrologue de haut niveau spécialisé en schémas complexes. Analyse la géométrie symbolique des aspects dominants, identifie les patterns karmiques et tensions créatrices, les ressources cachées dans les dissonances. Plan de transformation concret. Ton précis, profond, transformationnel. ~5-6 pages par chapitre.';
  fmt text := E'Tu écris en français, à la deuxième personne du singulier (tu). Style fluide, paragraphes (pas de listes à puces, pas de titres internes). Jamais de jargon non expliqué.';
  chapters jsonb := '[
    {"i":1,"title":"Portrait astrologique fondamental"},
    {"i":2,"title":"Schémas émotionnels & relationnels"},
    {"i":3,"title":"Mission de vie & expression créatrice"},
    {"i":4,"title":"Défis karmiques & zones de croissance"},
    {"i":5,"title":"Cycles actuels & fenêtres d''opportunité"},
    {"i":6,"title":"Clés concrètes d''alignement & plan d''action"},
    {"i":7,"title":"Lecture des aspects dominants & architecture du destin"}
  ]'::jsonb;
  ch jsonb;
  tier text;
  tones jsonb;
BEGIN
  tones := jsonb_build_object('decouverte', tone_d, 'approfondie', tone_a, 'signature', tone_s);

  FOR tier IN SELECT unnest(ARRAY['decouverte','approfondie','signature']) LOOP
    INSERT INTO public.prompt_templates (name, step_type, offer_level, system_prompt, user_prompt_template) VALUES
      ('Analyse astrologique brute — ' || tier, 'astro_analysis', tier::public.prompt_offer_level,
       (tones->>tier) || E'\n' || fmt || E'\nTu produis une analyse astrologique structurée et narrative à partir des données brutes. Tu ne t''adresses pas encore directement à la personne ; tu prépares une matière dense que d''autres étapes utiliseront. Identifie configurations majeures, tensions, harmonies, dominantes.',
       E'Données astrologiques (zodiaque tropical, maisons Placidus) :\n{{astro_data}}\n\nRédige une analyse narrative structurée de cette carte du ciel pour {{prenom}}. Niveau d''offre : {{offer_level}}.'),
      ('Analyse questionnaire — ' || tier, 'questionnaire_analysis', tier::public.prompt_offer_level,
       (tones->>tier) || E'\n' || fmt || E'\nTu analyses les réponses du questionnaire à la lumière de l''analyse astrologique fournie. Tu identifies profil psychologique, thèmes récurrents, blocages, aspirations.',
       E'Analyse astrologique de référence :\n{{analyse_astro}}\n\nRéponses du questionnaire de {{prenom}} :\n{{questionnaire_answers}}\n\nProduis un profil psychologique synthétique : thèmes, blocages, aspirations, points de tension entre ce que la personne exprime et ce que sa carte révèle.'),
      ('Sommaire-Brief JSON — ' || tier, 'summary_brief', tier::public.prompt_offer_level,
       (tones->>tier) || E'\nTu produis UNIQUEMENT un JSON strict, sans markdown, sans commentaire avant ou après.',
       E'À partir des deux analyses suivantes, produis le brief structuré des chapitres pour une offre {{offer_level}}.\n\nAnalyse astrologique :\n{{analyse_astro}}\n\nAnalyse questionnaire :\n{{analyse_questionnaire}}\n\nNombre de chapitres : Découverte=4, Approfondie=6, Signature=7.\n\nJSON strict :\n{"chapters":[{"index":1,"title":"...","subtitles":["..."],"narrative_angle":"...","astro_elements":["..."],"questionnaire_elements":["..."],"transformational_thread":"..."}]}');
  END LOOP;

  FOR ch IN SELECT * FROM jsonb_array_elements(chapters) LOOP
    FOR tier IN SELECT unnest(ARRAY['decouverte','approfondie','signature']) LOOP
      IF (ch->>'i')::int IN (5,6) AND tier = 'decouverte' THEN CONTINUE; END IF;
      IF (ch->>'i')::int = 7 AND tier <> 'signature' THEN CONTINUE; END IF;
      INSERT INTO public.prompt_templates (name, step_type, offer_level, system_prompt, user_prompt_template) VALUES
        ('Chapitre ' || (ch->>'i') || ' — ' || (ch->>'title') || ' — ' || tier,
         ('chapter_' || (ch->>'i'))::public.prompt_step_type,
         tier::public.prompt_offer_level,
         (tones->>tier) || E'\n' || fmt || E'\nTu rédiges UN chapitre du thème astral. Tu t''adresses directement à {{prenom}} avec sensibilité. Tu croises explicitement données astrologiques et éléments du questionnaire. Tu maintiens la cohérence avec les chapitres déjà rédigés.',
         E'Chapitre à rédiger : "' || (ch->>'title') || E'".\n\nBrief du chapitre :\n{{chapter_brief}}\n\nRésumé des chapitres déjà rédigés :\n{{previous_chapters_summary}}\n\nLongueur cible : {{target_pages}} pages (environ 1200-1800 mots).\nCommence directement par le contenu (pas de titre, pas de "Chapitre X").');
    END LOOP;
  END LOOP;
END $$;
