// Popup script for the extension UI
console.log("[ElevateCopy] Popup script loaded")

// Use the global `chrome` object provided by the extension runtime. Do not
// re-declare it in the popup context; redeclaring can cause a SyntaxError if
// other scripts define it in the same scope.

// Text classification function
function classifyText(text) {
  if (!text || text.trim().length === 0) {
    return "generic"
  }

  const trimmed = text.trim()

  // Check for link
  if (trimmed.includes("http://") || trimmed.includes("https://")) {
    return "link"
  }

  // Check for address (simple pattern: number followed by street name)
  const addressPattern = /\d+\s+[A-Za-z\s]+(street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|way|court|ct)/i
  if (addressPattern.test(trimmed)) {
    return "address"
  }

  // Check for code (contains {}, function, ;, const, let, var)
  const codePatterns = ["{", "}", "function", "const ", "let ", "var ", "=>", "===", "!=="]
  if (codePatterns.some((pattern) => trimmed.includes(pattern))) {
    return "code"
  }

  // Check for math expression (e.g. "2+2", "(3.5*4)-1")
  if (isMathExpression(trimmed)) {
    return "math"
  }

  // Check for long text
  if (trimmed.length > 200) {
    return "long_text"
  }

  return "generic"
}

// Get action buttons based on text type
function getActions(type, text) {
  switch (type) {
    case "link":
      return [
        { label: "Open link", action: () => openLink(text) },
        { label: "Copy link", action: () => copyToClipboard(text) },
      ]
    case "address":
      return [
        { label: "Open in Maps", action: () => openInMaps(text) },
        { label: "Copy address", action: () => copyToClipboard(text) },
      ]
    case "code":
      return [
        { label: "Format code", action: () => showToast("Code formatted!") },
        { label: "Copy code", action: () => copyToClipboard(text) },
      ]
    case "long_text":
      return [
        { label: "Summarize", action: () => showToast("Summary would appear here") },
        { label: "Extract bullets", action: () => showToast("• Bullet points extracted") },
      ]
    case "generic":
    default:
      return [
        { label: "Explain", action: () => showToast("Explanation would appear here") },
        { label: "Copy text", action: () => copyToClipboard(text) },
      ]
  }
}

// Action handlers
function openLink(text) {
  const urlMatch = text.match(/https?:\/\/[^\s]+/)
  if (urlMatch) {
    chrome.tabs.create({ url: urlMatch[0] })
  }
}

function openInMaps(address) {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
  chrome.tabs.create({ url: mapsUrl })
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    showToast("Copied to clipboard!")
  })
}

function showToast(message) {
  const toast = document.getElementById("toast")
  toast.textContent = message
  toast.classList.add("show")
  setTimeout(() => toast.classList.remove("show"), 2000)
}

