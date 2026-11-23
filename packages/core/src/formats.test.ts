import { describe, expect, it } from "vitest";
import { formatOf, formatOfFilename, UPLOAD_ACCEPT, UPLOAD_MIME_TYPES } from "./formats";

describe("file formats", () => {
  it("looks up by content type and by filename, with a fallback for unknown ones", () => {
    expect(formatOf("application/pdf").ext).toBe("PDF");
    expect(formatOf("application/vnd.openxmlformats-officedocument.wordprocessingml.document").ext).toBe("DOCX");
    expect(formatOf("image/png").ext).toBe("FILE");
    expect(formatOfFilename("笔记.MD").ext).toBe("MD");
    expect(formatOfFilename("报告.docx").color).toBe("butter");
    expect(formatOfFilename("no-suffix").ext).toBe("FILE");
  });

  it("upload accept lists come from the same table", () => {
    expect(UPLOAD_ACCEPT).toBe(".md,.txt,.pdf,.docx");
    expect(UPLOAD_MIME_TYPES).toContain("text/x-markdown");
  });
});
