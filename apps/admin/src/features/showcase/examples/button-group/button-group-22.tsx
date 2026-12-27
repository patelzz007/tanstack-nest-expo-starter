import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";
import { FileIcon, FolderIcon, TrashIcon } from "lucide-react";
import * as React from "react";

export function ButtonGroup22Example(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button variant="outline" aria-label="Files">
        <FileIcon aria-hidden="true" />
        Files
      </Button>
      <Button variant="outline" disabled aria-label="Folder">
        <FolderIcon aria-hidden="true" />
        Folder
      </Button>
      <Button variant="outline" aria-label="Trash">
        <TrashIcon aria-hidden="true" />
        Trash
      </Button>
    </ButtonGroup>
  );
}
