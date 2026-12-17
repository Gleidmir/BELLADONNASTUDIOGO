import type { Context } from "@netlify/edge-functions";

const envGet = (key: string): string | undefined => {
  try {
    const g = globalThis as Record<string, any>;
    if (g.Netlify?.env?.get) return g.Netlify.env.get(key);
    if (g.Deno?.env?.get) return g.Deno.env.get(key);
    if ((import.meta as any)?.env?.[key]) return (import.meta as any).env[key];
  } catch {}
  return undefined;
};

const SUPABASE_URL =
  envGet("VITE_SUPABASE_URL") ||
  envGet("SUPABASE_URL") ||
  "https://pqrnyketwfxtoachukkv.supabase.co";
const SUPABASE_ANON_KEY =
  envGet("VITE_SUPABASE_ANON_KEY") ||
  envGet("SUPABASE_ANON_KEY") ||
  "sb_publishable_xBUUmODpo_ompZFh7_VNCw_irP8y70W";
const DEFAULT_ICON = "/og_image.png?v=6";

export const config = {
  path: "/manifest.webmanifest",
};

function imageTypeFor(url: string): string {
  const clean = url.split("?")[0].toLowerCase();
  if (clean.endsWith(".webp")) return "image/webp";
  if (clean.endsWith(".jpg") || clean.endsWith(".jpeg")) return "image/jpeg";
  if (clean.endsWith(".svg")) return "image/svg+xml";
  return "image/png";
}

function tenantPrefixOf(tenantId: string): string {
  return tenantId.split("@")[0].toLowerCase().replace(/[^a-z0-9_-]/g, "");
}

export default async (request: Request, context: Context) => {
  const url = new URL(request.url);
  const tenantParam = (url.searchParams.get("t") || "").trim();

  let shopName = "";
  let shopLogo = "";
  let canonicalTenant = tenantParam;

  if (tenantParam) {
    try {
      const encodedTenant = encodeURIComponent(tenantParam);
      const encodedSlug = encodeURIComponent(tenantParam.toLowerCase());
      const headers = {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      };
      let res = await fetch(
        `${SUPABASE_URL}/rest/v1/barber_shops?select=name,logo_url,tenant_id&or=(tenant_id.eq.${encodedTenant},slug.eq.${encodedSlug},tenant_id.like.${encodedTenant}@*)&limit=1`,
        { headers }
      );
      if (!res.ok) {
        res = await fetch(
          `${SUPABASE_URL}/rest/v1/barber_shops?select=name,logo_url,tenant_id&or=(tenant_id.eq.${encodedTenant},tenant_id.like.${encodedTenant}@*)&limit=1`,
          { headers }
        );
      }
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          shopName = data[0].name || "";
          shopLogo = (data[0].logo_url || "").trim();
          canonicalTenant = data[0].tenant_id || tenantParam;
        }
      }
    } catch (e) {
      console.error("clinic-manifest fetch error:", e);
    }
  }

  // Ícone do app instalado: Chrome/Android NÃO aceita WebP como ícone de manifest
  // (mostra a letra inicial do nome). Prioridade: PNG espelhado no site > logo PNG/JPG
  // cadastrado > conversão PNG via weserv (logos WebP de upload) > espelho WebP > direto.
  // Logo do Supabase Storage (upload novo do admin) NÃO usa o espelho PNG antigo:
  // segue para logo direto/conversão weserv, senão o ícone instalado mostraria
  // sempre a foto anterior à troca.
  let iconUrl = shopLogo ? new URL(shopLogo, url.origin).toString() : DEFAULT_ICON;
  let iconType = shopLogo ? imageTypeFor(shopLogo) : "image/png";
  const prefix = tenantPrefixOf(canonicalTenant);
  const directIconUrl = iconUrl;
  let resolvedIcon = false;

  if (prefix && shopLogo && !shopLogo.includes("/clinics/") && !shopLogo.includes(".supabase.co/storage")) {
    try {
      const pngMirror = `${url.origin}/clinics/${prefix}.png`;
      const head = await fetch(pngMirror, { method: "HEAD" });
      if (head.ok) {
        iconUrl = pngMirror;
        iconType = "image/png";
        resolvedIcon = true;
      }
    } catch (e) {}
  }

  if (!resolvedIcon && shopLogo && /\.(png|jpe?g)(\?.*)?$/i.test(shopLogo.split("?")[0])) {
    resolvedIcon = true; // logo cadastrado já é PNG/JPG: o Chrome aceita direto
  }

  if (!resolvedIcon && /^https?:\/\//i.test(shopLogo)) {
    try {
      const u = new URL(shopLogo);
      const weserv = `https://images.weserv.nl/?url=${u.protocol === "https:" ? "ssl:" : ""}${u.host}${u.pathname}&w=512&output=png`;
      const weservRes = await fetch(weserv);
      if (weservRes.ok && (weservRes.headers.get("content-type") || "").includes("image/png")) {
        iconUrl = weserv;
        iconType = "image/png";
        resolvedIcon = true;
      }
    } catch (e) {}
  }

  if (!resolvedIcon && prefix && shopLogo && !shopLogo.includes("/clinics/")) {
    try {
      const webpMirror = `${url.origin}/clinics/${prefix}.webp`;
      const head = await fetch(webpMirror, { method: "HEAD" });
      if (head.ok) {
        iconUrl = webpMirror;
        iconType = "image/webp";
        resolvedIcon = true;
      }
    } catch (e) {}
  }
  if (!resolvedIcon) {
    iconUrl = directIconUrl;
    iconType = shopLogo ? imageTypeFor(shopLogo) : "image/png";
  }

  const displayName = shopName || "BellaDonna Studio GO";
  const startUrl = tenantParam ? `/client?t=${encodeURIComponent(tenantParam)}` : "/client";
  const manifest = {
    name: displayName,
    short_name: displayName.slice(0, 24),
    description: shopName
      ? `Agende seu horário no salão ${shopName} online de forma rápida e prática!`
      : "Agendamento online prático para serviços de salão de beleza.",
    start_url: startUrl,
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#db2777",
    orientation: "portrait",
    scope: "/client",
    icons: [
      { src: iconUrl, sizes: "192x192", type: iconType, purpose: "any maskable" },
      { src: iconUrl, sizes: "512x512", type: iconType, purpose: "any maskable" },
    ],
    categories: ["beauty", "lifestyle"],
    shortcuts: [
      {
        name: "Agendar Horário",
        short_name: "Agendar",
        description: "Fazer um novo agendamento",
        url: startUrl,
        icons: [{ src: iconUrl, sizes: "192x192", type: iconType }],
      },
      {
        name: "Meus Agendamentos",
        short_name: "Agendamentos",
        description: "Ver meus agendamentos",
        url: startUrl,
        icons: [{ src: iconUrl, sizes: "192x192", type: iconType }],
      },
    ],
  };

  return new Response(JSON.stringify(manifest, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/manifest+json; charset=utf-8",
      "cache-control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
};
