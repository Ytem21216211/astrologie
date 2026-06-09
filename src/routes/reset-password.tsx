import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Toaster, toast } from "sonner";
import { StarsBackground } from "@/components/StarsBackground";
import { Loader2, Sparkles } from "lucide-react";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [{ title: "Réinitialiser le mot de passe" }],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Supabase auto-handles the recovery token from the URL hash and creates a session.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Mot de passe mis à jour.");
      setTimeout(() => navigate({ to: "/dashboard" }), 800);
    } catch (e: any) {
      toast.error(e?.message || "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center px-6">
      <StarsBackground />
      <Toaster theme="dark" position="top-center" />
      <form onSubmit={onSubmit} className="relative glass-strong rounded-2xl p-8 md:p-10 shadow-elevated w-full max-w-md">
        <div className="flex items-center gap-2 mb-2 text-foreground/70">
          <Sparkles className="w-4 h-4" />
          <span className="text-xs uppercase tracking-[0.25em]">Nouveau mot de passe</span>
        </div>
        <h1 className="text-3xl font-display mb-2">Réinitialisation</h1>
        <p className="text-sm text-muted-foreground mb-6">
          {ready ? "Choisissez un nouveau mot de passe." : "Ouvrez le lien reçu par email pour continuer."}
        </p>

        <label className="block text-sm font-medium text-foreground/90 mb-2">Nouveau mot de passe</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
          disabled={!ready}
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 mb-6 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-40"
          placeholder="••••••"
        />

        <button
          type="submit"
          disabled={loading || !ready}
          className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-aurora text-primary-foreground font-medium shadow-glow hover:shadow-elevated transition-all disabled:opacity-50"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          Mettre à jour
        </button>

        <Link to="/login" className="block mt-6 text-xs text-center text-foreground/40 hover:text-foreground/70">
          ← Retour à la connexion
        </Link>
      </form>
    </div>
  );
}
