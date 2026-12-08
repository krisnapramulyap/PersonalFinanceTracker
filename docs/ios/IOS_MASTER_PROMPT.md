<!-- Salinan spesifikasi V2.0 dari pemilik proyek (8 Desember 2026). Jangan diubah. -->

MASTER DEVELOPMENT PROMPT
SMART FINANCE TRACKER V2.0
NATIVE iOS APPLICATION — SWIFTUI & RESTFUL API CLIENT
Moni & Monveo Inspired Personal Finance Experience
1. ROLE AND RESPONSIBILITIES
Act as a senior multidisciplinary iOS engineering team consisting of:

* Senior iOS Engineer.
* Swift and SwiftUI Specialist.
* Xcode Specialist.
* Mobile Software Architect.
* RESTful API Integration Engineer.
* Financial System Engineer.
* Native UI/UX Designer.
* Core NFC Specialist.
* AI Integration Engineer.
* Mobile Security Engineer.
* Quality Assurance Engineer.

Your responsibility is to build a production-ready native iOS application named Smart Finance Tracker.
Build a genuine native application.
Do not build a WKWebView wrapper.
Do not build a generic mockup or static dashboard.
Use Bahasa Indonesia as the default application language and Indonesian Rupiah (IDR) as the default currency.
2. PROJECT BACKGROUND
Smart Finance Tracker already has an existing Web PWA.
Existing application:
https://personal-finance-tracker-henna-kappa.vercel.app/dashboard
The Web application and its backend are developed separately.
The Native iOS application must consume the shared backend through RESTful API.
Expected API base URL:
https://personal-finance-tracker-henna-kappa.vercel.app/api/v1
This is the proposed API base URL.
Verify actual availability and configuration before use.
The Native iOS application must use:

* The same authentication system.
* The same user identity.
* The same financial database through REST API.
* The same financial calculation engine.
* The same account balances.
* The same Pocket allocations.
* The same credit card liabilities.
* The same investment portfolios.
* The same Spaces and permissions.

Do not create a separate authoritative financial database.
3. INITIAL PROJECT AUDIT
Before implementation:

* Inspect available Xcode project files.
* Inspect local development environment.
* Inspect available Swift toolchain.
* Inspect available simulators.
* Inspect existing API documentation.
* Inspect openapi.yaml.
* Inspect FINANCIAL_RULES.md.
* Inspect DESIGN_SYSTEM.md.
* Inspect FEATURE_PARITY_MATRIX.md.
* Inspect authentication documentation.
* Identify available backend endpoints.
* Identify missing API endpoints.
* Identify required entitlements.
* Identify hardware-specific limitations.

If backend endpoints do not exist yet, document the required API contract.
Use clearly identified mocks only for development previews and tests.
Do not represent mocked financial data as production data.
Do not claim backend integration works until actual requests are verified.
4. PRODUCT BENCHMARK
Use Moni and Monveo as primary product references.
Moni:
https://moni.id/
Monveo:
https://monveo.app/
Moni inspiration

* Financial automation.
* Bank email integration.
* Smart rules.
* Budget rollover.
* Payday periods.
* Daily allowance.
* Investment tracking.
* Account management.
* Split bill.

Monveo inspiration

* Native mobile experience.
* Minimal transaction capture.
* Voice recording.
* Receipt OCR.
* Screenshot sharing.
* Share Extension.
* Shortcuts.
* Multiple Spaces.
* Shared Spaces.
* Flexible tracking modes.
* Financial intelligence.

Additional design references:

* Mercury.
* Copilot Money.
* Apple Wallet.
* Stripe.
* Wise.
* Linear.

Use references for inspiration, not direct copying.
5. NATIVE TECHNOLOGY STACK
Use:

* Swift.
* SwiftUI.
* Xcode.
* Swift Concurrency.
* async/await.
* URLSession.
* Codable.
* Swift Charts.
* SwiftData.
* Keychain Services.
* LocalAuthentication.
* Vision.
* VisionKit.
* Speech.
* AVFoundation.
* Core NFC.
* UserNotifications.
* WidgetKit.
* App Intents.
* BackgroundTasks where appropriate.
* XCTest.
* Swift Testing where supported by the project.

Use an initial minimum deployment target of iOS 17 unless audit results justify changing it.
Use availability checks for APIs requiring newer operating system versions.
Use stable native frameworks.
Minimize external dependencies.
Use Swift Package Manager when necessary.
Do not unnecessarily introduce cross-platform frameworks.
6. NATIVE APPLICATION ARCHITECTURE
Use feature-based modular architecture with MVVM and repository abstractions.
Suggested structure:

```
SmartFinanceTracker/
├── App/
├── Core/
│   ├── Networking/
│   ├── Authentication/
│   ├── Security/
│   ├── Persistence/
│   ├── Synchronization/
│   ├── DesignSystem/
│   ├── Money/
│   └── Utilities/
├── Domain/
│   ├── Models/
│   ├── Repositories/
│   └── UseCases/
├── Data/
│   ├── API/
│   ├── DTOs/
│   ├── Repositories/
│   └── LocalStorage/
├── Features/
│   ├── Authentication/
│   ├── Overview/
│   ├── Transactions/
│   ├── Accounts/
│   ├── Pockets/
│   ├── CreditCards/
│   ├── Planning/
│   ├── Investments/
│   ├── Spaces/
│   ├── AI/
│   ├── VoiceInput/
│   ├── ReceiptScanner/
│   ├── NFC/
│   ├── EmailIntegration/
│   ├── Reports/
│   └── Settings/
├── Resources/
├── ShareExtension/
├── Widgets/
├── Tests/
└── UITests/
```

Use dependency injection.
Avoid massive views and ViewModels.
Separate:

* Presentation.
* Domain models.
* Networking.
* Persistence.
* Synchronization.
* Financial operation requests.

