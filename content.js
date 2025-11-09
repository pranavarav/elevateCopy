// Content script that listens for copy events on web pages
console.log("[ElevateCopy] Content script loaded")
// Load user settings to respect 'showCopyToast'
let SHOW_COPY_TOAST = true
let SETTINGS = {}
chrome.storage.local.get(["settings"], (result) => {
  SETTINGS = result.settings || {}
  if (typeof SETTINGS.showCopyToast === 'boolean') SHOW_COPY_TOAST = SETTINGS.showCopyToast
})

// Listen for settings updates from popup to update in-page behavior immediately
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === 'SETTINGS_UPDATED' && message.settings) {
    SETTINGS = message.settings
    if (typeof SETTINGS.showCopyToast === 'boolean') SHOW_COPY_TOAST = SETTINGS.showCopyToast
    sendResponse({ ok: true })
  }
})

// Listen for copy events
document.addEventListener("copy", (event) => {
  // Get the copied text
  const selection = window.getSelection()
  const copiedText = selection.toString().trim()

  if (copiedText) {
    console.log("[ElevateCopy] Text copied:", copiedText.substring(0, 50) + "...")

    // Send the copied text to the background script
    chrome.runtime.sendMessage(
      {
        type: "TEXT_COPIED",
        text: copiedText,
        timestamp: Date.now(),
        url: window.location.href,
      },
      (response) => {
        if (chrome.runtime.lastError) {
          console.error("[ElevateCopy] Error:", chrome.runtime.lastError)
        }
      },
    )

    // Optional: Show a subtle notification (controlled by settings)
    if (SHOW_COPY_TOAST) showCopyNotification()
  }
})

