Persistent widget state must use host-injected window.storage.get(key) and
window.storage.set(key, value). Values are strings. Load state before rendering,
handle rejected reads as missing state, and write only meaningful transitions.
Use window.sendPrompt only after an explicit user interaction.
