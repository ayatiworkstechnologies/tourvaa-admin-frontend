import { Metadata } from "next";
import Link from "next/link";
import { CURATED_COUNTRY_INFOS } from "@/lib/data/countryDestinationDefaults";
import { notFound } from "next/navigation";
import type { PublicTour } from "@/lib/api/publicClient";
import {
  getCountryIntroduction,
  getGuideTours,
  fetchCountryDestinationInfoForServer,
  hasPublicToursForDestinationForServer,
  isLegacyDestinationGuideSlug,
  isPublicDestinationCountryForServer,
} from "@/lib/data/countryDestinationCms";
import { cleanMetaText } from "@/lib/seo/seoPages";
import CountryDestinationPageContent from "@/components/public/country/CountryDestinationPageContent";

interface DestinationPageProps {
  params: Promise<{ slug: string }>;
}

async function getGuide(slug: string) {
  const published = await fetchCountryDestinationInfoForServer(slug);
  if (published) return published;
  const key = slug.toLowerCase();
  return Object.prototype.hasOwnProperty.call(CURATED_COUNTRY_INFOS, key) ? CURATED_COUNTRY_INFOS[key] : null;
}

export async function generateMetadata({
  params,
}: DestinationPageProps): Promise<Metadata> {
  const { slug } = await params;
  const info = await getGuide(slug);

  if (!info) {
    return {
      title: { absolute: "Destination Guide | Tourvaa" },
      description: "Explore curated destination guides and tours with Tourvaa.",
    };
  }

  const title = `${info.country_name} Travel Guide & Tours | Tourvaa`;
  const description = cleanMetaText(
    info.tagline ||
    info.overview_narrative?.slice(0, 155) ||
    `Plan your trip to ${info.country_name}. Explore climate matrix, best places to visit, travel advice, and handcrafted tour packages.`,
  );

  return {
    title: { absolute: title },
    description,
    openGraph: {
      title,
      description,
      images: info.hero_image ? [{ url: info.hero_image }] : [],
    },
  };
}

export default async function DestinationCountryPage({
  params,
}: DestinationPageProps) {
  const { slug } = await params;
  const info = await getGuide(slug);

  if (!info) {
    const key = slug.toLowerCase();
    const country = await getCountryIntroduction(key);
    if (!country && !isLegacyDestinationGuideSlug(slug) &&
        !await isPublicDestinationCountryForServer(slug) &&
        !await hasPublicToursForDestinationForServer(slug)) notFound();

    const name = country ? country.country_name : key.split("-").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
    const description = country && (country.hero_description || country.showcase_description);
    return (
      <main className="mx-auto max-w-4xl space-y-6 px-6 py-16">
        <Link className="underline" href="/destinations">Back to destinations</Link>
        <h1 className="text-4xl font-bold">{name} Travel Guide</h1>
        {description && <p className="leading-7">{cleanMetaText(description)}</p>}
        <p>Detailed climate and sightseeing information is not available yet.</p>
        <div className="flex flex-wrap gap-6 font-semibold underline">
          <Link href={`/tours/${encodeURIComponent(key)}`}>Explore {name} tours</Link>
          <Link href="/travel-advice">Travel advice</Link>
        </div>
      </main>
    );
  }

  // Fetch live tours for this country on the server to seed fast initial render
  let initialTours: PublicTour[] = [];
  let tourCount = 0;
  try {
    const toursRes = await getGuideTours(info.country_name);
    initialTours = toursRes?.items || [];
    tourCount = toursRes?.total || 0;
  } catch {
    // Graceful fallback to client-side fetch in CountryToursSection
    initialTours = [];
  }

  return (
    <main>
      <CountryDestinationPageContent
        info={info}
        initialTours={initialTours}
        tourCount={tourCount}
      />
    </main>
  );
}
