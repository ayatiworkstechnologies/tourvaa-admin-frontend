import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import HomeFaqSection from "@/components/public/home/HomeFaqSection";

vi.mock("@/components/public/home/useSectionCopy", () => ({
  useSectionCopy: () => ({}),
  text: (_value: unknown, fallback: string) => fallback,
}));

const faqs = Array.from({ length: 6 }, (_, index) => ({ question: `Question ${index + 1}`, answer: `Answer ${index + 1}` }));

it("shows four questions first, then expands and collapses the rest inline", () => {
  render(<HomeFaqSection initialFaqs={faqs} />);
  expect(screen.getAllByRole("button", { name: /^Question / })).toHaveLength(4);
  expect(screen.getByText("Answer 2")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "View all FAQs", expanded: false }));
  expect(screen.getAllByRole("button", { name: /^Question / })).toHaveLength(6);
  fireEvent.click(screen.getByRole("button", { name: "Question 6" }));
  expect(screen.getByText("Answer 6")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Show fewer FAQs", expanded: true }));
  expect(screen.queryByRole("button", { name: "Question 6" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "View all FAQs" }));
  expect(screen.queryByText("Answer 6")).not.toBeInTheDocument();
});

it("omits the expand control when every question already fits", () => {
  render(<HomeFaqSection initialFaqs={faqs.slice(0, 4)} />);
  expect(screen.queryByRole("button", { name: "View all FAQs" })).not.toBeInTheDocument();
});
