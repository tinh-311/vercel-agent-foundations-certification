import { Sandbox } from "@vercel/sandbox";

/**
 * One persistent, named Vercel Sandbox powers the admin agent's computation
 * AND its memory file, so both share the same environment. Sandboxes are
 * persistent by default: the filesystem is restored when the session resumes.
 */
const SANDBOX_NAME = "ship-shop-admin-agent";
const MEMORY_DIR = "/vercel/sandbox/memory";
const MEMORY_PATH = `${MEMORY_DIR}/admin-memory.md`;
export const DATA_DIR = "/vercel/sandbox/data";

export async function getAdminSandbox(): Promise<Sandbox> {
  try {
    return await Sandbox.get({ name: SANDBOX_NAME });
  } catch {
    return await Sandbox.create({
      name: SANDBOX_NAME,
      persistent: true,
      timeout: 10 * 60 * 1000,
    });
  }
}

export async function readMemoryFile(sandbox: Sandbox): Promise<string | null> {
  const buf = await sandbox.readFileToBuffer({ path: MEMORY_PATH });
  return buf ? buf.toString("utf8") : null;
}

export async function appendMemoryFile(
  sandbox: Sandbox,
  line: string,
): Promise<void> {
  const [, current] = await Promise.all([
    sandbox.runCommand({ cmd: "mkdir", args: ["-p", MEMORY_DIR] }),
    readMemoryFile(sandbox),
  ]);
  const existing = current ?? "# Admin agent memory\n\n";
  const next = `${existing.replace(/\n*$/, "\n")}${line}\n`;
  await sandbox.writeFiles([{ path: MEMORY_PATH, content: Buffer.from(next) }]);
}
