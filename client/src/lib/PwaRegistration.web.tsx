import { useEffect } from "react";
import Head from "expo-router/head";

export default function PwaRegistration() {
  useEffect(() => {
    if (__DEV__ || !("serviceWorker" in navigator)) return;
    // Service workers require HTTPS or localhost.
    if (!window.isSecureContext) return;
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.warn("PWA service worker registration failed", error);
    });
  }, []);
  return (
    <Head>
      <meta name="theme-color" content="#0891b2" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <link rel="manifest" href="/manifest.webmanifest" />
      <link rel="apple-touch-icon" href="/pwa-icon-192.png" />
    </Head>
  );
}