// Render the UI
function renderUI() {
  const root = document.getElementById("root")

  root.innerHTML = `
    <div style="padding: 24px;">
      <!-- Header -->
      <div style="text-align: center; margin-bottom: 24px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:4px;">
          <h1 style="font-size: 24px; font-weight: 700; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; margin:0;">
            ElevateCopy
          </h1>
          <div style="display:flex;gap:8px;align-items:center;">
            <button id="clear-unpinned" style="background:transparent;border:1px solid #e9ecef;padding:6px 10px;border-radius:8px;cursor:pointer;font-size:13px;">Clear (keep pinned)</button>
            <button id="settings-toggle" style="background:transparent;border:1px solid #e9ecef;padding:6px 10px;border-radius:8px;cursor:pointer;font-size:13px;">⚙︎ Settings</button>
          </div>
        </div>
        <p style="font-size: 14px; color: #6c757d;">Copy smarter.</p>
      </div>
      
      <!-- Recent copies section -->
      <div id="recent-copies" style="margin-bottom: 16px;">
        <h3 style="font-size: 14px; font-weight: 600; color: #495057; margin-bottom: 12px;">Recent Copies</h3>
        <div id="copies-list"></div>
      </div>
      
      <!-- Results section -->
      <div id="results" style="display: none;"></div>
      
  <!-- Settings section (hidden by default) -->
  <div id="settings" style="display:none;margin-top:16px;padding-top:12px;border-top:1px solid #eee;">
        <h3 style="font-size: 14px; font-weight: 600; color: #495057; margin-bottom: 12px;">Settings</h3>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <label style="display:flex;align-items:center;gap:8px;"><input id="use-approx" type="checkbox"> Use approximate location only</label>
          <label style="display:flex;align-items:center;gap:8px;"><input id="allow-location" type="checkbox"> Allow location for distance</label>
          <label style="display:flex;align-items:center;gap:8px;">Show copy toast: <input id="show-copy-toast" type="checkbox" style="margin-left:8px;"></label>
          <label style="display:flex;align-items:center;gap:8px;">Auto-clear history:
            <select id="auto-clear" style="margin-left:8px;">
              <option value="never">Never</option>
              <option value="1d">After 1 day</option>
              <option value="7d">After 7 days</option>
            </select>
          </label>
          <label style="display:flex;align-items:center;gap:8px;">Max clipboard items:
            <select id="max-items" style="margin-left:8px;">
              <option value="10">10</option>
              <option value="20">20</option>
              <option value="50">50</option>
            </select>
          </label>
        </div>
      </div>
      
      <!-- Toast notification -->
      <div id="toast" style="
        position: fixed;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%) translateY(100px);
        background: #28a745;
        color: white;
        padding: 12px 20px;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
        opacity: 0;
        transition: all 0.3s ease;
        z-index: 1000;
      "></div>
    </div>
    
    <style>
      #toast.show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }
      
      .copy-item {
        background: white;
        border-radius: 8px;
        padding: 12px;
        margin-bottom: 8px;
        cursor: pointer;
        border: 1px solid #e9ecef;
        transition: all 0.2s ease;
      }
      
      .copy-item:hover {
        border-color: #667eea;
        box-shadow: 0 2px 8px rgba(102, 126, 234, 0.15);
      }
      
      .copy-text {
        font-size: 13px;
        color: #495057;
        margin-bottom: 4px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      
      .copy-meta {
        font-size: 11px;
        color: #adb5bd;
      }
      
      .action-button {
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        border: none;
        border-radius: 6px;
        padding: 10px 16px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s ease;
        margin-right: 8px;
        margin-bottom: 8px;
      }
      
      .action-button:hover {
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(102, 126, 234, 0.3);
      }
      
      .type-badge {
        display: inline-block;
        padding: 4px 12px;
        border-radius: 12px;
        font-size: 12px;
        font-weight: 600;
        margin-bottom: 12px;
      }
    </style>
  `

  loadRecentCopies()
  // Settings are loaded when the user opens the settings panel via the button

  // Wire the settings toggle button to show/hide settings and load settings when opened
  const settingsToggle = document.getElementById('settings-toggle')
  if (settingsToggle) {
    settingsToggle.addEventListener('click', () => {
      const settingsEl = document.getElementById('settings')
      if (!settingsEl) return
      const isHidden = settingsEl.style.display === 'none' || settingsEl.style.display === ''
      if (isHidden) {
        settingsEl.style.display = 'block'
        loadSettingsIntoUI()
        settingsToggle.textContent = '✕ Close'
      } else {
        settingsEl.style.display = 'none'
        settingsToggle.textContent = '⚙︎ Settings'
      }
    })
  }

  // Wire clear-unpinned button
  const clearBtn = document.getElementById('clear-unpinned')
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (!confirm('Clear all copied items except pinned items?')) return
      clearAllExceptPinned()
    })
  }
}

// Remove all unpinned items from storage (keep pinned) and re-render
function clearAllExceptPinned() {
  chrome.storage.local.get(['copiedTexts'], (result) => {
    const copiedTexts = result.copiedTexts || []
    const pinned = copiedTexts.filter((it) => it.pinned)
    chrome.storage.local.set({ copiedTexts: pinned }, () => {
      showToast('Cleared unpinned items')
      loadRecentCopies()
    })
  })
}

function getSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['settings'], (result) => {
      resolve(result.settings || {})
    })
  })
}

function saveSettings(settings) {
  chrome.storage.local.set({ settings }, () => {
    // Notify background and content scripts
    chrome.runtime.sendMessage({ type: 'SETTINGS_UPDATED', settings }, () => {})
    // Also broadcast to all tabs so content scripts update immediately
    chrome.storage.local.get(['settings'], (res) => {
      const s = res.settings || settings
      chrome.tabs.query({}, (tabs) => {
        tabs.forEach((t) => {
          try {
            chrome.tabs.sendMessage(t.id, { type: 'SETTINGS_UPDATED', settings: s }, () => {})
          } catch (err) {}
        })
      })
    })
  })
}

