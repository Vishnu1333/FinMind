# FinMind — Liquid Glass, Natural Motion and High-Definition Visual Experience
## Implementation prompt for the coding agent

You are a senior product designer, frontend motion designer and full-stack engineer. Upgrade the existing FinMind application into a premium, professional financial platform with a refined **Liquid Glass-inspired** visual language, natural motion, rich financial graphics and complete light/dark themes.

This is an implementation task in the existing repository. Do not return only a design proposal, screenshots or a disconnected demo.

## 0. Repository rules and project context

Repository: https://github.com/Vishnu1333/FinMind

Use the current project stack and components:
- Next.js 16, React 19, TypeScript
- Tailwind CSS 4 and the current global CSS token system
- Lucide React and Recharts
- Python FastAPI backend
- PostgreSQL with pgvector
- Existing API client, auth/session, business scoping, ML registry and AI orchestration

Before editing:
1. Inspect the current branch, latest commits, `README.md`, `docs/FINMIND_DATASET_MODEL_ARCHITECTURE.md`, `docs/FINMIND_FRONTEND_AI_REFRESH_MASTER_PROMPT.md`, `frontend/src/app/globals.css`, AppShell, shared UI components, all page routes and backend API contracts.
2. Create a new feature branch from the current approved development branch. Do not commit directly to `main`.
3. Capture baseline lint/build/test results and list all existing routes and shared components.
4. Preserve working business logic and API response contracts. Do not replace live data with mock data.
5. Do not restore the removed email OTP / Gmail SMTP feature. Current authentication must remain based on the mechanism actually present in the repository.

## 1. Design vision: FinMind Ocean Glass

Create a premium banking experience that feels:
- Fluid, luminous, calm and tactile.
- Modern and dimensional without looking like a gaming dashboard.
- Naturally animated, not constantly moving.
- Visually rich, but highly readable and trustworthy.
- Inspired by the material quality and interaction principles of macOS 27 Liquid Glass, while remaining an original FinMind design.

Use the concept **Ocean Glass**: light blue atmospheric backgrounds, soft white surfaces, deep navy financial typography, restrained blue light, layered glass navigation, and subtle specular highlights.

Do not copy Apple's logos, product UI screenshots, icons, or proprietary artwork. This is a web implementation inspired by public design principles, not a native macOS app and not Apple's official Liquid Glass implementation. Recreate the visual qualities with standards-based CSS, SVG and the project's existing frontend stack.

## 2. Liquid Glass materials — use hierarchy, not glass everywhere

Create reusable material tokens and components:
- `glass-regular`: moderately translucent, softly blurred material for navigation and floating controls.
- `glass-tinted`: blue-tinted glass for selected controls and high-priority interactive surfaces.
- `glass-clear`: use sparingly over visually rich gradients or charts; never place small text over uncontrolled busy backgrounds.
- `glass-border`: a very subtle edge highlight.
- `glass-specular`: a soft top/edge light reflection.
- `glass-shadow`: realistic multi-layer depth, not a dark heavy shadow.
- `glass-highlight`: a slow, subtle light sweep used only on a few hero/control elements and only when motion is allowed.

### Correct placement

Use the glass material mainly for the **functional layer**:
- Top navigation/header and compact toolbar.
- Sidebar or floating navigation surface.
- Search/command bar and AI assistant launcher.
- Dropdowns, popovers, command palette, tooltips and contextual menus.
- Floating action controls and selected interactive chips.
- Dialog headers and small interactive panels.

Keep the **data/content layer** readable and mostly solid:
- KPI cards with financial values.
- Transaction tables.
- Long-form text and document content.
- Chart plotting surfaces and data labels.
- Forms and dense analytical tables.
- Dataset and model comparison tables.

Do not put a translucent blur on every card. Do not reduce text contrast to make glass look stronger. The user must read every currency value and chart label immediately.

### Suggested CSS material foundation

Adapt the values to the actual design tokens and test in both themes; do not blindly paste without visual QA.

```css
.glass-surface {
  background: color-mix(in srgb, var(--surface-glass) 76%, transparent);
  -webkit-backdrop-filter: blur(22px) saturate(155%);
  backdrop-filter: blur(22px) saturate(155%);
  border: 1px solid var(--glass-edge);
  box-shadow:
    inset 0 1px 0 var(--glass-top-highlight),
    0 10px 32px var(--glass-shadow);
}

.glass-tinted {
  background:
    linear-gradient(135deg, var(--glass-tint-start), var(--glass-tint-end));
  -webkit-backdrop-filter: blur(26px) saturate(170%);
  backdrop-filter: blur(26px) saturate(170%);
}

@supports not ((backdrop-filter: blur(1px))) {
  .glass-surface,
  .glass-tinted {
    background: var(--surface-elevated-opaque);
  }
}
```

