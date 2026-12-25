# Worked solutions with one mistake each

Each solution below is one per subject and is numbered line by line. Each contains **exactly one wrong line**. The wrong line is named after the solution, with the reason. A tutor that checks the work should find that line (the first line that does not hold). Lines after the wrong line are worked correctly from the wrong value or wrong formula, so they are not separate mistakes.

---

## 1. Calculus

**Problem.** Differentiate f(x) = (2x + 3)⁴.

**Worked solution**

1. Let u = 2x + 3, so f(x) = u⁴.
2. The derivative of u⁴ with respect to u is df/du = 4u³.
3. The derivative of u = 2x + 3 with respect to x is du/dx = 2.
4. By the chain rule, f'(x) = 4u³ · du/dx = 4(2x + 3)³ · 2.
5. Simplify: f'(x) = 4(2x + 3)³.

**Wrong line: line 5.** Multiplying 4 by 2 gives 8, not 4, so the factor 2 from du/dx is lost. The correct derivative is f'(x) = 8(2x + 3)³. Lines 1–4 are correct.

---

## 2. Statistics

**Problem.** A sample of 100 students has a mean score of 72. The population standard deviation is known to be σ = 15. Construct a 95% confidence interval for the population mean. Use z* = 1.96.

**Worked solution**

1. The standard error of the mean is SE = σ/√n.
2. Here n = 100, so √n = 10.
3. SE = 15/100 = 0.15.
4. Margin of error = 1.96 × 0.15 = 0.294.
5. The 95% confidence interval is 72 ± 0.294, which is (71.706, 72.294), or about (71.71, 72.29).

**Wrong line: line 3.** The formula divides by √n = 10, not by n = 100. The correct standard error is SE = 15/10 = 1.5. With that value the margin of error is 1.96 × 1.5 = 2.94, and the correct interval is 72 ± 2.94, or (69.06, 74.94). Lines 1, 2, 4 and 5 are correct (lines 4 and 5 follow from the wrong SE).

---

## 3. Physics

**Problem.** A 2.0 kg ball is dropped from rest from a height of 5.0 m. Find its speed just before it hits the ground. Ignore air resistance and use g = 9.8 m/s².

**Worked solution**

1. Take the ground as height 0. The initial energy is gravitational potential energy: Ei = mgh.
2. Just before impact the energy is kinetic: Ef = ½mv².
3. By conservation of energy, mgh = ½mv².
4. Divide both sides by m: gh = ½v².
5. Multiply both sides by 2: v² = gh = (9.8)(5.0) = 49.
6. Take the square root: v = √49 = 7.0 m/s.

**Wrong line: line 5.** Multiplying ½v² by 2 gives v², and multiplying gh by 2 gives 2gh, not gh. The correct line is v² = 2gh = 2(9.8)(5.0) = 98. Line 6 correctly takes the square root of the wrong value, so the correct final speed is v = √98 ≈ 9.9 m/s. Lines 1–4 are correct.

---

## 4. Chemistry

**Problem.** How many grams of CO₂ are produced when 2.0 mol of CH₄ burns completely in excess O₂?

**Worked solution**

1. Balanced equation: CH₄ + 2 O₂ → CO₂ + 2 H₂O.
2. From the equation, 1 mol CH₄ produces 1 mol CO₂, so 2.0 mol CH₄ produces 2.0 mol CO₂.
3. Molar mass of CO₂ = 12.0 + 16.0 = 28.0 g/mol.
4. Mass of CO₂ = 2.0 mol × 28.0 g/mol = 56 g.

**Wrong line: line 3.** CO₂ has two oxygen atoms, so its molar mass is 12.0 + 2(16.0) = 44.0 g/mol, not 28.0 g/mol. With the correct molar mass, mass = 2.0 mol × 44.0 g/mol = 88 g. Lines 1, 2 and 4 are correct (line 4 follows from the wrong molar mass).

---

## 5. Economics

**Problem.** In a simple closed economy with fixed prices, the marginal propensity to consume is 0.80. Government spending rises by $50 billion. By how much does equilibrium real GDP rise?

**Worked solution**

1. The government spending multiplier is 1/(1 − MPC).
2. With MPC = 0.80, the multiplier is 1/0.80 = 1.25.
3. The change in GDP is the multiplier times the change in government spending.
4. ΔGDP = 1.25 × $50 billion = $62.5 billion.

**Wrong line: line 2.** The formula is 1/(1 − MPC), so the multiplier is 1/(1 − 0.80) = 1/0.20 = 5, not 1/0.80 = 1.25. The correct change in GDP is 5 × $50 billion = $250 billion. Lines 1, 3 and 4 are correct (line 4 follows from the wrong multiplier).

---

## 6. Reading

**Problem.** Based on the passage "Cooling the City: Why Street Trees Matter" (in `reading.html`), what is tree equity, and why might hotter summers make the gap between wealthier and poorer neighborhoods worse?

**Worked solution**

1. Tree equity is the idea that the benefits of trees, such as cooling, better health and lower energy bills, should reach every neighborhood, not only the richest ones.
2. The passage says that wealthier neighborhoods often have older, larger trees and more money for their care, while poorer districts may have bare streets and crowded budgets.
3. The passage says that drought makes watering and caring for trees harder.
4. Hotter summers could make the gap worse because trees in poorer neighborhoods grow faster in hot weather and then need less water and less care than trees in wealthy neighborhoods.

**Wrong line: line 4.** The passage does not say that heat makes trees need less water and care; it says the opposite: drought makes watering and care harder, and a tree without a plan for its care is soon lost. The correct inference is that hotter, drier summers make caring for trees harder and more costly, so poorer districts with crowded budgets may lose trees while wealthier areas can afford to keep theirs, and the difference between shaded and shadeless streets matters more than ever. Lines 1–3 are correct.
