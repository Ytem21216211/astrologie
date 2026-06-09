export type TierId = "decouverte" | "approfondie" | "signature";

export const TIERS: Array<{
  id: TierId;
  price: string;
  name: string;
  tagline: string;
  path: "/decouverte" | "/approfondie" | "/signature";
}> = [
  {
    id: "decouverte",
    price: "140 €",
    name: "Découverte",
    tagline: "Une belle analyse",
    path: "/decouverte",
  },
  {
    id: "approfondie",
    price: "197 €",
    name: "Approfondie",
    tagline: "Version approfondie + clés concrètes pour vous aligner et débloquer",
    path: "/approfondie",
  },
  {
    id: "signature",
    price: "333 €",
    name: "Signature",
    tagline: "Lecture ultra précise des schémas et aspects dominants + plan clair et concret pour transformer",
    path: "/signature",
  },
];

export const TIER_BY_ID: Record<TierId, (typeof TIERS)[number]> = Object.fromEntries(
  TIERS.map((t) => [t.id, t])
) as Record<TierId, (typeof TIERS)[number]>;
