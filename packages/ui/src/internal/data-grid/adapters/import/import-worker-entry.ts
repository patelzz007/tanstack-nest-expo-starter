// The entry file of the import Web Worker: it only installs the worker adapter with the default parsers. The page
// starts it with `createBrowserImportWorker()`.

import { defaultImportParsers, installImportWorker, selfImportWorkerScope } from "./import-worker";

installImportWorker(selfImportWorkerScope(), defaultImportParsers());
