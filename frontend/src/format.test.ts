import { formatDuration, formatHours, formatWeek, timeAgo } from "./format";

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

describe("formatDuration", () => {
  it("shows the two largest units", () => {
    expect(formatDuration(10)).toBe("1 min");
    expect(formatDuration(45 * 60)).toBe("45 min");
    expect(formatDuration(3600)).toBe("1 h");
    expect(formatDuration(3 * 3600 + 20 * 60)).toBe("3 h 20 min");
    expect(formatDuration(26 * 3600)).toBe("1 d 2 h");
    expect(formatDuration(3 * 86400)).toBe("3 d");
  });
});

describe("dashboard formats", () => {
  it("formats hours", () => {
    expect(formatHours(null)).toBe("None yet");
    expect(formatHours(0.5)).toBe("30 min");
    expect(formatHours(1)).toBe("1 hour");
    expect(formatHours(3.46)).toBe("3.5 hours");
    expect(formatHours(72)).toBe("3 days");
  });
  it("formats a week start", () => {
    expect(formatWeek("2026-06-15")).toBe("15 Jun");
  });
});