function loadSettingsIntoUI() {
  chrome.storage.local.get(['settings'], (result) => {
    const s = result.settings || {}
    document.getElementById('use-approx').checked = !!s.useApproxLocationOnly
    document.getElementById('allow-location').checked = s.allowLocationForDistance !== false
    document.getElementById('show-copy-toast').checked = s.showCopyToast !== false
    document.getElementById('auto-clear').value = s.autoClearHistory || 'never'
    document.getElementById('max-items').value = String(s.maxClipboardItems || 20)

    // Wire up change handlers to save immediately
    document.getElementById('use-approx').addEventListener('change', () => {
      const settings = {
        ...(s || {}),
        useApproxLocationOnly: document.getElementById('use-approx').checked,
      }
      saveSettings(settings)
    })
    document.getElementById('allow-location').addEventListener('change', () => {
      const settings = {
        ...(s || {}),
        allowLocationForDistance: document.getElementById('allow-location').checked,
      }
      saveSettings(settings)
    })
    document.getElementById('show-copy-toast').addEventListener('change', () => {
      const settings = {
        ...(s || {}),
        showCopyToast: document.getElementById('show-copy-toast').checked,
      }
      saveSettings(settings)
    })
    document.getElementById('auto-clear').addEventListener('change', () => {
      const settings = {
        ...(s || {}),
        autoClearHistory: document.getElementById('auto-clear').value,
      }
      saveSettings(settings)
    })
    document.getElementById('max-items').addEventListener('change', () => {
      const settings = {
        ...(s || {}),
        maxClipboardItems: Number(document.getElementById('max-items').value),
      }
      saveSettings(settings)
    })
  })
}

// Load and display recent copies
function loadRecentCopies() {
    chrome.storage.local.get(["copiedTexts"], (result) => {
      const copiedTexts = result.copiedTexts || []
      const MAX_RECENT = 20 // keep last N copies in the popup
      const copiesList = document.getElementById("copies-list")

      if (copiedTexts.length === 0) {
        copiesList.innerHTML = `
        <div style="text-align: center; padding: 24px; color: #adb5bd;">
          <p style="font-size: 14px;">No copies yet</p>
          <p style="font-size: 12px; margin-top: 4px;">Copy text on any webpage to get started</p>
        </div>
      `
        return
      }

      // Separate pinned and recent (unpinned)
      const pinnedItems = copiedTexts.filter((it) => it.pinned)
      const recentItems = copiedTexts.filter((it) => !it.pinned)

      // Build HTML: pinned first, then recent (limit recent to MAX_RECENT)
      const pinnedHtml = pinnedItems
        .map((item) => {
          const truncated = item.text.length > 60 ? item.text.substring(0, 60) + "..." : item.text
          const timeAgo = getTimeAgo(item.timestamp)
          return `
          <div class="copy-item" data-id="${item.id}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div style="flex:1;min-width:0;">
                <div class="copy-text">${escapeHtml(truncated)}</div>
                <div class="copy-meta">${timeAgo}</div>
              </div>
              <button class="pin-button" data-id="${item.id}" title="Unpin" style="background:transparent;border:none;cursor:pointer;font-size:16px;margin-left:8px;">★</button>
            </div>
          </div>
        `
        })
        .join("")

      const recentHtml = recentItems.slice(0, MAX_RECENT)
        .map((item) => {
          const truncated = item.text.length > 60 ? item.text.substring(0, 60) + "..." : item.text
          const timeAgo = getTimeAgo(item.timestamp)
          return `
        <div class="copy-item" data-id="${item.id}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="flex:1;min-width:0;">
              <div class="copy-text">${escapeHtml(truncated)}</div>
              <div class="copy-meta" title="${new Date(item.timestamp).toLocaleString()}">${timeAgo}</div>
            </div>
            <button class="pin-button" data-id="${item.id}" title="Pin" style="background:transparent;border:none;cursor:pointer;font-size:16px;margin-left:8px;">☆</button>
          </div>
        </div>
      `
        })
        .join("")

      let html = ""
      if (pinnedItems.length > 0) {
        html += `<div style="margin-bottom:8px;"><h4 style="font-size:13px;margin-bottom:8px;color:#495057;">Pinned</h4>${pinnedHtml}</div>`
      }
      html += `<div><h4 style="font-size:13px;margin-bottom:8px;color:#495057;">Recent (last ${MAX_RECENT})</h4>${recentHtml}</div>`

      copiesList.innerHTML = html

      // Add click handlers for copy items (use closure's copiedTexts to find the item by id)
      document.querySelectorAll(".copy-item").forEach((el) => {
        el.addEventListener("click", () => {
          const id = el.dataset.id
          const item = copiedTexts.find((it) => it.id === id)
          if (item) showCopyDetails(item)
        })
      })

      // Add pin/unpin handlers
      document.querySelectorAll(".pin-button").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation()
          const id = btn.dataset.id
          togglePin(id)
        })
      })
  })
}

  // Toggle pin state for an item by id and re-render
  function togglePin(id) {
    chrome.storage.local.get(["copiedTexts"], (result) => {
      const copiedTexts = result.copiedTexts || []
      const idx = copiedTexts.findIndex((it) => it.id === id)
      if (idx === -1) return
      copiedTexts[idx].pinned = !copiedTexts[idx].pinned
      chrome.storage.local.set({ copiedTexts }, () => {
        loadRecentCopies()
      })
    })
  }

