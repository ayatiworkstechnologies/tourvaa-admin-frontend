import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CancellationPolicyModal from "@/components/public/CancellationPolicyModal";

const rules = [
  { days_before_min: 15, days_before_max: null, refund_percentage: 100, description: "2.6%–3.9% online transaction fee may be deducted" },
  { days_before_min: 0, days_before_max: null, refund_percentage: 0, description: "" },
];

describe("CancellationPolicyModal", () => {
  it("shows the selected tour policy and configured fee note, then closes with Escape", () => {
    const onClose = vi.fn();
    render(<CancellationPolicyModal tourName="Blue Spring and Rotorua Experience" rules={rules} source="tour" loading={false} error={null} onRetry={vi.fn()} onClose={onClose} />);
    expect(screen.getByRole("dialog", { name: "Cancellation Policy" })).toBeInTheDocument();
    expect(screen.getByText("Blue Spring and Rotorua Experience")).toBeInTheDocument();
    expect(screen.getByText("15+ days before departure")).toBeInTheDocument();
    expect(screen.getByText("0–14 days before departure")).toBeInTheDocument();
    expect(screen.getByText("100% refund")).toBeInTheDocument();
    expect(screen.getByText("2.6%–3.9% online transaction fee may be deducted")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close cancellation policy" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("labels the approved global fallback and closes on the backdrop", () => {
    const onClose = vi.fn();
    render(<CancellationPolicyModal tourName="Another Tour" rules={rules} source="global" loading={false} error={null} onRetry={vi.fn()} onClose={onClose} />);
    expect(screen.getByText("The platform cancellation policy applies to this tour.")).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole("dialog").parentElement!);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("does not invent a refund when loading fails and offers Retry", () => {
    const onRetry = vi.fn();
    render(<CancellationPolicyModal tourName="Another Tour" rules={[]} source="none" loading={false} error="Policy could not be loaded" onRetry={onRetry} onClose={vi.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Policy could not be loaded");
    expect(screen.queryByText(/% refund/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
