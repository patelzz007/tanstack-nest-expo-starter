import { Button } from "@repo/ui-native/components/button";
import { useFileUpload } from "@repo/ui-native/lib/use-file-upload";
import * as React from "react";

export function FileUploadDont1Example(): React.JSX.Element {
  const upload = useFileUpload({ accept: ["application/pdf"] });
  const choose = React.useCallback((): void => {
    upload.openPicker().catch((): void => {
      // Nothing was picked.
    });
  }, [upload]);
  return <Button label="Choose file" variant="outline" onPress={choose} />;
}
