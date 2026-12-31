// @vitest-environment jsdom
import { describeShowcaseSweep, sweptExamples } from "../../../../test/showcase/sweep";

describeShowcaseSweep(await sweptExamples(), 2, "every-query");
