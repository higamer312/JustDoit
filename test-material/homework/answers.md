# Answers and working — Practice homework

These are the correct answers for the 6 practice pages in this folder. Each problem has a short working and a second, independent check. Each problem was solved twice: first by the method shown, then again by the check.

Files: `calculus.html`, `statistics.html`, `physics.html`, `chemistry.html`, `economics.html`, `reading.html`.

---

## Calculus (`calculus.html`)

### Problem 1 — Answer: 6
- **Working:** For x ≠ 3, (x² − 9)/(x − 3) = (x − 3)(x + 3)/(x − 3) = x + 3. As x → 3, x + 3 → 6.
- **Second check:** The derivative of x² at x = 3 is 2x = 6. Numerically, x = 3.001 gives 6.001.

### Problem 2 — Answer: f'(x) = 24x(3x² + 1)³
- **Working:** Chain rule. Let u = 3x² + 1, so f = u⁴ and du/dx = 6x. Then f'(x) = 4u³ · du/dx = 4(3x² + 1)³ · 6x = 24x(3x² + 1)³.
- **Second check:** At x = 1, f(1) = 4⁴ = 256. The numerical derivative [f(1 + 10⁻⁶) − f(1 − 10⁻⁶)]/(2 × 10⁻⁶) ≈ 1536. The formula gives 24 × 1 × 4³ = 24 × 64 = 1536. Match.

### Problem 3 — Answer: 6
- **Working:** An antiderivative of 3x² − 2x + 1 is x³ − x² + x. At x = 2: 8 − 4 + 2 = 6. At x = 0: 0. So the integral is 6 − 0 = 6.
- **Second check:** Simpson's rule on [0, 2] with f(0) = 1, f(1) = 2, f(2) = 9 gives (2/6)(1 + 4·2 + 9) = (1/3)(18) = 6. Simpson's rule is exact for a cubic, so the check is exact.

### Problem 4 — Answer: 25 m on each of the two sides perpendicular to the wall, 50 m on the side parallel to the wall; maximum area 1250 m²
- **Working:** Let x be the length of each side perpendicular to the wall (two such sides) and y the side parallel to the wall. Then 2x + y = 100, so y = 100 − 2x. Area A = xy = x(100 − 2x) = 100x − 2x². A'(x) = 100 − 4x = 0 gives x = 25, so y = 50. A(25) = 25 × 50 = 1250 m². A''(x) = −4 < 0, so this is a maximum.
- **Second check:** By AM–GM, with 2x + y = 100: A = xy = ½(2x)(y) ≤ ½((2x + y)/2)² = ½(50²) = 1250, with equality when 2x = y = 50. That gives x = 25 and y = 50, as found.

### Problem 5 — Answer: 1
- **Working:** An antiderivative of (ln x)/x² is −(ln x)/x − 1/x. Check: d/dx[−(ln x)/x − 1/x] = −(1 − ln x)/x² + 1/x² = (ln x)/x². Evaluate from 1 to b: [−(ln b)/b − 1/b] − [−0 − 1] = 1 − (ln b + 1)/b. As b → ∞, (ln b + 1)/b → 0, so the improper integral equals 1.
- **Second check:** Substitute u = ln x, so x = e^u and dx = e^u du. The limits x = 1 and x = ∞ become u = 0 and u = ∞. Then (ln x)/x² dx = (u/e^(2u)) e^u du = u e^(−u) du. The integral from 0 to ∞ of u e^(−u) du = Γ(2) = 1! = 1. Match.

---

## Statistics (`statistics.html`)

### Problem 1 — Answer: mean 8 hours, median 7 hours, mode 7 hours
- **Working:** Sum = 4 + 7 + 7 + 9 + 13 = 40, so mean = 40/5 = 8. In order: 4, 7, 7, 9, 13. The middle (third) value is 7, so median = 7. The value 7 appears twice and the others once, so mode = 7.
- **Second check:** Deviations from the mean: −4, −1, −1, 1, 5. They sum to 0. Three values are at most 7 and three are at least 7, as a median requires.

### Problem 2 — Answer: 5/36 ≈ 0.1389
- **Working:** Two rolls give 6 × 6 = 36 equally likely ordered outcomes. The outcomes with sum 8 are (2, 6), (3, 5), (4, 4), (5, 3), (6, 2): 5 outcomes. So P = 5/36.
- **Second check:** The number of ways to get sums 2, 3, …, 12 is 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1. Sum 8 is the sixth entry, which is 5. Total 36. Match.

