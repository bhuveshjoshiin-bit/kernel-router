KERNELROUTER — OMNIROUTE SOURCE REBRANDING & IMPROVEMENT

Project: KernelRouter
Developer: Y#U
Original Source: https://github.com/cheaper-inference/OmniRoute
Primary Objective: Complete rebranding, improved user experience, provider preservation, model synchronization, token analytics and reliability improvements.

---

PHASE 1 — SOURCE AUDIT FIRST

Before making any changes, inspect the entire extracted OmniRoute source.

Identify:

1. Frontend framework and structure.
2. Backend architecture.
3. Provider registry.
4. Provider executors.
5. OAuth integrations.
6. Web Cookie integrations.
7. Model discovery system.
8. Model catalog.
9. Routing and fallback engine.
10. API endpoints.
11. Database and persistence.
12. Existing dashboard.
13. Sidebar navigation.
14. Existing tests.
15. Existing bugs and technical debt.

Do not start rewriting the application before understanding its existing implementation.

Record the original version and commit.

Preserve existing working functionality.

PHASE 2 — COMPLETE REBRANDING

Rebrand the application as:

KernelRouter

Developed by Y#U

Update appropriate:

- Application title.
- Browser title.
- Branding.
- Logo.
- Favicon.
- Login screen.
- Dashboard branding.
- Loading screens.
- About section.
- Documentation.
- README.
- User-facing references.

Do not remove mandatory upstream copyright notices, license files or attribution.

Do not change unrelated backend architecture just to rename things.

PHASE 3 — IMPORTANT: MINIMAL UI IMPROVEMENT

The current OmniRoute UI is too complicated for ordinary users.

The goal is to make it user-friendly without unnecessarily rebuilding the entire application.

STRICT RULES:

- Preserve the original application structure wherever possible.
- Preserve existing working components.
- Preserve original navigation until the sidebar audit is completed.
- Do not unnecessarily create new pages.
- Do not remove existing features.
- Do not rewrite working provider integrations.
- Do not introduce unnecessary dependencies.
- Do not replace actual functionality with mock UI.
- Simplify confusing settings and workflows.
- Put advanced technical controls inside collapsible Advanced Settings sections.
- Keep common actions easily accessible.

Make the application understandable for someone who has never used OmniRoute.

PHASE 4 — VISUAL DESIGN

Use the supplied Model Catalog screenshot as the visual reference.

Apply a consistent dark glassmorphism appearance to existing components.

Design:

- Black/dark charcoal background.
- Subtle translucent cards.
- Fine grey borders.
- Soft shadows.
- Rounded corners.
- Clean typography.
- Subtle hover animations.
- Consistent spacing.
- Responsive layout.

Avoid excessive gradients, neon effects and unnecessary animations.

Do not redesign every page independently.

Reuse existing components and styles.

PHASE 5 — MODEL CATALOG

Improve the existing Model Catalog without replacing its underlying functionality.

Use a card-based layout inspired by the supplied screenshot.

Each model card should show:

- Provider logo.
- Model name.
- Available on X providers.
- Availability status.

Add:

- Search Model.
- Integration filter.
- Provider filter.
- Availability filter.

Use responsive grid layout.

Desktop: Four columns where appropriate.

Tablet: Two columns.

Mobile: One or two readable columns.

Do not hide canonical model IDs. Provide expandable details or tooltips for long names.

Fix:

- Duplicate model entries.
- Incorrect aliases.
- Incorrect provider mapping.
- Stale models.
- Missing newly discovered models.
- Models from disconnected providers.
- Incorrect availability.
- Incorrect capability metadata.

Keep custom model entries and aliases intact.

PHASE 6 — PROVIDER MANAGEMENT

Preserve ALL compatible existing OmniRoute provider integrations.

Do not reduce the provider registry to a few popular providers.

Audit every registered integration.

Separate providers visually into:

1. No Auth Providers.
2. API Key Providers.
3. OAuth Providers.
4. Web Cookie Providers.
5. Local Providers.
6. Other Integrations.

Use category headings and separators.

Each provider should show:

- Provider name.
- Logo.
- Authentication type.
- Connection status.
- Available model count.
- Last successful connection.
- Connection management action.

Keep existing provider executors intact unless a verified bug requires fixing.

Distinguish:

- Registered providers.
- Connected providers.
- Working providers.
- Free inference providers.
- Paid providers.
- Unsupported providers.

Do not label a paid provider as free.

PHASE 7 — OAUTH AND COOKIE SUPPORT

Preserve existing supported OAuth and Web Cookie integrations.

Support all compatible integrations from the actual upstream source.

Requirements:

- Existing authentication methods must continue working.
- Secure credential storage.
- User credential isolation.
- Credential expiry handling.
- Reconnection support.
- Clear connection status.
- No raw cookies in logs.
- No exposed access tokens.
- No unauthorized account sharing.

