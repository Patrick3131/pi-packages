import { createHash, randomUUID } from "node:crypto";
import {
  link,
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm,
  stat,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { BatchItem } from "../../../../melon-data/src/ad-library/batch-input.js";
import {
  isBatchAcknowledgement,
  type BatchAcknowledgement,
} from "../../../../melon-data/src/ad-library/batch-receipt.js";
import { AdLibraryClientError } from "../../../../melon-data/src/ad-library/transport.js";

const retentionMs = 20 * 60_000;
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const missing = (error: unknown) =>
  (error as NodeJS.ErrnoException)?.code === "ENOENT";
const expiryTimers = new Map<string, NodeJS.Timeout>();

export interface JournalEntry {
  id: string;
  key: string;
  createdAt: number;
  expiresAt: number;
  items: BatchItem[];
  acknowledgement?: BatchAcknowledgement;
  delivered?: boolean;
  rejection?: { code: string; status?: number };
}

async function syncDir(path: string) {
  const fd = await open(path, "r");
  try {
    await fd.sync();
  } finally {
    await fd.close();
  }
}

async function writePrivate(path: string, value: unknown) {
  const fd = await open(path, "wx", 0o600);
  try {
    await fd.writeFile(JSON.stringify(value));
    await fd.sync();
  } finally {
    await fd.close();
  }
}

async function optionalFile(path: string) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (missing(error)) return undefined;
    throw error;
  }
}

function journalError(error: unknown): never {
  if (error instanceof AdLibraryClientError) throw error;
  throw new AdLibraryClientError("journal_unavailable");
}

export class BatchJournal {
  private readonly dir: string;
  constructor(
    root: string,
    origin: string,
    private readonly now: () => number,
  ) {
    this.dir = join(resolve(root), digest(origin));
  }

  // A live host collects on expiry. A later host also collects entries whose
  // timer could not run because the process was stopped.
  private scheduleExpiry(id: string, expiresAt: number) {
    const path = join(this.dir, id);
    clearTimeout(expiryTimers.get(path));
    const timer = setTimeout(
      () => {
        expiryTimers.delete(path);
        void this.retire(id).catch(() => undefined);
      },
      Math.max(0, expiresAt - this.now()),
    );
    expiryTimers.set(path, timer.unref());
  }