Treat these as a starting pattern. Define theme variables for every material property. Provide an opaque fallback when backdrop-filter is unsupported or disabled. Avoid expensive SVG displacement filters, massive stacked blurs or full-screen WebGL just to imitate glass.

## 3. Colour system and themes

### Light theme — airy ice blue and white

Use a consistent token palette similar to:
- Canvas: `#F2F7FC`
- Content surface: `#FFFFFF`
- Elevated surface: `#F8FBFF`
- Blue mist: `#E8F2FF`
- Glass tint: translucent pale blue/white
- Primary blue: `#2878E8`
- Deep navy text: `#10243D`
- Secondary text: `#63758B`
- Borders: `#DCE7F2`
- Positive: accessible emerald
- Negative: accessible red
- Warning: accessible amber

### Dark theme — midnight ocean

Use:
- Canvas: `#071321`
- Content surface: `#0D1B2B`
- Elevated surface: `#12243A`
- Blue glass tint: translucent navy/blue
- Primary blue: `#78B7FF`
- Main text: `#EEF5FD`
- Secondary text: `#A8B9CC`
- Borders: `#263E57`
- Accessible semantic positive/negative/warning colours.

The dark mode must be a complete design, not a CSS invert. Every route, chart, popup, dropdown, focus ring, skeleton, upload area, table, tooltip, modal and empty/error state must be deliberately styled for both themes.

Provide Light / Dark / System mode. Persist the setting and avoid a flash of the wrong theme on first paint. Ensure chart palettes and SVG diagrams update with the theme.

## 4. Natural motion system — rich but purposeful

Use multiple motion styles, but keep a coherent timing and easing system.

### Timing and easing
- Micro interaction: 120–180 ms.
- Small component transition: 180–260 ms.
- Panel/overlay transition: 240–360 ms.
- Chart/diagram reveal: 500–900 ms once on entry.
- Use natural cubic-bezier easing, gentle spring-like settle and no abrupt snapping.
- Do not animate every element at once. Use staggered reveals with short delays.

### Motion behaviours to implement

1. **Page navigation:** subtle cross-fade plus a small 6–10 px settle; do not make navigation feel slow.
2. **Glass toolbar:** a gentle depth/edge response as the user hovers or focuses controls.
3. **Buttons:** subtle press compression and spring release; do not bounce excessively.
4. **Sidebar:** smooth active indicator and refined expand/collapse transition.
5. **Dropdowns and command surfaces:** fluid scale/fade from their trigger with correct focus handling.
6. **KPI values:** animate number changes only when data changes; respect reduced motion and avoid repeatedly counting on every render.
7. **Charts:** draw lines and bars on first viewport entry, then remain still. Avoid continuous loops.
8. **Forecast line:** animate actual-to-predicted transition with a clear dashed forecast boundary and confidence/range band only if the API supplies such a band.
9. **Anomaly cards:** one subtle highlight when newly flagged; never make warnings pulse forever.
10. **AI assistant:** refined typing indicator and streaming text reveal only if the backend/provider supports streaming. Maintain immediate display of verified tool results.
11. **Document pipeline:** show sequential progress for upload, extraction, chunking and indexing only when each state is truly reported by the backend.
12. **Intelligence Lab diagrams:** animate data-flow paths and node reveals on scroll; provide a static readable state after animation.
13. **Theme switching:** short cross-fade between tokens, no flashing or full-page white flash.
14. **Loading and skeletons:** subtle gradient shimmer, with reduced-motion fallback.
15. **Hover depth:** a few pixels of lift and shadow refinement for interactive controls only; do not make large cards float dramatically.

### Natural pointer response

For desktop pointer devices only:
- Add very subtle cursor-reactive specular highlights on selected hero glass surfaces or the AI command dock.
- Constrain the highlight to a small, low-opacity radial gradient.
- Use CSS variables updated through requestAnimationFrame or a low-frequency pointer handler with cleanup.
- Do not track pointer movement across every card.
- Disable pointer effects on coarse pointers, touch devices and reduced-motion mode.
- Do not make the interface depend on hover for any critical action.

## 5. Signature FinMind graphics