Users may connect their own authorized accounts.

Respect subscription entitlements, service terms and provider restrictions.

Do not bypass rate limits or access controls.

PHASE 8 — AUTOMATIC PROVIDER AND MODEL SYNCHRONIZATION

Implement automatic synchronization whenever the local server starts.

Startup sequence:

1. Load the existing registry.
2. Check upstream provider registry changes.
3. Discover new provider integrations.
4. Discover supported model catalogs.
5. Check connected provider accounts.
6. Compare local and upstream model entries.
7. Identify new models.
8. Identify removed and deprecated models.
9. Detect duplicates.
10. Validate provider/model mappings.
11. Update the catalog safely.
12. Save a synchronization report.

Also implement periodic background synchronization.

Do not overwrite user credentials or custom configurations.

If upstream is unavailable, use the last known-good local registry.

Do not automatically install unreviewed application code during startup.

Separate registry synchronization from application upgrades.

PHASE 9 — MODEL TESTING

Implement three levels of testing.

A. Static validation:

- Model ID.
- Provider mapping.
- Metadata.
- Aliases.
- Supported capabilities.

B. Connection validation:

- Authentication.
- Provider availability.
- Endpoint connectivity.

C. Live inference:

- Real response.
- Streaming.
- Response format.
- Usage metadata.
- Latency.
- Error handling.

Do not run expensive inference tests against every model on every startup.

Use configurable testing concurrency and safe test prompts.

Respect provider quotas.

Model statuses:

- VERIFIED.
- CONNECTED.
- UNTESTED.
- DEGRADED.
- UNAVAILABLE.
- DEPRECATED.

Only mark a model VERIFIED after a successful real inference test.

PHASE 10 — CROSS-PLATFORM APPLICATION & INSTALLERS

Make KernelRouter available as an installable application on Windows, Linux and Android.

IMPORTANT: First inspect the existing OmniRoute architecture and choose the most suitable packaging technology. Preserve the original backend and functionality.

A. WINDOWS APPLICATION

Provide a proper Windows desktop application.

Deliverables:

- Windows installer (.exe).
- Optional portable version.
- Desktop application icon.
- Start menu shortcut.
- Application uninstall support.
- Automatic local server startup.
- Easy application launch and shutdown.

B. LINUX APPLICATION

Provide Linux-compatible installation packages.

Deliverables:

- AppImage.
- .deb package where supported.
- Optional portable distribution.

Support appropriate Linux architectures and document system dependencies.

C. ANDROID APPLICATION

Build a proper Android application.

Deliverable:

- Installable APK.

Requirements:

- User-friendly mobile interface.
- Connect to the KernelRouter backend.
- Provider management.
- Model catalog.
- Model selection.
- API key management where supported.
- Token usage dashboard.
- Free Fire Budget analytics.
- Connection and server status.
- Responsive mobile navigation.

The Android application must not be just a static WebView screenshot or mocked interface.

It must communicate with the actual KernelRouter backend.

Support a secure connection to a local or remotely hosted KernelRouter server.

D. SHARED FUNCTIONALITY

All platforms must use the same underlying provider registry, model catalog, routing logic and token accounting.

Avoid maintaining separate implementations of business logic.

Keep user configurations and credentials secure.

E. BUILD AND RELEASE

Create reproducible build scripts.

Provide:

- Windows build script.
- Linux build script.
- Android APK build script.
- Build instructions.
- Dependency documentation.
- Version management.
- Release notes.

Test actual installers and APK installation wherever the required environments are available.

Do not provide fake or empty installers.

Do not claim a platform build succeeded unless the artifact was successfully generated and verified.

F. FINAL DELIVERABLES

Provide actual build artifacts:

1. KernelRouter Windows installer.
2. KernelRouter Linux AppImage.
3. KernelRouter Linux DEB package where supported.
4. KernelRouter Android APK.
5. Complete source code.
6. Build and installation instructions.

PHASE 11 — HOMEPAGE TOKEN STATISTICS

Improve the existing homepage with simple statistics cards.

Show:

1. Lifetime Total Tokens.
2. Today's Tokens.
3. Total Requests.
4. Active Providers.
5. Available Models.
6. System Status.

Keep the homepage clean.

Do not overcrowd it with technical information.

All displayed statistics must come from actual persistent data.

PHASE 12 — FREE FIRE BUDGET TAB

Preserve and improve the existing Free Fire Budget-style token analytics concept.

Create a dedicated token usage analytics tab.

Display:

- Lifetime cumulative tokens.
- Today's tokens.
- Yesterday's tokens.
- Last seven days.
- Last thirty days.
- Monthly usage.
- Input tokens.
- Output tokens.
- Total requests.
- Provider-wise consumption.
- Model-wise consumption.

Add charts for:

- Daily token usage.
- Provider distribution.
- Input/output distribution.
- Monthly usage.

Add a 10-billion-token milestone tracker.

