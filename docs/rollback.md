# Rollback

How to undo a BookVerse release. Nothing here touches production data
without a backup first.

## Code only (no schema change in the release)

Deploy the previous commit or tag again. The frontend and backend are
independent processes; roll back the frontend first if only it changed.

## With a schema change

1. **Back up first:** `mysqldump --single-transaction <db> > before-rollback.sql`.
2. Stop the API so nothing writes during the revert.
3. In `apps/backend`, revert one migration at a time, newest first:

   ```bash
   npm run migration:show     # [X] = applied
   npm run migration:revert   # undoes the newest applied migration
   ```

   Reverts never delete data: a `down()` that would drop a table that still
   holds rows stops with an error and changes nothing. Export or move those
   rows first if the rollback must go past that migration, or stop at the
   newest migration the old code still works with.

4. Deploy the previous API build, then the previous frontend build.
5. Check: `GET /` answers, `GET /book?page=1&limit=1` lists books, and
   signing in still works.

| Migration                           | What `down()` does                                                                     |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| BaselineSchema                      | drops author/book only if empty                                                        |
| BookUpdatedAtOnUpdate               | `updatedAt` stops updating on change (no data lost)                                    |
| BookReleaseDateAsDate               | back to `datetime` at 00:00 of the same day (no data lost)                             |
| CreateChapter                       | drops `chapter` only if empty                                                          |
| CreateAccountsAndLibrary            | refuses while accounts or lists hold rows                                              |
| AddReadingListShelves               | drops the `kind` column: lists stay, but which of them are the three shelves is lost   |
| CreateReadingProgressAndAnnotations | refuses while progress or notes hold rows                                              |
| AddBookOfflineAllowed               | drops the `offlineAllowed` column: books stay, which of them may be downloaded is lost |
| AccountEmailExactMatch              | emails ignore accents again; refuses while two accounts differ only by accents         |

## Sessions and roles

Rolling back past the editor role (no migration: `role` was added with
accounts) leaves roles in the table; older code ignores them. To sign
everyone out, delete the rows of `session`.

## Offline downloads and the service worker

Readers' downloaded copies live in their browsers, not on the server.
Rolling the web app back to a build without `public/sw.js` leaves the
installed worker in place until the browser checks for an update; to
retire it, ship a `sw.js` that unregisters itself (and deletes
`bookverse-shell-v1`) instead of deleting the file.
