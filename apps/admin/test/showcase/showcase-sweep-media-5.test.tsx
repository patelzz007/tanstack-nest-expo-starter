// @vitest-environment jsdom
import { describeShowcaseSweep, sweptExamples } from "./sweep";

describeShowcaseSweep(await sweptExamples(), 4, "every-query");
