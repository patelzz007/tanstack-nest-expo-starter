// @vitest-environment jsdom
import { describeShowcaseSweep, sweptExamples } from "./sweep";

describeShowcaseSweep(await sweptExamples(), 3, "every-query");
