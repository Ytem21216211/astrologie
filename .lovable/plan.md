
## Vue d'ensemble

On garde tout l'existant (questionnaire, calcul de la carte, login, dashboard, tiers). On remplace **uniquement** la fonction `generateText` qui faisait un seul appel "monolithique" par un pipeline en plusieurs étapes, on persiste chaque chapitre, et on ajoute deux pages admin : gestion des prompts + visualisation/édition d'une commande.

Pas d'Edge Functions Supabase : tout passe par des `createServerFn` TanStack (comme `astro.functions.ts` actuel). Claude est appelé via `ANTHROPIC_API_KEY` (déjà configurée).

---

## 1. Base de données (1 migration)

### Nouvelles tables

**`prompt_templates`** — versionnée, soft-toggle, jamais supprimée
- `step_type` enum : `astro_analysis`, `questionnaire_analysis`, `summary_brief`, `chapter_1`…`chapter_7`
- `offer_level` enum : `decouverte`, `approfondie`, `signature`, `all`
- `system_prompt` text, `user_prompt_template` text
- `version` int (incrémenté à chaque save), `is_active` bool
- Index unique partiel sur `(step_type, offer_level)` WHERE `is_active = true` → garantit 1 seule version active par couple

**`report_chapters`** — un chapitre = une ligne, regénérable
- `submission_id` (FK submissions), `chapter_index` 1-7
- `chapter_title`, `chapter_content`, `chapter_brief` jsonb
- `prompt_template_id` (FK), `status` enum, timestamps

**`report_inputs`** — sorties des 3 appels préparatoires
- `submission_id` unique, `astro_analysis` text, `questionnaire_analysis` text, `chapter_briefs` jsonb

**`chapter_edit_history`** — log des modifs IA
- `chapter_id`, `previous_content`, `new_content`, `user_instruction`, `modified_by` (`admin`|`client`)

### Colonnes ajoutées à `submissions`
- `pipeline_status` enum : `pending`, `analyzing`, `briefing`, `writing`, `completed`, `failed`
- `error_message` text nullable

### RLS + GRANTs
- Admin only (via `has_role`) sur `prompt_templates`, `report_inputs`, `chapter_edit_history`
- `report_chapters` : admin lecture/écriture ; client peut lire ses propres chapitres via `email` (page de livraison)
- GRANTs explicites `authenticated` + `service_role` partout

### Seed
27 prompt templates initiaux (3 préparatoires × 3 tiers + 7 chapitres avec leurs déclinaisons par tier), avec les tonalités décrites dans le brief (Découverte chaleureux, Approfondie expert+actionnable, Signature chirurgical).

---

## 2. Pipeline serveur (`src/lib/astro.functions.ts` + nouveaux modules)

### Structure des fichiers (split obligatoire selon les règles TanStack)

```
src/lib/
├── astro.functions.ts          # entrée principale (existante, refactorée)
├── pipeline.functions.ts       # NEW : orchestrateur + appels chapitre
├── pipeline.server.ts          # NEW : helpers (Claude call, prompt resolver, assembly)
├── pdf-builder.server.ts       # NEW : assemblage PDF depuis report_chapters
└── prompts.functions.ts        # NEW : CRUD prompt_templates pour l'admin
```

### Flux

`generateAstralTheme` (existant) →
1. Calcule la carte (inchangé)
2. Crée la `submission` avec `pipeline_status = 'analyzing'`
3. Appelle `runPipeline(submissionId, tier)` qui :
   - **Appel 1** Claude : analyse astro brute → `report_inputs.astro_analysis`
   - **Appel 2** Claude : analyse questionnaire → `report_inputs.questionnaire_analysis`
   - **Appel 3** Claude : sommaire-brief JSON → `report_inputs.chapter_briefs`
   - Boucle séquentielle sur les chapitres (4/6/7 selon tier) :
     - Construit le résumé des chapitres précédents
     - Récupère le `prompt_template` actif pour `(step_type=chapter_N, offer_level=tier ou 'all')`
     - Appel Claude → sauve dans `report_chapters` immédiatement
     - 2 retries avec backoff, puis `status='failed'` sur ce chapitre, on continue
4. Assemble le PDF depuis `report_chapters` (toujours regénérable sans Claude)
5. Met à jour `submissions.docx_base64` + `pipeline_status = 'completed'`

### Résolution de prompt
Helper qui cherche `(step_type, offer_level=tier)` actif, fallback sur `offer_level='all'`. Interpolation simple : `{{prenom}}`, `{{astro_data}}`, `{{questionnaire_answers}}`, `{{analyse_astro}}`, `{{analyse_questionnaire}}`, `{{chapter_brief}}`, `{{previous_chapters_summary}}`, `{{offer_level}}`, `{{target_pages}}`.

### Timeout Worker
Vu le nombre d'appels Claude séquentiels (jusqu'à 10 pour Signature), on risque de dépasser les 100s du Worker. Solution : **`generateAstralTheme` lance le pipeline mais ne l'attend pas en entier** → on déclenche, on renvoie un `submissionId`, et le client poll via une nouvelle fn `getSubmissionStatus`. La page de fin du questionnaire affiche une progress bar (X/N chapitres générés).

