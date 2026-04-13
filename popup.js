// State
let scrapedContacts = [];
let csvContacts = [];
let isRunning = false;
let isScraping = false;

// DOM elements - Tabs
const tabs = document.querySelectorAll('.tab');
const tabContents = document.querySelectorAll('.tab-content');

// DOM elements - Search Scraper
const searchUrl = document.getElementById('searchUrl');
const scrapeBtn = document.getElementById('scrapeBtn');
const scrapeLimit = document.getElementById('scrapeLimit');
const scrapeStatus = document.getElementById('scrapeStatus');
const scrapeStatusText = document.getElementById('scrapeStatusText');
const scrapedContactsList = document.getElementById('scrapedContacts');
const scrapedCount = document.getElementById('scrapedCount');
const clearScrapedBtn = document.getElementById('clearScrapedBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');

// DOM elements - CSV
const csvFile = document.getElementById('csvFile');
const csvContactsList = document.getElementById('csvContacts');
const csvCount = document.getElementById('csvCount');
const clearCsvBtn = document.getElementById('clearCsvBtn');

// DOM elements - Connect
const totalContacts = document.getElementById('totalContacts');
const messageTemplate = document.getElementById('messageTemplate');
const charCount = document.getElementById('charCount');
const minDelay = document.getElementById('minDelay');
const maxDelay = document.getElementById('maxDelay');
const dailyLimit = document.getElementById('dailyLimit');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const status = document.getElementById('status');
const statusText = document.getElementById('statusText');
const progress = document.getElementById('progress');
const log = document.getElementById('log');

// Tab switching
tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    tabContents.forEach(c => c.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
  });
});

// Load saved state
chrome.storage.local.get([
  'scrapedContacts', 'csvContacts', 'messageTemplate',
  'minDelay', 'maxDelay', 'dailyLimit', 'currentIndex', 'isRunning', 'logs'
], (data) => {
  if (data.scrapedContacts) {
    scrapedContacts = data.scrapedContacts;
    renderScrapedContacts();
  }
  if (data.csvContacts) {
    csvContacts = data.csvContacts;
    renderCsvContacts();
  }
  if (data.messageTemplate) messageTemplate.value = data.messageTemplate;
  if (data.minDelay) minDelay.value = data.minDelay;
  if (data.maxDelay) maxDelay.value = data.maxDelay;
  if (data.dailyLimit) dailyLimit.value = data.dailyLimit;
  if (data.logs) {
    data.logs.forEach(l => addLogEntry(l.message, l.type, false));
  }
  if (data.isRunning) {
    isRunning = true;
    updateUIRunning();
  }
  updateCharCount();
  updateTotalContacts();
});

// ============ SEARCH SCRAPER ============

scrapeBtn.addEventListener('click', async () => {
  const url = searchUrl.value.trim();

  if (!url.includes('linkedin.com/search/results/people')) {
    alert('Please enter a valid LinkedIn People search URL');
    return;
  }

  isScraping = true;
  scrapeBtn.disabled = true;
  scrapeStatus.style.display = 'block';
  scrapeStatusText.textContent = 'Starting scrape...';

  // Send message to background script to start scraping
  chrome.runtime.sendMessage({
    action: 'startScraping',
    url: url,
    limit: parseInt(scrapeLimit.value)
  });
});

clearScrapedBtn.addEventListener('click', () => {
  scrapedContacts = [];
  chrome.storage.local.set({ scrapedContacts: [] });
  renderScrapedContacts();
  updateTotalContacts();
});

exportCsvBtn.addEventListener('click', () => {
  const allContacts = [...scrapedContacts, ...csvContacts];
  if (allContacts.length === 0) return;

  let csv = 'Name,LinkedIn URL\n';
  allContacts.forEach(c => {
    csv += `"${c.name}","${c.url}"\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `linkedin_contacts_${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

function renderScrapedContacts() {
  if (scrapedContacts.length === 0) {
    scrapedContactsList.innerHTML = '<div class="contact-item" style="color: #999;">No contacts scraped yet</div>';
    clearScrapedBtn.disabled = true;
    exportCsvBtn.disabled = true;
  } else {
    scrapedContactsList.innerHTML = scrapedContacts.map((c, i) => `
      <div class="contact-item">
        <span class="name">${c.name}</span>
        <span class="remove" data-index="${i}" data-type="scraped">×</span>
      </div>
    `).join('');
    clearScrapedBtn.disabled = false;
    exportCsvBtn.disabled = false;

    // Add remove handlers
    scrapedContactsList.querySelectorAll('.remove').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.dataset.index);
        scrapedContacts.splice(index, 1);
        chrome.storage.local.set({ scrapedContacts });
        renderScrapedContacts();
        updateTotalContacts();
      });
    });
  }
  scrapedCount.textContent = scrapedContacts.length;
}

// ============ CSV UPLOAD ============

csvFile.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    const text = event.target.result;
    csvContacts = parseCSV(text);
    chrome.storage.local.set({ csvContacts });
    renderCsvContacts();
    updateTotalContacts();
  };
  reader.readAsText(file);
});

clearCsvBtn.addEventListener('click', () => {
  csvContacts = [];
  chrome.storage.local.set({ csvContacts: [] });
  csvFile.value = '';
  renderCsvContacts();
  updateTotalContacts();
});

