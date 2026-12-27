// The less-travelled prop combinations of the small components, which their own suites do not draw.
import { fireEvent, render, screen } from "@testing-library/react-native";

import { InputOTP } from "../input-otp";

describe("InputOTP edges", () => {
  it("keeps what is typed as it is when no normalizer is given, up to its length", async () => {
    const onChange = jest.fn();
    await render(<InputOTP accessibilityLabel="Code" value="" onChange={onChange} length={4} testID="otp" />);

    await fireEvent.changeText(screen.getByLabelText("Code"), "ab12cd");

    expect(onChange).toHaveBeenCalledWith("ab12");
  });
});
