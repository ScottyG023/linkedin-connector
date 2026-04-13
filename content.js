// Content script that runs on LinkedIn pages
// Handles scraping and connection interactions

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'scrapePage') {
    scrapeCurrentPage(message.page);
  }
  if (message.action === 'scrapeNextPage') {
    goToNextPageAndScrape(message.page);
  }
  if (message.action === 'connect') {
    performConnection(message.message, message.name);
  }
});

// ============ SCRAPING ============

function scrapeCurrentPage(page) {
  const contacts = [];

  // Find all search result cards
  const resultCards = document.querySelectorAll('.reusable-search__result-container');

  resultCards.forEach(card => {
    try {
      // Get the profile link
      const linkElement = card.querySelector('a.app-aware-link[href*="/in/"]');
      if (!linkElement) return;

      const url = linkElement.href.split('?')[0]; // Remove query params

      // Get the name
      const nameElement = card.querySelector('.entity-result__title-text a span[aria-hidden="true"]') ||
                          card.querySelector('.entity-result__title-text a') ||
                          card.querySelector('span[aria-hidden="true"]');

      if (!nameElement) return;

      let name = nameElement.innerText.trim();
      // Clean up the name (remove "View X's profile" etc)
      name = name.split('\n')[0].trim();

      if (name && url && url.includes('/in/')) {
        const firstName = name.split(' ')[0];
        contacts.push({ name, firstName, url });
      }
    } catch (e) {
      console.error('Error parsing result card:', e);
    }
  });

  // Check if there's a next page
  const nextButton = document.querySelector('button[aria-label="Next"]') ||
                     document.querySelector('.artdeco-pagination__button--next');
  const hasMore = nextButton && !nextButton.disabled;

  // Send results back
  chrome.runtime.sendMessage({
    action: 'scrapePageResult',
    contacts: contacts,
    hasMore: hasMore,
    page: page
  });
}

async function goToNextPageAndScrape(page) {
  // Try clicking the next button
  const nextButton = document.querySelector('button[aria-label="Next"]') ||
                     document.querySelector('.artdeco-pagination__button--next');

  if (nextButton && !nextButton.disabled) {
    nextButton.click();

    // Wait for page to load
    await waitFor(3000);

    // Scrape the new page
    scrapeCurrentPage(page);
  } else {
    // No more pages
    chrome.runtime.sendMessage({
      action: 'scrapePageResult',
      contacts: [],
      hasMore: false,
      page: page
    });
  }
}

// ============ CONNECTING ============

async function performConnection(personalizedMessage, contactName) {
  try {
    // Wait for page to be fully loaded
    await waitFor(1000);

    // First, try to find the main Connect button on the profile
    let connectButton = await findConnectButton();

    if (!connectButton) {
      // Try the "More" dropdown if Connect isn't directly visible
      const moreButton = document.querySelector('button[aria-label="More actions"]');
      if (moreButton) {
        moreButton.click();
        await waitFor(500);
        connectButton = await findConnectButtonInDropdown();
      }
    }

    if (!connectButton) {
      // Check if already connected or pending
      if (document.body.innerText.includes('Pending') ||
          document.querySelector('button[aria-label*="Pending"]')) {
        sendResult(false, 'Connection already pending');
        return;
      }
      if (document.querySelector('button[aria-label*="Message"]') &&
          !document.querySelector('button[aria-label*="Connect"]')) {
        sendResult(false, 'Already connected');
        return;
      }
      sendResult(false, 'Connect button not found');
      return;
    }

    // Click the Connect button
    connectButton.click();
    await waitFor(800);

    // Look for "Add a note" button in the modal
    const addNoteButton = await findAddNoteButton();

    if (addNoteButton) {
      addNoteButton.click();
      await waitFor(500);

      // Find the textarea and enter the message
      const textarea = document.querySelector('textarea[name="message"]') ||
                       document.querySelector('textarea#custom-message') ||
                       document.querySelector('.connect-button-send-invite__custom-message textarea') ||
                       document.querySelector('textarea');

      if (textarea) {
        // Clear any existing text
        textarea.value = '';
        textarea.focus();

        // Type the message character by character (more human-like)
        for (const char of personalizedMessage) {
          textarea.value += char;
          textarea.dispatchEvent(new Event('input', { bubbles: true }));
          await waitFor(Math.random() * 20 + 10); // Random typing speed
        }

        await waitFor(300);
      }
    }

    // Find and click the Send button
    const sendButton = await findSendButton();

    if (sendButton) {
      sendButton.click();
      await waitFor(1000);
      sendResult(true);
    } else {
      sendResult(false, 'Send button not found');
    }

  } catch (error) {
    sendResult(false, error.message);
  }
}

async function findConnectButton() {
  // Multiple selectors for the Connect button (LinkedIn changes these)
  const selectors = [
    'button[aria-label*="Connect with"]',
    'button[aria-label="Connect"]',
    'button.pvs-profile-actions__action[aria-label*="Connect"]',
    'button.artdeco-button[aria-label*="Connect"]',
    'div.pvs-profile-actions button:has-text("Connect")',
    'button.pv-s-profile-actions__overflow-toggle + div button',
  ];

  for (const selector of selectors) {
    try {
      const button = document.querySelector(selector);
      if (button && button.innerText.includes('Connect')) {
        return button;
      }
    } catch (e) {
      // Selector might not be valid, continue
    }
  }

  // Fallback: find any button with "Connect" text
  const allButtons = document.querySelectorAll('button');
  for (const button of allButtons) {
    if (button.innerText.trim() === 'Connect' &&
        !button.innerText.includes('Pending') &&
        button.offsetParent !== null) { // Visible
      return button;
    }
  }

  return null;
}

async function findConnectButtonInDropdown() {
  await waitFor(300);

  const dropdownItems = document.querySelectorAll('div[role="menuitem"], li.artdeco-dropdown__item');
  for (const item of dropdownItems) {
    if (item.innerText.includes('Connect')) {
      return item;
    }
  }

  return null;
}

async function findAddNoteButton() {
  await waitFor(300);

  const selectors = [
    'button[aria-label="Add a note"]',
    'button.artdeco-button--secondary',
  ];

  for (const selector of selectors) {
    const buttons = document.querySelectorAll(selector);
    for (const button of buttons) {
      if (button.innerText.includes('Add a note') || button.innerText.includes('Add note')) {
        return button;
      }
    }
  }

  // Fallback
  const allButtons = document.querySelectorAll('button');
  for (const button of allButtons) {
    if (button.innerText.includes('Add a note') || button.innerText.includes('Add note')) {
      return button;
    }
  }

  return null;
}

async function findSendButton() {
  await waitFor(300);

  const selectors = [
    'button[aria-label="Send invitation"]',
    'button[aria-label="Send now"]',
    'button.artdeco-button--primary',
  ];

  for (const selector of selectors) {
    const buttons = document.querySelectorAll(selector);
    for (const button of buttons) {
      if (button.innerText.includes('Send') && button.offsetParent !== null) {
        return button;
      }
    }
  }

  // Fallback
  const allButtons = document.querySelectorAll('button');
  for (const button of allButtons) {
    const text = button.innerText.trim();
    if ((text === 'Send' || text === 'Send invitation' || text === 'Send now') &&
        button.offsetParent !== null) {
      return button;
    }
  }

  return null;
}

function waitFor(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function sendResult(success, error = null) {
  chrome.runtime.sendMessage({
    action: 'connectionResult',
    success,
    error
  });
}
