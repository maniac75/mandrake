// Finds an addon's new address in the public stremio-addons.net directory when the one we ship stops working.
// Only asked after a failure: the address in the code always goes first.
import { ADDON_DIRECTORY, ADDON_DIRECTORY_API } from './config.js';
import { fetchJson } from './accounts.js';

// Same path on the address the directory lists, or null when there is nothing new or it can't be trusted.
async function movedAddonUrl(key, url) {
  const entry = Object.hasOwn(ADDON_DIRECTORY, key) ? ADDON_DIRECTORY[key] : null;
  if (!entry) return null;
  try {
    const listed = await fetchJson(ADDON_DIRECTORY_API + entry.uuid, {}, 8000);
    if (listed?.uuid !== entry.uuid || listed.manifest?.id !== entry.id) return null;
    const found = new URL(listed.manifestUrl), current = new URL(url);
    if (found.protocol !== 'https:' || found.port || found.username || found.password ||
      found.search || found.hash || found.pathname !== '/manifest.json') return null;
    if (found.hostname === current.hostname) return null;
    // These URLs carry the user's Debrid key: it never goes to a domain the author didn't already have.
    if (entry.domain && !found.hostname.endsWith('.' + entry.domain)) return null;
    return found.origin + current.pathname;
  } catch { return null; }
}

// Whether what answers at the new address is the addon we were looking for.
function isDirectoryAddon(key, manifest) {
  return Object.hasOwn(ADDON_DIRECTORY, key) && manifest?.id === ADDON_DIRECTORY[key].id;
}

export { isDirectoryAddon, movedAddonUrl };
