// Background service worker for managing scraping and connection queue

let isRunning = false;
let isScraping = false;
let currentIndex = 0;
let contacts = [];
let messageTemplate = '';
let minDelay = 45;
let maxDelay = 90;
let dailyLimit = 40;
let dailyCount = 0;

// Check if we need to reset daily count
chrome.storage.local.get(['lastRunDate', 'dailyCount'], (data) => {
  const today = new Date().toDateString();
  if (data.lastRunDate !== today) {
    dailyCount = 0;
    chrome.storage.local.set({ dailyCount: 0, lastRunDate: today });
  } else {
    dailyCount = data.dailyCount || 0;
  }
});

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // ============ SCRAPING ============
  if (message.action === 'startScraping') {
    startScraping(message.url, message.limit);
  }

  // ============ CONNECTING ============
  if (message.action === 'startConnecting') {
    contacts = message.contacts;
    messageTemplate = message.messageTemplate;
    minDelay = message.minDelay;
    maxDelay = message.maxDelay;
    dailyLimit = message.dailyLimit;

    chrome.storage.local.get(['currentIndex'], (data) => {
      currentIndex = data.currentIndex || 0;
      isRunning = true;
      processNext();
    });
  }

  if (message.action === 'stopConnecting') {
    isRunning = false;
  }

  if (message.action === 'connectionResult') {
    handleConnectionResult(message.success, message.error);
  }

  // ============ SCRAPE RESULTS ============
  if (message.action === 'scrapePageResult') {
    handleScrapePageResult(message.contacts, message.hasMore, message.page);
  }
});

// ============ SCRAPING LOGIC ============

let scrapeContacts = [];
let scrapeLimit = 100;
let currentPage = 1;
let scrapeTabId = null;

async function startScraping(url, limit) {
  isScraping = true;
  scrapeContacts = [];
  scrapeLimit = limit;
  currentPage = 1;

  // Open the search URL in a new tab
  try {
    const tab = await chrome.tabs.create({ url: url, active: true });
    scrapeTabId = tab.id;

    // Wait for page to load
    chrome.tabs.onUpdated.addListener(function listener(tabId, info) {
      if (tabId === tab.id && info.status === 'complete') {
        chrome.tabs.onUpdated.removeListener(listener);

        // Give the page time to render
        setTimeout(() => {
          chrome.tabs.sendMessage(tab.id, {
            action: 'scrapePage',
            page: currentPage
          });
        }, 2000);
      }
    });
  } catch (error) {
    chrome.runtime.sendMessage({
      action: 'scrapeError',
      error: error.message
    });
  }
}

function handleScrapePageResult(contacts, hasMore, page) {
  scrapeContacts = scrapeContacts.concat(contacts);

  // Notify popup of progress
  chrome.runtime.sendMessage({
    action: 'scrapeProgress',
    count: scrapeContacts.length,
    page: page
  });

  // Check if we should continue
  if (hasMore && scrapeContacts.length < scrapeLimit && isScraping) {
    currentPage++;

    // Scroll to load more or click next page
    setTimeout(() => {
      chrome.tabs.sendMessage(scrapeTabId, {
        action: 'scrapeNextPage',
        page: currentPage
      });
    }, 2000 + Math.random() * 2000); // Random delay 2-4 seconds

  } else {
    // Done scraping
    isScraping = false;

    // Close the tab
    if (scrapeTabId) {
      chrome.tabs.remove(scrapeTabId);
      scrapeTabId = null;
    }

    // Send results back to popup
    chrome.runtime.sendMessage({
      action: 'scrapeComplete',
      contacts: scrapeContacts.slice(0, scrapeLimit)
    });
  }
}

// ============ CONNECTING LOGIC ============

async function processNext() {
  if (!isRunning) return;

  if (dailyCount >= dailyLimit) {
    chrome.runtime.sendMessage({ action: 'dailyLimitReached', limit: dailyLimit });
    isRunning = false;
    return;
  }

  if (currentIndex >= contacts.length) {
    chrome.runtime.sendMessage({ action: 'completed' });
    isRunning = false;
    return;
  }

  const contact = contacts[currentIndex];
  const personalizedMessage = messageTemplate.replace(/{firstName}/g, contact.firstName);

  // Open the LinkedIn profile in a new tab
  try {
    const tab = await chrome.tabs.create({ url: contact.url, active: true });

    // Wait for page to load, then execute connection script
    chrome.tabs.onUpdated.addListener(function listener(tabId, info) {
      if (tabId === tab.id && info.status === 'complete') {
        chrome.tabs.onUpdated.removeListener(listener);

        // Give the page a moment to fully render
        setTimeout(() => {
          chrome.tabs.sendMessage(tab.id, {
            action: 'connect',
            message: personalizedMessage,
            name: contact.name
          });
        }, 2000);
      }
    });
  } catch (error) {
    chrome.runtime.sendMessage({
      action: 'progress',
      current: currentIndex + 1,
      total: contacts.length,
      log: `Failed to open ${contact.name}: ${error.message}`,
      success: false
    });
    currentIndex++;
    chrome.storage.local.set({ currentIndex });
    scheduleNext();
  }
}

function handleConnectionResult(success, error) {
  const contact = contacts[currentIndex];

  chrome.runtime.sendMessage({
    action: 'progress',
    current: currentIndex + 1,
    total: contacts.length,
    log: success ? `Connected with ${contact.name}` : `Failed: ${contact.name} - ${error}`,
    success
  });

  if (success) {
    dailyCount++;
    chrome.storage.local.set({ dailyCount });
  }

  currentIndex++;
  chrome.storage.local.set({ currentIndex });

  // Close the tab after a short delay
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].url.includes('linkedin.com')) {
      setTimeout(() => {
        chrome.tabs.remove(tabs[0].id);
      }, 1000);
    }
  });

  scheduleNext();
}

function scheduleNext() {
  if (!isRunning) return;

  // Random delay between min and max
  const delay = Math.floor(Math.random() * (maxDelay - minDelay + 1) + minDelay) * 1000;

  setTimeout(() => {
    processNext();
  }, delay);
}
