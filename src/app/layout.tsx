// src/app/layout.tsx
import ThemeRegistry from './ThemeRegistry';
import 'leaflet/dist/leaflet.css'; // <<< PENTING: Import CSS Leaflet

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <ThemeRegistry>{children}</ThemeRegistry>
      </body>
    </html>
  );
}