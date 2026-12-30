import { timeAgo } from "./format";

const now = new Date("2026-06-15T12:00:00Z");

describe("timeAgo", () => {
  it("handles minutes, hours and days", () => {
    expect(timeAgo("2026-06-15T11:59:50Z", now)).toBe("just now");
    expect(timeAgo("2026-06-15T11:30:00Z", now)).toBe("30 min ago");
    expect(timeAgo("2026-06-15T11:00:00Z", now)).toBe("1 hour ago");
    expect(timeAgo("2026-06-15T07:00:00Z", now)).toBe("5 hours ago");
    expect(timeAgo("2026-06-13T12:00:00Z", now)).toBe("2 days ago");
  });
});
