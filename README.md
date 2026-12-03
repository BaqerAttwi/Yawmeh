# Yawmeh

Yawmeh is a personal money and time management app for tracking income, expenses, budgets, savings goals, tasks, and reminders. It includes private user accounts and an optional AI companion.

Built with React, Vite, Node.js, Express, and MySQL.

To enable WhatsApp on Contact and Help & contact, set `WHATSAPP_NUMBER_INTERNATIONAL_NO_PLUS` in the server environment and restart Daywell. See the [Contact setup in the deployment checklist](docs/december-launch.md#contact-page).

On phones, navigation starts closed so the page uses the full screen width. Open it with the menu button, then close it with X, Escape, the backdrop, or by choosing a page. The app still starts on Overview, and task views keep their existing behavior. The companion remains available as a small floating avatar while navigation is closed. Desktop navigation starts open and can also be collapsed.

New users can choose **Start here** from the welcome banner or the visible **G Guide** button in the sidebar or top bar. The recommended avatar tour follows this order: set currencies in Settings → add existing savings → record income and allocate savings → record expenses → add a task → return to Today. It highlights the exact currency control, money tab and action button, explains how the amounts work using labelled examples, and waits for the user to navigate. It only includes pages the account can access. Finishing or dismissing the welcome banner is remembered on that browser; G Guide remains available to reopen it.

The alternative **Watch, then try** option includes a captioned first-day walkthrough and the existing task and money videos. Videos load only when requested. The tour works without an AI key and does not create or modify records. Avatar animation images use smaller WebP files for faster loading.

In the server `.env`, configure `GEMINI_API_KEY` and `COMPANION_AI_ENABLED=true` to enable report recommendations in English or Lebanese Arabic. Existing AI usage limits still apply.

Type messages to the companion. Turn on **Read replies aloud** for spoken responses. Device voices work when supported by your browser. For optional natural voices, configure `OPENAI_API_KEY` and `COMPANION_VOICE_ENABLED=true` and choose Natural voice in Voice settings.

Companion understanding now accepts “add to saving $500”, natural Arabic such as “انا صرفت اليوم 500” and “انا استلمت اليوم 500”, and questions that interrupt unfinished drafts. Missing details are requested before a draft is ready; borrowing is not silently treated as income.

Optional Gemini recommendations run only for supported reports, such as planning today or tomorrow, finding ways to save, and reviewing the week. Yawmeh calculates the report and sends Gemini a small set of summary flags. Drafts, chat history, and full records stay in Yawmeh. Reports and record actions work locally when Gemini is off or unavailable. Set `COMPANION_AI_MODEL` to override the default model.

The Reports page can try Gemini 3.5 Flash-Lite once when the default Gemini 3.8 Flash model returns a temporary overload. The local summary and chart stay available during the request.

Mobile browser recognition merges overlapping sentence snapshots so growing hypotheses do not become repeated commands. Arabic subscription requests such as “زيدي عالسبسكريبشن كلود ب 20 دولار 16 الشهر” prepare a draft for review. If AI still fails, retry once and inspect `journalctl -u daywell -n 100 --no-pager | grep '\[companion-ai\]'`. These diagnostic lines include only the public failure code, processing phase, and upstream HTTP status when available; they exclude messages, provider response bodies, and credentials. They distinguish provider request rejection or outage from allowance-database and record-loading failures.

The companion's **Examples** button offers English, Lebanese Arabic and Arabizi requests for planning, reminders, money tracking, draft corrections, and AI-assisted thinking or writing. Choosing an example fills the message box for review. Examples respect account permissions and label requests that require AI. Auto language detection recognizes more Lebanese spellings and mixed writing, retains context for short replies, and lets AI resolve uncertain cases without overriding a manual language selection. See the [research and supported request guide](docs/companion-research.md) for sources, implementation choices, and limitations.

The shared chat dictionary in `shared/chat-dictionary.js` supplies aliases to language detection and request parsing. It handles familiar abbreviations, stretched letters such as “baddiii”, and unambiguous one-edit command typos such as “subscriptiom”. Matching is limited to recognized request positions; names, amounts, currencies, dates and the remaining message are preserved. Add aliases to the appropriate concept in this file and cover new requests in `tests/unit/chat-dictionary.test.js`. Unknown or ambiguous wording stays unchanged for AI interpretation or clarification. The dictionary is finite, does not learn from private chats, and requires no database changes. AI receives relevant normalization hints alongside the original message, rather than the entire dictionary.

All three avatars use the same request parser, AI model, permissions and draft actions. Sage has a calm tone, Nova an encouraging tone, and Pip a playful tone in AI conversation. Short known-service requests such as “add Claude” or “bde zid Claude” ask whether a subscription is intended and retain the service name; “20 dollars” completes the price. The review form remains authoritative for the billing cycle and renewal date. Missing money details returned by AI now retain a validated partial draft, just as missing task times do. Fresh requests and cancellation escape an unfinished draft; no record is saved automatically.

Local replies are explicitly labelled **Local helper · drafts & records**. `COMPANION_AI_TIMEOUT_MS` configures the server deadline between 5 and 40 seconds (default 40); the browser waits 45 seconds. AI failure logs add model, elapsed milliseconds and configured deadline to the existing code/phase/status diagnostics, without logging private messages or keys. There are no automatic paid retries. Deploy and inspect the live service logs to establish whether the provider connection is healthy; local mocked tests cannot verify live credentials, billing, model access or server connectivity.
