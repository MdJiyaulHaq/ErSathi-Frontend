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
        {/* Apply stored theme before paint — default stays light */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{localStorage.getItem('ersathi.theme')==='dark'&&document.documentElement.classList.add('dark')}catch(e){}",
          }}
        />
      </head>
      <body className="bg-background text-ink min-h-full flex flex-col">
        {children}
      </body>
    </html>
  );
}