// Show details and actions for a copied text
function showCopyDetails(item) {
  const type = classifyText(item.text)
  const actions = getActions(type, item.text)
  const results = document.getElementById("results")

  const typeColors = {
    link: { bg: "#e7f3ff", color: "#0066cc" },
    address: { bg: "#fff3e0", color: "#e65100" },
    code: { bg: "#f3e5f5", color: "#6a1b9a" },
    long_text: { bg: "#e8f5e9", color: "#2e7d32" },
    generic: { bg: "#f5f5f5", color: "#616161" },
  }

  const typeColor = typeColors[type] || typeColors.generic
  const typeLabel = type.replace("_", " ")

  results.style.display = "block"
  results.innerHTML = `
    <div style="background: white; border-radius: 12px; padding: 16px; border: 1px solid #e9ecef;">
      <span class="type-badge" style="background: ${typeColor.bg}; color: ${typeColor.color};">
        ${typeLabel}
      </span>
      
      <div style="background: #f8f9fa; border-radius: 8px; padding: 12px; margin-bottom: 16px; font-size: 13px; color: #495057; max-height: 150px; overflow-y: auto;">
        ${escapeHtml(item.text)}
      </div>

      <div id="location-info" style="margin-bottom:12px; font-size:13px; color:#495057;"></div>
      
      <div style="margin-bottom: 12px;">
        <div style="font-size: 12px; font-weight: 600; color: #495057; margin-bottom: 8px;">Actions:</div>
        ${actions
          .map(
            (action, i) => `
          <button class="action-button" data-action="${i}">
            ${action.label}
          </button>
        `,
          )
          .join("")}
      </div>
      
      <button id="back-button" style="
        background: transparent;
        border: 1px solid #dee2e6;
        color: #6c757d;
        border-radius: 6px;
        padding: 8px 16px;
        font-size: 13px;
        cursor: pointer;
        width: 100%;
      ">
        ← Back to recent copies
      </button>
    </div>
  `

  // Add action button handlers
  document.querySelectorAll(".action-button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const actionIndex = Number.parseInt(btn.dataset.action)
      actions[actionIndex].action()
    })
  })

  // Back button handler
  document.getElementById("back-button").addEventListener("click", () => {
    results.style.display = "none"
  })

  // If this is an address, attempt to geocode and compute distance to user's location
  if (type === 'address') {
    const locationInfo = document.getElementById('location-info')
    locationInfo.textContent = 'Calculating distance...'

    ;(async () => {
      try {
        const geocode = await geocodeAddress(item.text)
        if (!geocode) {
          locationInfo.textContent = 'Unable to geocode address.'
          return
        }
        const settings = await getSettings()

        // Honor setting: if location disabled in settings, don't attempt geolocation
        if (settings.allowLocationForDistance === false) {
          locationInfo.textContent = 'Distance unavailable (location disabled in settings).'
          return
        }

        // If user opted to always use approximate location only, skip navigator.geolocation
        if (settings.useApproxLocationOnly) {
          const approx = await getApproximateLocation()
          if (!approx) {
            locationInfo.textContent = 'Unable to determine approximate location.'
            return
          }
          const miles = haversine(approx.lat, approx.lon, geocode.lat, geocode.lon)
          const mins = estimateDriveTime(miles)
          // show approximate distance with ~ and no exact coordinates
          renderLocationInfo(locationInfo, Math.round(miles), mins, null, geocode, { approximate: true })
          return
        }

        const userPos = await getUserLocation()
        if (!userPos) {
          // Provide better UX when geolocation permission is denied or unavailable:
          // - Try again
          // - Open location settings
          // - Use approximate location via IP geolocation
          locationInfo.innerHTML = `
            Location permission required to show distance.
            <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;">
              <button id="try-again" style="background:transparent;border:1px solid #ddd;padding:6px;border-radius:6px;cursor:pointer;">Try again</button>
              <button id="open-settings" style="background:transparent;border:1px solid #ddd;padding:6px;border-radius:6px;cursor:pointer;">Open location settings</button>
              <button id="use-ip" style="background:transparent;border:1px solid #ddd;padding:6px;border-radius:6px;cursor:pointer;">Use approximate location</button>
            </div>
          `

          document.getElementById('try-again').addEventListener('click', async () => {
            locationInfo.textContent = 'Requesting location...'
            const retryPos = await getUserLocation()
            if (retryPos) {
              const miles = haversine(retryPos.lat, retryPos.lon, geocode.lat, geocode.lon)
              const mins = estimateDriveTime(miles)
              renderLocationInfo(locationInfo, miles, mins, retryPos, geocode)
            } else {
              locationInfo.textContent = 'Location unavailable.'
            }
          })

          document.getElementById('open-settings').addEventListener('click', () => {
            // Open Chrome location settings so the user can enable location permissions.
            try {
              chrome.tabs.create({ url: 'chrome://settings/content/location' })
            } catch (err) {
              // Fallback: open about:settings
              chrome.tabs.create({ url: 'chrome://settings' })
            }
          })

          document.getElementById('use-ip').addEventListener('click', async () => {
            locationInfo.textContent = 'Detecting approximate location...'
            const approx = await getApproximateLocation()
            if (approx) {
              const miles = haversine(approx.lat, approx.lon, geocode.lat, geocode.lon)
              const mins = estimateDriveTime(miles)
              renderLocationInfo(locationInfo, miles, mins, approx, geocode)
            } else {
              locationInfo.textContent = 'Unable to determine approximate location.'
            }
          })

          return
        }

        const miles = haversine(userPos.lat, userPos.lon, geocode.lat, geocode.lon)
        const mins = estimateDriveTime(miles)
        renderLocationInfo(locationInfo, miles, mins, userPos, geocode)
      } catch (err) {
        console.error('Distance calc error', err)
        locationInfo.textContent = 'Unable to calculate distance.'
      }
    })()
  }

  // If this is a math expression, evaluate and show the result with Copy answer
  if (type === 'math') {
    const resultsEl = document.getElementById('results')
    const answerContainer = document.createElement('div')
    answerContainer.style.marginBottom = '12px'
    answerContainer.style.display = 'flex'
    answerContainer.style.alignItems = 'center'
    answerContainer.style.justifyContent = 'space-between'

    try {
      const value = evaluateMathExpression(item.text)
      const display = (Number.isFinite(value) ? value : 'NaN')
      const textNode = document.createElement('div')
      textNode.style.fontSize = '16px'
      textNode.style.fontWeight = '600'
      textNode.style.color = '#111'
      textNode.textContent = `Answer: ${display}`

      const copyBtn = document.createElement('button')
      copyBtn.textContent = 'Copy answer'
      copyBtn.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
      copyBtn.style.color = 'white'
      copyBtn.style.border = 'none'
      copyBtn.style.borderRadius = '6px'
      copyBtn.style.padding = '8px 12px'
      copyBtn.style.cursor = 'pointer'
      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(String(display)).then(() => showToast('Answer copied'))
      })

      answerContainer.appendChild(textNode)
      answerContainer.appendChild(copyBtn)
      // insert before the actions block (which is last child before back button)
      const actionBlock = resultsEl.querySelector('div[style*="margin-bottom: 12px;"]')
      if (actionBlock) {
        actionBlock.parentNode.insertBefore(answerContainer, actionBlock)
      } else {
        resultsEl.appendChild(answerContainer)
      }
    } catch (err) {
      const errNode = document.createElement('div')
      errNode.style.color = '#c53030'
      errNode.textContent = 'Unable to evaluate expression'
      resultsEl.insertBefore(errNode, resultsEl.firstChild)
    }
  }
}

