# Rewarded Revive - Local Development Test

Pentris Blast v2.8.6 includes a local-only revive simulation. It does **not** show real advertisements or generate real ad rewards.

## Run locally

1. From the project root, build the game:
   ```bash
   node build.js
   ```
2. Serve the `dist` folder:
   ```bash
   cd dist
   python -m http.server 8080
   ```
3. Open:
   `http://localhost:8080/?pbReviveTest=1`

The test simulator is restricted to localhost/127.0.0.1/::1 **and** the explicit query flag. It is not enabled on the deployed Vercel domain.

## Test the revive

1. Start a Solo game and trigger Game Over.
2. The revive offer should appear for 5 seconds.
3. Tap **WATCH AD TO REVIVE** before the offer expires.
4. The visibly labeled local test dialog appears.
5. Choose:
   - **Simulate completed ad + reward**: should clear the 8×8 board and resume the same run.
   - **Complete without reward**: no revive is granted.
   - **Simulate ad failure**: no revive is granted.
   - **Close ad early**: no revive is granted.

The real rewarded-ad provider is intentionally not configured. Until Google Ad Manager access, inventory and ad-unit setup are completed, the deployed production site will not show an active revive offer.
