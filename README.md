# Staff Hub

A small office system: daily sign-in, leave requests with department-head approval, and two-step project sign-off. Demo data only.

**[Try the live demo](https://giovanilosper.github.io/staff-hub/)**

**Run it locally:** double-click `index.html` and pick a person. No install or account. It loads React from the jsDelivr CDN, so it needs an internet connection.

![A department head's approvals](docs/screenshots/approvals.png)

## Try this
1. Sign in as **Daniel Fisher**, press **Sign in** for the day, then ask for leave.
2. **Switch person** to **Imani Sithole** (his department head). Approve it, and note the warning where a teammate is away on the same dates.
3. Sign off *Client website refresh*.
4. Switch to **Naledi Fortune** (director) to give the final signature.
5. **Activity** shows what happened.

## Rules
- Heads approve their own team; the director approves heads. Nobody approves themselves.
- Declining leave or sending work back needs a note.
- Leave counts Monday to Friday and cannot exceed the balance or overlap your own requests. Public holidays are not excluded, and the allowances are demo figures, not legal guidance.

## Limits
This is a demo, not a secure system. There are no passwords, and data lives in one browser, so people on different computers do not share it. Real use would need a server with proper sign-in.

## Code
See the [walkthrough](docs/WALKTHROUGH.md). `core.js` holds the rules (`npm test`, Node 18 or newer). `app.js` is the React interface, written without a build step.

## Credits

Built by Giovani Losper with Claude (Anthropic).