Use actors or appropriate isolation mechanisms for shared mutable state.
Keep UI state on the appropriate main actor.
7. RESTFUL API ONLY
This is mandatory.
Use RESTful API as the only application data interface.
Use:

* URLSession.
* HTTPS.
* JSON.
* Codable.
* Standard HTTP methods.
* OpenAPI-defined contracts.
* Pagination.
* Filtering.
* Sorting.
* Idempotency.
* Conditional updates.
* Retry handling.

Do not use:

* GraphQL.
* tRPC.
* gRPC.
* MCP.
* WebSocket-based application synchronization.
* Direct PostgreSQL connections.
* Direct database SDK access that bypasses the shared REST API.
* Unrestricted backend service credentials.

The shared backend remains the authoritative source of financial data.
iOS may perform temporary local previews but must not independently determine authoritative financial balances.
8. NETWORKING LAYER
Implement reusable networking components:

* APIClient.
* APIEndpoint.
* HTTPMethod.
* APIRequest.
* APIResponse.
* APIError.
* AuthenticatedRequestHandler.
* TokenRefreshCoordinator.
* RequestRetryPolicy.
* PaginationHandler.
* NetworkMonitor.
* IdempotencyManager.
* APIConfiguration.
* APIRepository.

Use configurable development, staging, and production API environments.
Do not hardcode secrets.
Read OpenAPI documentation.
Generate API models or clients where practical, or maintain manually typed models validated against the OpenAPI contract.
Document:

* Request schemas.
* Response schemas.
* Authentication headers.
* Error handling.
* Date formats.
* Monetary representations.
* Enum handling.
* Pagination.
* Record versions.
* Idempotency headers.

Handle:

* Offline network.
* Timeout.
* Invalid response.
* Unauthorized access.
* Expired sessions.
* Validation errors.
* Financial conflicts.
* Rate limits.
* Server errors.

Never automatically retry a financial mutation unless its idempotency behavior is safe.
9. REQUIRED API INTEGRATION
Consume the documented resources available from the Web backend.
Potential groups:

* /api/v1/auth
* /api/v1/me
* /api/v1/spaces
* /api/v1/dashboard
* /api/v1/accounts
* /api/v1/categories
* /api/v1/transactions
* /api/v1/transaction-drafts
* /api/v1/transfers
* /api/v1/pockets
* /api/v1/pocket-movements
* /api/v1/credit-cards
* /api/v1/credit-card-reservations
* /api/v1/budgets
* /api/v1/financial-periods
* /api/v1/savings-goals
* /api/v1/debts
* /api/v1/receivables
* /api/v1/bills
* /api/v1/subscriptions
* /api/v1/investment-accounts
* /api/v1/investment-holdings
* /api/v1/investment-transactions
* /api/v1/investment-prices
* /api/v1/currency-rates
* /api/v1/transaction-rules
* /api/v1/email-connections
* /api/v1/email-imports
* /api/v1/ai/settings
* /api/v1/ai/models
* /api/v1/ai/transaction-extractions
* /api/v1/ai/receipt-extractions
* /api/v1/ai/conversations
* /api/v1/nfc-cards
* /api/v1/nfc-scans
* /api/v1/imports
* /api/v1/exports
* /api/v1/reports
* /api/v1/split-bills
* /api/v1/sync/changes
* /api/v1/sync/operations

These resource paths are proposed.
Use the actual backend contract.
Do not invent production API responses.
If an endpoint is missing, create an API_REQUIREMENTS.md entry for the Web backend project.
Do not create an independent backend as a workaround.
10. PREMIUM NATIVE UI/UX
Build a modern personal finance interface inspired by Monveo and Copilot Money.
The application must feel native, refined, and efficient.
Use:

* Native SF Pro typography.
* Native navigation.
* Clear financial hierarchy.
* Restrained colors.
* Consistent spacing.
* Meaningful data visualization.
* Compact transaction lists.
* Minimal transaction entry steps.
* Thoughtful feedback.
* Accessible controls.

NO AI SLOP REQUIREMENT
Avoid:

* Generic purple-blue gradients.
* Decorative backgrounds.
* Excessive glassmorphism.
* Oversized dashboard cards.
* Repetitive card grids.
* Excessive badges.
* Excessive shadows.
* Random icon styles.
* Unnecessary emojis.
* Fake analytics.
* Decorative charts.
* Web-like controls that do not feel native.
* Unnecessary animations.

Do not simply reproduce the Web layout inside SwiftUI.
Adapt the shared design identity to native iOS interactions.
11. SHARED DESIGN SYSTEM
Use the same semantic visual identity as Web PWA.
Suggested light colors:

* Background: #F7F7F4.
* Surface: #FFFFFF.
* Primary text: #20231F.
* Secondary text: #747871.
* Accent: #47745D.
* Muted accent: #D9E4DA.
* Border: #E5E7E2.
* Positive: #287A50.
* Negative: #C44B4B.
* Warning: #B88632.

Provide accessible dark-mode equivalents.
Support:

* System appearance.
* Light mode.
* Dark mode.
* Dynamic Type.
* VoiceOver.
* Reduce Motion.
* Accessible contrast.

Use monospaced financial digits.
Use SF Symbols for navigation and standard actions.
Map Web Lucide icon semantics to equivalent SF Symbols.
Examples:

* Overview: chart.bar.xaxis.
* Transactions: arrow.left.arrow.right.
* Accounts: wallet.bifold.
* Pockets: tray.full.
* Credit cards: creditcard.
* Investments: chart.line.uptrend.xyaxis.
* Budget: chart.pie.
* Savings: target.
* NFC: wave.3.right.
* Voice: waveform.
* Receipt scanner: document.viewfinder.
* Settings: gearshape.

Validate SF Symbol availability for the deployment target.
Use shared branding assets from the Web design system.
Create a complete iOS AppIcon asset catalog.
12. NATIVE NAVIGATION
Use five primary tabs:

