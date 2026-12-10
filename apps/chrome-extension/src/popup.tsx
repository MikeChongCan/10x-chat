import React, { useState, useEffect, useRef } from "react"
import { sendToBackground } from "./lib/messaging"
import { i18n, i18nCount } from "./lib/i18n"
import { cn } from "./lib/utils"
import { Button } from "./components/ui/button"
import { Textarea } from "./components/ui/textarea"
import { Checkbox } from "./components/ui/checkbox"
import { Label } from "./components/ui/label"
import { ServiceMark, type ServiceId } from "./components/ServiceMark"
import iconUrl from "../assets/icon.png"
import {
  ArrowUp,
  ArrowsClockwise,
  Check,
  FileText,
  GearSix,
  Image as ImageIcon,
  ListChecks,
  Paperclip,
  SpinnerGap,
  Trash,
  X
} from "@phosphor-icons/react"
import "./style.css"

export interface AttachedImage {
  id: string
  name: string
  type: string
  dataUrl: string
  size: number
}

interface ServiceConfig {
  chatgpt: boolean
  grok: boolean
  gemini: boolean
  perplexity: boolean
  claude: boolean
}

const sendQueryToBackground = sendToBackground

function IndexPopup() {
  const [query, setQuery] = useState("")
  const [images, setImages] = useState<AttachedImage[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [notice, setNotice] = useState("")
  const [noticeType, setNoticeType] = useState<"error" | "success">("error")
  const [isClipping, setIsClipping] = useState(false)
  const [clipSuccess, setClipSuccess] = useState(false)
  const [closePreviousTabs, setClosePreviousTabs] = useState(false)
  const [continuousMode, setContinuousMode] = useState(false)
  const [integrationMode, setIntegrationMode] = useState(false)
  const [enabledServices, setEnabledServices] = useState<ServiceConfig>({
    chatgpt: true,
    grok: true,
    gemini: true,
    perplexity: true,
    claude: true
  })
  const [selectedServices, setSelectedServices] = useState<Array<keyof ServiceConfig>>([])

  const CACHE_KEY = "cachedQuery"
  const CACHE_IMAGES_KEY = "cachedImages"
  const CLOSE_TABS_KEY = "closePreviousTabsEnabled"
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  // dragenter/dragleave also fire when crossing child elements, so track depth
  // instead of toggling on every leave — otherwise the overlay flickers.
  const dragDepthRef = useRef(0)
  // Async FileReader batches need the latest list without making the state
  // updater impure, so mirror it here and always write through commitImages.
  const imagesRef = useRef<AttachedImage[]>([])

  const commitImages = (next: AttachedImage[]) => {
    imagesRef.current = next
    setImages(next)
  }

  const isMac = typeof navigator !== "undefined" && navigator.platform.toUpperCase().indexOf("MAC") >= 0
  const submitKeyHint = isMac ? "⌘↵" : "Ctrl+↵"

  useEffect(() => {
    chrome.storage.sync.get(["enabledServices", "continuousMode", "integrationMode"], (result) => {
      if (result.enabledServices) {
        setEnabledServices(result.enabledServices)
      }
      if (typeof result.continuousMode === "boolean") {
        setContinuousMode(result.continuousMode)
      }
      if (typeof result.integrationMode === "boolean") {
        setIntegrationMode(result.integrationMode)
      }
    })

    chrome.storage.local.get([CACHE_KEY, CACHE_IMAGES_KEY, CLOSE_TABS_KEY], (result) => {
      if (result[CACHE_KEY]) {
        setQuery(result[CACHE_KEY])
      }
      if (Array.isArray(result[CACHE_IMAGES_KEY])) {
        commitImages(result[CACHE_IMAGES_KEY])
      }
      if (result[CLOSE_TABS_KEY]) {
        setClosePreviousTabs(result[CLOSE_TABS_KEY])
      }
    })

    setTimeout(() => textareaRef.current?.focus(), 50)
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => {
      setNotice("")
      setNoticeType("error")
    }, 4000)
    return () => clearTimeout(timer)
  }, [notice])

  const cacheQuery = (value: string) => {
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current)
    }
    debounceTimeoutRef.current = setTimeout(() => {
      chrome.storage.local.set({ [CACHE_KEY]: value })
    }, 250)
  }

  // Every attached image is base64-inflated (~33%) and then crosses two
  // message hops — popup → background → content script — before it is
  // uploaded. Keep both a per-file and a whole-batch ceiling so an attachment
  // that previews fine cannot fail silently on delivery. The cache ceiling is
  // lower still, because chrome.storage.local is capped at 10 MB overall.
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024
  const MAX_TOTAL_BYTES = 15 * 1024 * 1024
  const MAX_CACHE_BYTES = 4 * 1024 * 1024

  const cacheImages = (updatedImages: AttachedImage[]) => {
    const bytes = updatedImages.reduce((sum, img) => sum + img.dataUrl.length, 0)
    if (bytes > MAX_CACHE_BYTES) {
      chrome.storage.local.remove(CACHE_IMAGES_KEY)
      setNotice(i18n("imageCacheFull"))
      return
    }
    chrome.storage.local.set({ [CACHE_IMAGES_KEY]: updatedImages }, () => {
      if (chrome.runtime.lastError) {
        setNotice(i18n("imageCacheFull"))
      }
    })
  }

  const handleQueryChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value
    setQuery(value)
    cacheQuery(value)
  }

  const processFiles = (fileList: FileList | File[]) => {
    const candidates = Array.from(fileList).filter((f) =>
      f.type.startsWith("image/")
    )
    if (candidates.length === 0) return

    // Collect every problem in this batch — a later warning must not silently
    // replace an earlier one.
    const problems: string[] = []

    const oversized = candidates.filter((f) => f.size > MAX_IMAGE_BYTES)
    if (oversized.length > 0) {
      problems.push(
        i18n("imageTooLarge", [
          oversized[0].name,
          String(MAX_IMAGE_BYTES / (1024 * 1024))
        ])
      )
    }
    const filesArray = candidates.filter((f) => f.size <= MAX_IMAGE_BYTES)
    if (filesArray.length === 0) {
      setNotice(problems.join(" · "))
      return
    }

    // Resolve to null on failure so one unreadable file cannot leave the whole
    // Promise.all pending and silently swallow the batch.
    const readPromises = filesArray.map((file) => {
      return new Promise<AttachedImage | null>((resolve) => {
        const reader = new FileReader()
        reader.onload = () => {
          const dataUrl = reader.result
          if (typeof dataUrl !== "string" || dataUrl.length === 0) {
            resolve(null)
            return
          }
          resolve({
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            type: file.type,
            dataUrl,
            size: file.size
          })
        }
        reader.onerror = () => resolve(null)
        reader.onabort = () => resolve(null)
        try {
          reader.readAsDataURL(file)
        } catch {
          resolve(null)
        }
      })
    })

    Promise.all(readPromises).then((results) => {
      const newImgs = results.filter((img): img is AttachedImage => img !== null)
      if (newImgs.length < filesArray.length) {
        problems.push(i18n("imageReadFailed"))
      }
      if (newImgs.length === 0) {
        setNotice(problems.join(" · "))
        return
      }

      const prev = imagesRef.current

      // Dedupe on the decoded bytes: two different screenshots often share a
      // filename and can share a byte length, so name+size is not identity.
      const seen = new Set(prev.map((img) => img.dataUrl))
      const deduped = newImgs.filter((img) => {
        if (seen.has(img.dataUrl)) return false
        seen.add(img.dataUrl)
        return true
      })

      // Trim anything that would push the batch past what the messaging hop
      // can carry, rather than failing at delivery time.
      const accepted: AttachedImage[] = []
      let total = prev.reduce((sum, img) => sum + img.dataUrl.length, 0)
      for (const img of deduped) {
        if (total + img.dataUrl.length > MAX_TOTAL_BYTES) {
          problems.push(
            i18n("imageTooLarge", [
              img.name,
              String(MAX_IMAGE_BYTES / (1024 * 1024))
            ])
          )
          continue
        }
        total += img.dataUrl.length
        accepted.push(img)
      }

      setNotice(problems.join(" · "))
      if (accepted.length === 0) return

      const updated = [...prev, ...accepted]
      commitImages(updated)
      cacheImages(updated)
    })
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items
    if (!items) return

    const imageFiles: File[] = []
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile()
        if (file) {
          imageFiles.push(file)
        }
      }
    }

    if (imageFiles.length > 0) {
      e.preventDefault()
      processFiles(imageFiles)
    }
  }

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dragDepthRef.current += 1
    setIsDragging(true)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) {
      setIsDragging(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dragDepthRef.current = 0
    setIsDragging(false)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files)
    }
  }

  const handleRemoveImage = (id: string) => {
    const updated = imagesRef.current.filter((img) => img.id !== id)
    commitImages(updated)
    cacheImages(updated)
  }

  const handleClearImages = () => {
    commitImages([])
    chrome.storage.local.remove(CACHE_IMAGES_KEY)
  }

  const handleReset = () => {
    setQuery("")
    commitImages([])
    chrome.storage.local.remove([CACHE_KEY, CACHE_IMAGES_KEY])
    textareaRef.current?.focus()
  }

  const handleCloseTabsToggle = () => {
    const newValue = !closePreviousTabs
    setClosePreviousTabs(newValue)
    chrome.storage.local.set({ [CLOSE_TABS_KEY]: newValue })
  }

  const handleContinuousToggle = () => {
    const newValue = !continuousMode
    setContinuousMode(newValue)
    chrome.storage.sync.set({ continuousMode: newValue })
  }

  const handleIntegrationToggle = () => {
    const newValue = !integrationMode
    setIntegrationMode(newValue)
    chrome.storage.sync.set({ integrationMode: newValue })
  }

  const handleServiceChipClick = (service: keyof ServiceConfig) => {
    setSelectedServices((prev) =>
      prev.includes(service) ? prev.filter((item) => item !== service) : [...prev, service]
    )
  }

  const handleSubmit = () => {
    const trimmedQuery = query.trim()
    if (trimmedQuery === "" && images.length === 0) return

    setIsLoading(true)

    const body: {
      query: string
      closePreviousTabs: boolean
      images?: Array<{ name: string; type: string; dataUrl: string }>
      services?: Array<keyof ServiceConfig>
    } = {
      query: trimmedQuery || i18n("imagesOnlyPrompt"),
      closePreviousTabs
    }

    if (activeSelection.length > 0) {
      body.services = activeSelection
    }

    if (images.length > 0) {
      body.images = images.map((img) => ({
        name: img.name,
        type: img.type,
        dataUrl: img.dataUrl
      }))
    }

    sendQueryToBackground({
      name: "launchQueries",
      body
    }).catch((error: unknown) => {
      console.error("Error sending query to background:", error)
    })

    chrome.storage.local.remove([CACHE_KEY, CACHE_IMAGES_KEY])

    setTimeout(() => {
      window.close()
    }, 150)
  }

  const handleOpenOptions = () => {
    chrome.runtime.openOptionsPage()
  }

  const handleClipPage = async () => {
    if (isClipping) return
    setIsClipping(true)
    try {
      const response = (await sendToBackground({
        name: "clipActiveTab",
        body: {}
      })) as { ok?: boolean; error?: string; fileName?: string } | undefined

      if (response?.ok) {
        setClipSuccess(true)
        setNoticeType("success")
        setNotice(i18n("clippedSuccess"))
        setTimeout(() => setClipSuccess(false), 2500)
      } else {
        setNoticeType("error")
        setNotice(response?.error ? `${i18n("clipError")}: ${response.error}` : i18n("clipError"))
      }
    } catch (err: unknown) {
      setNoticeType("error")
      setNotice(err instanceof Error ? `${i18n("clipError")}: ${err.message}` : i18n("clipError"))
    } finally {
      setIsClipping(false)
    }
  }

  const enabledCount = Object.values(enabledServices).filter(Boolean).length
  const activeSelection = selectedServices.filter((service) => enabledServices[service])
  const targetCount = activeSelection.length > 0 ? activeSelection.length : enabledCount
  const serviceNames = {
    chatgpt: i18n("serviceNameChatGPT"),
    grok: i18n("serviceNameGrok"), 
    gemini: i18n("serviceNameGemini"),
    perplexity: i18n("serviceNamePerplexity"),
    claude: i18n("serviceNameClaude")
  }

  const isFormEmpty = query.trim() === "" && images.length === 0

  return (
    <div
      className="w-[404px] bg-popover text-foreground select-none font-sans text-xs antialiased p-3.5 space-y-2.5"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            processFiles(e.target.files)
            e.target.value = ""
          }
        }}
      />

      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src={iconUrl}
            alt="10x Chat"
            className="w-6 h-6 rounded-[7px] border border-border/70 shadow-2xs object-cover shrink-0"
          />
          <h1 className="text-[14px] font-semibold tracking-tight text-foreground leading-none truncate">
            {i18n("appTitle")}
          </h1>
          <span
            className={cn(
              "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium tabular-nums transition-colors shrink-0",
              activeSelection.length > 0
                ? "bg-foreground text-background"
                : "bg-muted text-muted-foreground border border-border/70"
            )}
          >
            {activeSelection.length > 0
              ? i18nCount("servicesSelected", activeSelection.length)
              : i18nCount("servicesActive", enabledCount)}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleClipPage}
            disabled={isClipping}
            className={cn(
              "h-7 px-2 rounded-lg inline-flex items-center gap-1.5 text-[11.5px] font-medium transition-colors disabled:opacity-50",
              clipSuccess
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "text-muted-foreground hover:text-foreground hover:bg-accent"
            )}
            title={i18n("clipToMarkdown")}
          >
            {isClipping ? (
              <SpinnerGap className="w-3.5 h-3.5 animate-spin text-foreground" weight="bold" />
            ) : clipSuccess ? (
              <Check className="w-3.5 h-3.5" weight="bold" />
            ) : (
              <FileText className="w-3.5 h-3.5" weight="bold" />
            )}
          </button>
          <button
            type="button"
            onClick={handleOpenOptions}
            className="w-7 h-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent flex items-center justify-center transition-colors"
            title={i18n("settings")}
          >
            <GearSix className="w-4 h-4" weight="bold" />
          </button>
        </div>
      </div>

      <div className="relative rounded-2xl border border-border/80 bg-card shadow-xs focus-within:border-ring/70 focus-within:ring-2 focus-within:ring-ring/20 transition-all overflow-hidden">
        <Label htmlFor="query-textarea" className="sr-only">
          {i18n("yourQuestions")}
        </Label>

        {isDragging && (
          <div className="absolute inset-0 z-20 bg-card/90 backdrop-blur-sm border-2 border-dashed border-ring rounded-2xl flex flex-col items-center justify-center gap-1.5 text-center p-4">
            <ImageIcon className="w-6 h-6 text-ring" weight="regular" />
            <span className="text-xs font-semibold text-foreground">{i18n("dropImagesTitle")}</span>
            <span className="text-[11px] text-muted-foreground">{i18n("dropImagesHint")}</span>
          </div>
        )}

        <Textarea
          id="query-textarea"
          ref={textareaRef}
          value={query}
          onChange={handleQueryChange}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !isLoading) {
              e.preventDefault()
              handleSubmit()
            }
          }}
          placeholder={i18n("submitShortcut", [submitKeyHint])}
          rows={3}
          className="w-full min-h-[88px] resize-none border-0 bg-transparent text-[13.5px] text-foreground placeholder:text-muted-foreground/75 focus-visible:ring-0 px-3.5 pt-3 pb-1.5 leading-relaxed"
          disabled={isLoading}
        />

        {images.length > 0 && (
          <div className="px-3.5 pb-2">
            <div className="flex items-center justify-between mb-1.5 text-[11px] text-muted-foreground">
              <span className="font-medium">{i18nCount("attachedImages", images.length)}</span>
              <button
                type="button"
                onClick={handleClearImages}
                className="hover:text-destructive transition-colors inline-flex items-center gap-1 text-[11px]"
              >
                <Trash className="w-3 h-3" />
                {i18n("clearImages")}
              </button>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none">
              {images.map((img) => (
                <div
                  key={img.id}
                  className="relative group shrink-0 w-11 h-11 rounded-xl overflow-hidden border border-border bg-muted/50"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(img.id)}
                    className="absolute inset-0 bg-black/55 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                    title={i18n("removeImage", [img.name])}
                  >
                    <X className="w-3.5 h-3.5" weight="bold" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="px-2.5 pb-2.5 pt-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-7 px-2 rounded-lg text-[11.5px] font-medium text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              title={i18n("attachImagesTooltip")}
            >
              <Paperclip className="w-3.5 h-3.5" weight="bold" />
              <span>{i18n("attachImages")}</span>
              {images.length > 0 && (
                <span className="px-1.5 py-0.25 rounded-full bg-foreground text-background text-[10px] font-semibold tabular-nums">
                  {images.length}
                </span>
              )}
            </button>
            {!isFormEmpty && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                title={i18n("clearQuery")}
              >
                <X className="h-3.5 w-3.5" weight="bold" />
              </button>
            )}
          </div>

          <Button
            data-testid="submit-button"
            onClick={handleSubmit}
            disabled={isFormEmpty || isLoading || enabledCount === 0}
            className="h-8 px-3.5 rounded-full font-medium disabled:opacity-35 inline-flex items-center gap-1.5 text-xs shadow-xs"
          >
            {isLoading ? (
              <>
                <SpinnerGap className="h-3.5 w-3.5 animate-spin" weight="bold" />
                {i18n("launching")}
              </>
            ) : (
              <>
                {images.length > 0
                  ? i18nCount("submitWithImages", images.length)
                  : i18n("submit")}
                <span className="text-[10.5px] opacity-65 font-mono">{submitKeyHint}</span>
                <ArrowUp className="h-3.5 w-3.5" weight="bold" />
              </>
            )}
          </Button>
        </div>
      </div>

      {notice && (
        <p
          role="status"
          className={cn(
            "px-1 text-xs leading-snug",
            noticeType === "success"
              ? "text-emerald-600 dark:text-emerald-400 font-medium"
              : "text-destructive"
          )}
        >
          {notice}
        </p>
      )}

      {enabledCount > 0 ? (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-[3px] p-[3px] rounded-xl bg-muted/80 border border-border/70">
            {(Object.entries(enabledServices) as Array<[ServiceId, boolean]>)
              .filter(([_, enabled]) => enabled)
              .map(([service]) => {
                const isSelected = activeSelection.includes(service)
                const isDimmed = activeSelection.length > 0 && !isSelected
                return (
                  <button
                    key={service}
                    type="button"
                    data-testid={`service-chip-${service}`}
                    aria-pressed={isSelected}
                    onClick={() => handleServiceChipClick(service)}
                    title={i18n("serviceChipHint")}
                    className={cn(
                      "inline-flex flex-1 items-center justify-center gap-1 h-7 px-1.5 rounded-lg text-[11px] font-medium tracking-tight transition-all whitespace-nowrap",
                      isSelected
                        ? "bg-foreground text-background shadow-xs"
                        : isDimmed
                          ? "bg-transparent text-muted-foreground opacity-65 hover:opacity-100 hover:text-foreground"
                          : "bg-card text-foreground shadow-2xs hover:bg-card/80"
                    )}
                  >
                    <ServiceMark service={service} className="w-3 h-3 shrink-0" />
                    <span>{serviceNames[service]}</span>
                  </button>
                )
              })}
          </div>
          {activeSelection.length > 0 && (
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {targetCount}/{enabledCount}
              </span>
              <button
                type="button"
                onClick={() => setSelectedServices([])}
                className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline transition-colors"
              >
                {i18n("serviceChipClear")}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-destructive/25 bg-destructive/5 px-3 py-2 flex items-center justify-between gap-2 text-xs text-destructive">
          <span>{i18n("noServicesEnabled")}</span>
          <button
            type="button"
            onClick={handleOpenOptions}
            className="underline hover:text-destructive/80 transition-colors font-medium shrink-0"
          >
            {i18n("enableServices")}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <label
          htmlFor="continuousMode"
          title={i18n("continuousModeDescription")}
          className={cn(
            "inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[11px] font-medium cursor-pointer transition-all border",
            continuousMode
              ? "bg-blue-600/10 text-blue-600 dark:text-blue-400 border-blue-600/25"
              : "bg-muted/80 text-muted-foreground border-border/60 hover:text-foreground hover:bg-accent"
          )}
        >
          <Checkbox
            id="continuousMode"
            checked={continuousMode}
            onCheckedChange={handleContinuousToggle}
            className="sr-only"
          />
          <ArrowsClockwise className="w-3 h-3 shrink-0" weight="bold" />
          <span>{i18n("continuousModeLabel")}</span>
        </label>

        <label
          htmlFor="integrationMode"
          title={i18n("integrationModeDescription")}
          className={cn(
            "inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[11px] font-medium cursor-pointer transition-all border",
            integrationMode
              ? "bg-blue-600/10 text-blue-600 dark:text-blue-400 border-blue-600/25"
              : "bg-muted/80 text-muted-foreground border-border/60 hover:text-foreground hover:bg-accent"
          )}
        >
          <Checkbox
            id="integrationMode"
            checked={integrationMode}
            onCheckedChange={handleIntegrationToggle}
            className="sr-only"
          />
          <ListChecks className="w-3 h-3 shrink-0" weight="bold" />
          <span>{i18n("integrationModeLabel")}</span>
        </label>

        <label
          htmlFor="closePreviousTabs"
          className={cn(
            "inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[11px] font-medium cursor-pointer transition-all border",
            closePreviousTabs
              ? "bg-blue-600/10 text-blue-600 dark:text-blue-400 border-blue-600/25"
              : "bg-muted/80 text-muted-foreground border-border/60 hover:text-foreground hover:bg-accent"
          )}
        >
          <Checkbox
            id="closePreviousTabs"
            checked={closePreviousTabs}
            onCheckedChange={handleCloseTabsToggle}
            className="sr-only"
          />
          <X className="w-3 h-3 shrink-0" weight="bold" />
          <span>{i18n("closePreviousTabs")}</span>
        </label>
      </div>
    </div>
  )
}

export default IndexPopup
