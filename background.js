// Background service worker for the extension
console.log("[ElevateCopy] Background script loaded")

// Background runs in a service worker context where `window` is not available.
// Use the global `chrome` object provided by the extension runtime directly.


// Listen for messages from content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "TEXT_COPIED") {
    console.log("[ElevateCopy] Received copied text:", message.text.substring(0, 50) + "...")

    // Store the copied text in chrome storage. Add an `id` and `pinned` flag
    // and make sure pinned items are preserved when trimming to the configured max size.
    chrome.storage.local.get(["copiedTexts", "settings"], (result) => {
      const copiedTexts = result.copiedTexts || []
      const settings = result.settings || {}

      const newItem = {
        id: Date.now().toString() + "-" + Math.floor(Math.random() * 100000),
        text: message.text,
        timestamp: message.timestamp,
        url: message.url,
        pinned: false,
      }

      // Add the new copied text at the beginning
      copiedTexts.unshift(newItem)

      // Determine max items from settings (default 20)
      const MAX_ITEMS = Number(settings.maxClipboardItems) || 20

      // Apply auto-clear settings before trimming: prune by age if requested
      const autoClear = settings.autoClearHistory || 'never' // 'never' | '1d' | '7d'
      let candidates = copiedTexts
      if (autoClear === '1d' || autoClear === '7d') {
        const ageMs = autoClear === '1d' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000
        const cutoff = Date.now() - ageMs
        candidates = candidates.filter((it) => it.pinned || it.timestamp >= cutoff)
      }

      // Ensure pinned items are kept and appear first. Limit overall storage to MAX_ITEMS.
      const pinned = candidates.filter((it) => it.pinned)
      const unpinned = candidates.filter((it) => !it.pinned)
      const trimmedUnpinned = unpinned.slice(0, Math.max(0, MAX_ITEMS - pinned.length))
      const merged = [...pinned, ...trimmedUnpinned]

      chrome.storage.local.set({ copiedTexts: merged }, () => {
        console.log("[ElevateCopy] Saved to storage", { count: merged.length })
        sendResponse({ success: true })
      })
    })

    // Return true to indicate we'll send a response asynchronously
    return true
  }
})

// Handle extension installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    console.log("[ElevateCopy] Extension installed")
    // Initialize storage
    chrome.storage.local.set({ copiedTexts: [], settings: { maxClipboardItems: 20, autoClearHistory: 'never', useApproxLocationOnly: false, showCopyToast: true, allowLocationForDistance: true } })
  }
})

// Prune old items based on settings. Run on startup/installed and when settings change.
function pruneOldItems() {
  chrome.storage.local.get(["copiedTexts", "settings"], (result) => {
    const copiedTexts = result.copiedTexts || []
    const settings = result.settings || {}

    let candidates = copiedTexts
    const autoClear = settings.autoClearHistory || 'never'
    if (autoClear === '1d' || autoClear === '7d') {
      const ageMs = autoClear === '1d' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000
      const cutoff = Date.now() - ageMs
      candidates = candidates.filter((it) => it.pinned || it.timestamp >= cutoff)
    }

    const MAX_ITEMS = Number(settings.maxClipboardItems) || 20
    const pinned = candidates.filter((it) => it.pinned)
    const unpinned = candidates.filter((it) => !it.pinned)
    const trimmedUnpinned = unpinned.slice(0, Math.max(0, MAX_ITEMS - pinned.length))
    const merged = [...pinned, ...trimmedUnpinned]

    chrome.storage.local.set({ copiedTexts: merged }, () => {
      console.log('[ElevateCopy] Pruned items', { kept: merged.length })
    })
  })
}

chrome.runtime.onStartup.addListener(() => {
  pruneOldItems()
})

// React to settings updates from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === 'SETTINGS_UPDATED') {
    pruneOldItems()
    sendResponse({ ok: true })
  }
})
