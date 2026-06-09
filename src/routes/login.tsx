import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Toaster, toast } from "sonner";
import { StarsBackground } from "@/components/StarsBackground";
import { Loader2, Sparkles } from "lucide-react";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Connexion admin · Dashboard" },
      { name: "description", content: "Connexion administrateur au dashboard." },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard" });
    });
  }, [navigate]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      toast.success("Connexion réussie.");
      navigate({ to: "/dashboard" });
    } catch (e: any) {
      toast.error(e?.message === "Invalid login credentials"
        ? "Mot de passe incorrect. Cliquez sur « Mot de passe oublié »."
        : e?.message || "Erreur d'authentification");
    } finally {
      setLoading(false);
    }
  }

  async function onForgotPassword() {
    if (!email) {
      toast.error("Saisissez votre email d'abord.");
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success("Email de réinitialisation envoyé. Vérifiez votre boîte.");
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de l'envoi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center px-6">
      <StarsBackground />
      <Toaster theme="dark" position="top-center" />

      <form
        onSubmit={onSubmit}
        className="relative glass-strong rounded-2xl p-8 md:p-10 shadow-elevated w-full max-w-md"
      >
        <div className="flex items-center gap-2 mb-2 text-foreground/70">
          <Sparkles className="w-4 h-4" />
          <span className="text-xs uppercase tracking-[0.25em]">Dashboard</span>
        </div>
        <h1 className="text-3xl font-display mb-2">Connexion admin</h1>
        <p className="text-sm text-muted-foreground mb-6">Accès réservé à l’administration.</p>

        <label className="block text-sm font-medium text-foreground/90 mb-2">Email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 mb-4 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/50"
          placeholder="vous@exemple.com"
        />

        <label className="block text-sm font-medium text-foreground/90 mb-2">Mot de passe</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 mb-6 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/50"
          placeholder="••••••"
        />

        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-aurora text-primary-foreground font-medium shadow-glow hover:shadow-elevated transition-all disabled:opacity-50"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          Se connecter
        </button>

        <button
          type="button"
          onClick={onForgotPassword}
          disabled={loading}
          className="block w-full mt-3 text-xs text-center text-foreground/60 hover:text-foreground underline underline-offset-4"
        >
          Mot de passe oublié ?
        </button>

        <Link to="/" className="block mt-4 text-xs text-center text-foreground/40 hover:text-foreground/70">
          ← Retour au questionnaire
        </Link>
      </form>
    </div>
  );
}
