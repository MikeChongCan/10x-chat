import React, { useCallback, useEffect, useState } from "react"
import { AGENT_BRIDGE_START, BRIDGE_ORIGINS, BRIDGE_PERMISSIONS } from "../background/agent-bridge"
import { i18n } from "../lib/i18n"
import { Button } from "./ui/button"

const bridgePermissions: chrome.permissions.Permissions = {
  permissions: BRIDGE_PERMISSIONS as chrome.runtime.ManifestPermissions[],
  origins: BRIDGE_ORIGINS
}

const startBridge = async () => {
  try {
    await chrome.runtime.sendMessage({ type: AGENT_BRIDGE_START })
  } catch {
    // The background may be asleep or the bridge off; start() runs again on the next event.
  }
}

type Props = {
  sectionClass: string
}

export function AgentBridgeSection({ sectionClass }: Props) {
  const [granted, setGranted] = useState(false)
  const [error, setError] = useState("")

  const refresh = useCallback(async () => {
    try {
      setGranted(await chrome.permissions.contains(bridgePermissions))
    } catch {
      setGranted(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    void startBridge()
  }, [refresh])

  const enable = async () => {
    setError("")
    try {
      if (await chrome.permissions.request(bridgePermissions)) await startBridge()
    } catch {
      setError(i18n("agentBridgeError"))
    }
    await refresh()
  }

  const disable = async () => {
    setError("")
    try {
      await chrome.permissions.remove(bridgePermissions)
    } catch {
      setError(i18n("agentBridgeError"))
    }
    await refresh()
  }

  return (
    <section>
      <div className="flex items-center justify-between mb-2.5 px-0.5">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {i18n("agentBridgeTitle")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">{i18n("agentBridgeDesc")}</p>
        </div>
        <span
          role="status"
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${
            granted
              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
              : "bg-muted text-muted-foreground"
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-current" />
          {granted ? i18n("agentBridgeOn") : i18n("agentBridgeOff")}
        </span>
      </div>
      <div className={`${sectionClass} px-4.5 py-4`}>
        <ol className="text-xs text-muted-foreground space-y-2.5">
          <li className="flex items-start gap-2.5">
            <span className="w-5 h-5 rounded-full bg-muted border border-border/70 text-foreground text-[10px] font-semibold inline-flex items-center justify-center shrink-0 mt-0.5">
              1
            </span>
            <span className="leading-relaxed">
              {i18n("agentBridgeStepInstall")}{" "}
              <code className="font-mono text-[11px] text-foreground bg-muted px-1.5 py-0.5 rounded border border-border/70">
                skills/10x-chat/bridge/install.sh
              </code>
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="w-5 h-5 rounded-full bg-muted border border-border/70 text-foreground text-[10px] font-semibold inline-flex items-center justify-center shrink-0 mt-0.5">
              2
            </span>
            <span className="leading-relaxed">{i18n("agentBridgeStepEnable")}</span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="w-5 h-5 rounded-full bg-muted border border-border/70 text-foreground text-[10px] font-semibold inline-flex items-center justify-center shrink-0 mt-0.5">
              3
            </span>
            <span className="leading-relaxed">{i18n("agentBridgeStepUserScripts")}</span>
          </li>
        </ol>
        <div className="flex items-center gap-3 mt-4">
          {granted ? (
            <Button variant="outline" onClick={disable} className="h-8 px-3.5 rounded-full text-xs">
              {i18n("agentBridgeDisable")}
            </Button>
          ) : (
            <Button onClick={enable} className="h-8 px-3.5 rounded-full text-xs">
              {i18n("agentBridgeEnable")}
            </Button>
          )}
          {error && <span className="text-xs text-destructive">{error}</span>}
        </div>
      </div>
    </section>
  )
}