---

## 3. Admin — page "Prompts" (`/admin/prompts`)

Nouvelle route protégée par `has_role(admin)`. Layout en pipeline vertical avec codes couleur (🔵 analyse, 🟡 brief, 🟢 chapitres standard, 🟠 approfondi+, 🔴 signature only).

Chaque carte de prompt ouvre un **Drawer shadcn** avec :
- 2 `Textarea` larges : System Prompt | User Prompt Template
- Panneau latéral droit : liste cliquable des variables disponibles (insertion au curseur)
- Estimateur de tokens (chars × 0.25)
- Bouton **Tester** : modal avec données factices hardcodées (Marie, Soleil Scorpion…) → appel Claude réel → affiche output brut
- Bouton **Sauvegarder** : crée une nouvelle version (`version++`), désactive l'ancienne active, active la nouvelle
- Toggle actif/inactif
- Liste déroulante des versions précédentes avec **diff côte à côte** (simple `react-diff-viewer` ou rendu maison via `diff` lib)

Server functions : `listPromptTemplates`, `getPromptVersions`, `savePromptTemplate`, `togglePromptActive`, `testPrompt`.

---

## 4. Viewer PDF + édition IA

### Composant `<PDFViewer />`
- Affiche le PDF dans un `<iframe>` (data URL base64 → blob URL)
- Sidebar gauche : liste des chapitres (depuis `report_chapters`), clic = scroll vers ancre dans le PDF (limité : on scroll via re-render avec `#page=N` qui marche dans les viewers natifs)
- Bouton "Télécharger" en haut à droite (utilise le code existant)

### Panel édition IA (à droite, 40%)
- Dropdown sélection chapitre
- `Textarea` "Que voulez-vous modifier ?" avec placeholders rotatifs (les 4 exemples du brief)
- Bouton **Modifier avec l'IA** :
  - Appel Claude avec system = prompt actif du chapitre + user = "Voici le chapitre actuel : … Instruction : … Récris-le."
  - Affiche diff côte à côte (`react-diff-viewer-continued`)
  - Boutons **Accepter** / **Annuler**
  - Si accepté : update `report_chapters`, regénère le PDF (sans Claude), log dans `chapter_edit_history`
- Historique des modifs : liste sous le panel, bouton "Restaurer" sur chaque entrée

### Où l'afficher
- **Admin** : `/admin/orders/:id` (nouvelle route, accès via clic sur une ligne du dashboard existant)
- **Client** : `/livraison/:submissionId` (route publique avec token simple = submission id, suffisant pour MVP — on pourra durcir plus tard)

Le dashboard existant gagne :
- Colonne `pipeline_status` avec badge
- Bouton "Voir le détail" → `/admin/orders/:id`
- Lien "Page client" qui copie l'URL `/livraison/:id` dans le presse-papier

---

## 5. Détails techniques

- **Pas de clé API côté client** : `ANTHROPIC_API_KEY` lu uniquement dans `.handler()` des server fns
- **`pipeline.server.ts`** : extension `.server.ts` → bundler bloque l'import côté client (sécurité)
- **`createServerFn` chaining** : `.middleware([requireSupabaseAuth]).inputValidator(…).handler(…)` (pas de helpers sibling)
- **Diff** : ajout de `diff` (lib pure JS) — `bun add diff @types/diff`
- **Pas de nouveau format PDF** : on garde `pdf-lib` (déjà en place), juste l'assemblage change (boucle sur `report_chapters` au lieu de `content.split('§§')`)
- **Édition Claude** : on réutilise le système d'appel actuel (`fetch` Anthropic direct, modèle `claude-haiku-4-5` pour l'instant — on pourra basculer sur `claude-sonnet-4-5` pour Signature plus tard si besoin)

---

## Hors scope (à confirmer)

- ❌ Envoi automatique d'email avec PDF en pièce jointe → reste sur `mailto:` actuel
- ❌ Vrai système de tokens signés pour la page client → MVP utilise l'UUID de submission
- ❌ Authentification client (compte utilisateur) → la page de livraison est accessible par URL directe
- ❌ Refresh temps réel du dashboard quand un pipeline termine → polling manuel (refresh page)

---

## Ordre d'exécution une fois validé

1. Migration SQL (tables + seed des 27 prompts + GRANTs + RLS)
2. Modules pipeline (`pipeline.server.ts`, `pipeline.functions.ts`, `pdf-builder.server.ts`)
3. Refonte de `generateAstralTheme` (déclenche le pipeline async)
4. Polling status + UI fin de questionnaire (progress bar)
5. Server fns prompts (`prompts.functions.ts`)
6. Page `/admin/prompts` + drawer édition
7. Page `/admin/orders/:id` + page `/livraison/:id` + composant `PDFViewer` + panel édition IA
8. Mise à jour `/dashboard` (badges status + liens)
9. `bun add diff @types/diff`

C'est gros (~15-20 fichiers, ~2500 lignes). Je vais grouper les écritures en parallèle quand possible.
