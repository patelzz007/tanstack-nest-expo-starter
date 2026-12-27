// @vitest-environment jsdom
import { describeShowcaseSweep, sweptExamples } from "./sweep";

describeShowcaseSweep(await sweptExamples(), 0, "every-query");
