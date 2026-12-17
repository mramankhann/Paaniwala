import { Ionicons } from "@expo/vector-icons";
import { usePathname } from "expo-router";
import Head from "expo-router/head";
import { useEffect, useState } from "react";
import { APP_NAME } from "../constants/brand";

type InstallPromptEvent = Event & { prompt: () => Promise<unknown> };

export default function PwaRegistration() {
  const pathname = usePathname();
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    if (__DEV__ || !window.isSecureContext) return;

    function captureInstallPrompt(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    }

    function clearInstallPrompt() {
      setInstallPrompt(null);
    }

    window.addEventListener("beforeinstallprompt", captureInstallPrompt);
    window.addEventListener("appinstalled", clearInstallPrompt);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.warn("PWA service worker registration failed", error);
      });
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", captureInstallPrompt);
      window.removeEventListener("appinstalled", clearInstallPrompt);
    };
  }, []);

  function installApp() {
    if (!installPrompt) return;
    setInstallPrompt(null);
    // The browser creates a new event when another prompt is available.
    installPrompt.prompt().catch((error) => console.warn("PWA install prompt failed", error));
  }

  return (
    <>
      <Head>
        <meta name="theme-color" content="#0891b2" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/pwa-icon-192.png" />
      </Head>
      {pathname === "/welcome" && installPrompt && (
        <div className="pwa-install-footer">
          <button type="button" className="pwa-install-button" onClick={installApp}>
            <span aria-hidden="true"><Ionicons name="download-outline" size={22} color="#0e7490" /></span>
            Install {APP_NAME}
          </button>
        </div>
      )}
    </>
  );
}
