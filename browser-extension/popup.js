const [on, minutes, action] = ['on', 'minutes', 'action'].map((id) => document.getElementById(id));
chrome.storage.local.get({ on: false, minutes: 5, action: 'close' }).then((saved) => {
  on.checked = saved.on;
  minutes.value = saved.minutes;
  action.value = saved.action;
});
document.body.onchange = () => {
  minutes.value = Math.min(1440, Math.max(1, Math.round(Number(minutes.value)) || 5));
  chrome.storage.local.set({ on: on.checked, minutes: Number(minutes.value), action: action.value });
};
