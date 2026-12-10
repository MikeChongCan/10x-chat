import React from "react"

export type ServiceId = "chatgpt" | "grok" | "gemini" | "perplexity" | "claude"

interface ServiceMarkProps {
  service: ServiceId
  className?: string
}

export function ServiceMark({ service, className = "w-4 h-4" }: ServiceMarkProps) {
  switch (service) {
    case "chatgpt":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M12 3a4.5 4.5 0 0 1 4.1 2.65 4.5 4.5 0 0 1 4.16 5.95 4.5 4.5 0 0 1-1.66 6.45A4.5 4.5 0 0 1 12 21a4.5 4.5 0 0 1-4.1-2.65 4.5 4.5 0 0 1-4.16-5.95 4.5 4.5 0 0 1 1.66-6.45A4.5 4.5 0 0 1 12 3Z" />
          <circle cx="12" cy="12" r="2.2" />
        </svg>
      )
    case "claude":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          className={className}
          aria-hidden="true"
        >
          <line x1="12" y1="3" x2="12" y2="21" />
          <line x1="4.2" y1="7.5" x2="19.8" y2="16.5" />
          <line x1="19.8" y1="7.5" x2="4.2" y2="16.5" />
        </svg>
      )
    case "gemini":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className={className}
          aria-hidden="true"
        >
          <path d="M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10Z" />
        </svg>
      )
    case "grok":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M5 19 19 5" />
          <path d="M7.5 6.5a7.5 7.5 0 1 1-1.8 7.8" />
        </svg>
      )
    case "perplexity":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M12 3v18" />
          <path d="m5 8 7 4 7-4" />
          <path d="m5 16 7-4 7 4" />
          <rect x="5" y="5" width="14" height="14" rx="2" />
        </svg>
      )
  }
}
