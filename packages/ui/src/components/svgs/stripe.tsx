import type { JSX, SVGProps } from "react";

export const Stripe = (props: SVGProps<SVGSVGElement>): JSX.Element => (
  <svg fill="none" viewBox="100 100 312 312" {...props}>
    <path
      fill="#533afd"
      fillRule="evenodd"
      d="m120 392 272-57.683V120l-272 58.357z"
      clipRule="evenodd"
    />
  </svg>
);
