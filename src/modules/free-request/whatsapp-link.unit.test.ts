import { describe, expect, it } from "vitest";

import { normalizeWhatsappNumber } from "@/shared/schemas/profile";

import { buildWhatsappUrl } from "./whatsapp-link";

const NORMALIZED_NUMBER = "6281234567890";
const EXPECTED_URL =
  "https://wa.me/6281234567890?text=Halo%2C%20saya%20ingin%20koordinasi%20pengambilan%20barang%20melalui%20Swith.";

describe("buildWhatsappUrl (US503, SR-050)", () => {
  it("builds a WhatsApp URL from an existing normalized profile number", () => {
    const normalizedNumber = normalizeWhatsappNumber("0812-3456-7890");

    expect(normalizedNumber).toBe(NORMALIZED_NUMBER);
    expect(buildWhatsappUrl(normalizedNumber)).toBe(EXPECTED_URL);
  });

  it("uses the fixed wa.me HTTPS host and encodes the default message", () => {
    const url = buildWhatsappUrl(NORMALIZED_NUMBER);

    expect(url).toBe(EXPECTED_URL);
    expect(url).toMatch(
      /^https:\/\/wa\.me\/628[0-9]{8,12}\?text=Halo%2C%20saya%20ingin%20koordinasi%20pengambilan%20barang%20melalui%20Swith\.$/u,
    );
  });

  it.each([
    { label: "an empty value", value: "" },
    { label: "an unnormalized local number", value: "081234567890" },
    { label: "an unnormalized international number", value: "+6281234567890" },
    { label: "a query injection", value: "6281234567890?host=evil.example" },
    { label: "a fragment injection", value: "6281234567890#fragment" },
    { label: "a URL instead of a number", value: "https://evil.example" },
    { label: "a JavaScript protocol", value: "javascript:alert(1)" },
    { label: "a number below the supported length", value: "628123456" },
  ])("rejects $label", ({ value }) => {
    expect(() => buildWhatsappUrl(value)).toThrow(
      "WhatsApp number must be a normalized Indonesian number.",
    );
  });

  it("does not accept user-controlled text that could alter the URL structure", () => {
    const specialCharacterInputs = [
      "6281234567890&text=attacker",
      "6281234567890?text=attacker",
      "6281234567890#attacker",
      "6281234567890/attacker",
    ];

    for (const value of specialCharacterInputs) {
      expect(() => buildWhatsappUrl(value)).toThrow();
    }
  });
});
