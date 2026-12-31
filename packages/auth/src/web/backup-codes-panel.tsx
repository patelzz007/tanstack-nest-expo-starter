// The backup codes, shown once: right after two-factor authentication is turned on, and after new ones are made. Each
// signs in once when the phone is lost, and nobody can show them again, so the panel offers to copy them and to save
// them as a file, and stays until the person says they have kept them.
import type { BackupCodes } from "@repo/contracts";
import { Button } from "@repo/ui/components/button";
import { useCopyToClipboard } from "@repo/ui/hooks/use-copy-to-clipboard";
import { CopyIcon, DownloadIcon } from "lucide-react";
import { type JSX, useEffect, useRef, useState } from "react";

import { StatusMessage } from "./account-parts";

/** The words of the backup codes panel. */
export interface BackupCodesLabels {
  readonly heading: string;
  readonly hint: string;
  /** The accessible name of the list of codes. */
  readonly list: string;
  readonly copy: string;
  readonly copied: string;
  readonly copyFailed: string;
  readonly download: string;
  /** The name of the file the codes are saved in. */
  readonly fileName: string;
  /** The first line of that file, so that it says what it holds when found later. */
  readonly fileHeading: string;
  readonly saved: string;
}

/** The backup codes panel's words in English. */
export const BACKUP_CODES_LABELS: BackupCodesLabels = {
  heading: "Save your backup codes",
  hint: "If you lose your phone, each code signs you in once. Keep them somewhere safe: you will not see them again.",
  list: "Backup codes",
  copy: "Copy codes",
  copied: "Backup codes copied.",
  copyFailed: "The codes could not be copied. Download them instead.",
  download: "Download",
  fileName: "backup-codes.txt",
  fileHeading: "Two-factor backup codes. Each one signs in once.",
  saved: "I have saved them",
};

/** How long the file's address outlives the click, so that the browser can still read it. */
const RELEASE_DELAY_MS = 1000;

/** Saves `text` as a file called `fileName`, through a link that is clicked at once and removed. */
function downloadText(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout((): void => URL.revokeObjectURL(url), RELEASE_DELAY_MS);
}

interface BackupCodesPanelProps {
  readonly codes: BackupCodes;
  readonly labels: BackupCodesLabels;
  /** The person has kept the codes, and the panel can go. */
  readonly onSaved: () => void;
}

/** The codes, to copy or download, and a button to say they are kept. The heading takes the focus when it opens. */
export function BackupCodesPanel({ codes, labels, onSaved }: BackupCodesPanelProps): JSX.Element {
  const heading = useRef<HTMLHeadingElement>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const { isCopied, copyToClipboard } = useCopyToClipboard({ onError: (): void => setCopyFailed(true) });
  const lines = codes.join("\n");

  useEffect((): void => heading.current?.focus(), []);

  return (
    <div className="grid gap-3 rounded-lg border border-border p-4">
      <h3 ref={heading} tabIndex={-1} className="text-sm font-semibold outline-none">
        {labels.heading}
      </h3>
      <p className="text-sm text-muted-foreground">{labels.hint}</p>
      <ul aria-label={labels.list} className="grid grid-cols-2 gap-2 font-mono text-sm tabular-nums">
        {codes.map((code: string) => (
          <li key={code} className="rounded-md bg-muted px-2 py-1 text-center">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          onClick={(): void => {
            setCopyFailed(false);
            copyToClipboard(lines);
          }}
        >
          <CopyIcon aria-hidden="true" />
          {labels.copy}
        </Button>
        <Button variant="outline" onClick={(): void => downloadText(labels.fileName, `${labels.fileHeading}\n\n${lines}\n`)}>
          <DownloadIcon aria-hidden="true" />
          {labels.download}
        </Button>
        <Button onClick={onSaved}>{labels.saved}</Button>
        <StatusMessage message={copyFailed ? labels.copyFailed : isCopied ? labels.copied : null} />
      </div>
    </div>
  );
}
