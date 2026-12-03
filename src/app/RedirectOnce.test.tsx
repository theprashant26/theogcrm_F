import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const navigate = vi.fn();
const replace = vi.fn();
vi.mock("@tanstack/react-router", () => ({ useRouter: () => ({ navigate, history: { replace } }) }));

const { RedirectOnce } = await import("./RedirectOnce");

describe("RedirectOnce", () => {
  it("navigates once, even when re-rendered with a new address mid-navigation", () => {
    // The bug it prevents: a signed-out page redirected to /login?redirect=<its own address> on
    // every render, nesting the address until the tab ran out of memory.
    const { rerender } = render(<RedirectOnce to="/login" search={{ redirect: "/tasks" }} />);
    rerender(<RedirectOnce to="/login" search={{ redirect: "/login?redirect=%2Ftasks" }} />);
    rerender(<RedirectOnce to="/login" search={{ redirect: "/login?redirect=%2Flogin%3Fredirect%3D%252Ftasks" }} />);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith({ to: "/login", search: { redirect: "/tasks" }, replace: true });
  });

  it("goes to a full address, filters included", () => {
    render(<RedirectOnce href="/leads?view=open&source=meta_ads" />);
    expect(replace).toHaveBeenCalledWith("/leads?view=open&source=meta_ads");
  });
});
