# Issue Command Center

A simple issue tracker built with plain HTML, CSS and JavaScript, with a glass-style dashboard. There's no server and no build step: open `index.html` and start logging issues.

## Features
- Add, edit, close, reopen and delete issues, with a screenshot (click, drag and drop, or paste)
- Dashboard cards: Total, Active, Critical, Overdue and Closed. Click a card to filter
- Search, filters by module, priority and status, and date range filters
- Sort by oldest, newest or priority
- Board view (Kanban) and Insights (charts by priority, status, module and week)
- 5 colour themes plus dark mode
- Works on desktop, tablet and phone
- Export to Excel (.xlsx) or CSV, and import that file back to restore your issues
- Backup file (.json) that also keeps screenshotS

## Run it
Open `index.html` in a browser. Your data is saved in that browser (localStorage).
<img width="1324" height="675" alt="image" src="https://github.com/user-attachments/assets/18495505-0817-4881-b8c3-5800d45768af" />

## Put it on GitHub Pages
1. Upload `index.html`, `style.css`, `script.js` and this README to a repository.
2. Go to **Settings → Pages**, set Source to **Deploy from a branch**, choose `main` and `/ (root)`, then click Save.
3. The site will be live at `https://<your-username>.github.io/<repo-name>/`.

Note: each browser keeps its own data. Export to Excel now and then. If the browser is cleared, or you switch computers, click Import and pick that Excel file to bring everything back.
