import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import CreditCardIcon from "lucide-react-native/icons/credit-card";
import * as React from "react";

import { ignorePress } from "../example-support";

export function Alert16Example(): React.JSX.Element {
  return (
    <Alert
      tone="error"
      icon={CreditCardIcon}
      title="Your subscription expires in 3 days"
      message="Renew now to keep your projects online."
    >
      <Button label="Renew now" variant="destructive" size="sm" onPress={ignorePress} />
    </Alert>
  );
}
