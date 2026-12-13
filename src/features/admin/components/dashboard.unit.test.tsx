import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AdminDashboard } from "./dashboard";

describe("AdminDashboard", () => {
  it("renders the dashboard overview and its analytics sections", () => {
    const markup = renderToStaticMarkup(<AdminDashboard />);

    expect(markup).toContain("Overview");
    expect(markup).toContain("Total visitors");
    expect(markup).toContain("Online now");
    expect(markup).toContain("Top pages");
    expect(markup).toContain("Traffic sources");
    expect(markup).toContain("Core Web Vitals");
    expect(markup).toContain("Preview data");
  });

  it("clearly labels metrics as preview data rather than production analytics", () => {
    const markup = renderToStaticMarkup(<AdminDashboard />);

    expect(markup).toContain("Not connected to production analytics");
  });

  it("includes the admin verification navigation entry", () => {
    const markup = renderToStaticMarkup(<AdminDashboard />);

    expect(markup).toContain('href="/admin/verifications"');
    expect(markup).toContain("Verifications");
  });
});
