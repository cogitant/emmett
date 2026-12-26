// Off until you switch it on in the popup, so installing it never closes anything.
const DEFAULTS = { on: false, minutes: 5, action: 'close' };

// Keeps the tab you are on, pinned tabs, tabs playing sound, and tabs being shared or grouped.
function unusedTabs(tabs, minutes, now) {
  return tabs.filter((tab) => !tab.active && !tab.pinned && !tab.audible && !(tab.groupId > -1)
    && tab.lastAccessed && now - tab.lastAccessed >= minutes * 60000);
}

async function tidy() {
  const { on, minutes, action } = await chrome.storage.local.get(DEFAULTS);
  if (!on) return;
  for (const tab of unusedTabs(await chrome.tabs.query({}), minutes, Date.now())) {
    if (action === 'sleep') { if (!tab.discarded) await chrome.tabs.discard(tab.id).catch(() => {}); }
    else await chrome.tabs.remove(tab.id).catch(() => {});
  }
}

if (globalThis.chrome?.alarms) {
  chrome.alarms.create('tidy', { periodInMinutes: 1 });
  chrome.alarms.onAlarm.addListener(tidy);
} else {
  module.exports = { unusedTabs };
}
