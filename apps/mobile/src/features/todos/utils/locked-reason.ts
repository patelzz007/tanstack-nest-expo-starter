/**
 * Why a todo cannot be changed or deleted on this phone. The lock is shown as a capability, so that nobody tries in vain:
 * the API refuses a change to a locked todo whatever the screen allows.
 */
export const LOCKED_REASON = "Only an administrator can change or delete it.";