### Problem 3 — Answer: 45/512 ≈ 0.0879
- **Working:** Binomial with n = 5, p = 1/4, k = 3: P = C(5, 3)(1/4)³(3/4)² = 10 × (1/64) × (9/16) = 90/1024 = 45/512 ≈ 0.0879.
- **Second check:** All outcomes over 1024: P(0) = 243/1024, P(1) = 405/1024, P(2) = 270/1024, P(3) = 90/1024, P(4) = 15/1024, P(5) = 1/1024. Sum = (243 + 405 + 270 + 90 + 15 + 1)/1024 = 1024/1024 = 1, and P(3) = 90/1024 = 45/512. Match.

### Problem 4 — Answer: 12.5 ± 0.98 hours, or (11.52, 13.48) hours
- **Working:** SE = σ/√n = 4/√64 = 4/8 = 0.50. Margin of error = z* × SE = 1.96 × 0.50 = 0.98. Interval: 12.5 − 0.98 = 11.52 to 12.5 + 0.98 = 13.48 hours.
- **Second check:** The interval is symmetric around the sample mean: (11.52 + 13.48)/2 = 12.5. Half-width = (13.48 − 11.52)/2 = 0.98 = 1.96 × 4/8. Match.

### Problem 5 — Answer: t = −1.00, df = 8, two-sided p ≈ 0.347; fail to reject H0
- **Working:** t = (x̄ − μ0)/(s/√n) = (498 − 500)/(6/√9) = −2/(6/3) = −2/2 = −1.00. Degrees of freedom: df = n − 1 = 8. With df = 8, P(T ≥ 1.00) ≈ 0.1733, so the two-sided p-value is 2 × 0.1733 = 0.347. Since p = 0.347 > 0.05 and |t| = 1.00 < 2.306, fail to reject H0. There is no significant evidence that the mean fill differs from 500 g.
- **Second check:** From a t-table with df = 8, t = 1.00 lies between the two-tail critical values 0.889 (α = 0.40) and 1.397 (α = 0.30), so the p-value is between 0.30 and 0.40. This agrees with 0.347. Match.

---

## Physics (`physics.html`)

### Problem 1 — Answer: 12.5 m/s = 45 km/h
- **Working:** v = d/t = 150/12 = 12.5 m/s. Convert: 12.5 × 3.6 = 45 km/h.
- **Second check:** 45 km/h = 45,000 m / 3600 s = 12.5 m/s. Also 12.5 × 12 = 150 m. Match.

### Problem 2 — Answer: 44.1 m; 29.4 m/s downward
- **Working:** Distance: y = ½gt² = ½(9.8)(3.0)² = 4.9 × 9 = 44.1 m. Speed: v = gt = 9.8 × 3.0 = 29.4 m/s.
- **Second check:** v² = 2gy = 2(9.8)(44.1) = 864.36, so v = 29.4 m/s (since 29.4² = 864.36). Match.

### Problem 3 — Answer: √98 ≈ 9.90 m/s
- **Working:** Conservation of energy: mgh = ½mv², so v = √(2gh) = √(2 × 9.8 × 5.0) = √98 ≈ 9.90 m/s.
- **Second check:** Along the incline, a = g sin θ and the distance is d = h/sin θ. Then v² = 2ad = 2(g sin θ)(h/sin θ) = 2gh = 98, so v ≈ 9.90 m/s. Match.

### Problem 4 — Answer: (a) 2.04 s; (b) 35.3 m; (c) 5.10 m
- **Working:** v0x = 20.0 cos 30° = 17.32 m/s; v0y = 20.0 sin 30° = 10.0 m/s.
  - (a) Time of flight: t = 2v0y/g = 20.0/9.8 = 2.0408 ≈ 2.04 s.
  - (b) Range: R = v0x t = 17.32 × 2.0408 = 35.35 ≈ 35.3 m.
  - (c) Maximum height: H = v0y²/(2g) = 10.0²/(2 × 9.8) = 100/19.6 = 5.102 ≈ 5.10 m.
- **Second check:** R = v0² sin(60°)/g = (400 × 0.8660)/9.8 = 35.35 m. The top is reached at t = v0y/g = 1.0204 s; then y = 10.0(1.0204) − 4.9(1.0204)² = 10.204 − 5.102 = 5.102 m. Match.