// Render the distance / directions UI into the provided element
function renderLocationInfo(el, miles, mins, userPos, geocode, opts) {
  opts = opts || {}
  const approx = !!opts.approximate
  const origin = userPos ? `${userPos.lat},${userPos.lon}` : ''
  const destination = `${geocode.lat},${geocode.lon}`
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&travelmode=driving`
  const milesText = approx ? `~${Math.round(miles)} miles away` : `${miles.toFixed(1)} miles away`
  el.innerHTML = `${milesText} — ${Math.round(mins)} min drive &nbsp; <a id="open-maps" href="#" style="color:#0066cc;text-decoration:underline;">Open directions</a>`
  document.getElementById('open-maps').addEventListener('click', (e) => {
    e.preventDefault()
    chrome.tabs.create({ url: mapsUrl })
  })
}

// Geocode an address using Nominatim (OpenStreetMap). Caches results in chrome.storage.local.geocache
async function geocodeAddress(address) {
  if (!address || !address.trim()) return null
  const cacheKey = 'geocache'
  try {
    const cache = await new Promise((resolve) => chrome.storage.local.get([cacheKey], resolve))
    const geocache = (cache && cache[cacheKey]) || {}
    if (geocache[address]) {
      return geocache[address]
    }

    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`
    const res = await fetch(url, { headers: { 'Accept-Language': 'en-US' } })
    if (!res.ok) return null
    const data = await res.json()
    if (!Array.isArray(data) || data.length === 0) return null
    const first = data[0]
    const result = { lat: parseFloat(first.lat), lon: parseFloat(first.lon), display_name: first.display_name }
    geocache[address] = result
    // persist cache (no TTL for simplicity)
    chrome.storage.local.set({ [cacheKey]: geocache })
    return result
  } catch (err) {
    console.error('Geocode error', err)
    return null
  }
}

