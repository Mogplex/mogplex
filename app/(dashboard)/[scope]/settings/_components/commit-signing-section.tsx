"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import useSWR from "swr"
import { ClientFetchError } from "@/lib/client-fetch"
import { Button } from "@/components/ui/button"
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog"
import { PageHead } from "@/components/kit/page-head"
import { SettingsCard, SettingsNote, SettingsRow, SettingsSection } from "@/components/kit/settings"
import type { StatusTone } from "@/components/kit/status-dot"
import { SettingsStatus } from "@/components/settings/settings-status"
import { WorkspaceSigningCheck } from "./workspace-signing-check"

type CommitSigningStatus = {
  available: boolean
  configured: boolean
  publicKey: string | null
  fingerprint: string | null
  title: string | null
  registered: boolean
  registrationStatus?: "registered" | "not_registered" | "unavailable" | "not_connected"
  registeredAt: string | null
  githubKeyId: string | null
  createdAt: string | null
}

const GITHUB_SIGNING_KEYS_URL =
  "https://github.com/settings/ssh/new"

async function loadStatus(url: string) {
  const response = await fetch(url)
  const payload = await response.json().catch(() => null)
  if (response.status === 503 && payload?.available === false) return { available: false } as const
  if (!response.ok || !payload || typeof payload.available !== "boolean") {
    throw new ClientFetchError("Could not load commit signing settings. Try again.", response.status)
  }
  return payload as CommitSigningStatus
}

const PAGE_DESCRIPTION = "Sign commits Mogplex makes on your behalf with an SSH signing key. The private key is encrypted in storage and installed in your workspaces."

