# nosce: friends-and-family test round

Static site for GitHub Pages. The app itself is the nosce artifact; this repo adds a small study layer.
The app page is encrypted: `index.html` is only a password gate (AES-GCM, key from the password via PBKDF2). The link can carry the password as `#pw=...`, which never reaches the server.

- `index.html`: the app, built from the artifact by `tools/sync.py` (one hook line in `save()`, plus the two scripts below).
- `config.js`: Supabase URL and **publishable** key (public by design), consent version, contact.
- `study.js`: consent screen, random participant id, sends each finished test (answers, item order, scores) and feedback; "Feedback & data" button with delete-my-data.
- `supabase/schema.sql`: tables `participants`, `responses`, `feedback`; RLS on, visitors can only insert; `delete_my_data(pid)` for withdrawal; `responses_wide` view for analysis (owner only).

## Re-sync after the artifact changes

Save the artifact's current `index.html`, then:

```
NOSCE_PASSWORD=... sh tools/build.sh path/to/artifact-index.html <artifact-version>
git commit -am "Sync app <artifact-version>" && git push
```

The plain build lands in `build/` (git-ignored). Never commit it.

The script stops if the app's `save()` no longer matches; then adjust the anchor in `tools/sync.py`.

## Reading the data

Supabase dashboard > project `nosce` (Frankfurt) > Table editor or SQL editor, e.g.
`select measure_id, count(*) from responses group by 1;`
Never put the secret key in this repo.
