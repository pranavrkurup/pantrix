import os
import json
import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
MODEL_DIR = os.path.join(BASE_DIR, "models")
DATA_PATH = os.path.join(DATA_DIR, "consumption_history.csv")
MODEL_PATH = os.path.join(MODEL_DIR, "consumption_model.joblib")

CATEGORIES = [
    "Dairy",
    "Vegetables",
    "Fruits",
    "Grains & Pulses",
    "Bakery",
    "Beverages",
    "Spices & Oils",
    "Meat & Seafood",
    "Packaged Foods",
    "Other",
]

UNITS = ["pcs", "kg", "g", "L", "ml", "packs", "bottles"]

# Approximate daily consumption per person in normalized units:
# weight -> kg, volume -> L, count -> pcs/packs/bottles
BASE_DAILY_RATES = {
    "Dairy": {"volume": 0.25, "weight": 0.15, "count": 0.35},
    "Vegetables": {"weight": 0.22, "count": 0.40, "volume": 0.12},
    "Fruits": {"weight": 0.18, "count": 0.45, "volume": 0.18},
    "Grains & Pulses": {"weight": 0.16, "count": 0.12, "volume": 0.10},
    "Bakery": {"weight": 0.12, "count": 0.30, "volume": 0.10},
    "Beverages": {"volume": 0.22, "count": 0.30, "weight": 0.08},
    "Spices & Oils": {"volume": 0.018, "weight": 0.015, "count": 0.04},
    "Meat & Seafood": {"weight": 0.18, "count": 0.22, "volume": 0.10},
    "Packaged Foods": {"weight": 0.09, "count": 0.25, "volume": 0.12},
    "Other": {"weight": 0.10, "count": 0.20, "volume": 0.15},
}

UNIT_OPTIONS_BY_CATEGORY = {
    "Dairy": ["L", "ml", "kg", "g", "packs"],
    "Vegetables": ["kg", "g", "pcs"],
    "Fruits": ["kg", "g", "pcs"],
    "Grains & Pulses": ["kg", "g", "packs"],
    "Bakery": ["packs", "pcs", "g"],
    "Beverages": ["L", "ml", "bottles", "packs"],
    "Spices & Oils": ["L", "ml", "g", "kg", "bottles", "packs"],
    "Meat & Seafood": ["kg", "g", "packs"],
    "Packaged Foods": ["packs", "g", "kg", "pcs"],
    "Other": ["pcs", "packs", "kg", "g", "L", "ml", "bottles"],
}


def normalize_quantity(quantity: float, unit: str) -> tuple[float, str]:
    """Convert raw quantity + unit into a consistent base scale and unit group."""
    u = unit.strip()
    if u == "g":
        return float(quantity) / 1000.0, "weight"
    if u == "kg":
        return float(quantity), "weight"
    if u == "ml":
        return float(quantity) / 1000.0, "volume"
    if u == "L":
        return float(quantity), "volume"
    return float(quantity), "count"


def seasonal_multiplier(category: str, month: int) -> float:
    """Mild seasonal adjustment for Indian household demand patterns."""
    if month in (3, 4, 5, 6):
        if category == "Beverages":
            return 1.25
        if category == "Fruits":
            return 1.12
    if month in (10, 11, 12):
        if category in ("Bakery", "Packaged Foods", "Spices & Oils"):
            return 1.10
    return 1.0


def generate_dataset(n_samples: int = 3500, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows = []

    for _ in range(n_samples):
        category = str(rng.choice(CATEGORIES))
        unit = str(rng.choice(UNIT_OPTIONS_BY_CATEGORY[category]))
        household_size = int(rng.integers(1, 9))
        purchase_month = int(rng.integers(1, 13))

        if unit == "g":
            raw_qty = float(rng.choice([100, 200, 250, 500, 750, 1000, 1500, 2000]))
        elif unit == "ml":
            raw_qty = float(rng.choice([200, 250, 500, 750, 1000, 1500, 2000]))
        elif unit in ("kg", "L"):
            raw_qty = float(np.round(rng.uniform(0.5, 10.0), 2))
        else:
            raw_qty = float(rng.integers(1, 13))

        norm_qty, unit_group = normalize_quantity(raw_qty, unit)
        base_rate = BASE_DAILY_RATES[category][unit_group]
        season_factor = seasonal_multiplier(category, purchase_month)

        # Simulate natural household variation around expected consumption rate
        household_factor = float(rng.uniform(0.85, 1.15))
        daily_consumption = base_rate * household_size * season_factor * household_factor
        raw_days = norm_qty / max(daily_consumption, 1e-4)

        noise = float(rng.normal(0.0, raw_days * 0.08))
        days_to_deplete = float(np.clip(raw_days + noise, 0.5, 180.0))

        rows.append(
            {
                "category": category,
                "unit": unit,
                "unit_group": unit_group,
                "quantity": raw_qty,
                "normalized_quantity": round(norm_qty, 4),
                "household_size": household_size,
                "purchase_month": purchase_month,
                "days_to_deplete": round(days_to_deplete, 2),
            }
        )

    return pd.DataFrame(rows)


def train_and_save() -> None:
    os.makedirs(DATA_DIR, exist_ok=True)
    os.makedirs(MODEL_DIR, exist_ok=True)

    df = generate_dataset()
    df.to_csv(DATA_PATH, index=False)

    feature_cols = [
        "category",
        "unit_group",
        "normalized_quantity",
        "household_size",
        "purchase_month",
    ]
    X = df[feature_cols]
    y = df["days_to_deplete"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )

    preprocessor = ColumnTransformer(
        transformers=[
            (
                "cat",
                OneHotEncoder(handle_unknown="ignore", sparse_output=False),
                ["category", "unit_group"],
            ),
            (
                "num",
                "passthrough",
                ["normalized_quantity", "household_size", "purchase_month"],
            ),
        ]
    )

    pipeline = Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            (
                "regressor",
                RandomForestRegressor(
                    n_estimators=120,
                    max_depth=12,
                    random_state=42,
                    n_jobs=-1,
                ),
            ),
        ]
    )

    pipeline.fit(X_train, y_train)
    preds = pipeline.predict(X_test)

    mae = float(mean_absolute_error(y_test, preds))
    rmse = float(np.sqrt(mean_squared_error(y_test, preds)))
    r2 = float(r2_score(y_test, preds))

    metrics = {
        "samples": len(df),
        "mae_days": round(mae, 3),
        "rmse_days": round(rmse, 3),
        "r2_score": round(r2, 4),
    }

    bundle = {
        "pipeline": pipeline,
        "feature_cols": feature_cols,
        "categories": CATEGORIES,
        "units": UNITS,
        "metrics": metrics,
    }
    joblib.dump(bundle, MODEL_PATH, compress=3)

    print("Training complete!")
    print(f"Dataset saved to: {DATA_PATH}")
    print(f"Model saved to:   {MODEL_PATH}")
    print("Metrics:", json.dumps(metrics, indent=2))


if __name__ == "__main__":
    train_and_save()
