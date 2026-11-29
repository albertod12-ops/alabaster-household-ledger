// Alabaster — seed data for the Mercer household, September–November 2026.
// Every figure on the site is derived from these arrays, never hard-coded twice:
// the seed check (check.mjs) re-adds them and fails the build if a total drifts.
// Amounts are US dollars. "Today" in the story is 26 November 2026.

export const HOUSEHOLD = {
  name: 'The Mercer Household',
  month: 'November 2026',
  today: '2026-11-26',
  members: 'Maya & Tom Mercer, two children',
};

// Monthly income. Zero-based plan: income 6400, assigned 5860, ready to assign 540.
export const INCOME = [
  { source: 'Salary — Maya, school office', amount: 5200 },
  { source: 'Freelance — Tom, weekend joinery', amount: 1200 },
];

// Budget envelopes. group is needs / wants / future (the 50/30/20 gauge).
// budget = assigned dollars for November. spent comes from TRANSACTIONS.
export const ENVELOPES = [
  { id: 'housing', label: 'Housing', group: 'needs', budget: 1850 },
  { id: 'groceries', label: 'Groceries', group: 'needs', budget: 720 },
  { id: 'utilities', label: 'Utilities', group: 'needs', budget: 260 },
  { id: 'transport', label: 'Transport', group: 'needs', budget: 340 },
  { id: 'insurance', label: 'Insurance', group: 'needs', budget: 310 },
  { id: 'school', label: 'School & childcare', group: 'needs', budget: 480 },
  { id: 'dining', label: 'Dining out', group: 'wants', budget: 240 },
  { id: 'fun', label: 'Fun & streaming', group: 'wants', budget: 140 },
  { id: 'clothing', label: 'Clothing', group: 'wants', budget: 120 },
  { id: 'emergency', label: 'Emergency fund', group: 'future', budget: 400 },
  { id: 'sinking', label: 'Sinking funds', group: 'future', budget: 360 },
  { id: 'extra-debt', label: 'Extra debt payment', group: 'future', budget: 400 },
  { id: 'retirement', label: 'Retirement', group: 'future', budget: 240 },
];

// One row per purchase: [date, envelope, note, dollars].
// November totals: housing 1850, groceries 748.05, utilities 262.50,
// transport 278.40, insurance 310, school 480, dining 137.25, fun 43, clothing 86.
// Day-to-day November spending: $4,195.20.
export const TRANSACTIONS = [
  ['2026-11-01', 'housing', 'November rent — Maple Court', 1850],
  ['2026-11-02', 'transport', 'Monthly transit pass', 120],
  ['2026-11-03', 'groceries', 'Weekly shop — Aldi', 142.5],
  ['2026-11-04', 'transport', 'Fuel — Shell', 68],
  ['2026-11-05', 'school', 'After-school programme, term fee', 480],
  ['2026-11-06', 'dining', 'Dinner — Trattoria Roma', 42],
  ['2026-11-07', 'groceries', 'Weekly shop — Aldi', 128.4],
  ['2026-11-08', 'utilities', 'Electric — City Power', 142],
  ['2026-11-09', 'fun', 'Cinema — family night', 28],
  ['2026-11-11', 'groceries', 'Weekly shop — Market Street', 156.2],
  ['2026-11-12', 'utilities', 'Internet — Fibre 100', 79],
  ['2026-11-12', 'transport', 'Fuel — Shell', 52.4],
  ['2026-11-13', 'dining', 'Takeaway — Thai Orchid', 58.5],
  ['2026-11-15', 'groceries', 'Weekly shop — Aldi', 98.75],
  ['2026-11-15', 'utilities', 'Water — City Water', 41.5],
  ['2026-11-17', 'clothing', 'Winter coats — kids', 86],
  ['2026-11-19', 'groceries', 'Weekly shop — Market Street', 134.9],
  ['2026-11-20', 'transport', 'Fuel — Shell', 38],
  ['2026-11-21', 'dining', 'Lunch — Bistro Verde', 36.75],
  ['2026-11-22', 'insurance', 'Home + auto premium', 310],
  ['2026-11-23', 'groceries', 'Top-up shop — Aldi', 87.3],
  ['2026-11-24', 'fun', 'Streaming — annual plan', 15],
  // October — day-to-day spending $4,113.25.
  ['2026-10-01', 'housing', 'October rent — Maple Court', 1850],
  ['2026-10-02', 'transport', 'Monthly transit pass', 120],
  ['2026-10-03', 'groceries', 'Weekly shop — Aldi', 138.2],
  ['2026-10-05', 'school', 'After-school programme, term fee', 480],
  ['2026-10-06', 'transport', 'Fuel — Shell', 64.2],
  ['2026-10-08', 'groceries', 'Weekly shop — Aldi', 121.6],
  ['2026-10-08', 'utilities', 'Electric — City Power', 138.5],
  ['2026-10-09', 'dining', 'Dinner — Casa Verde', 48.25],
  ['2026-10-10', 'fun', 'Cinema — family night', 28],
  ['2026-10-12', 'utilities', 'Internet — Fibre 100', 79],
  ['2026-10-14', 'groceries', 'Weekly shop — Market Street', 149.8],
  ['2026-10-16', 'groceries', 'Weekly shop — Aldi', 104.4],
  ['2026-10-16', 'utilities', 'Water — City Water', 38.2],
  ['2026-10-16', 'dining', 'Takeaway — Thai Orchid', 61],
  ['2026-10-18', 'fun', 'Board game — The Settlers', 22],
  ['2026-10-19', 'transport', 'Fuel — Shell', 58.9],
  ['2026-10-20', 'groceries', 'Weekly shop — Market Street', 96.1],
  ['2026-10-21', 'clothing', 'School shoes — kids', 64.5],
  ['2026-10-22', 'insurance', 'Home + auto premium', 310],
  ['2026-10-24', 'dining', 'Lunch — Bistro Verde', 29.5],
  ['2026-10-25', 'fun', 'Music — monthly plan', 15],
  ['2026-10-26', 'groceries', 'Top-up shop — Aldi', 96.1],
  // September — day-to-day spending $3,986.90.
  ['2026-09-01', 'housing', 'September rent — Maple Court', 1850],
  ['2026-09-02', 'transport', 'Monthly transit pass', 120],
  ['2026-09-03', 'school', 'After-school programme, term fee', 480],
  ['2026-09-04', 'groceries', 'Weekly shop — Aldi', 131.4],
  ['2026-09-07', 'transport', 'Fuel — Shell', 71.5],
  ['2026-09-08', 'utilities', 'Electric — City Power', 151.2],
  ['2026-09-09', 'groceries', 'Weekly shop — Aldi', 118.9],
  ['2026-09-11', 'dining', 'Dinner — Casa Verde', 52.4],
  ['2026-09-12', 'fun', 'Cinema — family night', 28],
  ['2026-09-12', 'utilities', 'Internet — Fibre 100', 79],
  ['2026-09-15', 'groceries', 'Weekly shop — Market Street', 142.6],
  ['2026-09-17', 'utilities', 'Water — City Water', 44.6],
  ['2026-09-19', 'clothing', 'Autumn jackets — kids', 112.75],
  ['2026-09-20', 'transport', 'Fuel — Shell', 49.8],
  ['2026-09-21', 'groceries', 'Weekly shop — Aldi', 97.3],
  ['2026-09-22', 'insurance', 'Home + auto premium', 310],
  ['2026-09-25', 'dining', 'Lunch — Bistro Verde', 44],
  ['2026-09-26', 'fun', 'Music — monthly plan', 15],
  ['2026-09-27', 'groceries', 'Top-up shop — Aldi', 88.45],
];