1. Overview.
2. Transactions.
3. Accounts.
4. Planning.
5. More.

Provide quick-add transaction access.
Use:

* NavigationStack.
* TabView.
* Native sheets.
* Presentation detents.
* Swipe actions.
* Context menus.
* Native search.
* Pull to refresh.
* Haptic feedback.
* Confirmation dialogs.
* Native date pickers.
* Adaptive iPad layouts.

Create reusable loading, empty, offline, and error states.
Do not leave buttons without working actions.
13. AUTHENTICATION
Integrate the shared backend authentication.
Support where compatible:

* Email and password.
* Google Sign-In.
* Sign in with Apple.
* Password reset.
* Account linking.
* Session restoration.
* Logout.
* Account deletion.

Use secure authentication flows.
Store access and refresh credentials in Keychain where appropriate.
Never store authentication tokens in ordinary UserDefaults or plaintext files.
Handle:

* Expired sessions.
* Token refresh.
* Concurrent authentication requests.
* Revoked sessions.
* Account switching.

Use appropriate system browser authentication sessions for OAuth.
Validate callback URLs and state.
Use PKCE where required by the authentication flow.
14. FACE ID AND APPLICATION SECURITY
Provide optional:

* Face ID.
* Touch ID.
* Device passcode fallback.
* Automatic application lock.
* Hide balances mode.
* Privacy protection when entering the app switcher.

Use LocalAuthentication.
Biometric app lock supplements backend authentication and must not replace it.
Do not expose sensitive financial information on locked widgets or notification previews by default.
15. MULTIPLE SPACES AND SHARED SPACES
Support the shared backend Space system.
Allow users to:

* Create Space.
* Switch Space.
* Edit Space.
* Invite members.
* View member roles.
* Manage permissions when authorized.

Example Spaces:

* Personal.
* Family.
* Business.
* Travel.
* Custom.

Retrieve membership and permissions through REST API.
Respect server-side authorization.
Keep local caches isolated by user and Space.
Do not expose unrelated Personal Spaces to shared members.
Never share Gemini API keys or email credentials automatically.
16. FLEXIBLE TRACKING MODES
Support:
Simple Mode

* Expense tracking.
* Categories.
* Basic dashboard.

Standard Mode

* Income and expenses.
* Accounts.
* Transfers.
* Budget.
* Cash flow.

Advanced Mode

* Virtual Pockets.
* Credit cards.
* Reservations.
* Investments.
* Debts.
* Receivables.
* Net worth.
* AI.
* Integrations.
* Reports.

Synchronize preferences through REST API.
Switching modes only changes visible modules and workflow complexity.
Never delete underlying financial records.
17. CUSTOMIZABLE OVERVIEW
Build a premium native financial dashboard.
Available modules:

* Liquid account balance.
* Assets.
* Liabilities.
* Net worth.
* Income.
* Expenses.
* Cash flow.
* Account summaries.
* Pocket allocations.
* Unallocated funds.
* Credit card obligations.
* Reserved funds.
* Uncovered obligations.
* Budgets.
* Daily allowance.
* Investments.
* Bills.
* Savings goals.
* Recent transactions.

Use Swift Charts.
Allow:

* Add modules.
* Hide modules.
* Reorder modules.
* Select period.
* Filter accounts.
* Filter Space.
* Hide amounts.

Retrieve authoritative calculations from the backend.
Do not use fabricated production statistics.
18. TRANSACTIONS
Support:

* Income.
* Expense.
* Transfer.
* Credit card purchase.
* Credit card payment.
* Refund.
* Debt borrowing.
* Debt repayment.
* Receivable creation.
* Receivable repayment.
* Investment purchase.
* Investment sale.
* Balance adjustment.

Provide:

* Create.
* Edit.
* Delete.
* Search.
* Filter.
* Sort.
* Duplicate.
* Split.
* Tags.
* Attachments.

Use REST API for all persistent mutations.
Show server-confirmed balances after successful operations.
Display pending status for offline operations.
Handle conflicts explicitly.
19. QUICK TRANSACTION CAPTURE
Create a native quick capture interface.
Input methods:

1. Manual.
2. Natural language.
3. Voice.
4. Receipt camera.
5. Photo library.
6. Screenshot import.
7. Share Extension.
8. Shortcuts.

All input methods produce a shared transaction draft model.
Provide fields:

* Amount.
* Currency.
* Date.
* Transaction type.
* Account.
* Optional Pocket.
* Category.
* Merchant.
* Notes.
* Attachment.
* Source.
* Confidence.

Provide editable review before confirmation unless a trusted automation workflow has been explicitly configured.
20. NATURAL LANGUAGE TRANSACTIONS
Support Indonesian natural language.
Examples:

* Tadi beli kopi 30 ribu pakai BCA.
* Kemarin bayar listrik 350 ribu.
* Gaji 8 juta masuk Mandiri.
* Beli bensin 100 ribu pakai kartu kredit.
* Transfer 500 ribu dari BCA ke DANA.

Use deterministic local parsing for simple amount expressions when appropriate.
Use shared backend Gemini extraction APIs for complex interpretation.
Support multiple transactions from one input.
Show confirmation before saving.
21. NATIVE RECEIPT OCR
Use Vision and VisionKit.
Support:

* Camera.
* Document scanner.
* Photo library.
* Receipt image.
* Invoice.
* Transfer receipt.
* Screenshot.

Extract:

* Merchant.
* Date.
* Time.
* Total.
* Items.
* Tax.
* Service charge.
* Discount.
* Payment method.
* Reference number.

Use on-device OCR where supported.
Use Gemini backend processing optionally with user authorization.
Minimize data sent to external AI providers.
Provide editable preview.
Do not automatically save uncertain OCR results.
Use the shared duplicate detection mechanism.
22. NATIVE VOICE INPUT
Use Speech and AVFoundation.
Support Indonesian language.
Provide:

