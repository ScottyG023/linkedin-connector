# LinkedIn Connector

A Chrome extension for automated LinkedIn connection requests with personalised messages.

## Features

- **Search Scraper** - Paste a LinkedIn People search URL and automatically extract all profiles
- **CSV Upload** - Import contacts from a CSV file
- **Personalised Messages** - Use `{firstName}` for dynamic personalisation
- **Smart Delays** - Configurable random delays between requests (45-90 seconds default)
- **Daily Limits** - Built-in daily limit protection to avoid LinkedIn restrictions
- **Export** - Export scraped contacts to CSV

## Installation

1. Download or clone this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable "Developer mode" (toggle in top right)
4. Click "Load unpacked"
5. Select the `linkedin-connector` folder
6. The extension icon will appear in your toolbar

## Usage

### Option 1: Search Scraper (Recommended)

1. Go to LinkedIn and run a People search (e.g., "Python Developer Sydney")
2. Copy the search URL from your browser
3. Click the extension icon
4. Paste the URL in the "LinkedIn Search URL" field
5. Set your max profiles to scrape (default: 100)
6. Click "Scrape"
7. Once complete, go to the "Connect" tab

### Option 2: CSV Upload

1. Prepare a CSV file with format: `Name,LinkedIn URL`
2. Click the extension icon
3. Go to "CSV Upload" tab
4. Upload your CSV file

### Sending Connection Requests

1. Go to the "Connect" tab
2. Write your connection message (use `{firstName}` for personalisation)
3. Set your delays (recommended: 45-90 seconds)
4. Set your daily limit (recommended: 25-50)
5. Click "Start Connecting"

## Safety Tips

- **Keep volume low** - Stay under 50 connections per day
- **Use realistic delays** - 45+ seconds minimum between requests
- **Personalise messages** - Generic messages have lower acceptance rates
- **Don't run 24/7** - LinkedIn tracks activity patterns
- **If warned, stop** - Take a break for a few days if LinkedIn shows warnings

## CSV Format

```csv
John Smith,https://www.linkedin.com/in/johnsmith/
Jane Doe,https://www.linkedin.com/in/janedoe/
```

## Troubleshooting

**"Connect button not found"**
- Person may have disabled connection requests
- You may already be connected or have a pending request
- LinkedIn's UI may have changed

**Scraping not working**
- Make sure you're logged into LinkedIn
- Check that the search URL is a People search
- Try refreshing the page

**Extension not loading**
- Check Chrome console for errors
- Reload the extension in `chrome://extensions/`

## Support Development

If you find this useful, consider:
- ⭐ Starring the repo
- 🐛 Reporting bugs
- 💡 Suggesting features

## Disclaimer

This tool is for educational purposes. Automated activity on LinkedIn may violate their Terms of Service. Use responsibly and at your own risk.

## License

MIT