### Problem 5 — Answer: left support 539 N, right support 245 N
- **Working:** Beam weight Wb = 20 × 9.8 = 196 N at its center, 2.0 m from the left end. Student weight Ws = 60 × 9.8 = 588 N, 1.0 m from the left end. Total weight = 784 N. Take moments about the left end: NR × 4.0 = 196 × 2.0 + 588 × 1.0 = 392 + 588 = 980, so NR = 245 N. Vertical equilibrium: NL + NR = 784, so NL = 784 − 245 = 539 N.
- **Second check:** Take moments about the right end: NL × 4.0 = 196 × 2.0 + 588 × 3.0 = 392 + 1764 = 2156, so NL = 539 N. Check the sum: 539 + 245 = 784 N. Match.

---

## Chemistry (`chemistry.html`)

### Problem 1 — Answer: 5.00 mol
- **Working:** n = m/M = 90.0 g / 18.0 g/mol = 5.00 mol.
- **Second check:** 5.00 mol × 18.0 g/mol = 90.0 g. Match.

### Problem 2 — Answer: 72.0 g
- **Working:** The equation gives 2 mol H2 → 2 mol H2O, so the ratio is 1:1. Then 4.00 mol H2 gives 4.00 mol H2O. Mass = 4.00 mol × 18.0 g/mol = 72.0 g.
- **Second check:** Conservation of mass: 4.00 mol H2 = 8.00 g; 2.00 mol O2 = 64.0 g; total = 72.0 g of H2O. Match.

### Problem 3 — Answer: (a) H2 is limiting; (b) 11.3 g NH3
- **Working:** n(N2) = 14.0/28.0 = 0.500 mol; n(H2) = 2.00/2.00 = 1.00 mol. The equation needs 3 mol H2 per 1 mol N2, so 0.500 mol N2 would need 1.50 mol H2. Only 1.00 mol H2 is present, so H2 is limiting. (Equivalently, 1.00 mol H2 needs 0.333 mol N2, which is available.) n(NH3) = 1.00 mol H2 × (2 mol NH3 / 3 mol H2) = 0.667 mol. Mass = 0.667 × 17.0 = 11.3 g.
- **Second check:** Mass balance: NH3 made = 0.667 mol, so N2 used = 0.333 mol = 9.33 g and H2 used = 1.00 mol = 2.00 g. Total = 9.33 + 2.00 = 11.33 g ≈ 11.3 g. Match.

### Problem 4 — Answer: pH = 3.00
- **Working:** HA ⇌ H⁺ + A⁻. Let x = [H⁺] = [A⁻]. Then Ka = x²/(0.100 − x) = 1.0 × 10⁻⁵. Small-x approximation: x² ≈ (1.0 × 10⁻⁵)(0.100) = 1.0 × 10⁻⁶, so x = 1.0 × 10⁻³ M. Check: x/0.100 = 0.010 = 1.0% < 5%, so the approximation is valid. pH = −log(1.0 × 10⁻³) = 3.00.
- **Second check:** Exact quadratic: x² + (1.0 × 10⁻⁵)x − 1.0 × 10⁻⁶ = 0, so x = [−1.0 × 10⁻⁵ + √(1.0 × 10⁻¹⁰ + 4.0 × 10⁻⁶)]/2 = 9.95 × 10⁻⁴ M. Then pH = −log(9.95 × 10⁻⁴) = 3.002 ≈ 3.00. Match.

### Problem 5 — Answer: (a) ΔG° = +5.85 kJ; (b) no, not spontaneous at 298 K; (c) above 331.4 K (about 331 K)
- **Working:** (a) ΔG° = ΔH° − TΔS° = 58.0 kJ − (298 K)(0.175 kJ/K) = 58.0 − 52.15 = +5.85 kJ. (b) ΔG° > 0, so the reaction is not spontaneous at 298 K under standard conditions. (c) Set ΔG° = 0: T = ΔH°/ΔS° = 58.0 kJ / 0.175 kJ/K = 331.4 K. For T > 331.4 K, TΔS° is larger than ΔH°, so ΔG° < 0 and the reaction is spontaneous.
- **Second check:** At 300 K: ΔG° = 58.0 − 300(0.175) = 58.0 − 52.5 = +5.5 kJ (not spontaneous). At 400 K: ΔG° = 58.0 − 400(0.175) = 58.0 − 70.0 = −12.0 kJ (spontaneous). The sign changes between 300 K and 400 K, at 331.4 K. Match.

