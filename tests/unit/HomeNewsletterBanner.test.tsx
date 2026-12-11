import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import HomeNewsletterBanner from "@/components/public/home/HomeNewsletterBanner";
import { fetchContentBlock, subscribeNewsletter } from "@/lib/api/publicClient";

vi.mock("@/lib/api/publicClient", () => ({
  fetchContentBlock: vi.fn(),
  subscribeNewsletter: vi.fn(),
}));

describe("HomeNewsletterBanner", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the image returned by the published CMS block", async () => {
    vi.mocked(fetchContentBlock).mockResolvedValue({
      key: "newsletter_banner",
      data: {
        badge: "Special Offer",
        heading: "Get NZD 100 Off Your Next Day Tour Booking!",
        subtitle: "Newsletter description",
        image: "/storage/cms/images/newsletter.png",
      },
      updated_at: null,
    } as Awaited<ReturnType<typeof fetchContentBlock>>);

    render(<HomeNewsletterBanner />);

    const artwork = await screen.findByRole("img", {
      name: "Get NZD 100 Off Your Next Day Tour Booking! promotional artwork",
    });
    expect(artwork.getAttribute("src")).toContain("newsletter.png");
    expect(screen.getByRole("button", { name: /subscribe/i })).toBeInTheDocument();
  });

  it("keeps the subscription form usable when no image is configured", async () => {
    const user = userEvent.setup();
    vi.mocked(subscribeNewsletter).mockResolvedValue(undefined);

    render(<HomeNewsletterBanner initialData={{ heading: "Newsletter" }} />);

    expect(screen.queryByRole("img", { name: /promotional artwork/i })).not.toBeInTheDocument();
    await user.type(screen.getByPlaceholderText("Enter your email address"), "guest@example.com");
    await user.click(screen.getByRole("button", { name: /subscribe/i }));

    await waitFor(() => expect(subscribeNewsletter).toHaveBeenCalledWith("guest@example.com"));
    expect(await screen.findByText(/Thank you for registering!/)).toBeInTheDocument();
  });

  it("resolves local media URLs and shows a replacement after an image error", () => {
    const { rerender } = render(
      <HomeNewsletterBanner
        initialData={{ heading: "Newsletter" }}
        image="http://127.0.0.1:8000/storage/cms/images/old.png"
      />,
    );

    const artwork = screen.getByRole("img", { name: "Newsletter promotional artwork" });
    expect(artwork.getAttribute("src")).toContain("%2Fstorage%2Fcms%2Fimages%2Fold.png");
    fireEvent.error(artwork);
    expect(screen.queryByRole("img", { name: "Newsletter promotional artwork" })).not.toBeInTheDocument();

    rerender(
      <HomeNewsletterBanner
        initialData={{ heading: "Newsletter" }}
        image="/storage/cms/images/new.png"
      />,
    );
    expect(screen.getByRole("img", { name: "Newsletter promotional artwork" }).getAttribute("src"))
      .toContain("new.png");
  });
});
