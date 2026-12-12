import { createHash } from "node:crypto";

import type { Filing, SubmissionFile } from "./types";

/**
 * One file of the submission is one path in the folder with one content. The folder
 * sent again, or sent twice at once, brings the same file again: it keeps one record.
 * The same content at two paths is two files, as the supplier laid the folder out.
 */

/** The record id of a file received at this path with this content (SHA-256, base64). */
export function fileIdOf(path: string, sha256: string): string {
  return createHash("sha256").update(`${path}\u0000${sha256}`).digest("hex").slice(0, 16);
}

function sameFile(file: Pick<SubmissionFile, "path" | "sha256">): string {
  return `${file.path}\u0000${file.sha256}`;
}

/** Which of two records of one file stands for it: the one in Cortex, then a stored one, then the first received. */
function stands(a: SubmissionFile, b: SubmissionFile): boolean {
  if (Boolean(a.cortexKey) !== Boolean(b.cortexKey)) return Boolean(a.cortexKey);
  if ((a.status === "stored") !== (b.status === "stored")) return a.status === "stored";
  return a.uploadedAt !== b.uploadedAt ? a.uploadedAt < b.uploadedAt : a.id < b.id;
}

/**
 * One record per file, for records made before a file's id came from its path and
 * content (each send then made its own). Filings name the record that stands for
 * each file. The other records stay in the table: the verification record keeps them.
 */
export function oneRecordPerFile(files: SubmissionFile[], filings: Filing[]): { files: SubmissionFile[]; filings: Filing[] } {
  const standing = new Map<string, SubmissionFile>();
  for (const file of files) {
    const current = standing.get(sameFile(file));
    if (!current || stands(file, current)) standing.set(sameFile(file), file);
  }
  const standsFor = new Map(files.map((file) => [file.id, standing.get(sameFile(file))!.id]));
  return {
    files: files.filter((file) => standing.get(sameFile(file)) === file),
    filings: filings.map((filing) => ({ ...filing, fileIds: [...new Set(filing.fileIds.map((id) => standsFor.get(id) ?? id))] })),
  };
}
