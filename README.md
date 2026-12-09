# SiteBrief – AI Website Analyzer

Paste any website link and get a clear AI-written conclusion in seconds. SiteBrief also scores the site, extracts key facts, runs a trust check, lets you chat with the page, and compares two websites side by side.

The whole app (front page, styling, browser code and server) lives in a single file: `server.js`.

## Features

- **Summaries:** short, medium (5–6 lines) or detailed conclusions
- **Key facts:** type of site, audience, offerings, pricing and contact info
- **Scorecard:** Clarity, Trust and Usefulness rated out of 10, each with a reason
- **Trust check:** HTTPS, contact details, privacy policy and content checks, plus red flags spotted by the AI
- **Chat with the website:** ask questions and get answers based only on that page
- **Compare two websites:** key differences, who each one suits, and a verdict
- **9 languages:** English, Hindi, Marathi, Bengali, Tamil, Spanish, French, German, Arabic
- **Listen:** reads the conclusion aloud using the browser's built-in voice
- **Tone modes:** Standard, Like I'm 10, For an investor, Pros & cons
- **Share card:** download the conclusion and scores as an image
- **History:** your last 10 analyses, saved in your own browser
- **Dark / light theme** with a responsive, glass-style design

## Tech stack

- Node.js and Express
- Cheerio (reads the website's text)
- Groq API (free AI models)
- HTML, CSS and vanilla JavaScript

## Getting started

### 1. Requirements

- [Node.js](https://nodejs.org) 18 or newer
- A free API key from [console.groq.com/keys](https://console.groq.com/keys)

### 2. Install

```bash
git clone https://github.com/YOUR-USERNAME/sitebrief.git
cd sitebrief
npm install
```

### 3. Add your API key

Create a file named `.env` in the project folder:

```
GROQ_API_KEY=your_key_here
PORT=3000
```

Never share this key or upload `.env` to GitHub. The included `.gitignore` already excludes it.

### 4. Run

```bash
npm start
```

Open http://localhost:3000, paste a website URL and click **Analyze**.

## Open it on your phone (same Wi-Fi)

1. Run `ipconfig` (Windows) or `ifconfig` (Mac/Linux) and note your IPv4 address, for example `192.168.1.6`.
2. Allow Node.js through the firewall when prompted.
3. On your phone, connected to the same Wi-Fi, open `http://192.168.1.6:3000`.

## Deploy for free on Render

1. Push `server.js`, `package.json` and `.gitignore` to a GitHub repository.
2. On [render.com](https://render.com), click **New → Web Service** and connect the repository.
3. Use these settings:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
4. Add an environment variable `GROQ_API_KEY` with your key.
5. Click **Create Web Service**. After a few minutes you get a public link such as `https://sitebrief.onrender.com`.

On the free plan the site sleeps after about 15 minutes without visitors, so the first load afterwards can take up to a minute.

## Project structure

```
sitebrief/
├── server.js       # server + front page (HTML, CSS, JS) in one file
├── package.json
├── .gitignore
└── README.md
```

## Configuration

| Variable       | Required | Description                                                        |
| -------------- | -------- | ------------------------------------------------------------------ |
| `GROQ_API_KEY` | Yes      | Your Groq API key                                                  |
| `PORT`         | No       | Port to run on (default `3000`)                                    |
| `GROQ_MODEL`   | No       | Force a specific Groq model. By default one is picked automatically |

## Good to know

- Some sites block automated visitors or need a login (for example LinkedIn, Facebook, Instagram). SiteBrief can't read these and will report that the website took too long to respond.
- Pages that rely heavily on JavaScript may return little text, so the analysis may be weak.
- The trust check gives automatic hints only. It is not a guarantee that a site is safe or unsafe.
- Scores and summaries are written by an AI from the page text, so treat them as a quick guide, not a verdict.
- For safety, the server blocks private or internal addresses such as `localhost`, and limits each visitor to a few requests per minute.

## License

MIT. Free to use, change and share.
