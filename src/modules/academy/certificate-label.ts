export function certificateLabel(type: string, claim: string | null) {
  switch (type) {
    case "accredited":
      return `Externally recognised qualification · ${claim ?? "Evidence required"}`;
    case "completion":
      return "Completion certificate · No externally accredited qualification";
    case "none":
      return "No certificate or qualification";
    default:
      return "Attendance certificate · No externally accredited qualification";
  }
}
