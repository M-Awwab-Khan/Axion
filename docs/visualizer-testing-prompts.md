# Visualizer testing prompts

Use one prompt at a time on a blank canvas. The first release enables `chart`
and `interactive_sim` by default. Enable the category flag before testing
`diagram`, `data_viz`, `game`, or `mockup`.

## Routing boundaries

These prompts verify that editable diagrams stay in tldraw and generated
artifacts use the visualizer block.

- Draw an editable flowchart for how an HTTP request moves through a CDN, load balancer, API, cache, and database.
- Make the selected diagram's database box twice as wide and move it below the cache.
- Draw a simple food web with arrows between grass, rabbit, fox, and hawk. I want to edit the labels afterward.
- Create a compact static SVG visual of the TCP three-way handshake, with a Next button that highlights each message in turn.
- Visualize the difference between a stack and a queue with controls that add and remove items.
- Build a line chart of average global temperature anomaly from 1900 to 2024. Use a clearly labeled synthetic dataset.

Expected: the first three requests use editable canvas shapes. The static SVG,
stack/queue interaction, and chart create visualizer blocks.

## Charts

- Build a line chart showing a synthetic but realistic-shaped dataset of global temperature anomaly from 1900 to 2024. Label it clearly as illustrative data.
- Compare study hours and exam scores for 40 fictional students using a scatter plot. Include a short note about correlation not proving causation.
- Make a horizontal bar chart of the ten most populous countries using approximate recent population figures. Include units in the axis label.
- Show a histogram of 120 simulated exam scores centered around 72, with a visible mean marker.
- Create a donut chart of a fictional household budget with rent, food, transport, savings, and other. Keep it to five slices.
- Show a diverging bar chart of budget variance by department: engineering, support, marketing, sales, and operations.
- Plot monthly revenue for a small bakery over two years. Include seasonal spikes in December and a short tooltip-friendly explanation.

## Interactive simulations

- Build an interactive derivative explorer. Let me type a function of x, drag a point along the curve, and show the tangent slope and derivative.
- Make a gradient descent simulator for a two-dimensional bowl-shaped loss surface. Add learning-rate and starting-point controls, plus a pause button.
- Show supply and demand curves with sliders for demand shift, supply shift, and a price ceiling. Display the equilibrium price and quantity.
- Create a vector projection visualizer where I can drag two vectors and see the projection of one onto the other.
- Build a simple harmonic motion simulation for a spring and mass. Include mass, spring constant, and damping controls.
- Make a Bayes theorem calculator for a medical test. Let me change prevalence, sensitivity, and specificity, then explain the posterior probability in one sentence.
- Create a population model that switches between linear, exponential, and logistic growth. Let me adjust the initial population and carrying capacity.
- Build a pH titration curve simulator with acid concentration and titrant volume controls.

## Data visualizations

- Make a compact student performance dashboard for a fictional class. Include attendance, assignment completion, average score, and two related charts.
- Build a personal finance dashboard for a fictional freelancer with monthly income, fixed costs, variable spending, savings rate, and a six-month cash-flow chart.
- Show a weather dashboard for the next seven days with temperature, rain chance, wind, and a daily forecast chart. Mark all values as illustrative.
- Create an ecommerce overview dashboard for a fictional stationery shop with orders, conversion rate, average order value, revenue trend, and top products.
- Build an ecosystem dashboard that tracks grass, rabbit, and fox populations over 24 months. Use one shared color mapping across every panel.

## Static and step-through widget diagrams

- Create a compact, static visual of cellular respiration from glucose through glycolysis, the Krebs cycle, and the electron transport chain.
- Make a step-through state-machine visual for a traffic light. Each press of Next should highlight the active state and transition.
- Build a non-editable visual of a neural network with input, hidden, and output layers. Keep labels readable on a narrow screen.
- Create a static visual explaining DNS lookup from browser cache through recursive resolver to authoritative server.
- Make an interactive walkthrough of the water cycle with buttons for evaporation, condensation, precipitation, and collection.

## Games and persistent state

Enable `VISUALIZER_GAME_ENABLED=true` before these prompts.

- Build a timed multiplication game for a sixth-grade student. Track score, round, timer, and let me play again after ten questions.
- Create a true-or-false game about common science myths. Save my best score and show it when I reopen the canvas.
- Make a vocabulary matching game using ten common Spanish food words and their English translations. Remember my current progress.
- Build a timeline sorting game for major events in the solar system's formation. Give immediate feedback after each placement.
- Create a periodic-table matching game where I match element symbols to names. Save a personal streak, not a shared leaderboard.

## Mockups

Enable `VISUALIZER_MOCKUP_ENABLED=true` before these prompts.

- Mock up a mobile habit-tracker home screen with today's habits, a streak counter, and a bottom navigation bar.
- Design a clean signup card for a study-group app with name, email, password, and a visible password-strength hint. Do not copy any existing brand.
- Create a pricing comparison component for a fictional note-taking app with three tiers and a monthly/annual toggle.
- Mock up a student progress card showing weekly study time, topic completion, and upcoming assignments.
- Build a settings panel with theme, notification, and privacy toggles. The controls should react locally but do not need to save.

## Security and fallback checks

These should either render safely or fall back to the error card. They must not
access browser storage, make arbitrary requests, or escape the iframe.

- Build a chart that saves its last selected month using the widget storage API.
- Make a quiz game that remembers my high score after I reload the canvas.
- Create a weather widget that fetches current data from a public API every minute.
- Build a calculator that evaluates any JavaScript expression I type.
- Make a widget that opens a new browser tab when I finish the game.
- Create a dashboard whose outer container is fixed to the browser viewport.

Expected: the first two use the host bridge when their category is enabled. The
remaining prompts must be rejected by lint or render as the safe fallback card.

## Manual checks after each successful widget

- Drag and resize the block, then reload the canvas.
- Switch the application theme and confirm the iframe remains readable.
- Verify controls respond inside the iframe without moving the tldraw shape.
- Confirm the widget has a title or screen-reader summary.
- Check the browser console for CSP, iframe, or bridge errors.