// Show a subtle notification when text is copied
function showCopyNotification() {
  const notification = document.createElement("div")
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    padding: 12px 20px;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 999999;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
    font-weight: 500;
    animation: slideIn 0.3s ease-out;
  `
  notification.textContent = "✓ Captured by ElevateCopy"

  // Add animation
  const style = document.createElement("style")
  style.textContent = `
    @keyframes slideIn {
      from {
        transform: translateX(100%);
        opacity: 0;
      }
      to {
        transform: translateX(0);
        opacity: 1;
      }
    }
  `
  document.head.appendChild(style)

  document.body.appendChild(notification)

  // Remove after 2 seconds
  setTimeout(() => {
    notification.style.animation = "slideIn 0.3s ease-out reverse"
    setTimeout(() => notification.remove(), 300)
  }, 2000)
}

// --- Floating selection widget ---
let selectionWidget = null
let currentSelectedText = ''

function createSelectionWidget() {
  if (selectionWidget) return selectionWidget
  const el = document.createElement('div')
  el.id = 'elevatecopy-selection-widget'
  el.style.cssText = [
    'position: absolute',
    'z-index: 2147483647',
    'background: white',
    'border: 1px solid rgba(0,0,0,0.12)',
    'box-shadow: 0 6px 20px rgba(0,0,0,0.12)',
    'border-radius: 8px',
    'padding: 6px',
    'display: flex',
    'gap:6px',
    'align-items: center',
    'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    'font-size: 13px',
    'color: #111',
    'min-width: 120px'
  ].join(';')

  function btn(label) {
    const b = document.createElement('button')
    b.textContent = label
    b.style.cssText = 'background:transparent;border:none;padding:6px 8px;border-radius:6px;cursor:pointer;color:#222'
    b.addEventListener('mouseover', () => b.style.background = 'rgba(0,0,0,0.04)')
    b.addEventListener('mouseout', () => b.style.background = 'transparent')
    return b
  }

  const openBtn = btn('Open')
  const copyBtn = btn('Copy')
  const sumBtn = btn('Summarize')
  const solveBtn = btn('Solve')
  const mapBtn = btn('Map')

  el.appendChild(openBtn)
  el.appendChild(copyBtn)
  el.appendChild(sumBtn)
  el.appendChild(solveBtn)
  el.appendChild(mapBtn)

  // info area (left side) to show context-aware results
  const info = document.createElement('div')
  info.id = 'elevatecopy-selection-info'
  info.style.cssText = 'font-size:13px;color:#444;margin-right:8px;max-width:220px;'
  el.insertBefore(info, el.firstChild)

  // Button handlers will be wired when shown (they need currentSelectedText)
  document.body.appendChild(el)
  selectionWidget = el
  return el
}

function hideSelectionWidget() {
  if (!selectionWidget) return
  selectionWidget.style.display = 'none'
}

function showSelectionWidgetAt(rect, text) {
  const widget = createSelectionWidget()
  currentSelectedText = text
  // wire handlers (re-bind to capture currentSelectedText)
  const [openBtn, copyBtn, sumBtn, solveBtn, mapBtn] = Array.from(widget.querySelectorAll('button'))
  const info = widget.querySelector('#elevatecopy-selection-info')

  // populate context-aware info
  (async () => {
    try {
      // math
      if (isMathExpression(text)) {
        const v = evaluateMathExpression(text)
        info.textContent = 'Answer: ' + (Number.isFinite(v) ? v : String(v))
      } else if (/https?:\/\/\S+/i.test(text)) {
        try {
          const u = new URL(text)
          info.textContent = u.host
        } catch (err) {
          info.textContent = ''
        }
      } else if (addressPattern.test(text)) {
        info.textContent = 'Calculating distance...'
        const geocode = await geocodeAddress(text)
        if (!geocode) {
          info.textContent = 'Unable to geocode'
        } else {
          // respect settings
          if (SETTINGS.allowLocationForDistance === false) {
            info.textContent = 'Distance unavailable (location disabled)'
          } else if (SETTINGS.useApproxLocationOnly) {
            const approx = await getApproximateLocation()
            if (!approx) info.textContent = 'Approx location unavailable'
            else {
              const miles = haversine(approx.lat, approx.lon, geocode.lat, geocode.lon)
              const mins = estimateDriveTime(miles)
              info.textContent = `~${Math.round(miles)} miles — ${Math.round(mins)} min`
            }
          } else {
            const userPos = await getUserLocation()
            if (!userPos) {
              info.textContent = 'Location required to show distance'
            } else {
              const miles = haversine(userPos.lat, userPos.lon, geocode.lat, geocode.lon)
              const mins = estimateDriveTime(miles)
              info.textContent = `${miles.toFixed(1)} miles — ${Math.round(mins)} min`
            }
          }
        }
      } else {
        info.textContent = ''
      }
    } catch (err) {
      info.textContent = ''
    }
  })()

  openBtn.onclick = (e) => {
    e.stopPropagation()
    const urlMatch = text.match(/https?:\/\/\S+/i)
    if (urlMatch) window.open(urlMatch[0], '_blank')
    else window.open('https://www.google.com/search?q=' + encodeURIComponent(text), '_blank')
    hideSelectionWidget()
  }
  copyBtn.onclick = (e) => {
    e.stopPropagation()
    navigator.clipboard.writeText(text).then(() => {
      if (SHOW_COPY_TOAST) showCopyNotification()
      hideSelectionWidget()
    })
  }
  sumBtn.onclick = (e) => {
    e.stopPropagation()
    // placeholder: show simple inline toast
    showInlineToast('Summary would appear here')
    hideSelectionWidget()
  }
  solveBtn.onclick = (e) => {
    e.stopPropagation()
    if (!isMathExpression(text)) {
      showInlineToast('Not a math expression')
      return
    }
    try {
      const val = evaluateMathExpression(text)
      showInlineToast('Answer: ' + String(val))
      navigator.clipboard.writeText(String(val))
    } catch (err) {
      showInlineToast('Unable to evaluate')
    }
    hideSelectionWidget()
  }
  mapBtn.onclick = (e) => {
    e.stopPropagation()
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`
    window.open(mapsUrl, '_blank')
    hideSelectionWidget()
  }

  // position near selection (bottom-right)
  const padding = 8
  const left = rect.right + window.scrollX - widget.offsetWidth
  const top = rect.bottom + window.scrollY + padding
  widget.style.left = Math.max(8, left) + 'px'
  widget.style.top = top + 'px'
  widget.style.display = 'flex'
}

function showInlineToast(msg) {
  const t = document.createElement('div')
  t.textContent = msg
  t.style.cssText = 'position:fixed;bottom:24px;right:24px;background:rgba(0,0,0,0.85);color:white;padding:10px 14px;border-radius:8px;z-index:2147483647;font-size:13px'
  document.body.appendChild(t)
  setTimeout(() => t.remove(), 2000)
}

// Lightweight math detection & evaluator for in-page Solve (reuse similar logic to popup)
function isMathExpression(text) {
  if (!text) return false
  const s = text.trim()
  if (!/[+\-*/%^()]/.test(s)) return false
  // simple safety: only allow digits, operators, parentheses, dots and letters
  return /^[0-9A-Za-z_+\-*/%^().,\s]+$/.test(s)
}

// Address detection pattern (simple)
const addressPattern = /\d+\s+[A-Za-z\s]+(street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|way|court|ct)/i

