import type { Metadata } from "next";
import { headers } from "next/headers";
import HomeClient, { type FeaturedAffiliate } from "./HomeClient";
import HomeV2 from "@/components/home/HomeV2";
import { fetchPublicSite, isHomeV2Live } from "@/lib/platform-site";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

// The "Negocios que ya operan" section barely changes (a new featured affiliate is a rare,
// manual IsFeatured=true flip in the admin, not a per-visit event) — ISR instead of
// no-store keeps every homepage load from hitting maalca-api.
export const revalidate = 21600; // 6h

async function getFeaturedAffiliates(): Promise<FeaturedAffiliate[]> {
  try {
    // Explicit per-fetch revalidate, not just the segment export above — the homepage route
    // is already forced dynamic by something else in the tree (confirmed pre-existing, not
    // this fetch), so this is what actually keeps the data cached across requests.
    const res = await fetch(`${API}/api/public/affiliates/featured`, {
      next: { revalidate: 21600 },
    });
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

// Título y descripción de la home nueva: se editan en /ops/sitio → Textos y medios (home.v2.meta.*). Con la home
// vieja quedan los de layout.tsx. El buscador lee el español (idioma por defecto del sitio).
const META_FALLBACK = {
  title: "MaalCa — Todo tu negocio, en un solo lugar",
  description:
    "Tu página, tus pedidos, tus pantallas, tu facturación y tu equipo en un panel. Para negocios independientes en EE. UU. y República Dominicana.",
};

export async function generateMetadata(): Promise<Metadata | undefined> {
  const es = await fetchPublicSite("es", null);
  if (!es || !isHomeV2Live(es)) return undefined;
  const pick = (key: string, fallback: string) => es.content.find((c) => c.key === key)?.es?.trim() || fallback;
  const title = pick("home.v2.meta.title", META_FALLBACK.title);
  const description = pick("home.v2.meta.description", META_FALLBACK.description);
  return { title, description, openGraph: { title, description }, twitter: { title, description } };
}

export default async function Page() {
  // Home nueva (rebrand 2026-12-29): solo con el interruptor "Home nueva publicada" de /ops/sitio. Si está
  // apagado o el API no responde, se sirve la home actual tal cual. El país del visitante (Vercel) filtra
  // los bloques que son de un país, como la facturación fiscal de RD.
  const country = (await headers()).get("x-vercel-ip-country");
  const [es, en] = await Promise.all([fetchPublicSite("es", country), fetchPublicSite("en", country)]);
  if (es && en && isHomeV2Live(es)) return <HomeV2 es={es} en={en} />;

  const featuredAffiliates = await getFeaturedAffiliates();
  return <HomeClient featuredAffiliates={featuredAffiliates} />;
}
