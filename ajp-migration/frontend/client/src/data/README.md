# Editing the AJP leadership directory

Edit [`leaders.json`](./leaders.json) to change the directory and member profile pages. Each entry controls the matching row on the homepage and the page at `/leadership/<slug>`.

Fields:

- `slug`: lowercase URL identifier; keep it unique and use hyphens instead of spaces.
- `number`: two-digit display order. Reorder entries in the array to change their order.
- `name`: member's display name.
- `role`: the party title shown on the directory and profile page.
- `bio`: an approved biography. Leave as an empty string until the party provides verified copy.
- `portfolio`: optional approved portfolio details; leave blank if none are provided.

Keep the file valid JSON: use double quotes, separate entries with commas, and do not add comments. Save and rebuild the site after edits. Do not add unverified personal history or claims.
