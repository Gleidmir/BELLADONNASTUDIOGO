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
const DEFAULT_OG_IMAGE = "https://belladonnastudiogo.netlify.app/og_image.png?v=6";

export const config = {
  path: ["/client", "/client/*"],
};

export default async (request: Request, context: Context) => {
  try {
    const response = await context.next();

    const contentType = response.headers.get("content-type") || "";
    if (response.status !== 200 || !contentType.includes("text/html")) {
      return response;
    }

    const url = new URL(request.url);
    const tenantParam = url.searchParams.get("t") || url.searchParams.get("barberia") || url.searchParams.get("clinica");
    if (!tenantParam) {
      return response;
    }

    const responseClone = response.clone();
    let html = await responseClone.text();
    if (!html) {
      return response;
    }

    const cleanTenant = tenantParam.trim();
    let shopName = "";
    let shopLogo = "";
    let canonicalTenant = cleanTenant;

    try {
      const encodedTenant = encodeURIComponent(cleanTenant);
      const encodedSlug = encodeURIComponent(cleanTenant.toLowerCase());
      const headers = {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      };
      let res = await fetch(
        `${SUPABASE_URL}/rest/v1/barber_shops?select=name,logo_url,tenant_id&or=(tenant_id.eq.${encodedTenant},slug.eq.${encodedSlug},tenant_id.like.${encodedTenant}@*)&limit=1`,
        { headers }
      );
      if (!res.ok) {
        // Fallback caso a coluna slug ainda não exista no Supabase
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
          canonicalTenant = data[0].tenant_id || cleanTenant;
        }
      } else {
        console.error("Supabase query failed:", res.status, await res.text());
      }
    } catch (e) {
      console.error("Edge function fetch error:", e);
    }

    const finalTitle = shopName ? `${shopName} — Agendamento Online` : "Painel do Cliente - BellaDonna Studio GO";
    const finalDescription = shopName
      ? `Agende seu horário no salão ${shopName} online de forma rápida e prática!`
      : "BellaDonna Studio GO — Agendamento online prático para serviços de salão.";
    let finalImage = shopLogo || DEFAULT_OG_IMAGE;

    // Prioriza a versão otimizada (~44KB) espelhada no site SOMENTE para logo
    // externo pesado: logo já no Supabase Storage (upload do admin, otimizado ~400px)
    // é usado direto — senão a prévia mostraria sempre a foto antiga.
    const tenantPrefix = canonicalTenant.split("@")[0].toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (tenantPrefix && shopLogo && !shopLogo.includes("/clinics/") && !shopLogo.includes(".supabase.co/storage")) {
      try {
        const mirror = `${url.origin}/clinics/${tenantPrefix}.webp`;
        const head = await fetch(mirror, { method: "HEAD" });
        if (head.ok) {
          finalImage = mirror;
        }
      } catch (e) {}
    }

    // Genérico para QUALQUER salão com logo externo pesado: redimensiona via
    // Netlify Image CDN (512px WebP) — só usa se o CDN responder imagem de verdade;
    // se falhar, mantém o link direto cadastrado pelo salão.
    const isExternalLogo =
      /^https?:\/\//i.test(shopLogo) && !shopLogo.includes("/clinics/") && !shopLogo.includes(".supabase.co");
    if (isExternalLogo && finalImage === shopLogo) {
      try {
        const cdnUrl = `${url.origin}/.netlify/images?url=${encodeURIComponent(shopLogo)}&w=512&output=webp&q=75`;
        const cdnRes = await fetch(cdnUrl);
        if (cdnRes.ok && (cdnRes.headers.get("content-type") || "").includes("image/")) {
          finalImage = cdnUrl;
        }
      } catch (e) {}
    }
    const imageType = finalImage.includes("/.netlify/images") || finalImage.toLowerCase().split("?")[0].endsWith(".webp")
      ? "image/webp"
      : finalImage.toLowerCase().split("?")[0].endsWith(".png")
        ? "image/png"
        : "image/jpeg";

    // iOS: o ícone ao "Adicionar à Tela de Início" vem do apple-touch-icon (PNG obrigatório;
    // WebP/arquivo pesado faz o iOS gerar a letra inicial do título). Resolve um PNG verificado
    // do salão: espelho PNG > logo PNG/JPG cadastrado > conversão PNG via weserv.
    let appleIcon = "";
    const isStorageLogo = shopLogo.includes(".supabase.co/storage");
    if (!isStorageLogo) {
      try {
        const pngMirror = `${url.origin}/clinics/${tenantPrefix}.png`;
        const head = await fetch(pngMirror, { method: "HEAD" });
        if (head.ok) appleIcon = pngMirror;
      } catch (e) {}
    }
    if (!appleIcon && shopLogo && /\.(png|jpe?g)(\?.*)?$/i.test(shopLogo.split("?")[0])) {
      appleIcon = shopLogo;
    }
    if (!appleIcon && /^https?:\/\//i.test(shopLogo)) {
      try {
        const u = new URL(shopLogo);
        const weserv = `https://images.weserv.nl/?url=${u.protocol === "https:" ? "ssl:" : ""}${u.host}${u.pathname}&w=512&output=png`;
        const weservRes = await fetch(weserv);
        if (weservRes.ok && (weservRes.headers.get("content-type") || "").includes("image/png")) {
          appleIcon = weserv;
        }
      } catch (e) {}
    }
    if (!appleIcon && isStorageLogo && tenantPrefix) {
      try {
        const pngMirror = `${url.origin}/clinics/${tenantPrefix}.png`;
        const head = await fetch(pngMirror, { method: "HEAD" });
        if (head.ok) appleIcon = pngMirror;
      } catch (e) {}
    }

    const bulletproofMetaRegex = /<meta\s+[^>]*?(?:property="og:[^"]*"|name="og:[^"]*"|name="twitter:[^"]*"|property="twitter:[^"]*"|name="description")[^>]*?\/?>/gi;
    html = html
      .replace(/<title>.*?<\/title>/gi, "")
      .replace(bulletproofMetaRegex, "")
      .replace(/<link[^>]*rel=["']apple-touch-icon["'][^>]*\/?>/gi, "");

    const isMirror = finalImage.includes("/clinics/") || finalImage.includes("/.netlify/images");
    const ogImageWidth = isMirror ? "512" : "1200";
    const ogImageHeight = isMirror ? "512" : "630";

    const metaTagsToInject = `
      <title>${finalTitle}</title>
      ${appleIcon ? `<link rel="apple-touch-icon" href="${appleIcon}" />` : ""}
      <meta property="og:title" content="${finalTitle}" />
      <meta property="og:description" content="${finalDescription}" />
      <meta property="og:image" content="${finalImage}" />
      <meta property="og:image:secure_url" content="${finalImage}" />
      <meta property="og:image:type" content="${imageType}" />
      <meta property="og:image:width" content="${ogImageWidth}" />
      <meta property="og:image:height" content="${ogImageHeight}" />
      <meta property="og:type" content="website" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content="${finalTitle}" />
      <meta name="twitter:description" content="${finalDescription}" />
      <meta name="twitter:image" content="${finalImage}" />
      <meta name="twitter:image:alt" content="${finalTitle}" />
    `;

    html = html.replace("</head>", `${metaTagsToInject}\n</head>`);

    return new Response(html, {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  } catch (e) {
    console.error("Edge function error fallback to origin:", e);
    return context.next();
  }
};
