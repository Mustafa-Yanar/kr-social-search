"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Loader2, AlertTriangle } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { LoginForm } from "@/components/LoginForm";
import { SearchDashboard } from "@/components/SearchDashboard";

export default function HomePage() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    try {
      const supabase = getSupabaseClient();

      supabase.auth.getSession().then(({ data }) => {
        if (!mounted) return;
        setSession(data.session);
        setLoading(false);
      });

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        if (!mounted) return;
        setSession(nextSession);
      });

      return () => {
        mounted = false;
        subscription.unsubscribe();
      };
    } catch (err) {
      setConfigError(
        err instanceof Error ? err.message : "Supabase yapılandırması eksik."
      );
      setLoading(false);
    }
  }, []);

  if (configError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-sm text-amber-200 space-y-2">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-5 w-5 text-amber-400" />
            Ortam Değişkenleri Eksik
          </div>
          <p className="text-xs text-amber-200/80">{configError}</p>
          <p className="text-xs text-zinc-400">
            Vercel veya <code>web/.env.local</code> içine{" "}
            <code>NEXT_PUBLIC_SUPABASE_URL</code> ve{" "}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> eklemelisin.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
      </div>
    );
  }

  if (!session) {
    return <LoginForm />;
  }

  return <SearchDashboard user={session.user} />;
}
