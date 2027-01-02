import { MobilePersonRowSchema } from "@repo/contracts/showcase/mobile";
import { Button } from "@repo/ui-native/components/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@repo/ui-native/components/card";
import { DataGrid, DataGridTable } from "@repo/ui-native/components/data-grid";
import { DataGridColumnHeader, DataGridPagination } from "@repo/ui-native/components/data-grid-parts";
import UserPlusIcon from "lucide-react-native/icons/user-plus";
import * as React from "react";
import { View } from "react-native";

import { useToast } from "../../../../providers/toast";
import { useShowcaseDatasetSource, useShowcaseWrite } from "../../application/showcase-datasets";
import {
  COLUMN_WIDTH,
  INITIAL_SORTING,
  LocationCell,
  PersonCell,
  StatusCell,
  useServerGrid,
  type PersonColumns,
} from "./data-grid-sample";
import { getDataGridSamplePersonId } from "./data-grid-sample-people";

const header: PersonColumns[number]["header"] = ({ column }) => <DataGridColumnHeader column={column} />;

const COLUMNS: PersonColumns = [
  { accessorKey: "name", header, cell: PersonCell, size: COLUMN_WIDTH.person, meta: { headerTitle: "User" } },
  { accessorKey: "location", header, cell: LocationCell, size: COLUMN_WIDTH.location, meta: { headerTitle: "Location" } },
  { accessorKey: "status", header, cell: StatusCell, size: COLUMN_WIDTH.status, meta: { headerTitle: "Status" } },
];
const TITLE = "Users";
/** The people in their own copy (`mobile-people-added`), so a user added here joins no other example. */
const USERS_DATASET = "mobile-people-added";

/** The user Add user adds: a new member, offline until they sign in. The API makes the id. */
export const NEW_USER = {
  name: "New user",
  availability: "offline",
  avatar: "",
  status: "active",
  flag: "my",
  email: "new.user@example.com",
  company: "Acme",
  role: "Member",
  joined: "Jan, 2027",
  location: "Malaysia",
  balance: 0,
  details: "Added from the phone.",
} satisfies Record<string, string | number>;

// The grid in a Card: a title and an Add user action in its header, the pager in its footer. Add user is the API's add
// command; the grid reads its rows again, and the new user shows in the server's order.
export function DataGrid19Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(USERS_DATASET, MobilePersonRowSchema);
  const grid = useServerGrid({ source, columns: COLUMNS, getRowId: getDataGridSamplePersonId, sorting: INITIAL_SORTING });
  const toast = useToast();
  const write = useShowcaseWrite();
  const add = React.useCallback((): void => {
    void write([{ kind: "add", datasetId: USERS_DATASET, values: NEW_USER, draftId: "new-user" }]).then((result): void => {
      if (result.kind === "applied") {
        toast.success(`Added ${NEW_USER.name}`, { title: "Add user" });
      } else {
        toast.error(result.reason, { title: "The user was not added" });
      }
    });
  }, [toast, write]);
  return (
    <DataGrid table={grid.table} recordCount={grid.recordCount} isLoading={grid.isLoading}>
      <Card className="w-full">
        <CardHeader>
          <View className="flex-row items-center justify-between gap-3">
            <CardTitle>{TITLE}</CardTitle>
            <Button label="Add user" icon={UserPlusIcon} size="sm" variant="outline" onPress={add} />
          </View>
        </CardHeader>
        <CardContent className="px-0">
          <DataGridTable />
        </CardContent>
        <CardFooter>
          <DataGridPagination />
        </CardFooter>
      </Card>
    </DataGrid>
  );
}
