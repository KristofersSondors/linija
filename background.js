async function toggleLinija(tab) {
  if (!tab || !tab.id || !tab.url || /^(chrome|edge|about|chrome-extension):/i.test(tab.url)) {
    return;
  }

  try {
    // Try toggling if already injected
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        if (window.__linijaToggle) {
          window.__linijaToggle();
          return true;
        }
        return false;
      },
    });

    if (!result) {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js'],
      });
    }
  } catch (err) {
    console.warn('Līnija could not attach to this tab:', err);
  }
}

chrome.action.onClicked.addListener(toggleLinija);
