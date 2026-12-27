// @vitest-environment jsdom
import { describeShowcaseSweep, sweptExamples } from "./sweep";

describeShowcaseSweep(await sweptExamples(), 5, "every-query");