// Recurring bills for the December cycle. paid=false until the household
// marks one paid on the Bills page; that toggle updates every total live.
export const BILLS = [
  { id: 'rent', label: 'Rent — Maple Court', amount: 1850, due: '2026-12-01', paid: false },
  { id: 'electric', label: 'Electric — City Power', amount: 142, due: '2026-12-08', paid: false },
  { id: 'internet', label: 'Internet — Fibre 100', amount: 79, due: '2026-12-12', paid: false },
  { id: 'water', label: 'Water — City Water', amount: 68, due: '2026-12-15', paid: false },
  { id: 'phone', label: 'Phones — two lines', amount: 120, due: '2026-12-18', paid: false },
  { id: 'insurance', label: 'Home + auto premium', amount: 310, due: '2026-12-22', paid: false },
  { id: 'gym', label: 'Gym — family plan', amount: 45, due: '2026-12-25', paid: false },
];

// Sinking funds: money set aside for a named job, separate from the
// emergency fund. "add" is the monthly contribution shown on the Funds page.
export const FUNDS = [
  { id: 'emergency', label: 'Emergency fund', saved: 8400, goal: 12000, add: 400 },
  { id: 'vacation', label: 'Summer holiday', saved: 1850, goal: 3000, add: 150 },
  { id: 'car', label: 'Next car', saved: 2300, goal: 5000, add: 120 },
  { id: 'home', label: 'Home repairs', saved: 950, goal: 2500, add: 90 },
];

// Two debts. The small one carries the LOW rate and the big one the HIGH rate
// on purpose: snowball (smallest first) and avalanche (highest rate first)
// genuinely disagree here, so the simulator has a real answer.
export const DEBTS = [
  { id: 'store', label: 'Store card', balance: 1850, apr: 0.129, min: 55 },
  { id: 'credit', label: 'Credit card', balance: 6400, apr: 0.249, min: 190 },
];

// Stress-test defaults: a 20% pay cut, 8% dearer shopping, a $1,500 repair.
// rentUp (extra fixed monthly cost) and scenario (active 1-click scenario
// id, or null) start at zero / none. preset is the active button in the
// single unified preset group ('planning' by default); rescue is the three
// survival toggles, all off until the household ticks one.
export const STRESS_DEFAULTS = {
  incomeShock: 0.2, inflation: 0.08, oneOff: 1500, rentUp: 0, scenario: null,
  preset: 'planning',
  rescue: { pauseExtra: false, cutDiningFun: false, pauseSinking: false },
};