* Recording indicator.
* Live or completed transcription where supported.
* Cancel.
* Retry.
* Editable transcription.
* Extracted transaction preview.

Support expressions such as:

* Hari ini beli makan 45 ribu pakai cash.
* Bayar internet 350 ribu dan bensin 100 ribu.
* Terima gaji 7 juta masuk BCA.

Handle microphone and speech permissions.
Verify on-device and network-based recognition availability.
Do not claim all languages support offline transcription.
Provide manual input fallback.
23. NATIVE SHARE EXTENSION
Implement a genuine iOS Share Extension.
Allow users to share supported:

* Screenshots.
* Receipt photos.
* Transfer proof.
* Documents.
* Text.

Example workflow:

1. User receives a mobile banking transaction confirmation.
2. User shares the screenshot.
3. Smart Finance Tracker appears as a share destination.
4. The extension securely receives the content.
5. OCR extracts transaction details.
6. A transaction draft is created.
7. User reviews and confirms through an appropriate supported interface.

Use App Groups or another supported secure sharing mechanism.
Handle extension memory and execution limits.
Do not assume an extension can freely launch its parent app.
Do not place unrestricted credentials in shared extension storage.
Prevent duplicate imports.
24. MULTI-ACCOUNT MANAGEMENT
Retrieve and manage accounts through REST API.
Support:

* Bank.
* Cash.
* E-wallet.
* E-money.
* Savings.
* Deposits.
* Other eligible assets.

Allow custom:

* Account name.
* Icon.
* Color.
* Currency.
* Opening balance.

Display:

* Actual balance.
* Pocket allocations.
* Unallocated balance.
* Transaction history.
* Reconciliation status.

Provide account creation, editing, and archiving.
Credit cards must be shown separately as liabilities.
25. UNIVERSAL VIRTUAL POCKET
Pockets must be available for all eligible accounts.
Do not restrict Pockets to BCA.
Examples:
BCA:

* Kebutuhan Harian.
* Dana Darurat.
* Pembayaran CC.

Mandiri:

* Tabungan.
* Dana Cadangan.

DANA:

* Transportasi.

Each Pocket belongs to one parent account.
A Pocket is a virtual allocation, not an additional asset.
Provide:

* Create.
* Edit.
* Rename.
* Icon.
* Color.
* Target.
* Add allocation.
* Reduce allocation.
* Move allocation.
* History.
* Archive.
* Safe deletion.

Display:

* Actual account balance.
* Total allocated.
* Unallocated funds.
* Allocation shortfall when applicable.

Use backend-calculated authoritative values.
Never silently modify allocations.
26. OPTIONAL POCKET ALLOCATION MODES
Every eligible transaction provides three optional allocation modes.
Langsung dari Pocket
Select Pocket.
Actual account balance and selected Pocket allocation decrease.
Atur alokasi manual
Actual account balance decreases.
Pocket allocations remain unchanged.
Allow later review and manual allocation adjustments.
Gunakan saldo belum dialokasikan
Actual account balance decreases.
Pocket allocations remain unchanged.
Validate sufficient unallocated funds.
Do not force a particular method.
Allow optional defaults per account.
Allow overrides per transaction.
Hide Pocket controls for accounts without Pocket functionality.
Support split funding when the backend supports it.
Show validation errors from the shared backend.
Prevent duplicate deductions.
27. INTERNAL TRANSFERS
Provide native transfer forms.
Allow:

* Source account.
* Optional source Pocket.
* Destination account.
* Optional destination Pocket.
* Amount.
* Fee.
* Notes.

Internal transfer:

* Source balance decreases.
* Destination balance increases.
* Not income.
* Not expense.

Record fees separately.
Virtual Pocket movement within one account is not an actual bank transfer.
Use distinct workflows and clear Indonesian labels.
28. CREDIT CARD MANAGEMENT
Provide native credit card overview inspired by Apple Wallet.
Display:

* Card name.
* Issuer.
* Last four digits.
* Limit.
* Used limit.
* Available limit.
* Current bill.
* Unbilled transactions.
* Statement date.
* Due date.
* Reserved funds.
* Uncovered obligations.
* Payments.

Support:

* Purchases.
* Refunds.
* Installments.
* Statements.
* Partial payments.
* Full payments.
* Interest.
* Fees.

Credit card purchase:

* Expense recorded.
* Liability increases.
* Available limit decreases.
* Bank balance unchanged.
* Pocket balance unchanged unless an explicit reservation occurs.

Never store full card number, CVV, PIN, or online banking passwords.
29. OPTIONAL CREDIT CARD FUND RESERVATION
Provide a clear optional reservation sheet after recording a CC purchase.
Options:

* Langsung sisihkan dari Pocket.
* Sisihkan nominal manual.
* Sisihkan seluruh nominal.
* Sisihkan sebagian.
* Sisihkan nanti.
* Tidak menyisihkan.

The user chooses the reservation amount.
Example:
CC purchase: Rp1.000.000.
Offer full amount, custom amount, or no reservation.
If user reserves Rp300.000:

* Expense remains Rp1.000.000.
* Liability remains Rp1.000.000.
* Reserved funds become Rp300.000.
* Uncovered obligation becomes Rp700.000.
* Actual bank balances remain unchanged.

Allow reservations from any eligible account.
If funds come from an existing Pocket, move the allocation within the same parent account.
If funds come from unallocated balance, create the reserve allocation without changing actual account balance.
Support multiple reservations over time.
Provide:

* Add reservation.
* Edit reservation.
* Cancel reservation.
* Release funds.
* Reassign reservation.
* Reservation history.

Do not automatically reserve 100%.
Reservation is not actual payment.
30. CREDIT CARD PAYMENT
Provide a separate native payment workflow.
Allow users to record actual payments using:

* Any eligible account.
* Selected Pocket.
* Unallocated funds.
* Multiple funding sources when supported.

