import React, { useState, useEffect } from "react"
import type { IntegrationSession } from "./background/integration-session"
import { i18n } from "./lib/i18n"
import { Button } from "./components/ui/button"
import { Switch } from "./components/ui/switch"
import { AgentBridgeSection } from "./components/AgentBridgeSection"
import { ServiceMark, type ServiceId } from "./components/ServiceMark"
import { cn } from "./lib/utils"
import iconUrl from "../assets/icon.png"
import { Check, SpinnerGap } from "@phosphor-icons/react"
import "./style.css"

interface ServiceConfig {
  chatgpt: boolean
  grok: boolean
  gemini: boolean
  perplexity: boolean
  claude: boolean
}

const getServiceDetails = () => ({
  chatgpt: {
    name: i18n("serviceNameChatGPT"),
    description: i18n("serviceDescChatGPT")
  },
  grok: {
    name: i18n("serviceNameGrok"),
    description: i18n("serviceDescGrok")
  },
  gemini: {
    name: i18n("serviceNameGoogleGemini"),
    description: i18n("serviceDescGemini")
  },
  perplexity: {
    name: i18n("serviceNamePerplexityAI"),
    description: i18n("serviceDescPerplexity")
  },
  claude: {
    name: i18n("serviceNameClaude"),
    description: i18n("serviceDescClaude")
  }
})