function parseCSV(text) {
  const lines = text.split('\n').filter(line => line.trim());
  const parsed = [];

  for (const line of lines) {
    const parts = line.includes('\t') ? line.split('\t') : line.split(',');

    if (parts.length >= 2) {
      const name = parts[0].trim().replace(/^["']|["']$/g, '');
      const url = parts[1].trim().replace(/^["']|["']$/g, '');

      if (url.includes('linkedin.com/in/')) {
        const firstName = name.split(' ')[0];
        parsed.push({ name, firstName, url });
      }
    }
  }

  return parsed;
}

function renderCsvContacts() {
  if (csvContacts.length === 0) {
    csvContactsList.innerHTML = '<div class="contact-item" style="color: #999;">No contacts loaded</div>';
    clearCsvBtn.disabled = true;
  } else {
    csvContactsList.innerHTML = csvContacts.map((c, i) => `
      <div class="contact-item">
        <span class="name">${c.name}</span>
        <span class="remove" data-index="${i}" data-type="csv">×</span>
      </div>
    `).join('');
    clearCsvBtn.disabled = false;

    csvContactsList.querySelectorAll('.remove').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.dataset.index);
        csvContacts.splice(index, 1);
        chrome.storage.local.set({ csvContacts });
        renderCsvContacts();
        updateTotalContacts();
      });
    });
  }
  csvCount.textContent = csvContacts.length;
}

// ============ CONNECT ============

function updateTotalContacts() {
  const total = scrapedContacts.length + csvContacts.length;
  totalContacts.textContent = total;
  startBtn.disabled = total === 0;
}

messageTemplate.addEventListener('input', () => {
  updateCharCount();
  chrome.storage.local.set({ messageTemplate: messageTemplate.value });
});

function updateCharCount() {
  const count = messageTemplate.value.length;
  charCount.textContent = `${count}/300`;
  charCount.style.color = count > 300 ? '#cc0000' : '#666';
}

minDelay.addEventListener('change', () => {
  chrome.storage.local.set({ minDelay: minDelay.value });
});
maxDelay.addEventListener('change', () => {
  chrome.storage.local.set({ maxDelay: maxDelay.value });
});
dailyLimit.addEventListener('change', () => {
  chrome.storage.local.set({ dailyLimit: dailyLimit.value });
});

startBtn.addEventListener('click', async () => {
  const allContacts = [...scrapedContacts, ...csvContacts];

  if (allContacts.length === 0) {
    addLogEntry('No contacts loaded', 'error');
    return;
  }

  if (messageTemplate.value.length === 0) {
    addLogEntry('Please enter a message template', 'error');
    return;
  }

  if (messageTemplate.value.length > 300) {
    addLogEntry('Message exceeds 300 characters', 'error');
    return;
  }

  isRunning = true;
  chrome.storage.local.set({ isRunning: true, contacts: allContacts });
  updateUIRunning();

  chrome.runtime.sendMessage({
    action: 'startConnecting',
    contacts: allContacts,
    messageTemplate: messageTemplate.value,
    minDelay: parseInt(minDelay.value),
    maxDelay: parseInt(maxDelay.value),
    dailyLimit: parseInt(dailyLimit.value)
  });
});

stopBtn.addEventListener('click', () => {
  isRunning = false;
  chrome.storage.local.set({ isRunning: false });
  chrome.runtime.sendMessage({ action: 'stopConnecting' });
  updateUIStopped();
  addLogEntry('Stopped by user', 'error');
});

function updateUIRunning() {
  startBtn.disabled = true;
  stopBtn.disabled = false;
  status.className = 'running';
  statusText.textContent = 'Connecting...';
}

function updateUIStopped() {
  startBtn.disabled = false;
  stopBtn.disabled = true;
  status.className = '';
  statusText.textContent = 'Stopped.';
}

function updateProgress(current, total) {
  progress.textContent = `Progress: ${current}/${total}`;
}

function addLogEntry(message, type = 'info', save = true) {
  const entry = document.createElement('div');
  entry.className = `log-entry ${type}`;
  entry.textContent = `${new Date().toLocaleTimeString()} - ${message}`;
  log.insertBefore(entry, log.firstChild);

  if (save) {
    chrome.storage.local.get(['logs'], (data) => {
      const logs = data.logs || [];
      logs.unshift({ message, type, time: Date.now() });
      chrome.storage.local.set({ logs: logs.slice(0, 50) });
    });
  }
}

// ============ MESSAGE LISTENERS ============

chrome.runtime.onMessage.addListener((message) => {
  // Scraping updates
  if (message.action === 'scrapeProgress') {
    scrapeStatusText.textContent = `Scraped ${message.count} profiles (page ${message.page})...`;
  }

  if (message.action === 'scrapeComplete') {
    isScraping = false;
    scrapeBtn.disabled = false;
    scrapeStatus.style.display = 'none';
    scrapedContacts = message.contacts;
    chrome.storage.local.set({ scrapedContacts });
    renderScrapedContacts();
    updateTotalContacts();
  }

  if (message.action === 'scrapeError') {
    isScraping = false;
    scrapeBtn.disabled = false;
    scrapeStatus.style.display = 'none';
    alert('Scrape error: ' + message.error);
  }

  // Connection updates
  if (message.action === 'progress') {
    updateProgress(message.current, message.total);
    addLogEntry(message.log, message.success ? 'success' : 'error');
  }

  if (message.action === 'completed') {
    isRunning = false;
    updateUIStopped();
    status.className = 'success';
    statusText.textContent = 'All connections completed!';
    addLogEntry('All connections completed!', 'success');
  }

  if (message.action === 'error') {
    addLogEntry(message.error, 'error');
  }

  if (message.action === 'dailyLimitReached') {
    isRunning = false;
    updateUIStopped();
    statusText.textContent = `Daily limit reached. Resume tomorrow.`;
    addLogEntry(`Daily limit of ${message.limit} reached. Resume tomorrow.`, 'success');
  }
});