export function CommitSigningSection() {
  const { data, error: loadError, mutate } = useSWR(
    "/api/settings/commit-signing",
    loadStatus,
    { revalidateOnFocus: false, revalidateOnReconnect: false }
  )
  const checkedKey = useRef<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [importKey, setImportKey] = useState("")
  const [importing, setImporting] = useState(false)
  const [confirmRemoval, setConfirmRemoval] = useState(false)

  const post = useCallback(
    async (body: Record<string, unknown>, action: string) => {
      const markCheckUnavailable = async () => {
        if (action === "check") await mutate(current => current?.available ? { ...current, registrationStatus: "unavailable" } : current, { revalidate: false })
      }
      setBusy(action)
      setError(null)
      setNotice(null)
      try {
        const response = await fetch("/api/settings/commit-signing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
        const payload = (await response.json().catch(() => ({}))) as CommitSigningStatus & {
          error?: string
          manualRegistrationRequired?: boolean
        }
        if (!response.ok) {
          await markCheckUnavailable()
          setError(payload.error || "Commit signing request failed")
          if (payload.manualRegistrationRequired) {
            setNotice(
              "Add the public key to GitHub under Settings -> SSH and GPG keys -> Signing keys. Commits stay cryptographically signed either way; GitHub only shows the Verified badge once the key is registered."
            )
          }
          return
        }
        setImportKey("")
        setImporting(false)
        await mutate(payload, { revalidate: false })
      } catch {
        await markCheckUnavailable()
        setError("Network error while talking to the server")
      } finally {
        setBusy(null)
      }
    },
    [mutate]
  )

  const publicKey = data?.available ? data.publicKey : null
  useEffect(() => {
    if (!publicKey) { checkedKey.current = null; return }
    if (busy || checkedKey.current === publicKey) return
    checkedKey.current = publicKey
    void post({ action: "check" }, "check")
  }, [publicKey, busy, post])

  const revoke = useCallback(async () => {
    setBusy("revoke")
    setError(null)
    setNotice(null)
    try {
      const response = await fetch("/api/settings/commit-signing", {
        method: "DELETE",
      })
      if (!response.ok) {
        setError("Could not remove the signing key")
        return
      }
      setConfirmRemoval(false)
      setNotice("The stored key was removed. Existing workspaces may still contain it. Remove the signing key in GitHub to revoke its trust.")
      await mutate()
    } catch {
      setError("Network error while talking to the server")
    } finally {
      setBusy(null)
    }
  }, [mutate])

  if (!data || data.available === false || loadError) {
    return (
      <>
        <PageHead title="Commit Signing" description="Sign commits Mogplex makes on your behalf." />
        <SettingsSection title="Signing key">
          <SettingsNote
            role={loadError ? "alert" : "status"}
            tone={loadError ? "bad" : "neutral"}
            lead={<SettingsStatus tone={loadError ? "bad" : "neutral"} />}
            actions={loadError ? <Button variant="secondary" size="sm" onClick={() => void mutate()}>Try again</Button> : undefined}
          >
            {loadError
              ? "Could not load commit signing settings. Try again."
              : data?.available === false
                ? "Commit signing is not configured on this deployment. Contact your administrator to enable it."
                : "Loading commit signing settings…"}
          </SettingsNote>
        </SettingsSection>
      </>
    )
  }

  const configured = data?.configured === true
  const registrationPending = busy === "check" || data.registrationStatus === undefined
  const githubNotConnected = data.registrationStatus === "not_connected"
  const registrationUnavailable = data.registrationStatus === "unavailable"
  const registrationTone: StatusTone = registrationPending || registrationUnavailable ? "neutral" : githubNotConnected ? "warn" : data.registered ? "ok" : "empty"

  return (
    <>
      <PageHead title="Commit Signing" description={PAGE_DESCRIPTION} />
      {error && (
        <SettingsNote
          role="alert"
          tone="bad"
          lead={<SettingsStatus tone="bad" />}
          className="mt-4"
          actions={<Button type="button" variant="ghost" size="sm" onClick={() => setError(null)}>Dismiss</Button>}
        >
          {error}
        </SettingsNote>
      )}
      {notice && (
        <SettingsNote lead={<SettingsStatus tone="info" />} className="mt-4">
          {notice}
        </SettingsNote>
      )}

      {configured ? (
        <>
          <SettingsSection
            title="Signing key"
            description="Encrypted in storage. New and restarted workspaces receive this key."
            actions={
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy !== null || registrationPending || (data.registered && !registrationUnavailable && !githubNotConnected)}
                  onClick={() => post({ action: "register" }, "register")}
                >
                  Register with GitHub
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => setConfirmRemoval(true)}
                >
                  Remove stored key
                </Button>
              </>
            }
          >
            <SettingsCard>
              <SettingsRow
                lead={<SettingsStatus tone="ok" />}
                label="Signing key saved"
                description={`Fingerprint ${data?.fingerprint}`}
                end={
                  <Button variant="ghost" size="sm" onClick={async () => {
                    try { await navigator.clipboard.writeText(data.publicKey ?? ""); setNotice("Public key copied."); setError(null) }
                    catch { setError("Could not copy the public key. Select the key below and copy it manually.") }
                  }}>Copy public key</Button>
                }
              />
              <div className="px-4 pb-3">
                <code className="app-set-code select-all">{data?.publicKey}</code>
                <p className="app-set-foot mt-2">
                  <a href={GITHUB_SIGNING_KEYS_URL} target="_blank" rel="noreferrer" className="text-[var(--text-2)] underline underline-offset-2">
                    Add this key on GitHub
                  </a>
                  {" "}as a Signing Key. Removing the stored key here does not revoke it on GitHub or erase existing workspace copies.
                </p>
              </div>
            </SettingsCard>
          </SettingsSection>

          <SettingsSection title="GitHub registration">
            <SettingsCard>
              <SettingsRow
                stack
                top
                lead={<SettingsStatus tone={registrationTone} />}
                label={<span role="status">{registrationPending ? "Checking GitHub registration…" : githubNotConnected ? "Connect GitHub to check registration" : registrationUnavailable ? "GitHub registration could not be checked" : data.registered ? "Registered with GitHub" : "Not registered with GitHub"}</span>}
                description={registrationPending ? "Your signing key is saved. Checking whether GitHub trusts this public key." : githubNotConnected ? "Connect your GitHub account in Settings → Account, then check again. Your signing key is saved." : registrationUnavailable ? "Your signing key is saved. Check again to confirm whether GitHub trusts it." : data.registered ? "This public key is on your GitHub account as a signing key. A Verified badge also requires a matching commit email." : "Add this public key as a Signing Key on GitHub, then check its registration here."}
                end={
                  <Button variant="secondary" size="sm" disabled={busy !== null} onClick={() => void post({ action: "check" }, "check")}>{busy === "check" ? "Checking GitHub…" : "Check GitHub registration"}</Button>
                }
              />
            </SettingsCard>
          </SettingsSection>

          <WorkspaceSigningCheck key={data.fingerprint} fingerprint={data.fingerprint} />

          <AlertDialog open={confirmRemoval} onOpenChange={open => { if (!busy) setConfirmRemoval(open) }}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove this stored signing key?</AlertDialogTitle>
                <AlertDialogDescription>Future workspaces will no longer receive this key. Existing workspaces may still contain a copy, and GitHub will continue trusting it until you remove it from your GitHub signing keys.</AlertDialogDescription>
              </AlertDialogHeader>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={busy !== null}>Keep key</AlertDialogCancel>
                <Button variant="destructive" disabled={busy !== null} onClick={() => void revoke()}>{busy === "revoke" ? "Removing…" : "Confirm removal"}</Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      ) : (
        <SettingsSection
          title="Signing key"
          description="Mogplex can generate an Ed25519 signing key for you, or you can import an existing unencrypted OpenSSH private key. New keys apply to workspaces launched after they are saved."
        >
          <SettingsCard>
            <SettingsRow
              stack
              lead={<SettingsStatus tone="empty" />}
              label="No signing key yet"
              description="Commits Mogplex makes stay unsigned until a key is saved."
              end={
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-expanded={importing}
                    disabled={busy !== null}
                    onClick={() => setImporting(current => !current)}
                  >
                    Import an existing private key
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy !== null}
                    onClick={() => post({ action: "generate" }, "generate")}
                  >
                    {busy === "generate" ? "Generating…" : "Generate a signing key"}
                  </Button>
                </>
              }
            />
            {importing && (
              <div className="app-set-attach flex flex-col gap-2">
                <textarea
                  aria-label="OpenSSH private key"
                  value={importKey}
                  onChange={(event) => setImportKey(event.target.value)}
                  rows={5}
                  spellCheck={false}
                  placeholder={"-----BEGIN OPENSSH PRIVATE KEY-----"}
                  className="app-input h-auto w-full py-2 font-mono text-xs leading-5"
                />
                <div className="flex justify-end gap-1.5">
                  <Button type="button" variant="ghost" size="sm" disabled={busy !== null} onClick={() => { setImporting(false); setImportKey("") }}>Cancel</Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy !== null || importKey.trim().length === 0}
                    onClick={() =>
                      post({ action: "import", privateKey: importKey }, "import")
                    }
                  >
                    {busy === "import" ? "Importing…" : "Import private key"}
                  </Button>
                </div>
              </div>
            )}
          </SettingsCard>
        </SettingsSection>
      )}
    </>
  )
}
