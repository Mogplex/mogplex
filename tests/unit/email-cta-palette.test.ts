import assert from "node:assert/strict";
import test from "node:test";

import { render } from "@react-email/components";
import { createElement } from "react";

import { AuthActionEmail } from "../../emails/auth-action";
import { PaymentFailedEmail } from "../../emails/payment-failed";
import { TeamInviteEmail } from "../../emails/team-invite";

const TEAM_INVITE_PROPS = {
  teamName: "Acme",
  inviterName: "Priya",
  role: "developer",
  acceptUrl: "https://mogplex.com/invite/preview",
} as const;

const PAYMENT_FAILED_PROPS = {
  amount: "$20.00",
  nextAttempt: "October 12, 2026",
  payUrl: "https://invoice.stripe.com/i/preview",
};

const ORANGE = /#ff4b00|#e64300|rgb\(255,\s*75,\s*0\)/i;

test("should render every email call to action as the ink pill, never orange", async () => {
  const emails = [
    createElement(AuthActionEmail, {
      heading: "Verify your email",
      body: "Confirm your email address.",
      buttonLabel: "Verify email",
      actionUrl: "https://mogplex.com/auth/preview",
      footnote: "Ignore this if you did not ask.",
    }),
    createElement(TeamInviteEmail, TEAM_INVITE_PROPS),
    createElement(PaymentFailedEmail, PAYMENT_FAILED_PROPS),
  ];

  for (const email of emails) {
    const html = await render(email);
    assert.doesNotMatch(html, ORANGE);
    assert.match(html, /background-color:#121826/);
    assert.match(html, /border-radius:9999px/);
  }
});
