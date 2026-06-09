import { createFileRoute, Link } from "@tanstack/react-router";
import { Toaster } from "sonner";
import { StarsBackground } from "@/components/StarsBackground";
import { Questionnaire } from "@/components/Questionnaire";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Thème astral personnalisé · votre questionnaire" },
      { name: "description", content: "Partagez vos données de naissance et vos confidences pour recevoir votre thème astral introspectif." },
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
          <span className="font-display text-xl tracking-wide text-foreground/80">
            ✦ Thème astral
          </span>
          <Link to="/login" className="text-xs uppercase tracking-[0.25em] text-foreground/50 hover:text-foreground/80 transition">
            Espace admin
          </Link>
        </div>
      </header>

      <main className="relative px-6 pt-8">
        <Questionnaire />
      </main>
    </div>
  );
}
