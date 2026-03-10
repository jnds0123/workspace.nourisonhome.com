# Browser Cache & Data Clearing Guide

When experiencing connection errors like `ERR_CONNECTION_RESET`, `ERR_CACHE_MISS`, or stale page content, clearing the browser cache and cookies often resolves the issue.

---

## Google Chrome (Desktop)

### Method 1: Keyboard Shortcut
1. Press **Ctrl + Shift + Delete** (Windows/Linux) or **Cmd + Shift + Delete** (Mac)
2. Select the **Advanced** tab
3. Set **Time range** to **Last 24 hours** (or **All time** if needed)
4. Check the following:
   - Cookies and other site data
   - Cached images and files
5. Click **Delete data**

### Method 2: Settings Menu
1. Click the three-dot menu (top-right) > **Settings**
2. Go to **Privacy and security** > **Delete browsing data**
3. Follow steps 2-5 from Method 1

### Method 3: Clear Data for a Single Site
1. Navigate to the site showing the error
2. Press **F12** to open DevTools
3. Go to the **Application** tab
4. In the left sidebar, click **Storage**
5. Click **Clear site data** (check all boxes)
6. Close DevTools and reload the page

### Method 4: Unregister Service Workers
1. Open a new tab and go to `chrome://serviceworker-internals`
2. Find the entry for the affected site
3. Click **Unregister**
4. Close all tabs for that site, then reopen it

### Method 5: Hard Reload (bypasses cache)
1. Press **F12** to open DevTools
2. Right-click the **Reload** button in the toolbar
3. Select **Empty Cache and Hard Reload**

---

## Google Chrome (Android)

1. Open Chrome and tap the three-dot menu (top-right)
2. Tap **Settings** > **Privacy and security** > **Delete browsing data**
3. Select **Advanced** tab
4. Set time range to **Last 24 hours**
5. Check **Cookies and site data** and **Cached images and files**
6. Tap **Delete data**

---

## Microsoft Edge (Desktop)

### Method 1: Keyboard Shortcut
1. Press **Ctrl + Shift + Delete** (Windows/Linux) or **Cmd + Shift + Delete** (Mac)
2. Set **Time range** to **Last hour** or **Last 24 hours**
3. Check the following:
   - Cookies and other site data
   - Cached images and files
4. Click **Clear now**

### Method 2: Settings Menu
1. Click the three-dot menu (top-right) > **Settings**
2. Go to **Privacy, search, and services**
3. Under **Clear browsing data**, click **Choose what to clear**
4. Follow steps 2-4 from Method 1

### Method 3: Clear Data for a Single Site
1. Navigate to the affected site
2. Click the lock/info icon in the address bar
3. Click **Cookies and site permissions**
4. Click **Manage and delete cookies and site data**
5. Delete all entries for the site
6. Reload the page

### Method 4: Hard Reload
1. Press **F12** to open DevTools
2. Right-click the **Reload** button
3. Select **Empty cache and hard refresh**

---

## Microsoft Edge (Mobile)

1. Open Edge and tap the three-dot menu (bottom center)
2. Tap **Settings** > **Privacy and security** > **Clear browsing data**
3. Check **Cookies and site data** and **Cached images and files**
4. Set time range to **Last 24 hours**
5. Tap **Clear data**

---

## Safari (Mac)

### Method 1: Clear All History and Data
1. In the menu bar, click **Safari** > **Clear History...**
2. Set **Clear** to **the last hour** or **all history**
3. Click **Clear History**

### Method 2: Clear Cache Only
1. Enable the Develop menu: **Safari** > **Settings** > **Advanced** > check **Show features for web developers**
2. In the menu bar, click **Develop** > **Empty Caches**

### Method 3: Clear Data for a Single Site
1. Click **Safari** > **Settings** > **Privacy**
2. Click **Manage Website Data...**
3. Search for the affected site
4. Select it and click **Remove**
5. Click **Done** and reload the site

### Method 4: Hard Reload (bypasses cache)
1. Hold **Shift** and click the **Reload** button in the toolbar
2. Or press **Cmd + Option + R**

---

## Safari (iPhone / iPad)

### Method 1: Clear All Data
1. Open the **Settings** app
2. Scroll down and tap **Apps** > **Safari**
3. Tap **Clear History and Website Data**
4. Select a time range and tap **Clear History**

