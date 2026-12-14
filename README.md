# What should we make?

A meal-prep recipe randomizer that respects everyone's allergies, diets and dislikes, with safe swaps,
a week prep list and a combined grocery list.

## Run it
Any static web server works, for example `python3 -m http.server` in this folder, then open http://localhost:8000.

## Put it on GitHub Pages
1. Create a repository and push the contents of this folder to it (index.html at the top level).
2. In the repository: Settings > Pages > Build and deployment > Deploy from a branch, then pick the branch and `/ (root)`.

## Where the recipes come from
- 148 dishes and 27 drinks written for this app by Claude, plus 3 house favorites from other cooks, each credited: Memorie di Angelina, Cooks.com and Kate.
- Drinks are their own choice under Meal, with an alcohol filter. Someone marked "No alcohol" never gets a cocktail made with water in place of the spirit; the drink is left out instead.
- Recipe data from TheMealDB (https://www.themealdb.com/), fetched through its official API. Each of those dishes
  credits and links back to its TheMealDB page. TheMealDB's agent guide asks publicly released apps and production
  services to use production or Premium access, so get a supporter key before automating refreshes for a public site.
- Recipes a visitor adds are saved in that visitor's own browser only.

## Privacy and safety
- No server, no accounts, no API keys. Settings, the week list and added recipes stay in the visitor's browser
  (localStorage) and never leave it.
- A Content-Security-Policy in index.html allows scripts from this site only and network requests to this site only.
- Allergen tags are on the cautious side and swaps cover common cases, but packaged foods vary by brand.
  This is a planning aid, not medical advice: always read the label.
- Visitors see a notice on their first visit and tick a box acknowledging the app can be wrong before they can use it.
- A settings code or link carries a household's settings to another device. It lives only in the link and the clipboard, and
  everything loaded from one is re-checked field by field like any other untrusted input.