---

## Economics (`economics.html`)

### Problem 1 — Answer: 80 tonnes of wheat
- **Working:** The frontier is a straight line between (wheat 100, corn 0) and (wheat 0, corn 50). So 1 tonne of corn costs 100/50 = 2 tonnes of wheat. Then 40 tonnes of corn cost 40 × 2 = 80 tonnes of wheat.
- **Second check:** Frontier equation: W = 100 − 2C. With C = 40, W = 100 − 80 = 20 tonnes of wheat can still be grown. The 100 − 20 = 80 tonnes given up is the opportunity cost. Match.

### Problem 2 — Answer: (a) P = $30, Q = 60 thousand units; (b) shortage = 30 thousand units
- **Working:** (a) Set Qd = Qs: 120 − 2P = 30 + P, so 90 = 3P and P = 30. Then Q = 30 + 30 = 60 (thousand units). (b) At P = 20: Qd = 120 − 2(20) = 80 and Qs = 30 + 20 = 50. Shortage = Qd − Qs = 80 − 50 = 30 thousand units. The ceiling binds because $20 < $30.
- **Second check:** At P = 30, demand gives 120 − 60 = 60, which equals supply 30 + 30 = 60. At P = 20, 80 − 50 = 30 thousand units. Match.

### Problem 3 — Answer: Ed = −1.22 (to two places); demand is elastic
- **Working:** Midpoint method. Average Q = (500 + 400)/2 = 450. Average P = (3.00 + 3.60)/2 = 3.30. % change in Q = (400 − 500)/450 = −0.2222. % change in P = (3.60 − 3.00)/3.30 = 0.1818. Ed = −0.2222/0.1818 = −1.222 ≈ −1.22. Since |Ed| = 1.22 > 1, demand is elastic.
- **Second check:** Total revenue before = 500 × $3.00 = $1500. Total revenue after = 400 × $3.60 = $1440. Revenue falls when price rises, which happens with elastic demand. Match.

### Problem 4 — Answer: (a) MC(Q) = 4 + Q; (b) Q = 8; (c) loss of $68 (profit = −$68); (d) keep producing in the short run
- **Working:** (a) MC(Q) = dTC/dQ = 4 + Q. (b) Set P = MC: 12 = 4 + Q, so Q = 8. (c) TR = 12 × 8 = 96. TC = 100 + 4(8) + 0.5(8²) = 100 + 32 + 32 = 164. Profit = 96 − 164 = −$68, a loss of $68. (d) At Q = 8, average variable cost AVC = VC/Q = (4×8 + 0.5×8²)/8 = 64/8 = $8. Since P = $12 > AVC = $8, producing covers all variable cost and $4 per unit of fixed cost. The firm should keep producing in the short run (shut down only if P < AVC).
- **Second check:** Profit(Q) = 12Q − (100 + 4Q + 0.5Q²) = −0.5Q² + 8Q − 100. Profit'(Q) = −Q + 8 = 0 at Q = 8, and Profit'' = −1 < 0, a maximum. Profit(7) = −68.5 and Profit(9) = −68.5, both lower than −68. Shutting down gives profit −$100, which is worse than −$68. Match.

### Problem 5 — Answer: (a) 5; (b) $30 billion; (c) no — tax multiplier is −4, so GDP rises by $120 billion and $30 billion of the gap remains
- **Working:** (a) Spending multiplier = 1/(1 − MPC) = 1/(1 − 0.80) = 1/0.20 = 5. (b) ΔG = gap / multiplier = $150 billion / 5 = $30 billion. (c) Tax multiplier = −MPC/(1 − MPC) = −0.80/0.20 = −4. A tax cut of $30 billion changes GDP by −4 × (−$30 billion) = +$120 billion. Since $120 billion < $150 billion, the gap is not closed; $30 billion remains.
- **Second check:** (b) 5 × $30 billion = $150 billion. (c) A tax cut has a smaller effect than the same amount of government spending because households save part of it. First-round spending = MPC × $30 billion = $24 billion; total effect = 5 × $24 billion = $120 billion. Match.

---

## Reading (`reading.html`)

The passage "Cooling the City: Why Street Trees Matter" was written for this page. The answers below give the points a full-credit answer should contain; for Problems 3, 4, and 5, wording will vary.

