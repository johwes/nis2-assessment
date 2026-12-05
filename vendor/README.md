# Vendor directory

Third-party runtime code is vendored here so the app runs offline with no
CDN (SPEC NFR-1, section 2.5).

## Chart.js (NIS-005)

- File: `vendor/chart.umd.min.js`
- Pinned version: **Chart.js 4.6.2** (4.x line, UMD minified bundle).
- Upstream source:
  `https://cdn.jsdelivr.net/npm/chart.js@4.6.2/dist/chart.umd.min.js`
  (byte-identical to `dist/chart.umd.min.js` in the `chart.js@4.6.2` npm
  tarball).
- SHA-256 of the vendored file:
  `3f288f4f26882c26b58931fb586a9b4f30370b5de38d69dc005b0bd05b08e113`
- Licence: MIT, see `vendor/Chart.js-LICENSE.md` (upstream `LICENSE.md`
  from the same tarball). The bundle header also carries the MIT notice.
- Loaded from `index.html` via the relative path
  `<script src="vendor/chart.umd.min.js"></script>` (classic script, works
  from `file://`). No runtime CDN reference exists anywhere in
  `index.html`, `js/` or `css/` (enforced by `npm run lint` and
  `tests/vendor.test.js`).

To upgrade: download the new pinned `dist/chart.umd.min.js` and
`LICENSE.md` from the `chart.js@x.y.z` release, replace the two vendored
files, update the version and SHA-256 above, and run
`npm test && npm run lint`.