  private async readEntry(id: string): Promise<JournalEntry | undefined> {
    const dir = join(this.dir, id);
    const entry = await optionalFile(join(dir, "intent.json"));
    if (!entry) return undefined;
    if (
      entry.id !== id ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
        entry.key,
      ) ||
      !Number.isSafeInteger(entry.createdAt) ||
      entry.expiresAt !== entry.createdAt + retentionMs ||
      !Array.isArray(entry.items)
    )
      throw new Error("Invalid journal record");
    const [ack, delivered, rejection] = await Promise.all(
      ["ack", "delivered", "rejection"].map((name) =>
        optionalFile(join(dir, `${name}.json`)),
      ),
    );
    if (ack !== undefined && !isBatchAcknowledgement(ack))
      throw new Error("Invalid saved receipt");
    if (
      rejection &&
      (typeof rejection.code !== "string" ||
        !/^[a-z_]{1,40}$/.test(rejection.code))
    )
      throw new Error("Invalid rejection");
    return {
      ...entry,
      expiresAt: Math.min(
        entry.expiresAt,
        ack ? Date.parse(ack.expires_at) : Infinity,
      ),
      acknowledgement: ack,
      delivered: delivered === true,
      rejection,
    };
  }

  async begin(
    operation: string,
    items: BatchItem[],
    startedAt?: number,
  ): Promise<{ entry: JournalEntry; fresh: boolean }> {
    const id = digest(operation);
    const createdAt = startedAt ?? this.now();
    if (
      !Number.isSafeInteger(createdAt) ||
      createdAt > this.now() ||
      createdAt + retentionMs <= this.now()
    )
      throw new AdLibraryClientError("batch_unavailable");
    const draft = join(this.dir, `draft-${randomUUID()}`);
    const entry = {
      id,
      key: randomUUID(),
      items,
      createdAt,
      expiresAt: createdAt + retentionMs,
    };
    try {
      const first = await mkdir(this.dir, { recursive: true, mode: 0o700 });
      if (first) {
        let path = this.dir;
        while (path !== dirname(first)) {
          path = dirname(path);
          await syncDir(path);
        }
      }
      await mkdir(draft, { mode: 0o700 });
      try {
        await writePrivate(join(draft, "intent.json"), entry);
        await syncDir(draft);
        try {
          await rename(draft, join(this.dir, id));
        } catch (error) {
          if (
            !["EEXIST", "ENOTEMPTY"].includes(
              (error as NodeJS.ErrnoException)?.code ?? "",
            )
          )
            throw error;
          const existing = await this.readEntry(id);
          if (!existing || existing.expiresAt <= this.now())
            throw new AdLibraryClientError("batch_unavailable");
          if (!isDeepStrictEqual(existing.items, items))
            throw new AdLibraryClientError("batch_conflict");
          return { entry: existing, fresh: false };
        }
        await syncDir(this.dir);
      } finally {
        await rm(draft, { recursive: true, force: true });
      }
      this.scheduleExpiry(id, entry.expiresAt);
      return { entry, fresh: true };
    } catch (error) {
      return journalError(error);
    }
  }

  async record(
    entry: JournalEntry,
    state: "ack" | "rejection" | "delivered",
    value: BatchAcknowledgement | JournalEntry["rejection"] | true,
  ): Promise<void> {
    const dir = join(this.dir, entry.id);
    const draft = join(dir, `state-${randomUUID()}.tmp`);
    try {
      // Publish without replacing an earlier result. An expired directory is
      // never recreated by a lookup or a late sender.
      await writePrivate(draft, value);
      try {
        await link(draft, join(dir, `${state}.json`));
      } catch (error) {
        if ((error as NodeJS.ErrnoException)?.code !== "EEXIST") throw error;
        if (
          !isDeepStrictEqual(
            await optionalFile(join(dir, `${state}.json`)),
            value,
          )
        )
          throw new Error("Conflicting journal result");
      }
      await syncDir(dir);
      if (state === "ack" && isBatchAcknowledgement(value))
        this.scheduleExpiry(
          entry.id,
          Math.min(entry.expiresAt, Date.parse(value.expires_at)),
        );
    } catch (error) {
      if (missing(error)) throw new AdLibraryClientError("batch_unavailable");
      journalError(error);
    } finally {
      await rm(draft, { force: true }).catch(journalError);
    }
  }

  private async retire(id: string): Promise<void> {
    const path = join(this.dir, id);
    const retired = join(this.dir, `retired-${randomUUID()}`);
    try {
      await rename(path, retired);
      await syncDir(this.dir);
      await rm(retired, { recursive: true, force: true });
    } catch (error) {
      if (!missing(error)) journalError(error);
    } finally {
      clearTimeout(expiryTimers.get(path));
      expiryTimers.delete(path);
    }
  }

  async scan(): Promise<{ entries: JournalEntry[]; expired: number }> {
    const entries: JournalEntry[] = [];
    let expired = 0;
    try {
      let names: string[];
      try {
        names = await readdir(this.dir);
      } catch (error) {
        if (missing(error)) return { entries, expired };
        throw error;
      }
      for (const name of names) {
        const path = join(this.dir, name);
        if (!/^[a-f0-9]{64}$/.test(name)) {
          if (/^retired-[a-f0-9-]{36}$/.test(name))
            await rm(path, { recursive: true, force: true });
          if (/^draft-[a-f0-9-]{36}$/.test(name)) {
            const info = await stat(path).catch((error) => {
              if (!missing(error)) throw error;
            });
            if (info && info.mtimeMs + retentionMs <= this.now())
              await rm(path, { recursive: true, force: true });
          }
          continue;
        }
        const entry = await this.readEntry(name);
        if (!entry) continue;
        if (entry.expiresAt <= this.now()) {
          await this.retire(name);
          if (!entry.delivered && !entry.rejection) expired++;
          continue;
        }
        this.scheduleExpiry(name, entry.expiresAt);
        entries.push(entry);
      }
      return { entries, expired };
    } catch (error) {
      return journalError(error);
    }
  }
}
