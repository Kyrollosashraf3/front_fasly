/**
 * Local draft backup for weekly sheets (attendance, servant checks).
 *
 * Every unsaved change is mirrored to localStorage so a refresh, a closed tab
 * or a failed server save never loses the servant's ticks. The sheet restores
 * the draft when it is reopened, and the auto-save then writes it to the API.
 */
const PREFIX = 'fasly:draft:'

export function readDraft(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

/** Pass `null` to remove the draft. */
export function writeDraft(key, value) {
  try {
    if (value == null) localStorage.removeItem(PREFIX + key)
    else localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    /* storage blocked or full — auto-save still protects the sheet */
  }
}
