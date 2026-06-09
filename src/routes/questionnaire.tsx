import { createFileRoute, Link } from "@tanstack/react-router";
import { Toaster } from "sonner";
import { StarsBackground } from "@/components/StarsBackground";
import { Questionnaire } from "@/components/Questionnaire";

export const Route = createFileRoute("/questionnaire")({
  head: () => ({
    meta: [
      { title: "Votre questionnaire · Thème astral" },
      { name: "description", content: "Partagez vos données de naissance et vos confidences pour recevoir votre thème astral personnalisé." },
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
          <span className="text-xs uppercase tracking-[0.25em] text-foreground/50">Confidentiel</span>
        </div>
      </header>

      <main className="relative px-6 pt-8">
        <Questionnaire />
      </main>
    </div>
  );
}
