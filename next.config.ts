import type { NextConfig } from "next";

// Encabezados de seguridad para todas las páginas del panel.
const securityHeaders = [
  // Nadie puede meter el panel dentro de otra página (evita el "clickjacking").
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  // El navegador no adivina tipos de archivo.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Al salir del panel no se comparte la dirección de origen.
  { key: "Referrer-Policy", value: "no-referrer" },
  // Siempre por HTTPS.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // El panel no usa cámara, micrófono ni ubicación.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // No aparece en buscadores.
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
