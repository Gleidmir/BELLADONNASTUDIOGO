import { useState, useEffect } from "react";
import { Download, Share, X } from "lucide-react";

// Botão "Instalar app" — Android (prompt nativo do Chrome) e iOS (instruções
// Compartilhar → Adicionar à Tela de Início, já que o Safari não tem prompt).
// Some sozinho quando o app já está instalado em tela cheia.
export function InstallAppButton({ clinicName }: { clinicName?: string }) {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const navStandalone = (window.navigator as any).standalone === true;
    if (window.matchMedia("(display-mode: standalone)").matches || navStandalone) {
      setIsStandalone(true);
      return;
    }
    const onBeforeInstall = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
      setShowHelp(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (isStandalone) return null;

  const isIOS = typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);

  const handleClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      try {
        const choice = await deferredPrompt.userChoice;
        if (choice?.outcome === "accepted") setDeferredPrompt(null);
      } catch (e) {}
    } else {
      setShowHelp(true);
    }
  };

  return (
    <>
      <button
        onClick={handleClick}
        className="p-1.5 rounded-lg bg-zinc-900/70 border border-pink-500/40 text-pink-400 hover:bg-pink-500 hover:text-zinc-950 transition-all cursor-pointer flex items-center justify-center shadow-md active:scale-95"
        title="Instalar app"
        aria-label="Instalar app"
      >
        <Download className="h-3.5 w-3.5" />
      </button>

      {showHelp && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm px-4 pb-6 sm:pb-0" onClick={() => setShowHelp(false)}>
          <div
            className="w-full max-w-sm rounded-3xl bg-zinc-950 border border-pink-500/30 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-white">Instalar o app{clinicName ? ` — ${clinicName}` : ""}</h3>
                <p className="text-xs text-zinc-400 mt-1">Ícone com a foto do salão na tela do seu celular, sem ocupar memória.</p>
              </div>
              <button onClick={() => setShowHelp(false)} className="p-1 rounded-lg bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer" aria-label="Fechar">
                <X className="h-4 w-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="mt-4 space-y-3 text-sm text-zinc-300">
                <li className="flex gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-500 text-zinc-950 text-xs font-black">1</span>
                  <span>Toque no botão <Share className="inline h-4 w-4 -mt-0.5 text-pink-400" /> <strong>Compartilhar</strong> na tela do Safari.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-500 text-zinc-950 text-xs font-black">2</span>
                  <span>Toque em <strong>“Ver mais”</strong>.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-500 text-zinc-950 text-xs font-black">3</span>
                  <span>Toque em <strong>“Adicionar à Tela de Início”</strong>.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-500 text-zinc-950 text-xs font-black">4</span>
                  <span>Toque em <strong>Adicionar</strong>. Pronto: o ícone será a foto do salão.</span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-3 text-sm text-zinc-300">
                <li className="flex gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-500 text-zinc-950 text-xs font-black">1</span>
                  <span>Toque nos <strong>três pontinhos ⋮</strong> no canto superior do navegador.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-500 text-zinc-950 text-xs font-black">2</span>
                  <span>Toque em <strong>“Instalar app”</strong> ou <strong>“Adicionar à tela inicial”</strong>.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-500 text-zinc-950 text-xs font-black">3</span>
                  <span>Confirme em <strong>Instalar</strong>. Pronto: o ícone será a foto do salão.</span>
                </li>
              </ol>
            )}
          </div>
        </div>
      )}
    </>
  );
}
