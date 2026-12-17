import { useState, useEffect } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { ShieldAlert, ArrowLeft, Loader2, Phone, User, Mail, Lock } from "lucide-react";
import { BarberGoLogo } from "../components/ui/logo";
import { InstallAppButton } from "../components/InstallAppButton";
import { toast } from "sonner";
import { getCurrentUser, setCurrentUser, addClient, logout, getBarberShopProfile, getClinicPngMirror } from "../lib/db";
import { supabase, isSupabaseConfigured } from "../lib/supabase";

const DEFAULT_OG_IMAGE = "https://belladonnastudiogo.netlify.app/og_image.png?v=6";

export const Route = createFileRoute("/login")({
  loader: async (ctx) => {
    const loc = (ctx as any)?.location;
    const search = (loc?.search ?? {}) as Record<string, unknown>;
    const tenant = (search.t as string) || (search.barberia as string) || (search.clinica as string) || "";
    if (tenant) {
      const profile = await getBarberShopProfile(tenant);
      const pngIcon = profile?.logoUrl ? await getClinicPngMirror(profile) : null;
      return { profile, pngIcon, tenant };
    }
    return { profile: null, pngIcon: null, tenant: "" };
  },
  head: ({ loaderData }) => {
    const profile = loaderData?.profile ?? null;
    const tenant = loaderData?.tenant ?? "";
    const shopName = profile?.name || "BellaDonna Studio GO";
    const title = `${shopName} — Agendamento Online`;
    const description = `Agende seu horário no salão ${shopName} online de forma rápida e prática!`;
    const logoUrl = profile?.logoUrl?.trim() || "";
    const tenantPrefix = profile?.tenantId ? profile.tenantId.split("@")[0].toLowerCase().replace(/[^a-z0-9_-]/g, "") : "";
    const isStorageLogo = logoUrl.includes(".supabase.co/storage");
    const mirrorUrl = tenantPrefix && logoUrl && !logoUrl.includes("/clinics/") && !isStorageLogo ? `/clinics/${tenantPrefix}.webp` : null;
    const finalImage = mirrorUrl ? `https://belladonnastudiogo.netlify.app${mirrorUrl}` : (logoUrl || DEFAULT_OG_IMAGE);
    const imageType = finalImage.toLowerCase().split("?")[0].endsWith(".webp") ? "image/webp" : finalImage.toLowerCase().split("?")[0].endsWith(".png") ? "image/png" : "image/jpeg";
    const pngIcon = (loaderData as any)?.pngIcon as string | null | undefined;
    const appleTouchIcon =
      pngIcon ||
      (tenantPrefix ? `https://belladonnastudiogo.netlify.app/clinics/${tenantPrefix}.png` : null) ||
      (logoUrl && /\.(png|jpe?g)(\?.*)?$/i.test(logoUrl.split("?")[0]) ? logoUrl : null);

    const logoVersion = logoUrl.includes("?v=") ? logoUrl.split("?v=")[1].split("&")[0] : "";
    const manifestHref = profile
      ? `/manifest.webmanifest?t=${encodeURIComponent(profile.tenantId)}${logoVersion ? `&v=${encodeURIComponent(logoVersion)}` : ""}`
      : "/manifest.json";

    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:image", content: finalImage },
        { property: "og:image:secure_url", content: finalImage },
        { property: "og:image:type", content: imageType },
        { property: "og:image:width", content: mirrorUrl ? "512" : "1200" },
        { property: "og:image:height", content: mirrorUrl ? "512" : "630" },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: finalImage },
        { name: "twitter:image:alt", content: title },
        { name: "robots", content: "index, follow" },
      ],
      links: [
        { rel: "canonical", href: "https://belladonnastudiogo.netlify.app/login" },
        {
          rel: "manifest",
          href: manifestHref,
        },
        ...(logoUrl ? [
          { rel: "preload", as: "image", href: mirrorUrl || logoUrl, fetchPriority: "high" },
          { rel: "icon", href: logoUrl },
        ] : []),
        ...(appleTouchIcon ? [{ rel: "apple-touch-icon", href: appleTouchIcon }] : []),
      ],
    };
  },
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const loaderData = Route.useLoaderData() as { profile: any; pngIcon: string | null; tenant: string } | undefined;
  const [activeTab, setActiveTab] = useState<"client" | "admin">("client");
  const [loading, setLoading] = useState(false);
  const [isClientOnly, setIsClientOnly] = useState(false);
  const [shopProfile, setShopProfile] = useState<any>(loaderData?.profile || null);
  const [isAdminOverride, setIsAdminOverride] = useState(false);

  // Client form state
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");

  // Admin form state
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");

  // Check if already logged in
  useEffect(() => {
    const loaderProfile = loaderData?.profile || null;
    const loaderTenant = loaderData?.tenant || "";
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const isOverride = params.get("admin") === "true" || params.get("role") === "admin";
      setIsAdminOverride(isOverride);

      if (isOverride) {
        setIsClientOnly(false);
        setActiveTab("admin");
        window.localStorage.removeItem("mbg_client_tenant");
      } else {
        const tenant = params.get("t") || params.get("barberia") || params.get("clinica") || loaderTenant;
        if (tenant) {
          setIsClientOnly(true);
          setActiveTab("client");
          if (loaderProfile) {
            window.localStorage.setItem("mbg_client_tenant", loaderProfile.tenantId);
          } else {
            if (tenant.includes("@")) {
              window.localStorage.setItem("mbg_client_tenant", tenant);
            }
            getBarberShopProfile(tenant).then((prof) => {
              if (prof?.tenantId) {
                window.localStorage.setItem("mbg_client_tenant", prof.tenantId);
              }
              setShopProfile(prof);
            });
          }
        } else {
          setIsClientOnly(false);
          const storedTenant = window.localStorage.getItem("mbg_client_tenant");
          if (storedTenant && !loaderProfile) {
            getBarberShopProfile(storedTenant).then(setShopProfile);
          }
        }
      }
    }

    const checkSession = async () => {
      if (isSupabaseConfigured) {
        const { data: { session } } = await supabase.auth.getSession();

        // Só redireciona para o admin se não for um link direto de cliente (t, barberia ou clinica)
        const params = new URLSearchParams(window.location.search);
        const isClientLink = params.get("t") || params.get("barberia") || params.get("clinica");

        if (session && !isClientLink) {
          setCurrentUser({
            role: "admin",
            name: session.user?.user_metadata?.name || "Salão Administrador",
            email: session.user?.email || "",
          });
          navigate({ to: "/admin" });
        } else {
          // Prevent infinite redirect loops if there is an offline session but no Supabase session
          const localSession = getCurrentUser();
          if (localSession && localSession.role === "admin") {
            logout();
          } else if (localSession && localSession.role === "client") {
            const isOverride = params.get("admin") === "true" || params.get("role") === "admin";
            if (!isOverride) {
              navigate({ to: "/client" });
            }
          }
        }
      } else {
        const session = getCurrentUser();
        if (session) {
          if (session.role === "admin") {
            navigate({ to: "/admin" });
          } else {
            const params = new URLSearchParams(window.location.search);
            const isOverride = params.get("admin") === "true" || params.get("role") === "admin";
            if (!isOverride) {
              navigate({ to: "/client" });
            }
          }
        }
      }
    };

    checkSession();
  }, [navigate]);

  const handleClientSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || clientPhone.length < 10) {
      toast.error("Por favor, preencha o nome e um telefone válido.");
      return;
    }

    setLoading(true);
    setTimeout(async () => {
      if (typeof window !== "undefined" && shopProfile?.tenantId) {
        window.localStorage.setItem("mbg_client_tenant", shopProfile.tenantId);
      }
      // Add or find client in database
      const client = await addClient(clientName, clientPhone);

      // Save session
      setCurrentUser({
        role: "client",
        name: client.name,
        phone: client.phone,
      });

      toast.success(`Bem-vindo, ${client.name}! Redirecionando para o agendamento...`);
      navigate({ to: "/client" });
      setLoading(false);
    }, 800);
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminEmail || !adminPassword) {
      toast.error("Por favor, preencha todos os campos.");
      return;
    }

    setLoading(true);
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: adminEmail,
          password: adminPassword,
        });

        if (error) throw error;

        // Save session locally to support getCurrentUser()
        setCurrentUser({
          role: "admin",
          name: data.user?.user_metadata?.name || "Salão Administrador",
          email: adminEmail,
        });

        toast.success("Login administrativo efetuado com sucesso!");
        navigate({ to: "/admin" });
      } catch (error: any) {
        console.error("Erro no login ADM:", error);
        toast.error(error.message || "E-mail ou senha incorretos.");
      } finally {
        setLoading(false);
      }
    } else {
      // Fallback local if Supabase is not configured: check if there's a custom password saved
      const storedPassword = typeof window !== "undefined" ? window.localStorage.getItem(`mbg_local_password_${adminEmail}`) : null;
      const expectedPassword = storedPassword || "123456";

      if (adminPassword === expectedPassword) {
        setCurrentUser({
          role: "admin",
          name: adminEmail.split("@")[0].toUpperCase(),
          email: adminEmail,
        });
        toast.success("Login efetuado com sucesso!");
        navigate({ to: "/admin" });
      } else {
        toast.error("Senha incorreta.");
      }
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-white flex flex-col justify-between antialiased">
      {/* Header / Nav */}
      <header className="px-6 py-4 flex items-center justify-end min-h-[52px]">
        {shopProfile && activeTab !== "admin" && <InstallAppButton clinicName={shopProfile.name} />}
      </header>

      {/* Main card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className={`w-full max-w-md glass-card rounded-3xl p-8 shadow-2xl transition-all duration-500 ${activeTab === "client" ? "glow-emerald" : "glow-gold"
          }`}>
          {/* Logo */}
          <div className="flex flex-col items-center mb-8">
            {shopProfile?.logoUrl ? (
              <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-amber-500 mb-3 flex items-center justify-center bg-zinc-900 shadow-xl shrink-0">
                <img
                  src={shopProfile.logoUrl}
                  alt={shopProfile.name}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <BarberGoLogo className="w-16 h-16 mb-3 animate-pulse" />
            )}
            <h1 className="text-2xl font-extrabold tracking-tight">
              {shopProfile ? shopProfile.name : (
                <>BellaDonna Studio <span className="text-amber-500">GO</span></>
              )}
            </h1>
            <p className="text-zinc-500 text-xs mt-1 text-center">
              {isAdminOverride ? "Identifique-se para acessar o painel" : isClientOnly ? "Identifique-se para Agendar seu Horário" : "Selecione como deseja acessar"}
            </p>
          </div>

          {/* Role selection tab */}
          {isAdminOverride ? (
            <div className="flex justify-center mb-6">
              <span className="rounded-xl bg-gold-gradient text-zinc-950 px-8 py-2.5 text-xs font-black uppercase shadow-md glow-gold-sm tracking-wider select-none">
                PROFISSIONAL / ADM
              </span>
            </div>
          ) : (
            <div className="flex justify-center mb-6">
              <span className="rounded-xl bg-amber-500 text-zinc-950 px-8 py-2.5 text-xs font-black uppercase shadow-md glow-emerald-sm tracking-wider select-none">
                CLIENTE
              </span>
            </div>
          )}

          {activeTab === "client" ? (
            /* CLIENT FORM */
            <form onSubmit={handleClientSubmit} className="space-y-4">
              <div>
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-pink-400">Seu Nome</label>
                <div className="relative mt-1.5">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ex: Maria Silva"
                    className="w-full rounded-xl bg-zinc-950/90 pl-11 pr-4 py-3.5 text-sm text-pink-300 placeholder:text-zinc-600 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.25)] focus:ring-pink-400 focus:outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-pink-400">Celular (WhatsApp)</label>
                <div className="relative mt-1.5">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                  <input
                    type="tel"
                    required
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value.replace(/\D/g, ""))}
                    placeholder="Ex: 62999998888"
                    className="w-full rounded-xl bg-zinc-950/90 pl-11 pr-4 py-3.5 text-sm text-pink-300 placeholder:text-zinc-650 ring-2 ring-pink-500/50 shadow-[0_0_10px_rgba(244,114,182,0.25)] focus:ring-pink-400 focus:outline-none transition-all"
                  />
                </div>
                <p className="text-[10px] text-zinc-500 mt-1">Apenas números com DDD</p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-amber-500 py-3.5 text-sm font-bold tracking-wide text-zinc-950 hover:bg-amber-400 active:scale-95 transition-all shadow-lg shadow-amber-500/10 flex items-center justify-center gap-2 mt-2"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "AGENDAR MEU HORÁRIO →"}
              </button>
            </form>
          ) : (
            /* ADMIN FORM */
            <form onSubmit={handleAdminSubmit} className="space-y-4">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">E-mail Administrativo</label>
                <div className="relative mt-1.5">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@belladonna.com"
                    className="w-full rounded-xl bg-zinc-950/90 pl-11 pr-4 py-3.5 text-sm text-white placeholder:text-zinc-600 ring-1 ring-zinc-800 focus:ring-2 focus:ring-[#fbbf24] focus:outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Senha</label>
                <div className="relative mt-1.5">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                  <input
                    type="password"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full rounded-xl bg-zinc-950/90 pl-11 pr-4 py-3.5 text-sm text-white placeholder:text-zinc-600 ring-1 ring-zinc-800 focus:ring-2 focus:ring-[#fbbf24] focus:outline-none transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-gold-gradient py-3.5 text-sm font-bold tracking-wide hover:opacity-90 active:scale-95 transition-all shadow-lg shadow-amber-500/10 flex items-center justify-center gap-2 mt-2"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin text-zinc-950" /> : "ENTRAR NO PAINEL →"}
              </button>
            </form>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="py-6 text-center text-xs text-zinc-600 border-t border-zinc-900/60">
        © {new Date().getFullYear()} BellaDonna Studio GO — Todos os direitos reservados.
      </footer>
    </div>
  );
}