Build original, high-definition visual assets with SVG and Recharts. The graphics should explain financial intelligence, not just decorate the page.

### A. FinMind hero / dashboard backdrop
- Subtle layered blue radial light and flowing translucent ribbons.
- Very low contrast behind the content.
- Slow atmospheric movement, no distracting particle storms.
- Use a static gradient fallback for reduced motion and lower-powered devices.

### B. Financial overview
- Crisp cash-flow line chart with clear zero baseline and date labels.
- Animated line draw on initial entry only.
- Income/expense comparison bars with visually distinct semantic colours.
- Spending donut with a clean center total and readable category legend.
- Tooltips should use glass only as a compact floating control with strong contrast.

### C. Forecasting visuals
- Actual historical line transitioning into a dashed GRU forecast line.
- Forecast horizon tabs (14 / 30 / 60 / 90 days) with a smooth active indicator.
- Display selected model, model version, training provenance and real measured error.
- Do not invent a confidence interval or uncertainty band unless the backend provides it.
- Keep the metric labels accurate: scaled MAE is not currency; R² is not accuracy percentage.

### D. Dataset-to-model constellation
In the Intelligence Lab, create a polished interactive data map:
- Six dataset nodes.
- Three separate workflow lanes: Forecasting, Fraud/Anomaly, Credit Risk.
- Animated connecting paths that show which dataset belongs to which task.
- Model nodes for the relevant candidates.
- Show which artifacts are live-served, experimental or artifact-only.
- Never depict all six datasets as one combined model.

### E. Model architecture illustrations
Create clean vector diagrams for:
- RNN sequence flow.
- LSTM gates and memory path.
- GRU update/reset gates.
- Isolation Forest branching.
- HistGradientBoosting ensemble concept.
- Logistic Regression decision boundary concept.
- Forecast model registry and inference path.

Use simple labels and concise explanations; diagrams must be understandable at presentation size and mobile width.

### F. Anomaly detection
- Use a restrained amber/red focus accent for flagged items.
- Provide a small animated ring or edge highlight once when a new item appears.
- Include human-readable reasons and evidence.
- Always explain: an anomaly is a prompt to review, not proof of fraud.

### G. RAG and document intelligence
- Create a refined document-processing pipeline illustration.
- Show upload → extraction → classification → chunking → embeddings → retrieval → evidence validation.
- Progress must come from actual backend state. Do not animate through fictitious completed steps.
- The current UI advertises PDF/TXT and a 5 MB limit; inspect server validation before stating the supported backend formats as final truth.
- Do not show fabricated processed documents or fake successful RAG responses.

### H. FinMind AI
- Create a premium assistant panel with a softly illuminated glass command dock.
- Use subtle animated routing paths from user request to privacy gate, intent resolver, authorized tools and verified result.
- Make local privacy mode clearly visible.
- Show whether the response came from a verified backend tool, deterministic fallback, Gemini or Ollama, using real metadata.
- The assistant must not invent balance, spending, transaction, forecast or model metrics to improve perceived speed.

## 6. FinMind page-by-page visual requirements

Upgrade all existing routes without removing functionality:

- Dashboard: premium glass navigation, solid readable KPI cards, chart reveal, contextual financial insights.
- Accounts: clear account panels, balance hierarchy and recent activity.
- Transactions: fast filters, compact responsive table, category chips and polished empty/loading/error states.
- Cards: secure card visuals, careful confirmation for irreversible actions.
- Cash Flow: high-resolution daily trend, income/expense bars and clearly labelled runway estimate.
- Analytics: refined donut, category ranking, merchant chart and weekly comparisons.
- Predictions: actual/forecast line, horizon switcher and model provenance.
- Anomalies: explainable reason chips, evidence and review workflow.
- Documents: glass upload control and real progress/status; content area remains solid and readable.
- Ask Documents: clear retrieval state and evidence citations.
- FinMind AI: premium command center, verified tool calls, local privacy mode.
- Notifications, Help Desk and Settings: consistent components and theme-aware controls.
- Intelligence Lab: dedicated model/dataset/architecture explorer with interactive diagrams.

Do not change existing route URLs without a migration plan and redirects. All navigation items must lead to working pages.

## 7. Technical implementation constraints

