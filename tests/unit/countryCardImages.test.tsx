import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { CountryWorthExploringCard } from "@/components/public/home/CountriesWorthExploringSection";
import { PLACEHOLDER_IMAGE, topDestinationsFromCountries } from "@/components/public/home/homeTypes";
import type { CmsDestination } from "@/lib/api/publicClient";

it("renders individual CMS images and uses the standard fallback when an image is absent or fails", () => {
  const entries = [
    { id: 1, title: "Country A", image: "http://localhost:8000/storage/a.png", sort_order: 0, href: "/destinations/a", package_count: 2, rating: 4.7 },
    { id: 2, title: "Country B", image: "/storage/b.webp", sort_order: 1 },
    { id: 3, title: "Country C", image: null, sort_order: 2 },
  ] as CmsDestination[];
  const cards = topDestinationsFromCountries([], entries, 6);
  render(<>{cards.map((country) => <CountryWorthExploringCard key={country.name} country={country} />)}</>);
  expect(cards.map(({ image }) => image)).toEqual(["/storage/a.png", "/storage/b.webp", PLACEHOLDER_IMAGE]);
  const image = screen.getByRole("img", { name: "Country A" });
  expect(image).toHaveAttribute("src", expect.stringContaining("a.png"));
  expect(screen.getByRole("img", { name: "Country B" })).toHaveAttribute("src", expect.stringContaining("b.webp"));
  expect(screen.getByText("2 packages")).toBeInTheDocument();
  expect(screen.getByText("4.7")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Explore Country A tours" })).toHaveAttribute("href", "/destinations/a");
  fireEvent.error(image);
  expect(image).toHaveAttribute("src", expect.stringContaining("tour-card-fallback.jpg"));
});
