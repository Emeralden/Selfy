import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import ScenarioCard from "./components/ScenarioCard";
import AuthGuard from "./components/AuthGuard";

export const metadata: Metadata = {
  title: "Selfy",
  icons: {
    icon: "/selfy-icon.png",
    apple: "/selfy-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:FILL@1"
        />

        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@200;300;400;500;600;700;800&display=swap"
        />

        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Rock+Salt&display=swap"
        />
      </head>

      <body className="bg-background font-body text-on-surface antialiased">
        <Providers>
          <AuthGuard>
            <ScenarioCard />
            {children}
          </AuthGuard>
        </Providers>
      </body>
    </html>
  );
}
