import { Suspense } from "react";
import HeroSection from "@/components/public/home/HeroSection";
import type { CmsBanner } from "@/lib/api/publicClient";
import HomeContent from "./HomeContent";

const api = (process.env.API_PROXY_TARGET || "http://127.0.0.1:8000").replace(/\/+$/, "");

// Fetch the public playlist while the site checks availability. After the
// maintenance gate opens, the hero can start without another CMS round trip.
async function HomepageHero() {
  let banners: CmsBanner[] | undefined;
  try {
    const response = await fetch(`${api}/api/cms/homepage-banners?active_only=true&limit=20`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1000),
    });
    if (response.ok) {
      const payload = await response.json();
      const items = payload.items ?? payload.data;
      if (Array.isArray(items)) banners = items.filter((item) => item?.is_active === true);
    }
  } catch {
    // The existing client loader retries when the server cannot reach the CMS.
  }
  return <HeroSection initialBanners={banners} />;
}

export default function Home() {
  return (
    <HomeContent hero={
      <Suspense fallback={<div className="mx-auto my-3 min-h-[520px] max-w-[1440px] rounded-[20px] bg-[#0B1527] sm:min-h-[540px]" aria-busy="true" />}>
        <HomepageHero />
      </Suspense>
    } />
  );
}