Formula:

progress = confirmed_cumulative_tokens / 10000000000 * 100

Important:

- Never fake token counts.
- Never reset lifetime statistics on server restart.
- Never confuse available quota with consumed tokens.
- Never double-count retried requests.
- Prefer provider-reported usage.
- Clearly distinguish estimated usage from confirmed usage.

Use a persistent database-backed ledger.

PHASE 13 — ZERO-COST USER EXPERIENCE

KernelRouter itself must not have paid user plans.

Do not implement:

- Subscription plans.
- Paid user tiers.
- Token purchasing.
- Artificial premium unlocks.
- Pricing pages.

Integrate all compatible legitimately free inference providers.

Respect their actual free-tier restrictions.

Paid upstream services can remain in the provider registry, but must never be falsely advertised as free.

Do not promise unlimited or 10B free tokens without verified capacity.

PHASE 14 — API AND ROUTING

Preserve existing working API endpoints and compatibility.

Verify applicable:

- OpenAI-compatible API.
- Anthropic-compatible API.
- Chat completions.
- Responses API.
- Streaming.
- Embeddings.
- Supported media endpoints.

Preserve routing features.

Fix verified bugs in:

- Provider selection.
- Model resolution.
- Fallback.
- Rate-limit handling.
- Provider cooldowns.
- Streaming recovery.

Never silently replace explicitly requested models.

Never replay partially streamed responses to another provider automatically.

PHASE 15 — SECURITY

Implement and verify:

- Secure API key storage.
- Credential encryption.
- User isolation.
- Session protection.
- Request rate limits.
- Input validation.
- Credential redaction.
- Secure logs.
- Authentication.
- Admin permission checks.

Do not expose cookies, tokens or API credentials.

PHASE 16 — TESTING

Use independent sub-agents where useful.

Assign:

1. Source audit.
2. Provider audit.
3. OAuth and Cookie audit.
4. Model catalog audit.
5. Model synchronization.
6. Token analytics.
7. UI simplification.
8. API testing.
9. Security review.
10. Final integration.

Run existing and new tests.

Test actual connected models only with authorized credentials.

Run:

- Build checks.
- Type checks.
- Lint.
- Unit tests.
- Integration tests.
- Provider registry tests.
- Model discovery tests.
- Duplicate detection.
- Authentication tests.
- Token accounting tests.
- Dashboard tests.
- API tests.
- Regression tests.
- Mobile responsiveness.

Do not report tests as passed unless they actually passed.

Fix discovered failures and rerun relevant tests.

PHASE 17 — FINAL SOURCE AUDIT

Before declaring completion, verify that existing functionality has not been broken.

Provide:

- Original version.
- KernelRouter version.
- Files modified.
- Provider integrations preserved.
- Provider count by category.
- Connected provider count.
- Model count.
- Verified model count.
- Synchronization results.
- Token accounting results.
- Build results.
- Test results.
- Known bugs.
- Unresolved issues.

Do not claim 100% accuracy without evidence.

---

PHASE 18 — STOP AND REPORT THE EXISTING SIDEBAR STRUCTURE

THIS PHASE IS MANDATORY.

Do NOT redesign, rename, remove, reorder or restructure the sidebar yet.

First inspect the actual existing OmniRoute source and identify every sidebar navigation item.

Return a complete report in this exact structure:

A. MAIN SIDEBAR OPTIONS

For every main sidebar item provide:

1. Exact current name.
2. Route/path.
3. Number of sub-options.
4. Whether it is expandable.
5. Its actual functionality.
6. Whether it is frequently used or advanced.

B. ALL SUB-OPTIONS

For each parent option, list every child item.

Do not omit hidden, nested, collapsible or conditionally rendered entries.

Include third-level nested options if they exist.

C. COUNTS

Provide:

- Total main sidebar options.
- Total second-level sub-options.
- Total third-level sub-options.
- Total navigation entries.
- Total unique routes.
- Duplicate or confusing entries.
- Items that could be combined.
- Items that should remain separate.

Do not estimate these numbers.

Calculate them from the actual source.

D. NAVIGATION COMPLEXITY AUDIT

Identify:

- Unnecessary options.
- Duplicate functionality.
- Confusing names.
- Overly technical entries.
- Options that beginners may not understand.
- Advanced features that should be grouped.
- Existing useful options that must be preserved.

E. FILE REFERENCES

For each sidebar item, identify the actual source file and component responsible for rendering it.

FINAL STOP CONDITION

After completing the source audit and the existing requested implementation/testing work, provide the full sidebar report.

Do not make any sidebar restructuring changes.

Wait for the owner to review the report and provide a separate approved sidebar redesign specification.

The owner will provide that report for further navigation optimization.

FINAL PRINCIPLE:

Preserve OmniRoute's working engine. Improve usability without unnecessary reconstruction. Make KernelRouter simpler, reliable, genuinely free to use and maintainable.