// Get user's current position via Geolocation API
function getUserLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => {
        console.warn('Geolocation error', err)
        resolve(null)
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60 * 1000 },
    )
  })
}

// Get approximate location via IP geolocation as a fallback
async function getApproximateLocation() {
  try {
    const res = await fetch('https://ipapi.co/json/')
    if (!res.ok) return null
    const data = await res.json()
    if (!data || !data.latitude || !data.longitude) return null
    return { lat: parseFloat(data.latitude), lon: parseFloat(data.longitude) }
  } catch (err) {
    console.warn('IP geolocation error', err)
    return null
  }
}

// Haversine distance (miles)
function haversine(lat1, lon1, lat2, lon2) {
  function toRad(x) { return (x * Math.PI) / 180 }
  const R = 3958.8 // miles
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

// Estimate driving time (minutes) using a simple average speed assumption
function estimateDriveTime(miles) {
  const avgSpeedMph = 30 // conservative average
  const hours = miles / avgSpeedMph
  return hours * 60
}

// --- Math expression detection & evaluation ---
// Very small safe evaluator using shunting-yard algorithm supporting
// numbers, + - * / % ^, parentheses, and a handful of math functions.
const MATH_FUNCTIONS = {
  sqrt: (x) => Math.sqrt(x),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  abs: (x) => Math.abs(x),
  ln: (x) => Math.log(x),
  log: (x) => (Math.log10 ? Math.log10(x) : Math.log(x) / Math.LN10),
}

function isMathExpression(text) {
  if (!text || typeof text !== 'string') return false
  const s = text.trim()
  // must contain at least one arithmetic operator or parentheses
  if (!/[+\-*/%^()]/.test(s)) return false

  // Tokenize and ensure only allowed tokens (numbers, operators, parens, allowed functions, spaces, commas)
  const tokenPattern = /([0-9]*\.?[0-9]+)|([A-Za-z_][A-Za-z0-9_]*)|([+\-*/%^(),])|(\s+)/g
  let m
  while ((m = tokenPattern.exec(s)) !== null) {
    const [token] = m
    if (/^\s+$/.test(token)) continue
    if (/^[+\-*/%^(),]$/.test(token)) continue
    if (/^[0-9]*\.?[0-9]+$/.test(token)) continue
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(token)) {
      if (!Object.prototype.hasOwnProperty.call(MATH_FUNCTIONS, token.toLowerCase())) return false
      continue
    }
    return false
  }
  return true
}