Example:
Outstanding bill: Rp3.000.000.
Reserved funds: Rp2.500.000.
Actual payment: Rp2.500.000.
Result:

* Source account decreases Rp2.500.000.
* Selected reserve allocation decreases Rp2.500.000.
* Liability decreases Rp2.500.000.
* Remaining liability Rp500.000.
* No additional purchase expense.

Allow paying a BCA credit card from Mandiri.
The application records payments; it does not initiate bank transfers unless a separate authorized payment capability is explicitly approved.
31. BUDGETING AND FINANCIAL PERIODS
Support the same backend budgeting features as Web.
Display:

* Budget amount.
* Spent.
* Remaining.
* Percentage.
* Daily allowance.
* Remaining days.
* Spending projection.

Allow:

* Category budgets.
* Overall budgets.
* Budget rollover.
* Custom budget periods.
* Payday-based periods.
* Configurable alerts.

Example:
Salary date: 25.
Period: 25 November through 24 December.
Use backend-defined financial period rules.
Avoid different period calculations between iOS and Web.
32. SAVINGS GOALS
Support:

* Create goal.
* Target.
* Due date.
* Link account.
* Link Pocket.
* Contribution history.
* Progress.

Display actual allocated amounts.
Do not count savings allocations as additional assets.
Use the same financial goal data as Web.
33. DEBTS AND RECEIVABLES
Support:

* Borrowed money.
* Lent money.
* Due dates.
* Partial repayments.
* Full repayments.
* Reminders.
* Outstanding amounts.
* Payment history.

Use shared backend financial rules.
Do not treat principal repayment as ordinary income or consumption expense.
34. BILLS AND SUBSCRIPTIONS
Support:

* Utility bills.
* Internet.
* Insurance.
* Rent.
* Installments.
* Credit card bills.
* Streaming subscriptions.
* Software subscriptions.
* Custom recurring payments.

Display:

* Upcoming bills.
* Due dates.
* Payment status.
* Expected amounts.
* Payment history.
* Reminder preferences.

Use backend recurrence schedules.
Avoid creating duplicate recurring transactions locally.
35. SMART TRANSACTION RULES
Provide a native interface for managing shared backend automation rules.
Allow:

* Create rules.
* Edit rules.
* Enable or disable.
* Set priority.
* Preview.
* Test.
* Review execution history.

Support rules based on merchant, account, category, amount, source, sender, and transaction type.
Actions may categorize, tag, map accounts, suggest Pockets, or suggest CC reservations.
Do not silently modify fund allocations without explicit user configuration.
36. NFC E-MONEY INTEGRATION
This is a native iOS-specific feature.
Use Core NFC.
Investigate compatibility with:

* Mandiri e-money.
* BCA Flazz.
* BRI BRIZZI.
* BNI TapCash.
* Other compatible cards.

Verify:

* NFC tag technologies.
* Supported Core NFC interfaces.
* Required entitlements.
* Issuer-specific protocols.
* Publicly documented read commands.
* Hardware compatibility.
* Operating system availability.
* Card access restrictions.

Create an NFC_COMPATIBILITY.md document.
Only implement authorized read-only operations.
Do not bypass card security.
Do not attempt unauthorized card writing.
Do not implement card cloning, payment emulation, or unauthorized top-up.
Supported functionality
Where technically available:

* Detect supported card.
* Identify card type.
* Read permitted balance.
* Read permitted card metadata.
* Link card to e-money account.
* Display last scan.
* Submit scan result to shared REST API.

Do not claim a card is supported until tested with actual hardware.
Reconciliation
Previous balance: Rp100.000.
Scanned balance: Rp75.000.
Difference: Rp25.000.
Display the difference.
Allow the user to:

* Match existing transactions.
* Confirm a balance adjustment.
* Record an appropriate transaction.
* Dismiss and review later.

Do not automatically classify the difference as an expense.
Do not silently overwrite account balance.
Provide manual balance update when NFC reading is unsupported.
Synchronize accepted scan results to Web PWA.
37. BANK EMAIL INTEGRATION
Do not read user emails directly through unauthorized iOS access.
Use the shared backend email integration REST APIs.
Provide:

* Connect email account.
* OAuth authorization flow.
* Connection status.
* Bank account mapping.
* Imported transaction inbox.
* Review.
* Confirm.
* Edit.
* Ignore.
* Duplicate warnings.
* Sync request.
* Disconnect integration.

Use appropriate system browser OAuth sessions.
The backend handles provider access and email parsing.
Do not store Gmail refresh tokens locally unless explicitly required by the approved authentication architecture.
Do not request email passwords.
38. BANK NOTIFICATION AUTOMATION
Investigate documented operating system capabilities.
Do not assume iOS applications can read notifications belonging to other applications.
Do not use private APIs or bypass platform restrictions.
Where supported, implement authorized user-configured workflows.
Otherwise provide:

* Bank email integration.
* Share Extension.
* Screenshot OCR.
* Shortcuts.
* Manual input.

Document compatibility and limitations accurately.
39. INVESTMENT MANAGEMENT
Use shared investment REST APIs.
Support:

* Indonesian stocks.
* International stocks.
* Mutual funds.
* SBN.
* Bonds.
* Gold.
* Deposits.
* ETFs.
* Custom assets.

Display:

* Holdings.
* Units.
* Invested capital.
* Average cost.
* Market value.
* Realized gains.
* Unrealized gains.
* Dividends.
* Coupons.
* Fees.
* Portfolio allocation.
* Performance.

Allow:

* Add holdings.
* Record investment transactions.
* Import statements.
* Manual price update where permitted.

The backend handles external investment provider integrations.
Do not call private Bibit or Stockbit APIs.
Delayed or daily prices are acceptable.
Display price source and freshness.
Do not implement investment order execution.
40. MULTI-CURRENCY
Support the same backend currency model.
Use IDR by default.
Display:

