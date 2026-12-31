// @vitest-environment jsdom
import { describeShowcaseSweep, sweptExamples } from "../../../../test/showcase/sweep";

describeShowcaseSweep(await sweptExamples(), 0, "every-query");