### Problem 1 — Answer: Dark surfaces absorb sunlight and release it as heat, and few plants leave little moisture to cool the air, so cities are often several degrees warmer than the surrounding countryside.
- **Working:** Paragraph 1 names both causes: "Dark roofs, asphalt and concrete soak up sunlight and release it slowly as heat" and "the lack of plants leaves little to absorb moisture and cool the air." It then names the result: "cities are often several degrees warmer than the countryside around them."
- **Second check:** Re-read paragraph 1; both causes and the definition of the urban heat island effect are present.

### Problem 2 — Answer: (1) Shade: leaves and branches block sunlight, so sidewalks, walls and cars beneath them stay cooler. (2) Evapotranspiration: trees release water vapor through their leaves, and as the water evaporates it carries heat away from the air, much as sweat cools skin.
- **Working:** Paragraph 2 says "Trees cool a city in two ways. First, their leaves and branches block sunlight... Second, trees release water vapor through their leaves in a process called evapotranspiration. As that water evaporates, it carries heat away from the air..."
- **Second check:** Re-read paragraph 2; the two ways are clearly marked "First" and "Second", and the sweat comparison explains the second way.

### Problem 3 — Answer: A young tree needs years before its canopy (its leaves and branches) is large enough to provide much shade. Its benefits can be lost if it is not watered through dry summers, protected from damage, and pruned as it grows; drought makes this harder, and the passage says "a tree planted without a plan for its care is a tree soon lost."
- **Working:** Paragraph 3 gives both the delay ("Young trees need years before their canopies are large enough to provide much shade") and the care needs ("watered through dry summers, protected from damage, and pruned as they grow"). It adds that drought makes care harder and that a tree without a care plan is soon lost.
- **Second check:** Re-read paragraph 3; all four care points (time, water, protection, pruning) and the drought point are present.

### Problem 4 — Answer: Tree equity is the idea that the benefits trees provide (cooling, health benefits and lower energy bills) should reach every neighborhood, not only the richest ones. The passage says wealthier neighborhoods often have older, larger trees and more money for their care, while poorer districts may have bare streets and crowded budgets. Hotter summers could widen the gap because drought makes watering and care harder and more costly: districts with crowded budgets may lose trees while wealthier areas can afford to keep theirs, and the passage says the difference between a shaded street and a shadeless one may matter more than ever as summers grow hotter.
- **Working:** Paragraph 4 defines tree equity and describes the unequal starting point (older, larger trees and more care money in wealthier neighborhoods; bare streets and crowded budgets in poorer districts). Paragraph 3 explains that drought makes watering and care harder, and that trees without care are soon lost. Putting these together: hotter, drier summers raise the cost of keeping trees alive, so poorer districts are more likely to lose their trees, while the need for shade grows.
- **Second check:** Re-read paragraphs 3 and 4. The inference uses only the passage's own points: care costs and drought (paragraph 3), unequal money and trees (paragraph 4), and heat making shade matter more (paragraph 4).

### Problem 5 — Answer (model): The author's main point is that street trees are an important way to cool cities, but their benefits depend on long-term care and on fair access for every neighborhood. The author builds the point in four steps: (1) explaining the urban heat island effect, where dark surfaces and few plants make cities hotter; (2) describing the two ways trees cool the air, shade and evapotranspiration; (3) showing that planting is not enough, because young trees take years to provide shade and need water, protection and pruning, and drought makes this harder; and (4) noting that wealthy neighborhoods have more trees and more care money than poorer districts, which introduces tree equity, and that hotter summers make the difference between shaded and shadeless streets matter more than ever. Evaluation: answers may vary. A strong answer will take a position and support it. For example: the argument is convincing because it is logical and each paragraph adds a reason (benefit, cost, fairness); its evidence is general, though, since the passage gives no numbers or studies, so a reader might want data on how much trees actually cool a city.
- **Working:** The main point is stated across paragraphs 1 and 4: trees are a solution to city heat (paragraph 1), but planting is "not simply a matter of putting saplings in the ground" (paragraph 3) and the benefits must reach every neighborhood (paragraph 4). The supporting details are the heat island cause, the two cooling mechanisms, the care costs and delay, and the unequal tree cover.
- **Second check:** Re-read the full passage; all four steps are present and in order, and the evaluation part is clearly separated from summary.
