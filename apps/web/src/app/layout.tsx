import type { Metadata } from "next";
import "@fontsource-variable/bricolage-grotesque/wdth.css";
import "@fontsource-variable/geist";
import "./globals.css";
import Shell from "@/components/Shell";
import { StoreProvider } from "@/state/store";

export const metadata: Metadata = {
  title: "Twiggy Genie | AI Food Ordering",
  description: "Discover restaurants and order food with your AI assistant.",
};

// Sets the theme before the first paint so dark mode doesn't flash.
const theme = `try{var t=localStorage.getItem("twiggy_theme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning data-scroll-behavior="smooth">
      <head><script dangerouslySetInnerHTML={{ __html: theme }} /></head>
      <body><StoreProvider><Shell>{children}</Shell></StoreProvider></body>
    </html>
  );
}
