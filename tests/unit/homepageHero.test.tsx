import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import MaintenanceGate from "@/components/maintenance/MaintenanceGate";
import AboutTourvaaBanner from "@/components/public/home/AboutTourvaaBanner";
import HeroSection from "@/components/public/home/HeroSection";
import { fetchHomepageBanners, type CmsBanner } from "@/lib/api/publicClient";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/lib/api/publicClient", () => ({
  fetchHomepageBanners: vi.fn(), fetchContentBlock: async () => ({}), fetchPublicCountries: async () => [],
}));
vi.mock("@/components/public/home/useSectionCopy", () => ({ list: () => [], useSectionCopy: () => ({}) }));
vi.mock("@/components/public/home/sectionVisibility", () => ({ useSectionVisibility: () => () => true }));
vi.mock("@/components/public/HeroFilterBar", () => ({ default: () => <button>Search tours</button> }));

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
});

afterEach(() => vi.restoreAllMocks());

const banner: CmsBanner = {
  id: 1, title: "CMS Hero", subtitle: "CMS subtitle", image: "/storage/hero.jpg", video: null,
  cta_text: null, cta_url: null, sort_order: 0, is_active: true,
};

it("keeps search available while loading and shows the active CMS banner without flashing the default", async () => {
  let resolveBanners!: (value: CmsBanner[]) => void;
  vi.mocked(fetchHomepageBanners).mockReturnValueOnce(new Promise((resolve) => { resolveBanners = resolve; }));
  render(<HeroSection />);
  expect(screen.getByRole("button", { name: "Search tours" })).toBeEnabled();
  expect(screen.queryByText("Endless destinations. One easy search.")).not.toBeInTheDocument();
  await act(async () => resolveBanners([{ ...banner, id: 2, is_active: false, title: "Inactive Hero" }, banner]));
  expect(screen.getByRole("heading", { name: "CMS Hero" })).toBeInTheDocument();
  expect(screen.getByText("CMS subtitle")).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "CMS Hero" })).toHaveAttribute("src", expect.stringContaining("hero.jpg"));
});

it("uses the approved default after an empty response", async () => {
  vi.mocked(fetchHomepageBanners).mockResolvedValueOnce([]);
  render(<HeroSection />);
  expect(await screen.findByRole("heading", { name: "Endless destinations. One easy search." })).toBeInTheDocument();
});

it("keeps search available after an API failure", async () => {
  vi.mocked(fetchHomepageBanners).mockRejectedValueOnce(new Error("Unavailable"));
  await act(async () => { render(<HeroSection />); });
  expect(screen.getByRole("button", { name: "Search tours" })).toBeEnabled();
  expect(screen.queryByText("Endless destinations. One easy search.")).not.toBeInTheDocument();
});


const clips = [1, 2, 3].map(id => ({
  ...banner, id, title: `Clip ${id}`, image: null, video: `/storage/${id}.mp4`,
}));

it("starts the first public clip without refetching and warms only the next one after playback", () => {
  vi.mocked(fetchHomepageBanners).mockClear();
  const { container } = render(<HeroSection initialBanners={clips} />);
  expect(fetchHomepageBanners).not.toHaveBeenCalled();
  const first = container.querySelector("video")!;
  expect(first).toHaveAttribute("preload", "auto");
  expect(first).toHaveAttribute("src", clips[0].video);
  expect(first).not.toHaveAttribute("poster");
  expect(container.querySelectorAll("video")).toHaveLength(1);
  fireEvent.playing(first);
  const next = container.querySelector("video[hidden]")!;
  expect(next).toHaveAttribute("src", clips[1].video);
  expect(next).toHaveAttribute("preload", "metadata");
  expect(container.querySelectorAll("video")).toHaveLength(2);
  const play = vi.mocked(HTMLMediaElement.prototype.play);
  play.mockClear();
  fireEvent.ended(first);
  expect(play.mock.contexts).toEqual([next]);
  expect(container.querySelector("video:not([hidden])")).toBe(next);
  expect(next).toHaveAttribute("autoplay");
});

it("falls back to the CMS image after a video error and advances without retrying a broken clip", () => {
  vi.useFakeTimers();
  try {
    const playlist = [{ ...clips[0], image: "/storage/approved.jpg" }, ...clips.slice(1)];
    const { container } = render(<HeroSection initialBanners={playlist} />);
    expect(decodeURIComponent(container.querySelector("video")!.poster)).toContain("/storage/approved.jpg");
    fireEvent.error(container.querySelector("video")!);
    expect(screen.getByRole("img", { name: "Clip 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Search tours" })).toBeEnabled();
    act(() => vi.advanceTimersByTime(7000));
    expect(container.querySelector("video")).toHaveAttribute("src", clips[1].video);
    fireEvent.ended(container.querySelector("video")!);
    fireEvent.ended(container.querySelector("video")!);
    expect(container.querySelector("video")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it("respects data saver and avoids a second video request", () => {
  Object.defineProperty(navigator, "connection", { configurable: true, value: { saveData: true } });
  try {
    const { container } = render(<HeroSection initialBanners={clips} />);
    fireEvent.playing(container.querySelector("video")!);
    expect(container.querySelectorAll("video")).toHaveLength(1);
  } finally {
    Reflect.deleteProperty(navigator, "connection");
  }
});

it("recovers when an autoplay request never starts", () => {
  vi.useFakeTimers();
  try {
    const { container } = render(<HeroSection initialBanners={clips} />);
    act(() => vi.advanceTimersByTime(10000));
    expect(container.querySelector("video")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(container.querySelector("video")).toHaveAttribute("src", clips[1].video);
  } finally {
    vi.useRealTimers();
  }
});

it("keeps a slow single clip mounted without inserting a stock photo", () => {
  vi.useFakeTimers();
  try {
    const { container } = render(<HeroSection initialBanners={[clips[0]]} />);
    act(() => vi.advanceTimersByTime(12000));
    const video = container.querySelector("video")!;
    expect(video).toHaveAttribute("src", clips[0].video);
    fireEvent.error(video);
    expect(container.querySelector("img, video")).toBeNull();
    expect(screen.getByRole("button", { name: "Search tours" })).toBeEnabled();
  } finally {
    vi.useRealTimers();
  }
});

it("preloads the availability check without revealing the homepage during maintenance checks", () => {
  const html = renderToStaticMarkup(<MaintenanceGate>Hidden homepage</MaintenanceGate>);
  expect(html).toContain('href="/api/settings/public"');
  expect(html).toContain('as="fetch"');
  expect(html).not.toContain("Hidden homepage");
});

it("loads a responsive lower banner at low priority", () => {
  const html = renderToStaticMarkup(<AboutTourvaaBanner image="/storage/about.jpg" />);
  expect(html).toContain('loading="lazy"');
  expect(html).toContain('sizes="100vw"');
  expect(html.toLowerCase()).toContain('srcset=');
  expect(html.toLowerCase()).toContain('fetchpriority="low"');
});
