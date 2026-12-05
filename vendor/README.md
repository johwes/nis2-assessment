# Vendor directory

Third-party runtime code is vendored here so the app runs offline with no
CDN (SPEC NFR-1, section 2.5).

- `chart.umd.min.js` (Chart.js 4.x, MIT licence) lands in NIS-005 with its
  licence text. The file is referenced from `index.html` via a relative path.
