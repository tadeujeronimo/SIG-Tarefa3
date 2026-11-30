import "./globals.css";

export const metadata = {
  title: "PegaSinal - Mapa colaborativo de cobertura celular",
  description: "Mede e mapeia onde o celular pega de verdade, inclusive sem internet (SIG-Web, Projeto Final).",
  manifest: "/manifest.json",
};

export const viewport = {
  themeColor: "#0f172a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
        {/* Registro do Service Worker, igual aos projetos das aulas:
            em localhost ele é removido para não atrapalhar o desenvolvimento. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
                if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
                  navigator.serviceWorker.getRegistrations().then(regs => {
                    for (let r of regs) r.unregister();
                  });
                } else {
                  window.addEventListener('load', () => {
                    navigator.serviceWorker.register('/sw.js');
                  });
                }
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