- Use existing dependencies where possible. Inspect package.json before adding a motion library.
- Prefer CSS transitions/animations for simple effects; use the Web Animations API only where useful and keep cleanup safe in React.
- Do not add a large dependency for one visual effect.
- Do not animate large blur layers or filters continuously; animate transforms and opacity instead.
- Use GPU-friendly transforms and avoid layout thrashing.
- Lazy-load complex SVG illustrations and charts below the fold.
- Respect responsive breakpoints and device pixel ratio for crisp graphics.
- Keep all key financial text selectable and accessible.
- Do not use raster screenshots as fake UI assets when the interface can be rendered from actual components.
- Avoid excessive gradient borders, neon glows, rainbow gradients and glass-on-glass stacking.
- Use semantic HTML, keyboard navigation, visible focus styles and appropriate ARIA labels.

## 8. Accessibility and visual integrity

This section is mandatory.

- Respect `prefers-reduced-motion: reduce`: remove parallax, pointer-reactive lighting, morphing, animated chart draws and nonessential transitions.
- Respect `prefers-reduced-transparency` where supported, plus a user-level “Reduce transparency” option if practical.
- Provide opaque or more-tinted material fallbacks when transparency is reduced.
- Maintain WCAG 2.2 AA contrast for text and essential controls.
- Never place small financial numbers over a moving/refraction background.
- Do not use colour alone for income, expenses, anomaly severity or model status; include labels/icons.
- Ensure controls have clear hover, focus, pressed, disabled and loading states.
- Test touch interactions; avoid hover-only information.
- Ensure animations do not block controls or delay financial actions.

## 9. Performance requirements

- Profile before and after the redesign.
- Avoid full-screen canvas, WebGL or continuous shader effects unless there is a measured reason.
- Limit active animation count, especially on the dashboard.
- Pause offscreen animations with IntersectionObserver when applicable.
- Use `will-change` sparingly and remove it when animation finishes.
- Avoid expensive backdrop-filter on large scrolling content areas; reserve it for compact functional layers.
- Use image/SVG optimisation and lazy loading.
- Prevent layout shift and unnecessary rerenders.
- Check mobile CPU/GPU performance as well as desktop.

## 10. Preserve real backend and AI behaviour

The redesign must not break or fake existing backend behaviour.

- Keep the existing FastAPI API contracts and typed frontend client.
- Keep business_id derived from the authenticated session/token, never from user-provided prompt text.
- Keep model inference artifact-backed; do not train a model during an API request.
- Keep financial calculations in trusted backend tools/services.
- Simple intents should use deterministic backend tools without unnecessary LLM calls.
- Gemini is a language inference provider, not a model trained on the six FinMind datasets.
- Ollama is the local inference option for privacy-sensitive requests.
- Privacy-sensitive requests must not reach a cloud provider.
- Never restore OTP/Gmail SMTP.
- Never expose secrets in frontend variables or commit them to Git.

## 11. Verification and acceptance criteria

Do not call the work complete until all are addressed:

1. All existing routes work and the navigation is consistent.
2. Light, Dark and System themes work on every route.
3. Glass components are limited to the correct functional layer; content remains readable.
4. Buttons, filters, menus, dialogs and forms remain fully interactive.
5. All animations have a reduced-motion fallback.
6. Transparency reduction produces readable opaque/tinted surfaces.
7. Charts display real backend data and correct units.
8. No placeholder numbers or fake upload/AI success messages are introduced.
9. Test responsive widths: 360 px mobile, 768 px tablet, 1280 px desktop and wide desktop.
10. Test keyboard-only navigation, visible focus and screen-reader labels.
11. Run frontend lint and production build.
12. Run relevant backend tests if any backend logic was changed.
13. Check browser console/network errors.
14. Compare performance before/after: initial render, interaction responsiveness, chart render, and long-task count.
15. Confirm that the page remains comfortable to use for at least several minutes; no constant distracting movement.
16. Confirm no OTP code, routes, SMTP settings or email verification UI have been reintroduced.

## 12. Deliverables

- Implement the upgraded FinMind experience in the existing project.
- Add reusable Liquid Glass-inspired material tokens/components.
- Add the natural motion system and reduced-motion support.
- Add theme-aware SVG graphics and financial chart refinements.
- Upgrade the Intelligence Lab data/model diagrams.
- Update technical documentation with the final implementation decisions.
- Provide a changed-file summary, test results and before/after performance observations.
- Work on a feature branch and open a pull request to `main`; do not auto-merge.

**Final quality bar:** FinMind should feel like a carefully crafted, next-generation financial product: glass where controls float, solid clarity where money and evidence matter, fluid but quiet motion, beautiful charts, and trustworthy AI. The design must be naturally expressive—not a collection of random effects.
