// @vitest-environment jsdom
import { describeShowcaseSweep, sweptExamples } from "../../../../test/showcase/sweep";

describeShowcaseSweep(await sweptExamples(), 3, "every-query");