### Method 2: Clear Data for a Single Site
1. Open the **Settings** app
2. Scroll down and tap **Apps** > **Safari**
3. Tap **Advanced** > **Website Data**
4. Swipe left on the affected site and tap **Delete**

---

## Mozilla Firefox (Desktop)

### Method 1: Keyboard Shortcut
1. Press **Ctrl + Shift + Delete** (Windows/Linux) or **Cmd + Shift + Delete** (Mac)
2. Set **Time range to clear** to **Last Hour** or **Everything**
3. Expand **Details** if needed and check:
   - Cookies
   - Cache
4. Click **Clear Now**

### Method 2: Settings Menu
1. Click the hamburger menu (three lines, top-right) > **Settings**
2. Go to **Privacy & Security**
3. Under **Cookies and Site Data**, click **Clear Data...**
4. Check **Cookies and Site Data** and **Cached Web Content**
5. Click **Clear**

### Method 3: Clear Data for a Single Site
1. Navigate to the affected site
2. Click the lock icon in the address bar
3. Click **Clear cookies and site data**
4. Confirm by clicking **Remove**

### Method 4: Hard Reload
- Press **Ctrl + Shift + R** (Windows/Linux) or **Cmd + Shift + R** (Mac)

---

## Mozilla Firefox (Android)

1. Tap the three-dot menu (top-right or bottom-right)
2. Tap **Settings** > **Delete browsing data**
3. Check **Cookies** and **Cached images and files**
4. Tap **Delete browsing data**

---

## Opera (Desktop)

### Method 1: Keyboard Shortcut
1. Press **Ctrl + Shift + Delete**
2. Set **Time range** to **Last 24 hours**
3. Check **Cookies and other site data** and **Cached images and files**
4. Click **Clear data**

### Method 2: Settings Menu
1. Click the Opera menu (top-left) > **Settings**
2. Scroll to **Privacy and security** > **Clear browsing data**
3. Follow steps 2-4 from Method 1

---

## Brave Browser (Desktop)

### Method 1: Keyboard Shortcut
1. Press **Ctrl + Shift + Delete** (Windows/Linux) or **Cmd + Shift + Delete** (Mac)
2. Select the **Advanced** tab
3. Set **Time range** to **Last 24 hours**
4. Check **Cookies and other site data** and **Cached images and files**
5. Click **Clear data**

### Method 2: Settings Menu
1. Click the hamburger menu (top-right) > **Settings**
2. Go to **Privacy and security** > **Clear browsing data**
3. Follow steps 2-5 from Method 1

---

## Vivaldi (Desktop)

1. Press **Ctrl + Shift + Delete**
2. Set time range to **Last 24 hours**
3. Check **Cookies** and **Cache**
4. Click **Delete**

---

## Samsung Internet (Android)

1. Open Samsung Internet and tap the hamburger menu (bottom-right)
2. Tap **Settings** > **Personal browsing data** > **Delete browsing data**
3. Check **Cookies and site data** and **Cached images and files**
4. Tap **Delete**

---

## Quick Reference Table

| Browser | Shortcut (Desktop) | Mobile Path |
|---|---|---|
| Chrome | Ctrl + Shift + Delete | Menu > Settings > Privacy > Delete browsing data |
| Edge | Ctrl + Shift + Delete | Menu > Settings > Privacy > Clear browsing data |
| Safari | Cmd + Option + R (hard reload) | Settings app > Apps > Safari > Clear History |
| Firefox | Ctrl + Shift + Delete | Menu > Settings > Delete browsing data |
| Opera | Ctrl + Shift + Delete | Menu > Settings > Privacy > Clear browsing data |
| Brave | Ctrl + Shift + Delete | Menu > Settings > Privacy > Clear browsing data |

> **Note:** On Mac, replace **Ctrl** with **Cmd** for all shortcuts.

---

## When to Clear Browser Data

- `ERR_CONNECTION_RESET` — stale service worker or cached redirect
- `ERR_CACHE_MISS` — corrupted cache entry
- Site loads old version after an update — cached HTML/JS/CSS
- Login loops or session errors — expired or corrupted cookies
- SSL certificate errors after renewal — cached old certificate chain

## Tips

- **Try Incognito/Private mode first** to quickly test if cache is the problem
- **Hard reload** (Ctrl + Shift + R) often fixes minor cache issues without clearing all data
- **Only clear for the last 24 hours** to avoid losing saved logins on other sites
- **Service workers** can persist even after clearing cache — unregister them separately if needed
