import { main } from "./grid-million-node.ts";

process.exitCode = await main(process.argv.slice(2), process.cwd(), console.log);
