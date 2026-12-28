import { Button } from "@repo/ui-native/components/button";
import { PdfViewer, type PdfViewerState } from "@repo/ui-native/components/pdf-viewer";
import { getDocumentAsync } from "expo-document-picker";
import * as React from "react";
import { Text, View } from "react-native";
import { z } from "zod";

/** What the picker answers when a file was chosen. */
const PickedSchema = z.object({ canceled: z.literal(false), assets: z.tuple([z.object({ name: z.string() })], z.object({})) });

/** A blank page bitmap: your app's PDF engine returns each page's image address here. */
const PAGE_BITMAP =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==";

const SAMPLE: PdfViewerState = {
  status: "ready",
  pages: [
    { width: 595, height: 842 },
    { width: 595, height: 842 },
  ],
};

function renderPage(): Promise<string> {
  return Promise.resolve(PAGE_BITMAP);
}

// A PDF with page steps and zoom, and a file picker: where the phone cannot draw a PDF, the viewer offers another app.
export function PdfViewer1Example(): React.JSX.Element {
  const [picked, setPicked] = React.useState<string | null>(null);
  const [opened, setOpened] = React.useState(0);
  const pick = React.useCallback((): void => {
    getDocumentAsync({ type: "application/pdf", multiple: false })
      .then((result): void => {
        const parsed = PickedSchema.safeParse(result);
        if (parsed.success) {
          const [asset] = parsed.data.assets;
          setPicked(asset.name);
        }
      })
      // A picker that fails to open leaves the viewer as it was.
      .catch((): void => undefined);
  }, []);
  const open = React.useCallback((): void => {
    setOpened((count: number): number => count + 1);
  }, []);
  return (
    <View className="w-full gap-3">
      <Text className="text-label font-sans text-muted-foreground">
        {picked === null ? "Sample document" : picked}
        {opened === 0 ? "" : " · handed to another app"}
      </Text>
      <View className="h-[420px] w-full">
        <PdfViewer state={picked === null ? SAMPLE : { status: "external" }} renderPage={renderPage} onOpenExternally={open} />
      </View>
      <Button label="Pick a PDF" variant="outline" size="sm" onPress={pick} />
    </View>
  );
}