// Geocode via Nominatim with a tiny cache in sessionStorage to avoid repeated calls
async function geocodeAddress(address) {
  try {
    const key = 'ec_geocode_' + address
    const cached = sessionStorage.getItem(key)
    if (cached) return JSON.parse(cached)
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`
    const res = await fetch(url)
    if (!res.ok) return null
    const data = await res.json()
    if (!Array.isArray(data) || data.length === 0) return null
    const first = data[0]
    const result = { lat: parseFloat(first.lat), lon: parseFloat(first.lon), display_name: first.display_name }
    try { sessionStorage.setItem(key, JSON.stringify(result)) } catch (e) {}
    return result
  } catch (err) {
    return null
  }
}

function getUserLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => resolve(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60 * 1000 }
    )
  })
}

async function getApproximateLocation() {
  try {
    const res = await fetch('https://ipapi.co/json/')
    if (!res.ok) return null
    const data = await res.json()
    if (!data || !data.latitude || !data.longitude) return null
    return { lat: parseFloat(data.latitude), lon: parseFloat(data.longitude) }
  } catch (err) {
    return null
  }
}

function haversine(lat1, lon1, lat2, lon2) {
  function toRad(x) { return (x * Math.PI) / 180 }
  const R = 3958.8 // miles
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

function estimateDriveTime(miles) {
  const avgSpeedMph = 30
  return (miles / avgSpeedMph) * 60
}

function evaluateMathExpression(expr) {
  // Very small eval: allow digits, operators, parentheses. We'll use Function but sanitize input strictly.
  // Build a whitelist: only digits, operators, parentheses, decimals, spaces, and math function names
  const safe = expr.replace(/[^0-9A-Za-z_+\-*/%^().,\s]/g, '')
  // Replace ^ with ** for exponent if present
  const transformed = safe.replace(/\^/g, '**')
  // Disallow identifiers except a small set (Math functions)
  // We'll attach Math.* functions to the environment by mapping names to Math.foo
  const allowedNames = ['sqrt','sin','cos','tan','abs','log','ln','pow','exp','floor','ceil']
  // Replace ln with Math.log, log -> Math.log10 if available else Math.log
  let code = transformed
  code = code.replace(/\bln\b/g, 'Math.log')
  code = code.replace(/\blog\b/g, 'Math.log10 ? Math.log10 : Math.log')
  code = code.replace(/\bsqrt\b/g, 'Math.sqrt')
  code = code.replace(/\bpow\b/g, 'Math.pow')
  code = code.replace(/\babs\b/g, 'Math.abs')
  code = code.replace(/\bsin\b/g, 'Math.sin')
  code = code.replace(/\bcos\b/g, 'Math.cos')
  code = code.replace(/\btan\b/g, 'Math.tan')
  code = code.replace(/\bexp\b/g, 'Math.exp')
  code = code.replace(/\bfloor\b/g, 'Math.floor')
  code = code.replace(/\bceil\b/g, 'Math.ceil')
  // final safety check: only allow characters 0-9, operators, parentheses, ., Math, commas, spaces
  if (!/^[0-9+\-*/%\s().,Mathpowabsinctegrlfaol]+$/.test(code)) {
    // fallback: try numeric-only eval via Function but risky; instead throw
    throw new Error('Unsafe expression')
  }
  // Evaluate using Function in a safe sandbox-like manner
  // eslint-disable-next-line no-new-func
  const fn = new Function('return (' + code + ')')
  return fn()
}

// Show widget on mouseup or keyup selection
let selectionTimeout = null
function handleSelectionEvent() {
  clearTimeout(selectionTimeout)
  selectionTimeout = setTimeout(() => {
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed) { hideSelectionWidget(); return }
    const text = selection.toString().trim()
    if (!text) { hideSelectionWidget(); return }
    // avoid inputs and editable elements
    const anchorNode = selection.anchorNode
    if (!anchorNode) { hideSelectionWidget(); return }
    const el = anchorNode.nodeType === 3 ? anchorNode.parentElement : anchorNode
    if (!el) { hideSelectionWidget(); return }
    if (el.closest('input, textarea, [contenteditable=true]')) { hideSelectionWidget(); return }
    try {
      const range = selection.getRangeAt(0)
      const rect = range.getBoundingClientRect()
      if (!rect || (rect.width === 0 && rect.height === 0)) { hideSelectionWidget(); return }
      showSelectionWidgetAt(rect, text)
    } catch (err) {
      hideSelectionWidget()
    }
  }, 150)
}

document.addEventListener('mouseup', handleSelectionEvent)
document.addEventListener('keyup', handleSelectionEvent)
document.addEventListener('scroll', hideSelectionWidget)
document.addEventListener('mousedown', (e) => {
  // hide when clicking outside the widget
  const w = document.getElementById('elevatecopy-selection-widget')
  if (w && !w.contains(e.target)) hideSelectionWidget()
})
