import "@fontsource-variable/inter";
import "./globals.css";
import StoreProvider from "@/redux/StoreProvider";
import AppBootstrap from "@/components/layout/AppBootstrap";
import { Toaster } from "sonner";
export const metadata = { title: "Restaurant POS", description: "Offline-first Restaurant POS for Pakistani restaurants", manifest: "/manifest.webmanifest", icons: { icon: "/icons/icon-192.png" } };
export const viewport = { themeColor: "#101C30", width: "device-width", initialScale: 1 };
export default function RootLayout({ children }) {
  return (
    <html lang="en"><body>
      <StoreProvider><AppBootstrap>{children}</AppBootstrap></StoreProvider>
      <Toaster richColors position="top-right" />
    </body></html>
  );
}
