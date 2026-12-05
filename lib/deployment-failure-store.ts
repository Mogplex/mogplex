// 0 means no notice. Every new failure bumps the revision, even while the
// notice is already showing, so the alert remounts and screen readers announce
// the repeat; only `role="alert"` insertion is announced by every reader.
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

export function setDeploymentFailure(value: boolean) {
  if (!value && revision === 0) return;
  revision = value ? revision + 1 : 0;
  for (const listener of listeners) listener();
}
