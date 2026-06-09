import { createFileRoute, Link } from "@tanstack/react-router";
import { Toaster } from "sonner";
import { StarsBackground } from "@/components/StarsBackground";
import { Questionnaire } from "@/components/Questionnaire";

export const Route = createFileRoute("/decouverte")({
  head: () => ({
    meta: [
      { title: "Thème astral Découverte (140 €) · une belle analyse" },
      { name: "description", content: "Découverte : une belle analyse introspective de votre thème astral, écrite pour vous." },
      { property: "og:title", content: "Thème astral Découverte — 140 €" },
      { property: "og:description", content: "Une belle analyse introspective de votre carte du ciel." },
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
          <span className="text-xs uppercase tracking-[0.25em] text-foreground/50">Découverte · 140 €</span>
        </div>
      </header>

      <main className="relative px-6 pt-8">
        <Questionnaire tier="decouverte" />
      </main>
    </div>
  );
}
