// Saving and opening files. The browser page cannot write to disk by itself:
// inside the Claude artifact the "downloads" capability does it (with a confirmation),
// everywhere else a normal download link is used.

interface DownloadsApi {
  save(request: { filename: string; data: string }): Promise<unknown>;
}
interface ClaudeRuntime {
  use(name: string): Promise<unknown>;
}

export type SaveOutcome = "saved" | "declined" | "failed";

/** A file name made of letters, digits, spaces and . _ - only, with the extension. */
export function safeFileName(name: string, ext = ".json"): string {
  const base =
    name
      .trim()
      .replace(/[^\p{L}\p{N} ._-]+/gu, "_")
      .replace(/\s+/g, " ")
      .replace(/^[._ ]+|[ ]+$/g, "") || "Biotope";
  return base.toLowerCase().endsWith(ext) ? base : base + ext;
}

async function downloadsApi(): Promise<DownloadsApi | null> {
  const claude = (window as unknown as { claude?: ClaudeRuntime }).claude;
  if (!claude || typeof claude.use !== "function") return null;
  try {
    const api = await claude.use("downloads");
    return api && typeof (api as DownloadsApi).save === "function" ? (api as DownloadsApi) : null;
  } catch {
    return null;
  }
}

function linkDownload(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: filename.toLowerCase().endsWith(".txt") ? "text/plain" : "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function saveTextFile(filename: string, text: string): Promise<SaveOutcome> {
  const api = await downloadsApi();
  if (!api) {
    linkDownload(filename, text);
    return "saved";
  }
  try {
    await api.save({ filename, data: text });
    return "saved";
  } catch (e) {
    return (e as { code?: string } | null)?.code === "declined" ? "declined" : "failed";
  }
}

/** Lets the person pick any file (no type filter) and reads it as text. Resolves null on cancel. */
export function pickTextFile(): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.style.display = "none";
    document.body.append(input);
    const done = (value: { name: string; text: string } | null): void => {
      input.remove();
      resolve(value);
    };
    input.addEventListener("cancel", () => done(null));
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return done(null);
      file.text().then(
        (text) => done({ name: file.name, text }),
        () => done(null),
      );
    });
    input.click();
  });
}
