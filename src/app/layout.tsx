import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "ErSathi",
    template: "%s — ErSathi",
  },
  description: "Learn, practice, and track your exam preparation with ErSathi.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} h-full antialiased`}
    >
      <head>
        {/* Apply stored theme + font size before paint to avoid a flash.
            Theme: "dark" | "light" | "system" (default system). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('ersathi.theme');var d=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');var f=localStorage.getItem('ersathi.fontsize');if(f==='sm')document.documentElement.style.zoom='0.92';else if(f==='lg')document.documentElement.style.zoom='1.08'}catch(e){}",
          }}
        />
      </head>
      <body className="bg-background text-ink min-h-full flex flex-col">
        {children}
      </body>
    </html>
  );
}