function evaluateMathExpression(expr) {
  // Tokenize
  const tokenPattern = /([0-9]*\.?[0-9]+)|([A-Za-z_][A-Za-z0-9_]*)|([+\-*/%^(),])/g
  const outputQueue = []
  const opStack = []

  function precedence(op) {
    if (op === '+' || op === '-') return 2
    if (op === '*' || op === '/' || op === '%') return 3
    if (op === '^') return 4
    return 0
  }

  function isRightAssociative(op) {
    return op === '^'
  }

  const tokens = []
  let m
  while ((m = tokenPattern.exec(expr)) !== null) {
    tokens.push(m[0])
  }

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (/^[0-9]*\.?[0-9]+$/.test(token)) {
      outputQueue.push(parseFloat(token))
    } else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(token)) {
      opStack.push(token.toLowerCase())
    } else if (/^[+\-*/%^]$/.test(token)) {
      while (opStack.length > 0) {
        const top = opStack[opStack.length - 1]
        if (/^[+\-*/%^]$/.test(top) && (precedence(top) > precedence(token) || (precedence(top) === precedence(token) && !isRightAssociative(token)))) {
          outputQueue.push(opStack.pop())
        } else break
      }
      opStack.push(token)
    } else if (token === '(') {
      opStack.push(token)
    } else if (token === ')') {
      while (opStack.length > 0 && opStack[opStack.length - 1] !== '(') {
        outputQueue.push(opStack.pop())
      }
      if (opStack.length === 0) throw new Error('Mismatched parentheses')
      opStack.pop() // pop '('
      // if function on top, pop to output
      if (opStack.length > 0 && /^[a-z]/i.test(opStack[opStack.length - 1])) {
        outputQueue.push(opStack.pop())
      }
    } else if (token === ',') {
      // argument separator; pop until left paren
      while (opStack.length > 0 && opStack[opStack.length - 1] !== '(') {
        outputQueue.push(opStack.pop())
      }
    }
  }

  while (opStack.length > 0) {
    const op = opStack.pop()
    if (op === '(' || op === ')') throw new Error('Mismatched parentheses')
    outputQueue.push(op)
  }

  // Evaluate RPN
  const evalStack = []
  for (const token of outputQueue) {
    if (typeof token === 'number') {
      evalStack.push(token)
    } else if (typeof token === 'string') {
      if (/^[+\-*/%^]$/.test(token)) {
        const b = evalStack.pop()
        const a = evalStack.pop()
        if (a === undefined || b === undefined) throw new Error('Invalid expression')
        let res
        switch (token) {
          case '+': res = a + b; break
          case '-': res = a - b; break
          case '*': res = a * b; break
          case '/': res = a / b; break
          case '%': res = a % b; break
          case '^': res = Math.pow(a, b); break
        }
        evalStack.push(res)
      } else {
        // function
        const fn = token.toLowerCase()
        const a = evalStack.pop()
        if (a === undefined) throw new Error('Invalid function application')
        if (!MATH_FUNCTIONS[fn]) throw new Error('Unknown function: ' + fn)
        const val = MATH_FUNCTIONS[fn](a)
        evalStack.push(val)
      }
    }
  }
  if (evalStack.length !== 1) throw new Error('Invalid expression')
  return evalStack[0]
}

// Utility functions
function getTimeAgo(timestamp) {
  const seconds = Math.floor((Date.now() - timestamp) / 1000)
  if (seconds < 60) return "Just now"
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

function escapeHtml(text) {
  const div = document.createElement("div")
  div.textContent = text
  return div.innerHTML
}

// Initialize the popup
renderUI()
