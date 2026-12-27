// @vitest-environment jsdom
import { describeShowcaseSweep, sweptExamples } from "./sweep";

describeShowcaseSweep(await sweptExamples(), 1, "every-query");
