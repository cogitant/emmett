// The small search window that opens with a keyboard shortcut.
addEventListener('keydown', (event) => { if (event.key === 'Escape') emmett.launchClose(); });
launchItems().then((items) => {
  main.replaceChildren(...searchPanel({ items, limit: 30, open: (item) => emmett.launch(item.target, item.confirm) }));
  main.querySelector('input').focus();
}).catch(console.error);
