# Shaadi Seating Solver (`shaadi_solver`)

Pure-Python 3.12 OR-Tools CP-SAT seating solver with zero AWS dependencies.

## Setup & Tests

```bash
cd solver
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
pytest -v
```

## Quick Usage

```python
from shaadi_solver import generate_wedding_dataset, solve_seating

dataset = generate_wedding_dataset(seed=42)
result = solve_seating(dataset)
print(result.status, result.score_breakdown.solve_time_ms, "ms")
```
