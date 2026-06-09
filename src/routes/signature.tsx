import { createFileRoute, Link } from "@tanstack/react-router";
import { Toaster } from "sonner";
import { StarsBackground } from "@/components/StarsBackground";
import { Questionnaire } from "@/components/Questionnaire";

export const Route = createFileRoute("/signature")({
  head: () => ({
    meta: [
      { title: "Thème astral Signature (333 €) · plan de transformation" },
      { name: "description", content: "Lecture ultra précise de vos schémas et aspects dominants + plan clair et concret pour transformer." },
      { property: "og:title", content: "Thème astral Signature — 333 €" },
      { property: "og:description", content: "Lecture ultra précise des schémas et aspects dominants + plan clair et concret pour transformer." },
    ],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="relative min-h-screen pb-24">
      <StarsBackground />
      <Toaster theme="dark" position="top-center" />

      <header className="relative px-6 pt-10 pb-6">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <Link to="/" className="font-display text-xl tracking-wide text-foreground/80 hover:text-foreground transition">
            ✦ Thème astral
          </Link>
          <span className="text-xs uppercase tracking-[0.25em] text-foreground/50">Signature · 333 €</span>
        </div>
      </header>

      <main className="relative px-6 pt-8">
        <Questionnaire tier="signature" />
      </main>
    </div>
  );
}