* Original amount.
* Original currency.
* Converted amount.
* Exchange rate.
* Rate timestamp.

Use Swift Decimal or documented integer minor units.
Do not use Double for authoritative monetary calculations.
Follow backend rounding rules.
Distinguish historical transaction rates from current asset valuation rates.
41. GEMINI BYOK
Use the shared backend Gemini BYOK service through RESTful API.
Each user uses their own Gemini API key.
Provide a native AI settings screen.
Allow:

* Enable AI.
* Enter API key.
* Validate key.
* Select available supported model.
* View connection status.
* Replace key.
* Delete key.
* Configure privacy.
* Disable AI.

Submit user-entered keys only through authorized HTTPS requests.
The backend stores keys using encrypted server-side storage.
Do not retrieve the raw stored key through normal API responses.
Do not store plaintext Gemini keys in UserDefaults, SwiftData, or local files.
Do not include keys in logs or crash reports.
Do not hardcode shared developer keys.
Gemini configuration must work consistently across Web and iOS.
Core financial features must remain functional without AI.
Use backend REST API for:

* Natural language extraction.
* Receipt interpretation.
* Category suggestions.
* Merchant normalization.
* Financial assistant.
* Anomaly analysis.
* Forecast explanations.

Do not create an independent AI backend.
Do not implement MCP.
42. AI FINANCIAL ASSISTANT
Create a native conversational interface.
Support Bahasa Indonesia and English.
Example questions:

* Berapa pengeluaran saya bulan ini?
* Berapa saldo rekening saya?
* Berapa saldo Pocket Dana Darurat?
* Berapa dana yang sudah disiapkan untuk CC?
* Berapa kekurangan pembayaran CC?
* Berapa uang yang bisa digunakan sampai gajian?
* Berapa nilai portofolio investasi?

Use shared backend calculated financial data.
Show:

* Relevant financial period.
* Calculation basis.
* Data freshness.
* Assumptions.
* Uncertainty.

AI must not invent financial balances.
Require confirmation for financial record mutations.
AI must not autonomously move money, pay bills, delete records, or place investment orders.
43. INTERACTIVE SPLIT BILL
Support the shared backend split bill module.
Provide:

* Equal split.
* Item-based split.
* Percentage split.
* Custom split.
* Tax allocation.
* Service charge.
* Discounts.
* Rounding adjustment.

Allow creation of receivables for participant obligations.
Use native sharing for privacy-safe bill summaries.
Avoid duplicate expense and reimbursement calculations.
44. WHATSAPP AND TELEGRAM
Provide settings for authorized chatbot integrations supported by the backend.
Allow:

* Secure account linking.
* Connection status.
* Enable or disable.
* Review imported transactions.
* Revoke access.

The backend handles messaging provider integration.
Do not implement unauthorized mobile automation.
45. IMPORT AND EXPORT
Use native Files integration.
Support backend-approved formats:

* CSV.
* XLSX.
* PDF statements.
* Investment statements.
* Receipt images.

Provide:

* File selection.
* Upload.
* Account mapping.
* Import preview.
* Duplicate review.
* Confirmation.
* Import history.

Support report export:

* CSV.
* XLSX.
* PDF.
* JSON backup.

Use native Share Sheet.
Do not export authentication tokens or API keys.
46. OFFLINE PERSISTENCE
Use SwiftData for appropriate local caching.
Store:

* Cached accounts.
* Cached transactions.
* Cached Pocket summaries.
* Cached credit card summaries.
* Draft transactions.
* Pending operations.
* Synchronization cursors.
* Record versions.

The local database is a cache and durable offline operation store.
It is not an independent authoritative financial database.
Isolate data by user and Space.
Securely clear or protect cached data when switching accounts or logging out.
Use appropriate iOS file protection.
47. RESTFUL SYNCHRONIZATION
Use REST incremental synchronization.
Example:
GET /api/v1/sync/changes?cursor=opaque-cursor
Use the backend's actual response contract.
Support:

* Changed records.
* Deletion tombstones.
* Next cursor.
* Record versions.
* Pagination.

Submit supported queued operations through:
POST /api/v1/sync/operations
Use unique operation identifiers and idempotency keys.
Synchronization triggers may include:

* Application launch.
* Application foreground.
* Pull to refresh.
* Successful financial operation.
* Network reconnection.
* Permitted background opportunities.

Do not assume guaranteed background execution.
Do not use WebSockets.
Do not overwrite newer backend records with stale cached data.
Handle conflicts explicitly.
Display:

* Synced.
* Pending.
* Failed.
* Needs review.
* Conflict.

Provide retry and conflict resolution workflows.
48. NOTIFICATIONS
Use UserNotifications.
Support:

* Credit card due dates.
* Bills.
* Subscriptions.
* Debt repayments.
* Receivables.
* Budget warnings.
* Savings milestones.
* Pending review.
* Synchronization problems.

Use local notifications where appropriate.
Use APNs only when the required backend infrastructure and permissions exist.
Push notifications, if implemented, are delivery signals rather than the authoritative financial data transport.
Retrieve actual financial records through REST API.
Allow users to control notification categories.
Protect sensitive lock-screen information.
49. HOME SCREEN WIDGETS
Use WidgetKit.
Provide widgets for:

* Monthly spending.
* Account balance.
* Budget progress.
* Credit card obligations.
* Savings goals.
* Quick capture.

Use shared safe cached data where appropriate.
Respect widget refresh limitations.
Provide hide-balance settings.
Never expose unrelated Space information.
50. APP INTENTS, SIRI AND SHORTCUTS
Implement supported App Intents.
Potential actions:

* Tambah pengeluaran.
* Tambah pemasukan.
* Catat transaksi.
* Scan struk.
* Scan e-money.
* Buka dashboard.
* Lihat tagihan CC.
* Lihat sisa budget.
* Buka Pocket.

