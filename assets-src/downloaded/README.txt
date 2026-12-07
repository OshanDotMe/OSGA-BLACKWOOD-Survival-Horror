Put manually downloaded CC0 models here as <asset id>.glb (ids are in tools/assets.config.json, e.g. sedan.glb).
Only Poly Haven (CC0), Kenney (CC0) or other CC0/public-domain assets. Check the license on the asset page yourself.
Then add an entry to assets-src/licenses.json:
  { "id": "sedan", "source": "Poly Haven", "author": "Name", "license": "CC0", "url": "https://polyhaven.com/a/..." }
Then run: npm run assets:finish
Files without a matching CC0 entry are rejected and never processed.