function OptionsPage() {
  const [services, setServices] = useState<ServiceConfig>({
    chatgpt: true,
    grok: true,
    gemini: true,
    perplexity: true,
    claude: true
  })
  const [launchMode, setLaunchMode] = useState<"tabGroup" | "windows" | "tabs">("tabGroup")
  const [useTabGroups, setUseTabGroups] = useState(true)
  const [continuousMode, setContinuousMode] = useState(false)
  const [integrationMode, setIntegrationMode] = useState(false)
  const [sessions, setSessions] = useState<IntegrationSession[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState("")

  useEffect(() => {
    chrome.storage.sync.get(
      ["enabledServices", "launchMode", "useTabGroups", "continuousMode", "integrationMode"],
      (result) => {
        if (result.enabledServices) {
          setServices(result.enabledServices)
        }
        if (result.launchMode) {
          setLaunchMode(result.launchMode)
        }
        if (result.useTabGroups !== undefined) {
          setUseTabGroups(result.useTabGroups)
        }
        if (typeof result.continuousMode === "boolean") {
          setContinuousMode(result.continuousMode)
        }
        if (typeof result.integrationMode === "boolean") {
          setIntegrationMode(result.integrationMode)
        }
      }
    )
  }, [])

  useEffect(() => {
    chrome.storage.local.get(["integrationSessions"], (result) => {
      const stored = result.integrationSessions as IntegrationSession[] | undefined
      if (stored) {
        setSessions(stored)
      }
    })
    const listener = (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
      if (area === "local" && changes.integrationSessions) {
        const next = changes.integrationSessions.newValue as IntegrationSession[] | undefined
        setSessions(next || [])
      }
    }
    if (chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(listener)
    }
    return () => {
      if (chrome.storage?.onChanged) {
        chrome.storage.onChanged.removeListener(listener)
      }
    }
  }, [])

  const handleToggle = (service: keyof ServiceConfig) => {
    setServices((prev) => ({
      ...prev,
      [service]: !prev[service]
    }))
  }

  const handleSave = async () => {
    setIsSaving(true)
    try {
      await chrome.storage.sync.set({
        enabledServices: services,
        launchMode: launchMode
      })
      await chrome.storage.sync.set({ useTabGroups: useTabGroups })
      await chrome.storage.sync.set({
        continuousMode: continuousMode,
        integrationMode: integrationMode
      })
      setSaveMessage(i18n("settingsSaved"))
      setTimeout(() => setSaveMessage(""), 3000)
    } catch {
      setSaveMessage(i18n("errorSaving"))
      setTimeout(() => setSaveMessage(""), 3000)
    }
    setIsSaving(false)
  }

  const enabledCount = Object.values(services).filter(Boolean).length
  const serviceDetails = getServiceDetails()
  const latestSession = sessions.length > 0 ? sessions[0] : null
  const latestSummary = latestSession?.summary
  const combinedSummaryText = latestSummary
    ? latestSummary.combined || latestSummary.comparison.flatMap((item) => item.highlights).join(" ")
    : ""
  const lastUpdatedDisplay = latestSession ? new Date(latestSession.updatedAt).toLocaleString() : ""

  const sectionClass = "rounded-2xl border border-border/80 bg-card shadow-xs overflow-hidden"

  return (
    <div className="min-h-screen bg-background text-foreground antialiased font-sans">
      <div className="sticky top-0 z-20 border-b border-border/70 bg-popover/85 backdrop-blur-md">
        <div className="max-w-2xl mx-auto px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={iconUrl}
              alt="10x Chat"
              className="w-6 h-6 rounded-[7px] border border-border/70 object-cover shrink-0"
            />
            <span className="text-sm font-semibold tracking-tight truncate">
              {i18n("optionsTitle")}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {saveMessage && (
              <div
                role="status"
                className={cn(
                  "text-xs font-medium",
                  saveMessage.includes("Error")
                    ? "text-destructive"
                    : "text-emerald-600 dark:text-emerald-400"
                )}
              >
                {saveMessage}
              </div>
            )}
            <Button
              onClick={handleSave}
              disabled={isSaving}
              className="h-8 px-3.5 rounded-full text-xs font-medium gap-1.5 shadow-xs"
            >
              {isSaving ? (
                <>
                  <SpinnerGap className="h-3.5 w-3.5 animate-spin" weight="bold" />
                  <span>{i18n("saving")}</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" weight="bold" />
                  <span>{i18n("saveSettings")}</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto py-8 px-6 space-y-8">
        <header className="flex items-end justify-between gap-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight leading-tight">
              {i18n("activeServices")}
            </h1>
            <p className="text-muted-foreground text-sm mt-1">{i18n("optionsSubtitle")}</p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-card border border-border/80 shadow-2xs shrink-0">
            <span className="text-xs font-semibold tabular-nums">{enabledCount}/5</span>
            <span className="text-xs text-muted-foreground">{i18n("enabled")}</span>
          </div>
        </header>

        <section>
          <p className="text-xs text-muted-foreground mb-2.5 px-0.5">{i18n("activeServicesDesc")}</p>
          <div className={`${sectionClass} divide-y divide-border/70`}>
            {(Object.keys(serviceDetails) as Array<ServiceId>).map((serviceKey) => {
              const service = serviceDetails[serviceKey]
              const isEnabled = services[serviceKey]

              return (
                <div
                  key={serviceKey}
                  data-service={serviceKey}
                  className="flex items-center justify-between gap-4 px-4.5 py-3.5 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={cn(
                        "w-9 h-9 shrink-0 rounded-[10px] border border-border/70 bg-muted/80 flex items-center justify-center text-foreground transition-opacity",
                        !isEnabled && "opacity-35"
                      )}
                    >
                      <ServiceMark service={serviceKey} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3
                        className={cn(
                          "font-medium text-[13.5px] tracking-tight transition-colors",
                          !isEnabled && "text-muted-foreground"
                        )}
                      >
                        {service.name}
                      </h3>
                      <p className="text-muted-foreground text-xs line-clamp-2 mt-0.5">
                        {service.description}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={cn(
                        "text-[11px] font-medium transition-colors",
                        isEnabled ? "text-muted-foreground" : "text-muted-foreground/60"
                      )}
                    >
                      {isEnabled ? i18n("serviceEnabled") : i18n("serviceDisabled")}
                    </span>
                    <Switch
                      checked={isEnabled}
                      aria-label={service.name}
                      onCheckedChange={() => handleToggle(serviceKey)}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section>
          <div className={`${sectionClass} divide-y divide-border/70`}>
            <div className="flex items-center justify-between gap-4 px-4.5 py-3.5">
              <div className="flex-1">
                <h3 className="font-medium text-[13.5px] tracking-tight">{i18n("enableTabGroups")}</h3>
                <p className="text-muted-foreground text-xs mt-0.5">{i18n("enableTabGroupsDesc")}</p>
              </div>
              <Switch checked={useTabGroups} aria-label={i18n("enableTabGroups")} onCheckedChange={setUseTabGroups} />
            </div>
            <div className="flex items-center justify-between gap-4 px-4.5 py-3.5">
              <div className="flex-1">
                <h3 className="font-medium text-[13.5px] tracking-tight">{i18n("continuousModeLabel")}</h3>
                <p className="text-muted-foreground text-xs mt-0.5">{i18n("continuousModeDescription")}</p>
              </div>
              <Switch checked={continuousMode} aria-label={i18n("continuousModeLabel")} onCheckedChange={setContinuousMode} />
            </div>
            <div className="flex items-center justify-between gap-4 px-4.5 py-3.5">
              <div className="flex-1">
                <h3 className="font-medium text-[13.5px] tracking-tight">{i18n("integrationModeLabel")}</h3>
                <p className="text-muted-foreground text-xs mt-0.5">{i18n("integrationModeDescription")}</p>
              </div>
              <Switch checked={integrationMode} aria-label={i18n("integrationModeLabel")} onCheckedChange={setIntegrationMode} />
            </div>
          </div>
        </section>

        <section
          className={cn(
            "transition-opacity",
            useTabGroups ? "opacity-100" : "opacity-45 pointer-events-none"
          )}
        >
          <div className="mb-2.5 px-0.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {i18n("launchMode")}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">{i18n("launchModeDesc")}</p>
          </div>

          <div className={`${sectionClass} p-3.5`}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label
                className={cn(
                  "flex flex-col items-center text-center gap-2.5 p-3 rounded-xl border transition-all cursor-pointer",
                  launchMode === "tabGroup"
                    ? "bg-card border-foreground ring-1 ring-foreground/15 shadow-xs"
                    : "bg-muted/60 border-transparent hover:bg-muted"
                )}
              >
                <input
                  type="radio"
                  name="launchMode"
                  aria-label={i18n("tabGroupMode")}
                  value="tabGroup"
                  checked={launchMode === "tabGroup"}
                  onChange={(e) => setLaunchMode(e.target.value as typeof launchMode)}
                  className="sr-only"
                />
                <div className="w-full h-14 rounded-lg bg-card border border-border/80 p-1.5 flex flex-col gap-1">
                  <div className="flex items-center gap-1">
                    <span className="w-1 h-1 rounded-full bg-muted-foreground/40" />
                    <span className="w-1 h-1 rounded-full bg-muted-foreground/40" />
                    <span className="h-1.5 w-3/5 rounded-sm bg-foreground/85" />
                  </div>
                  <div className="flex-1 rounded bg-muted/80" />
                </div>
                <div>
                  <div className="font-semibold text-xs flex items-center justify-center gap-1.5 flex-wrap">
                    <span>{i18n("tabGroupMode")}</span>
                    <span className="text-[10px] font-medium px-1.5 py-0.25 rounded-full bg-muted border border-border/70 text-muted-foreground">
                      Recommended
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                    {i18n("tabGroupModeDesc")}
                  </p>
                </div>
              </label>

              <label
                className={cn(
                  "flex flex-col items-center text-center gap-2.5 p-3 rounded-xl border transition-all cursor-pointer",
                  launchMode === "windows"
                    ? "bg-card border-foreground ring-1 ring-foreground/15 shadow-xs"
                    : "bg-muted/60 border-transparent hover:bg-muted"
                )}
              >
                <input
                  type="radio"
                  name="launchMode"
                  aria-label={i18n("windowsMode")}
                  value="windows"
                  checked={launchMode === "windows"}
                  onChange={(e) => setLaunchMode(e.target.value as typeof launchMode)}
                  className="sr-only"
                />
                <div className="w-full h-14 rounded-lg bg-card border border-border/80 p-1.5 grid grid-cols-2 gap-1">
                  <div className="rounded bg-muted/80 border border-border/60" />
                  <div className="rounded bg-muted/80 border border-border/60" />
                  <div className="rounded bg-muted/80 border border-border/60" />
                  <div className="rounded bg-muted/80 border border-border/60" />
                </div>
                <div>
                  <div className="font-semibold text-xs">{i18n("windowsMode")}</div>
                  <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                    {i18n("windowsModeDesc")}
                  </p>
                </div>
              </label>

              <label
                className={cn(
                  "flex flex-col items-center text-center gap-2.5 p-3 rounded-xl border transition-all cursor-pointer",
                  launchMode === "tabs"
                    ? "bg-card border-foreground ring-1 ring-foreground/15 shadow-xs"
                    : "bg-muted/60 border-transparent hover:bg-muted"
                )}
              >
                <input
                  type="radio"
                  name="launchMode"
                  aria-label={i18n("tabsMode")}
                  value="tabs"
                  checked={launchMode === "tabs"}
                  onChange={(e) => setLaunchMode(e.target.value as typeof launchMode)}
                  className="sr-only"
                />
                <div className="w-full h-14 rounded-lg bg-card border border-border/80 p-1.5 flex flex-col gap-1">
                  <div className="flex items-center gap-1">
                    <span className="h-1.5 w-1/4 rounded-sm bg-muted-foreground/35" />
                    <span className="h-1.5 w-1/4 rounded-sm bg-muted-foreground/35" />
                    <span className="h-1.5 w-1/4 rounded-sm bg-muted-foreground/35" />
                  </div>
                  <div className="flex-1 rounded bg-muted/80" />
                </div>
                <div>
                  <div className="font-semibold text-xs">{i18n("tabsMode")}</div>
                  <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                    {i18n("tabsModeDesc")}
                  </p>
                </div>
              </label>
            </div>
          </div>
        </section>

        <AgentBridgeSection sectionClass={sectionClass} />

        <section>
          <div className="flex items-baseline justify-between mb-2.5 px-0.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {i18n("integrationSummaryTitle")}
            </h2>
            {lastUpdatedDisplay && (
              <span className="text-xs text-muted-foreground font-mono tabular-nums">
                {lastUpdatedDisplay}
              </span>
            )}
          </div>
          <div className={`${sectionClass} px-4.5 py-4`}>
            {latestSession ? (
              <div>
                <p className="text-sm font-medium">"{latestSession.query}"</p>
                {combinedSummaryText && (
                  <p className="text-xs text-muted-foreground mt-1.5 line-clamp-3 leading-relaxed">
                    {combinedSummaryText}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">{i18n("integrationSummaryEmpty")}</p>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

export default OptionsPage