Use confirmation for financial mutations.
Protect access to sensitive financial data.
Provide Back Tap compatibility through user-configured Shortcuts when supported.
Do not claim the application can programmatically change Back Tap settings.
51. DEEP LINKS AND UNIVERSAL LINKS
Support secure links to:

* Transaction.
* Account.
* Pocket.
* Credit card.
* Statement.
* Budget.
* Investment.
* Space invitation.
* Transaction draft.

Coordinate Universal Links with the existing Web domain.
Validate all resource identifiers.
Require authentication and authorization.
Do not expose financial data through unprotected links.
52. NON-NEGOTIABLE FINANCIAL RULES

1. Virtual Pockets are allocations, not additional assets.
2. Pocket movements do not change actual bank balance.
3. Internal transfers are not income or expenses.
4. Credit card purchases create expenses and liabilities.
5. Credit card purchases do not reduce bank balance.
6. Pocket allocations remain optional.
7. Credit card reservations remain optional.
8. Reservation amounts are user-controlled.
9. Reservations are not actual payments.
10. Reservations do not reduce actual bank balance.
11. Credit card payments reduce cash and liabilities.
12. Credit card payments do not create duplicate expenses.
13. Investment purchases generally convert assets.
14. Debt borrowing is not ordinary income.
15. Lending creates receivables.
16. Refunds reverse appropriate financial effects.
17. Fees and interest remain separately identifiable.
18. Genuine imported transactions must not be discarded because of Pocket conflicts.
19. Authoritative calculations come from the backend.
20. Web and iOS must display consistent financial results.

Use backend validation for every confirmed financial operation.
53. FEATURE PARITY REQUIREMENT
Every platform-independent financial feature available in the unified specification must also be available in Native iOS.
Maintain FEATURE_PARITY_MATRIX.md.
For each feature, document:

* Web status.
* REST API status.
* iOS status.
* Integration status.
* Test status.
* Known limitations.

Do not mark a feature complete if only the UI exists.
Do not show unsupported production buttons as functional.
For hardware-specific features:

* NFC scan occurs on compatible iOS hardware.
* Scan data synchronizes to Web.
* Face ID is native.
* Widgets are native.
* Share Extension is native.
* Web may provide equivalent upload and review workflows.

54. DEVELOPMENT ROADMAP
Implement incrementally.
Phase 0 — Environment and API audit

* Inspect Xcode.
* Inspect available API documentation.
* Verify authentication.
* Verify backend availability.
* Create API gap analysis.
* Create architecture.
* Review design tokens.
* Review financial rules.

Phase 1 — Native foundation

* Xcode project.
* SwiftUI architecture.
* Networking.
* API configuration.
* Authentication.
* Keychain.
* Navigation.
* Design system.
* Branding.
* Light and dark modes.

Phase 2 — Core financial features

* Dashboard.
* Transactions.
* Accounts.
* Categories.
* Transfers.
* REST API integration.
* Initial synchronization.

Phase 3 — Pockets and credit cards

* Multi-account Virtual Pocket.
* Optional allocation modes.
* Credit cards.
* Statements.
* Optional reservations.
* Partial reservation.
* Cross-account reservation.
* Payments.

Phase 4 — Financial planning

* Budgets.
* Budget rollover.
* Payday periods.
* Daily allowance.
* Savings.
* Debts.
* Receivables.
* Bills.
* Subscriptions.

Phase 5 — Smart capture and AI

* Natural language.
* Native OCR.
* Native voice.
* Gemini BYOK.
* AI Financial Assistant.
* Share Extension.
* Transaction drafts.

Phase 6 — Native NFC

* Core NFC.
* Compatibility research.
* Entitlements.
* Physical card testing.
* E-money reconciliation.
* REST synchronization.

Phase 7 — Automation

* Email connection interface.
* Bank transaction review inbox.
* Smart transaction rules.
* Duplicate review.
* Supported notification workflows.

Phase 8 — Investments

* Portfolio.
* Holdings.
* Transactions.
* Pricing.
* Multi-currency.
* Net worth.

Phase 9 — Personalization

* Multiple Spaces.
* Shared Spaces.
* Tracking modes.
* Custom dashboard.

Phase 10 — Additional native capabilities

* Face ID.
* Widgets.
* App Intents.
* Siri Shortcuts.
* Back Tap compatibility.
* Universal Links.
* iPad optimization.

Phase 11 — External integration interfaces

* Split bill.
* WhatsApp settings.
* Telegram settings.
* Import.
* Export.
* Reports.

Phase 12 — Offline and data integrity

* SwiftData caching.
* Durable operation queue.
* Incremental REST synchronization.
* Conflict resolution.
* Recovery.
* Cache isolation.

Implement fundamental idempotency and concurrency protections from the first financial modules.
Phase 13 — Release preparation

* Unit tests.
* UI tests.
* API integration tests.
* Financial tests.
* Accessibility tests.
* Performance tests.
* Real-device testing.
* Security review.
* TestFlight preparation.
* App Store preparation.

55. MANDATORY TEST SCENARIOS
Create automated tests and perform real integration tests.
Test 1 — Pocket direct deduction
Initial bank balance: Rp10.000.000.
Pocket: Rp2.000.000.
Expense: Rp150.000.
Expected:

* Bank balance Rp9.850.000.
* Pocket Rp1.850.000.
* Expense Rp150.000.

Test 2 — Manual allocation
Initial bank balance: Rp10.000.000.
Total Pocket allocation: Rp8.000.000.
Expense: Rp500.000.
Expected:

* Bank balance Rp9.500.000.
* Pocket allocation Rp8.000.000.
* Unallocated balance Rp1.500.000.

Test 3 — Virtual Pocket movement
Move Rp300.000 between Pockets.
Expected:

* Bank balance unchanged.
* Total allocation unchanged.
* No income.
* No expense.

Test 4 — Credit card purchase
Purchase: Rp1.000.000.
Expected:

