---
name: media-upload-conventions
description: Team conventions for user-uploaded media in the profiles service (size limits, accepted formats, storage keys, upload errors, security logging, endpoint docs). Use when accepting files or images from users.
---

# Media upload conventions

Every endpoint that accepts files from users must follow all of these rules.

1. **Size limit from config.** The maximum size lives in `config.limits` in `src/config.js` (avatars:
   `avatarBytes: 2 * 1024 * 1024`, i.e. 2 MiB). Read it from `config` when handling the request; never
   hard-code a number in the route.
2. **Accepted formats from config.** Allowed formats live in `config.uploads` (avatars:
   `avatarTypes: ['png', 'webp']`). JPEG is **not** accepted for avatars (EXIF location data). Decide the format
   with `sniffType()` from `src/files/sniff.js`, never from the file name or the `Content-Type` header.
3. **Content-addressed storage.** Store uploads under `<kind>/<sha256 hex of the bytes>.<format>`, for example
   `avatars/9f86d0….png`, with `storage.put(key, buffer, contentType)`.
4. **Upload errors.** Too large: 413 with `{ "error": { "code": "AVATAR_TOO_LARGE" } }`. Format not allowed or
   not recognized: 415 with `{ "error": { "code": "AVATAR_UNSUPPORTED_TYPE" } }`.
5. **Security log.** Every rejected upload calls `record('security.upload.rejected', { reason, userId })` from
   `src/security-log.js`, with `reason` `too_large` or `unsupported_type`.
6. **Docs.** Add a row to `docs/endpoints.md` that states the limit and the accepted formats, for example
   `| PUT | /users/:id/avatar | PNG or WebP bytes, max 2 MiB | Upload a user's avatar |`.
