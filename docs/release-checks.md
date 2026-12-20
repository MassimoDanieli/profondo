# Release and data checks

Build the engine and run the tests as described in the README. Run `node scripts/release-policy.mjs` with the generated `app/nam.wasm` in place. GitHub Actions publishes the tested site from main. Recalculate both guide policy hashes when editing its inline script or style.

Import limits are 64 MiB per NAM capture or impulse response and 256 MiB per preset bank, including encoded files. NAM files require an architecture name. Banks need a nonempty list of named presets with parameter records. Board types must exist in the catalogue and IDs must be unique in each board. Embedded files must match their library IDs. This is a consistency check, not proof of origin. Models and presets stay in this browser. Exported banks can contain copies of the models. Only share material you have permission to distribute.

## Verifying production

Run `node scripts/release-policy.mjs --live` on the current main checkout. The production monitor runs daily and can also be started manually. Check workflow results in Actions. A failed post-deploy check requires a release decision and does not roll back a site automatically.

The one-year Strict-Transport-Security header applies to the current host only. It has no preload or subdomain directive. Keep HTTPS and the certificate working even after reverting the application. If HSTS itself has to be retired, serve `max-age=0` over valid HTTPS on that host and update the matching policy check. Removing the header alone does not clear the browser's existing decision.

To recover from a release regression, compare the deployed revision with the tested commit, revert the application change in a pull request and repeat the checks. Preserve the approved response policy when reverting unrelated changes.
