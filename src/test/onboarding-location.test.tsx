import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Onboarding } from "@/components/Onboarding";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("ubicación del onboarding", () => {
  it("saltar conserva el GPS como opción predeterminada", () => {
    const onDone = vi.fn();
    render(<Onboarding onDone={onDone} />);
    fireEvent.click(screen.getByRole("button", { name: "Saltar" }));
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ gps: true, zone: null }));
  });

  it("permite elegir una zona manual de forma explícita", () => {
    const onDone = vi.fn();
    render(<Onboarding onDone={onDone} />);
    fireEvent.click(screen.getByRole("button", { name: /La Serena/ }));
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    fireEvent.click(screen.getByRole("button", { name: /Vamos, cumpita/ }));
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({ gps: false, zone: expect.objectContaining({ city: "La Serena" }) }),
    );
  });
});
