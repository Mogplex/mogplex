export const CONTROL_TURN_RUNNING_MESSAGE =
  "A turn is already running on this conversation.";

/** The cancel route's 409 for a call that already ended: Stop has nothing to do. */
export const CALL_NO_LONGER_ACTIVE_MESSAGE = "Call is no longer active";

export function isControlTurnConflict(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === "23505" &&
    (error.message === CONTROL_TURN_RUNNING_MESSAGE ||
      error.message.includes('"control_conversation_active_turn"'))
  );
}
