// 0 means no notice. The first failure shows it; a later failure bumps the
// revision only when the caller asks to re-announce (a deliberate retry such
// as a failed save), so background reads and SWR retries during one incident
// coalesce into the notice that is already showing. Dismissing resets to 0.
let revision = 0;
const listeners = new Set<() => void>();

export const getDeploymentFailure = () => revision > 0;
export const getDeploymentFailureRevision = () => revision;
export const getServerDeploymentFailure = () => false;
export const getServerDeploymentFailureRevision = () => 0;

export function subscribeDeploymentFailure(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setDeploymentFailure(
  value: boolean,
  options: { reannounce?: boolean } = {}
) {
  if (value) {
    if (revision > 0 && !options.reannounce) return;
    revision += 1;
  } else {
    if (revision === 0) return;
    revision = 0;
  }
  for (const listener of listeners) listener();
}