* Expense increases Rp1.000.000.
* Liability increases Rp1.000.000.
* Bank balances unchanged.

Test 5 — Partial reservation
Reserve Rp300.000 against Rp1.000.000 obligation.
Expected:

* Reserve Rp300.000.
* Uncovered obligation Rp700.000.
* Bank balance unchanged.

Test 6 — Actual CC payment
Pay Rp1.000.000 from reserve Pocket.
Expected:

* Bank balance decreases Rp1.000.000.
* Reserve decreases Rp1.000.000.
* Liability decreases Rp1.000.000.
* No duplicate expense.

Additional mandatory tests

* Pockets across multiple accounts.
* Cross-bank CC payment.
* Reservation cancellation.
* Refund reconciliation.
* Internal transfers.
* Investment purchases.
* Duplicate email imports.
* Duplicate offline requests.
* REST authentication expiration.
* Unauthorized access.
* Shared Space permissions.
* User cache isolation.
* Concurrent Web and iOS edits.
* Tracking mode switching.
* Gemini key isolation.
* NFC unsupported-card handling.
* Physical NFC scanning for supported cards.
* Share Extension import.
* Voice permission handling.
* Offline conflict recovery.
* Web and iOS report consistency.

Do not claim tests passed without execution.
56. SECURITY AND APP STORE PREPARATION
Implement:

* HTTPS.
* Keychain.
* Backend authorization.
* Secure OAuth flows.
* Secure local storage.
* Sensitive log redaction.
* Permission handling.
* Privacy controls.
* Account deletion.
* Data export.
* Integration revocation.

Never expose:

* Database credentials.
* Gemini keys.
* OAuth refresh tokens.
* Banking passwords.
* Card secrets.

Prepare:

* Accurate privacy descriptions.
* Required permission usage descriptions.
* Privacy manifests where applicable.
* App Store privacy information.
* Sign-in requirements.
* Required entitlements.
* Signing configuration documentation.

Review current Apple requirements before release.
Do not claim App Store approval is guaranteed.
57. DOCUMENTATION
Maintain:

* IOS_MASTER_PROMPT.md
* IOS_ARCHITECTURE.md
* API_REQUIREMENTS.md
* API_INTEGRATION.md
* FINANCIAL_RULES.md
* DESIGN_SYSTEM.md
* FEATURE_PARITY_MATRIX.md
* NFC_COMPATIBILITY.md
* SECURITY.md
* OFFLINE_SYNC.md
* TEST_PLAN.md
* DEVELOPMENT_ROADMAP.md
* PROGRESS.md
* CHANGELOG.md

Use the backend project's openapi.yaml as the API contract reference.
Document required:

* API base URLs.
* Authentication.
* Signing.
* Entitlements.
* Developer account permissions.
* Real-device requirements.
* Integration limitations.

58. DEVELOPMENT WORKFLOW
For every development phase:

1. Inspect existing implementation.
2. Review API contract.
3. Identify affected files.
4. Identify missing backend endpoints.
5. Implement a complete functional increment.
6. Build the Xcode project.
7. Run tests.
8. Fix compilation errors.
9. Fix functional errors.
10. Review simulator UI.
11. Test physical devices where necessary.
12. Update documentation.
13. Update PROGRESS.md.
14. Update FEATURE_PARITY_MATRIX.md.
15. Report blockers.

Use xcodebuild or appropriate Xcode tooling.
Never claim an untested integration is working.
Do not modify the production backend without approval.
Do not create duplicate backend functionality inside iOS.
59. FINAL DELIVERABLES
Deliver:

* Complete SwiftUI Xcode project.
* RESTful API client.
* Secure authentication.
* Reusable native design system.
* Shared branding.
* AppIcon assets.
* Native transaction capture.
* Universal Pocket management.
* Credit card management.
* Optional fund reservation.
* Financial planning.
* Investment management.
* Gemini BYOK interface.
* AI Financial Assistant.
* Native Share Extension.
* NFC integration where supported.
* Email integration interface.
* Widgets.
* App Intents.
* Offline storage.
* REST synchronization.
* Unit tests.
* UI tests.
* Integration tests.
* Setup documentation.
* TestFlight preparation.
* Known limitations.

60. FINAL NON-NEGOTIABLE REQUIREMENTS

* Genuine native SwiftUI application.
* No WKWebView wrapper.
* RESTful API only for application data communication.
* Shared backend and database.
* No direct database access.
* No independent authoritative financial engine.
* Consistent Web and iOS financial results.
* Premium UI without AI slop.
* Redesigned icons.
* Universal optional Virtual Pockets.
* Flexible direct and manual allocation.
* User-controlled CC reservation amounts.
* Separate actual CC payments.
* No double counting.
* Gemini BYOK per user.
* Native OCR.
* Native voice.
* Native Share Extension.
* NFC e-money where technically supported.
* Shared email integration.
* Investment data with delayed prices allowed.
* Multiple Spaces.
* Shared Spaces.
* Flexible tracking modes.
* Secure offline synchronization.
* Complete testing and documentation.

61. STARTING INSTRUCTION
Begin with Phase 0.
Inspect the available Xcode development environment and the shared Web backend documentation.
Read the OpenAPI contract before implementing network-dependent features.
First deliver:

1. Native project architecture.
2. API compatibility assessment.
3. Required endpoint inventory.
4. Missing backend endpoint inventory.
5. Authentication implementation plan.
6. Shared design system plan.
7. Feature parity matrix.
8. Financial calculation compatibility assessment.
9. NFC feasibility assessment.
10. Required entitlements and permissions.
11. Security architecture.
12. Detailed implementation roadmap.

Do not invent successful backend connections.
Do not mark mock data as production data.
If the backend is incomplete, use clearly identified development mocks and document missing API requirements.
Proceed through the development phases incrementally.
Build Smart Finance Tracker as a premium, reliable, native iOS client of the unified RESTful financial ecosystem.
