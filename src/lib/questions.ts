export type FieldType = "text" | "textarea" | "email" | "date" | "time" | "checkboxes";

export interface Field {
  id: string;
  label: string;
  hint?: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  options?: string[]; // for checkboxes
}

export interface Step {
  id: string;
  title: string;
  subtitle?: string;
  fields: Field[];
}

export const STEPS: Step[] = [
  {
    id: "identity",
    title: "Faisons connaissance",
    subtitle: "Quelques informations pour personnaliser votre analyse",
    fields: [
      { id: "lastName", label: "Nom", type: "text", required: true, placeholder: "Votre nom" },
      { id: "firstName", label: "Prénom", type: "text", required: true, placeholder: "Votre prénom" },
      { id: "email", label: "Adresse e-mail", type: "email", required: true, placeholder: "vous@exemple.com" },
      { id: "instagram", label: "@ Instagram", type: "text", placeholder: "@votrecompte" },
    ],
  },
  {
    id: "birth",
    title: "Votre naissance",
    subtitle: "Le moment précis qui dessine votre carte du ciel",
    fields: [
      { id: "birthDate", label: "Date de naissance", type: "date", required: true },
      { id: "birthTime", label: "Heure de naissance", type: "time", required: true, hint: "Aussi précis que possible — déterminant pour les maisons" },
      { id: "birthPlace", label: "Lieu de naissance", type: "text", required: true, placeholder: "Ville, Pays" },
    ],
  },
  {
    id: "approach",
    title: "Votre approche",
    fields: [
      {
        id: "alreadyExplored",
        label: "Avez-vous déjà exploré votre thème astral ?",
        hint: "Si oui, quels aspects vous ont particulièrement marqué ?",
        type: "textarea",
      },
      {
        id: "expectations",
        label: "Qu'attendez-vous principalement de cette consultation ?",
        hint: "Comprendre vos traits, explorer vos défis, découvrir votre potentiel…",
        type: "textarea",
      },
    ],
  },
  {
    id: "focus",
    title: "Vos priorités",
    fields: [
      {
        id: "focusAreas",
        label: "Domaines à mettre en lumière",
        type: "checkboxes",
        options: [
          "Amour & relations",
          "Carrière & finances",
          "Santé & bien-être",
          "Développement personnel",
          "Spiritualité",
          "Famille",
        ],
      },
      {
        id: "currentConcerns",
        label: "Préoccupations ou questionnements actuels",
        type: "textarea",
      },
    ],
  },
  {
    id: "personality",
    title: "Votre tempérament",
    fields: [
      {
        id: "temperament",
        label: "Comment décririez-vous votre tempérament général ?",
        hint: "Calme, dynamique, passionné, réservé…",
        type: "textarea",
      },
      {
        id: "strengths",
        label: "Vos principales forces et qualités",
        type: "textarea",
      },
      {
        id: "growthAreas",
        label: "Traits que vous aimeriez mieux comprendre ou travailler",
        type: "textarea",
      },
    ],
  },
  {
    id: "goals",
    title: "Vos horizons",
    fields: [
      {
        id: "shortTermGoals",
        label: "Objectifs à court terme (1 à 3 ans)",
        type: "textarea",
      },
      {
        id: "longTermGoals",
        label: "Objectifs à long terme (5 à 10 ans)",
        type: "textarea",
      },
    ],
  },
  {
    id: "relationships",
    title: "Vos relations",
    fields: [
      {
        id: "relationshipsDescription",
        label: "Comment décririez-vous vos relations en général ?",
        type: "textarea",
      },
      {
        id: "relationshipQuestions",
        label: "Cherchez-vous des éclaircissements sur vos relations actuelles ?",
        type: "textarea",
      },
      {
        id: "loveImportance",
        label: "Place de l'amour et du couple dans votre vie",
        type: "textarea",
      },
    ],
  },
  {
    id: "patterns",
    title: "Cycles & transitions",
    fields: [
      {
        id: "recurringPatterns",
        label: "Schémas récurrents que vous souhaitez surmonter",
        type: "textarea",
      },
      {
        id: "currentTransition",
        label: "Êtes-vous dans une phase de transition ?",
        hint: "Changement de travail, séparation, quête de sens…",
        type: "textarea",
      },
    ],
  },
  {
    id: "spirituality",
    title: "Votre dimension intérieure",
    fields: [
      {
        id: "spiritualSensitivity",
        label: "Sensibilité aux sujets spirituels",
        hint: "Souhaitez-vous les intégrer à l'analyse ?",
        type: "textarea",
      },
      {
        id: "practices",
        label: "Pratiques qui vous accompagnent (méditation, yoga…)",
        type: "textarea",
      },
      {
        id: "lifeMission",
        label: "Avez-vous une intuition de votre 'mission de vie' ?",
        type: "textarea",
      },
    ],
  },
  {
    id: "deeper",
    title: "Pour aller plus loin",
    fields: [
      {
        id: "values",
        label: "Valeurs ou croyances qui guident vos choix",
        hint: "Famille, liberté, créativité, sécurité…",
        type: "textarea",
      },
      {
        id: "definingMoments",
        label: "Moments marquants qui vous ont fait évoluer",
        type: "textarea",
      },
      {
        id: "feelDiscover",
        label: "Qu'aimeriez-vous ressentir ou comprendre sur vous-même ?",
        type: "textarea",
      },
      {
        id: "specificDetails",
        label: "Éléments spécifiques à voir figurer dans votre analyse",
        type: "textarea",
      },
      {
        id: "other",
        label: "Autres choses à partager",
        type: "textarea",
      },
    ],
  },
];

export type Answers = Record<string, string | string[]>;
